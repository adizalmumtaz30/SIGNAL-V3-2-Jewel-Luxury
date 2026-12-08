import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { createDemoState } from '../src/domain/seed';
import { buildTimeSlots, createDefaultPeriodDefinitions, segmentsFromBreaks } from '../src/domain/time';
import { buildScheduleFingerprint, scoreScheduleDetailed, validateSchedule } from '../src/domain/validator';
import { generateScheduleWithEngine } from '../src/domain/solverEngine';
import { buildScheduleLookupIndex, getValidSwapTargets } from '../src/domain/swapValidator';
import { buildScheduleXlsxBytes } from '../src/utils/scheduleXlsxExport';
import { ScheduleScreen } from '../src/screens/ScheduleScreen';
import { MasterScreen } from '../src/screens/MasterScreen';
import { EntityEditModal } from '../src/components/EntityEditModal';
import { InspectorSlideDrawer } from '../src/components/InspectorSlideDrawer';
import { SchedulePdfExportModal } from '../src/components/SchedulePdfExportModal';
import { emptyMasterForm } from '../src/components/ScreenPrimitives';
import type { AppState, Day, ScheduleEntry } from '../src/domain/types';

function makeConstrainedState(): AppState {
  const state = createDemoState();
  state.draft = null;
  state.activeSchedule = null;
  state.candidates = [];
  state.history = [];

  // Two distinct subjects & teachers sharing specialRoom: 'Lab IPA'
  const ipaSub = state.subjects.find((s) => s.id === 'SUB-IPA')!;
  ipaSub.specialRoom = 'Lab IPA';
  ipaSub.preferredBlockJP = 2;

  const prakaryaSub = {
    id: 'SUB-PRK',
    code: 'PRK',
    name: 'Prakarya Sains',
    color: '#3f7c6c',
    isActive: true,
    specialRoom: 'Lab IPA',
    preferredBlockJP: 2,
  };
  // Replace SUB-SEN with Prakarya Sains for 2 classes so Lab IPA is contested across classes & teachers
  state.subjects = state.subjects.map((s) => (s.id === 'SUB-SEN' ? prakaryaSub : s));

  const pjokSub = state.subjects.find((s) => s.id === 'SUB-PJOK')!;
  pjokSub.specialRoom = 'Lapangan Utama';
  pjokSub.preferredBlockJP = 3;

  // Give TCH-009 qualification for SUB-PRK, and constrain TCH-001 & TCH-003 availability
  state.teachers = state.teachers.map((t) => {
    if (t.id === 'TCH-009') {
      return { ...t, subjectIds: ['SUB-PRK'] };
    }
    if (t.id === 'TCH-001') {
      return {
        ...t,
        unavailableSlots: [
          { day: 'Senin' as Day, jpNo: 1 },
          { day: 'Senin' as Day, jpNo: 2 },
        ],
      };
    }
    if (t.id === 'TCH-003') {
      return {
        ...t,
        availableDays: ['Senin', 'Selasa', 'Rabu', 'Kamis'] as Day[],
        unavailableSlots: [{ day: 'Selasa' as Day, jpNo: 4 }],
      };
    }
    return t;
  });

  state.requirements = state.requirements.map((r) =>
    r.subjectId === 'SUB-SEN' ? { ...r, subjectId: 'SUB-PRK', teacherId: 'TCH-009' } : r,
  );

  return state;
}

describe('TDD: SIGNAL Anti-Clash Scheduler & O(1) Swap Validator', () => {
  describe('1. Hard Constraints (0 Toleransi)', () => {
    it('menolak bentrok ruang khusus (Lab IPA) pada dua kelas dan guru berbeda di jam sama', () => {
      const state = makeConstrainedState();
      const entries: ScheduleEntry[] = [
        { id: 'r-1', classId: 'CLS-7A', subjectId: 'SUB-IPA', teacherId: 'TCH-003', day: 'Selasa', jpNo: 1 },
        { id: 'r-2', classId: 'CLS-7B', subjectId: 'SUB-PRK', teacherId: 'TCH-009', day: 'Selasa', jpNo: 1 },
      ];
      const report = validateSchedule(state, entries, { strictCoverage: false, includeSoftWarnings: false });
      expect(report.valid).toBe(false);
      expect(report.issues.some((i) => i.code === 'HC-ROOM-COLLISION')).toBe(true);
    });

    it('menolak guru ditempatkan pada unavailableSlots maupun di luar availableDays', () => {
      const state = makeConstrainedState();
      const entries: ScheduleEntry[] = [
        { id: 'u-1', classId: 'CLS-7A', subjectId: 'SUB-MAT', teacherId: 'TCH-001', day: 'Senin', jpNo: 1 },
        { id: 'u-2', classId: 'CLS-7A', subjectId: 'SUB-IPA', teacherId: 'TCH-003', day: 'Jumat', jpNo: 2 },
      ];
      const report = validateSchedule(state, entries, { strictCoverage: false, includeSoftWarnings: false });
      expect(report.valid).toBe(false);
      expect(report.issues.some((i) => i.code === 'HC-TEACHER-UNAVAILABLE-SLOT')).toBe(true);
      expect(report.issues.some((i) => i.code === 'HC-TEACHER-UNAVAILABLE-DAY')).toBe(true);
    });

    it('menolak blok 3 JP atau 4 JP yang terpotong batas istirahat (breakAfterJP)', () => {
      const state = makeConstrainedState();
      // breakAfterJP = [3, 6]; placing PJOK (3 JP) at JP 2, 3, 4 crosses break after JP 3
      const splitBlock: ScheduleEntry[] = [2, 3, 4].map((jpNo) => ({
        id: `brk-${jpNo}`,
        classId: 'CLS-7A',
        subjectId: 'SUB-PJOK',
        teacherId: 'TCH-006',
        day: 'Senin',
        jpNo,
      }));
      const report = validateSchedule(state, splitBlock, { strictCoverage: false, includeSoftWarnings: false });
      expect(report.valid).toBe(false);
      expect(report.issues.some((i) => i.code === 'HC-BLOCK-SPLIT-BY-BREAK')).toBe(true);

      // Valid 4-JP block inside single segment when breakAfterJP = [4] and maxBlockJP = 4
      const fourJpState = createDemoState();
      fourJpState.settings.breakAfterJP = [4];
      fourJpState.settings.periodDefinitions = createDefaultPeriodDefinitions(8, [4], 40);
      fourJpState.slots = buildTimeSlots(fourJpState.settings);
      const pjok = fourJpState.subjects.find((s) => s.id === 'SUB-PJOK')!;
      pjok.preferredBlockJP = 4;
      pjok.maxBlockJP = 4;

      const validFourBlock: ScheduleEntry[] = [1, 2, 3, 4].map((jpNo) => ({
        id: `ok4-${jpNo}`,
        classId: 'CLS-7A',
        subjectId: 'SUB-PJOK',
        teacherId: 'TCH-006',
        day: 'Senin',
        jpNo,
      }));
      const okReport = validateSchedule(fourJpState, validFourBlock, {
        strictCoverage: false,
        includeSoftWarnings: false,
      });
      expect(okReport.valid).toBe(true);

      // Crossing break 4 at JP 3,4,5,6 must fail
      const brokenFourBlock: ScheduleEntry[] = [3, 4, 5, 6].map((jpNo) => ({
        id: `bad4-${jpNo}`,
        classId: 'CLS-7A',
        subjectId: 'SUB-PJOK',
        teacherId: 'TCH-006',
        day: 'Senin',
        jpNo,
      }));
      const badReport = validateSchedule(fourJpState, brokenFourBlock, {
        strictCoverage: false,
        includeSoftWarnings: false,
      });
      expect(badReport.valid).toBe(false);
      expect(badReport.issues.some((i) => i.code === 'HC-BLOCK-SPLIT-BY-BREAK')).toBe(true);
    });
  });

  describe('2. Deterministic MRV + Backtracking + Swap Repair Solver', () => {
    it('menyusun jadwal 40 JP/kelas secara deterministik tanpa bentrok guru, ruang khusus, ketersediaan, maupun potongan istirahat', () => {
      const stateA = makeConstrainedState();
      const stateB = makeConstrainedState();

      const resA = generateScheduleWithEngine(stateA, 202612, 65_000);
      const resB = generateScheduleWithEngine(stateB, 202612, 65_000);

      expect(resA.status, resA.message).toBe('SUCCESS');
      expect(resB.status, resB.message).toBe('SUCCESS');
      const entries = resA.candidate!.entries;
      expect(entries).toHaveLength(160);

      // Determinism
      expect(buildScheduleFingerprint(entries)).toBe(buildScheduleFingerprint(resB.candidate!.entries));

      // Full validation pass
      const report = validateSchedule(stateA, entries, { strictCoverage: true, includeSoftWarnings: true });
      expect(report.valid, JSON.stringify(report.issues.filter((i) => i.severity === 'error'))).toBe(true);

      // Verify special room exclusivity manually
      const roomKeys = new Set<string>();
      for (const e of entries) {
        const sub = stateA.subjects.find((s) => s.id === e.subjectId);
        if (sub?.specialRoom) {
          const k = `${sub.specialRoom}|${e.day}|${e.jpNo}`;
          expect(roomKeys.has(k), `Special room clash at ${k}`).toBe(false);
          roomKeys.add(k);
        }
      }

      // Verify TCH-001 unavailableSlots and TCH-003 availableDays/unavailableSlots strictly respected
      expect(entries.some((e) => e.teacherId === 'TCH-001' && e.day === 'Senin' && (e.jpNo === 1 || e.jpNo === 2))).toBe(false);
      expect(entries.some((e) => e.teacherId === 'TCH-003' && e.day === 'Jumat')).toBe(false);
      expect(entries.some((e) => e.teacherId === 'TCH-003' && e.day === 'Selasa' && e.jpNo === 4)).toBe(false);

      // Verify no subject straddles break boundaries
      const segments = segmentsFromBreaks(8, stateA.settings.breakAfterJP);
      for (const cls of stateA.classes) {
        for (const day of stateA.settings.activeDays) {
          const byJP = new Map(entries.filter((e) => e.classId === cls.id && e.day === day).map((e) => [e.jpNo, e.subjectId]));
          for (let s = 0; s < segments.length - 1; s++) {
            const bEnd = segments[s]![segments[s]!.length - 1]!;
            const aStart = segments[s + 1]![0]!;
            if (byJP.has(bEnd) && byJP.has(aStart)) {
              expect(byJP.get(bEnd)).not.toBe(byJP.get(aStart));
            }
          }
        }
      }

      // Soft constraint score breakdown includes teacher spread & split session metrics
      const breakdown = scoreScheduleDetailed(stateA, entries);
      expect(typeof breakdown.teacherSpreadPenalty).toBe('number');
      expect(typeof breakdown.splitSessionPenalty).toBe('number');
    });
  });

  describe('3. Real-Time O(1) Swap Target Validation (getValidSwapTargets)', () => {
    it('mengembalikan peta kompatibilitas tukar per sel lengkap dengan alasan bentrok guru, ruang khusus, dan hari libur guru', () => {
      const state = makeConstrainedState();
      const schedule: ScheduleEntry[] = [
        // Source slot: CLS-7A, Senin JP 3 (Matematika / TCH-001)
        { id: 's-1', classId: 'CLS-7A', subjectId: 'SUB-MAT', teacherId: 'TCH-001', day: 'Senin', jpNo: 3 },
        // Same-class slot 1: Senin JP 1 -> TCH-001 is unavailable at Senin JP 1!
        { id: 's-2', classId: 'CLS-7A', subjectId: 'SUB-IND', teacherId: 'TCH-002', day: 'Senin', jpNo: 1 },
        // Same-class slot 2: Selasa JP 1 -> TCH-001 teaches CLS-7B at Selasa JP 1 (teacher clash!)
        { id: 's-3', classId: 'CLS-7A', subjectId: 'SUB-IPS', teacherId: 'TCH-004', day: 'Selasa', jpNo: 1 },
        { id: 's-4', classId: 'CLS-7B', subjectId: 'SUB-MAT', teacherId: 'TCH-001', day: 'Selasa', jpNo: 1 },
        // Same-class slot 3: Rabu JP 1 (IPA / TCH-003 in Lab IPA) vs CLS-7B Prakarya (Lab IPA) at Senin JP 3
        { id: 's-5', classId: 'CLS-7A', subjectId: 'SUB-IPA', teacherId: 'TCH-003', day: 'Rabu', jpNo: 1 },
        { id: 's-6', classId: 'CLS-7B', subjectId: 'SUB-PRK', teacherId: 'TCH-009', day: 'Senin', jpNo: 3 },
        // Safe swap target: Kamis JP 2 (Bahasa Inggris / TCH-005)
        { id: 's-7', classId: 'CLS-7A', subjectId: 'SUB-ENG', teacherId: 'TCH-005', day: 'Kamis', jpNo: 2 },
      ];

      const index = buildScheduleLookupIndex(state, schedule);
      const targets = getValidSwapTargets(state, schedule, { classId: 'CLS-7A', day: 'Senin', jpNo: 3 }, index);

      // Self
      const selfEval = targets.get('CLS-7A|Senin|3');
      expect(selfEval?.mode).toBe('self');
      expect(selfEval?.valid).toBe(false);

      // Blocked by teacher unavailableSlots (TCH-001 at Senin JP 1)
      const unavailEval = targets.get('CLS-7A|Senin|1');
      expect(unavailEval?.valid).toBe(false);
      expect(unavailEval?.conflictCodes).toContain('HC-TEACHER-UNAVAILABLE-SLOT');
      expect(unavailEval?.reason.length).toBeGreaterThan(5);

      // Blocked by teacher collision (TCH-001 already at CLS-7B Selasa JP 1)
      const teacherClashEval = targets.get('CLS-7A|Selasa|1');
      expect(teacherClashEval?.valid).toBe(false);
      expect(teacherClashEval?.conflictCodes).toContain('HC-TEACHER-COLLISION');

      // Blocked by specialRoom reverse collision (moving SUB-IPA to Senin JP 3 clashes with CLS-7B Lab IPA!)
      const roomClashEval = targets.get('CLS-7A|Rabu|1');
      expect(roomClashEval?.valid).toBe(false);
      expect(roomClashEval?.conflictCodes).toContain('HC-ROOM-COLLISION');

      // Valid swap with CLS-7A Kamis JP 2
      const safeSwapEval = targets.get('CLS-7A|Kamis|2');
      expect(safeSwapEval?.valid).toBe(true);
      expect(safeSwapEval?.mode).toBe('swap');

      // Valid move to empty active slot (Kamis JP 5)
      const safeMoveEval = targets.get('CLS-7A|Kamis|5');
      expect(safeMoveEval?.valid).toBe(true);
      expect(safeMoveEval?.mode).toBe('move');
    });
  });

  describe('4. Ekspor Excel (.xlsx) Multi-Sheet & Formula Valid', () => {
    it('menghasilkan arsip OOXML .xlsx valid berisi Jadwal Per Kelas, Jadwal Per Guru, dan Rekap Beban JTM berformula SUM', () => {
      const state = createDemoState();
      const bytes = buildScheduleXlsxBytes(state);
      expect(bytes).toBeInstanceOf(Uint8Array);
      expect(bytes.byteLength).toBeGreaterThan(1500);

      const archive = unzipSync(bytes);
      expect(archive['[Content_Types].xml']).toBeDefined();
      expect(archive['xl/workbook.xml']).toBeDefined();
      expect(archive['xl/worksheets/sheet1.xml']).toBeDefined();
      expect(archive['xl/worksheets/sheet2.xml']).toBeDefined();
      expect(archive['xl/worksheets/sheet3.xml']).toBeDefined();

      const workbookXml = strFromU8(archive['xl/workbook.xml']!);
      expect(workbookXml).toContain('Jadwal Per Kelas');
      expect(workbookXml).toContain('Jadwal Per Guru');
      expect(workbookXml).toContain('Rekap Beban JTM');

      const classSheetXml = strFromU8(archive['xl/worksheets/sheet1.xml']!);
      expect(classSheetXml).toContain('VII-A');
      expect(classSheetXml).toContain('Senin');

      const teacherSheetXml = strFromU8(archive['xl/worksheets/sheet2.xml']!);
      expect(teacherSheetXml).toContain(state.teachers[0]!.code);

      const recapSheetXml = strFromU8(archive['xl/worksheets/sheet3.xml']!);
      expect(recapSheetXml).toContain('<f>SUM(');
    });

    it('merender ScheduleScreen dengan tab Matriks Per Guru dan menu Unduh Excel (.xlsx) tanpa regresi', () => {
      const state = createDemoState();
      const report = validateSchedule(state, state.activeSchedule ?? [], {
        strictCoverage: true,
        includeSoftWarnings: true,
      });
      const html = renderToStaticMarkup(
        React.createElement(ScheduleScreen, {
          state,
          selectedClass: state.classes[0]!.id,
          onSelectClass: () => {},
          onEditSlot: () => {},
          onDropSlot: () => {},
          onGenerate: () => {},
          isGenerating: false,
          onPublish: () => {},
          onExportCSV: () => {},
          onExportXLSX: () => {},
          onOpenPdfModal: () => {},
          onOpenValidationModal: () => {},
          onNavigate: () => {},
          report,
          lastMove: null,
          onUndoMove: () => {},
        }),
      );
      expect(html).toContain('Matriks Seluruh Kelas');
      expect(html).toContain('Editor Per-Kelas');
      expect(html).toContain('Matriks Per Guru');
      expect(html).toContain('s5-schedule-unified-toolbar');
      expect(html).toContain('s5-schedule-filter-wrap');
    });
  });

  describe('5. Integrasi UI Master Data & Studio Ekspor (Zero Data-Loss)', () => {
    it('EntityEditModal & InspectorSlideDrawer merender kontrol specialRoom, preferredBlockJP, dan unavailableSlots serta mempertahankan field saat simpan', () => {
      const state = makeConstrainedState();
      const ipaSub = state.subjects.find((s) => s.id === 'SUB-IPA')!;
      const teacher1 = state.teachers.find((t) => t.id === 'TCH-001')!;

      const subjectModalHtml = renderToStaticMarkup(
        React.createElement(EntityEditModal, {
          isOpen: true,
          target: { kind: 'subject', isNew: false, item: ipaSub },
          state,
          onClose: () => {},
          onSaveClass: () => {},
          onSaveTeacher: () => {},
          onSaveSubject: () => {},
          onSaveRequirement: () => {},
        }),
      );
      expect(subjectModalHtml).toContain('Ruang Khusus Eksklusif');
      expect(subjectModalHtml).toContain('Lab IPA');
      expect(subjectModalHtml).toContain('Preferensi Blok JP');

      const teacherModalHtml = renderToStaticMarkup(
        React.createElement(EntityEditModal, {
          isOpen: true,
          target: { kind: 'teacher', isNew: false, item: teacher1 },
          state,
          onClose: () => {},
          onSaveClass: () => {},
          onSaveTeacher: () => {},
          onSaveSubject: () => {},
          onSaveRequirement: () => {},
        }),
      );
      expect(teacherModalHtml).toContain('Ketersediaan Hari &amp; Jam Berhalangan');
      expect(teacherModalHtml).toContain('2 slot berhalangan tetap');

      const drawerTeacherHtml = renderToStaticMarkup(
        React.createElement(InspectorSlideDrawer, {
          isOpen: true,
          onClose: () => {},
          target: { type: 'teacher', data: teacher1 },
          state,
          onSaveTeacher: () => {},
          onSaveSubject: () => {},
          onNotify: () => {},
        }),
      );
      expect(drawerTeacherHtml).toContain('Jam Berhalangan Tetap (Opsional)');
      expect(drawerTeacherHtml).toContain('2 slot dikunci dari penjadwalan');

      const drawerSubjectHtml = renderToStaticMarkup(
        React.createElement(InspectorSlideDrawer, {
          isOpen: true,
          onClose: () => {},
          target: { type: 'subject', data: ipaSub },
          state,
          onSaveTeacher: () => {},
          onSaveSubject: () => {},
          onNotify: () => {},
        }),
      );
      expect(drawerSubjectHtml).toContain('Ruang Khusus Eksklusif');
      expect(drawerSubjectHtml).toContain('Preferensi Blok JP');

      const modalSource = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EntityEditModal.tsx'), 'utf8');
      expect(modalSource).toContain('availableDays: normalizedDays');
      expect(modalSource).toContain('unavailableSlots:');
      expect(modalSource).toContain('specialRoom:');
      expect(modalSource).toContain('preferredBlockJP:');
      expect(modalSource).toContain('maxBlockJP:');
    });

    it('MasterScreen dan SchedulePdfExportModal menampilkan metadata ruang/berhalangan & tombol Excel (.xlsx)', () => {
      const state = makeConstrainedState();

      const masterSubjectsHtml = renderToStaticMarkup(
        React.createElement(MasterScreen, {
          state,
          activeTab: 'subjects',
          onTabChange: () => {},
          search: '',
          onSearch: () => {},
          onAdd: () => {},
          addType: null,
          form: emptyMasterForm,
          setForm: () => {},
          onSave: () => {},
          onCancelAdd: () => {},
          onDelete: () => {},
          onEditClass: () => {},
          onEditTeacher: () => {},
          onEditSubject: () => {},
        }),
      );
      expect(masterSubjectsHtml).toContain('Lab IPA · Blok 2 JP');

      const masterTeachersHtml = renderToStaticMarkup(
        React.createElement(MasterScreen, {
          state,
          activeTab: 'teachers',
          onTabChange: () => {},
          search: '',
          onSearch: () => {},
          onAdd: () => {},
          addType: null,
          form: emptyMasterForm,
          setForm: () => {},
          onSave: () => {},
          onCancelAdd: () => {},
          onDelete: () => {},
          onEditClass: () => {},
          onEditTeacher: () => {},
          onEditSubject: () => {},
        }),
      );
      expect(masterTeachersHtml).toContain('2 slot berhalangan');

      const pdfModalHtml = renderToStaticMarkup(
        React.createElement(SchedulePdfExportModal, {
          state,
          selectedClassId: state.classes[0]!.id,
          isOpen: true,
          onClose: () => {},
          onNotify: () => {},
        }),
      );
      expect(pdfModalHtml).toContain('Unduh Excel (.xlsx)');
    });
  });
});
