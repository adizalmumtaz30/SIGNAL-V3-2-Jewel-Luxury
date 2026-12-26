import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  isRevisionConflict,
  NeonConflictError,
  saveWorkspaceToNeon,
} from '../server/neonDb';
import { createDemoState } from '../src/domain/seed';
import {
  buildScheduleLookupIndex,
  evaluateSinglePlacementO1,
} from '../src/domain/swapValidator';
import type { CardCustomization, InstitutionProfile } from '../src/domain/cards/types';
import { migrateAppStateSchema } from '../src/storage/db';
import { resolveWebsiteDisplay } from '../src/utils/cardBarcode';
import { exportScheduleTeacherPDF } from '../src/utils/pdfExport';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

describe('P0 Keamanan Data, Validasi & Integritas Cetak', () => {
  it('1. NumericJpInput tidak melakukan commit di tengah ketikan onChange (hanya onBlur / Enter)', () => {
    const reqSrc = readProjectFile('src/screens/RequirementsScreen.tsx');
    const fnStart = reqSrc.indexOf('export function NumericJpInput');
    expect(fnStart).toBeGreaterThan(-1);
    const fnEnd = reqSrc.indexOf('export function RequirementsScreen', fnStart);
    const block = reqSrc.slice(fnStart, fnEnd);

    expect(block).toContain('onChange={(e) =>');
    expect(block).toContain('setDraft(cleaned)');
    expect(block).not.toMatch(/onChange=\{\(e\)\s*=>\s*\{[\s\S]*?onCommit\(/);
    expect(block).toContain('onBlur={() => commitDraft(draft)}');
    expect(block).toContain("if (e.key === 'Enter')");
  });

  it('2. saveSlotEditor & evaluateSinglePlacementO1 menolak bentrok guru, hari libur guru, dan non-KBM / istirahat', () => {
    const state = createDemoState();
    const activeClasses = state.classes.filter((c) => c.isActive);
    const classA = activeClasses[0]!;
    const classB = activeClasses[1]!;
    const subject = state.subjects.find((s) => s.isActive)!;
    const teacher = state.teachers.find(
      (t) => t.isActive && (!t.availableDays?.length || t.availableDays.includes('Senin')),
    )!;
    const activeKbmSenin = state.slots.find(
      (s) => s.day === 'Senin' && s.kind === 'TEACHING' && s.active && s.jpNo !== undefined,
    )!;

    const existingSched = [
      {
        id: 'E1',
        classId: classA.id,
        subjectId: subject.id,
        teacherId: teacher.id,
        day: 'Senin' as const,
        jpNo: activeKbmSenin.jpNo!,
      },
    ];

    const index = buildScheduleLookupIndex(state, existingSched);

    // Bentrok guru di jam KBM yang sama pada kelas lain
    const clashEval = evaluateSinglePlacementO1(
      index,
      { classId: classB.id, subjectId: subject.id, teacherId: teacher.id },
      'Senin',
      activeKbmSenin.jpNo!,
    );
    expect(clashEval.valid).toBe(false);
    expect(clashEval.conflictCodes).toContain('HC-TEACHER-COLLISION');

    // Hari tidak tersedia guru
    const teacherWithDayOff = state.teachers.find((t) => t.isActive);
    expect(teacherWithDayOff).toBeDefined();
    if (teacherWithDayOff) {
      const offState = {
        ...state,
        teachers: state.teachers.map((t) =>
          t.id === teacherWithDayOff.id ? { ...t, availableDays: ['Senin' as const] } : t,
        ),
      };
      const offIdx = buildScheduleLookupIndex(offState, []);
      const activeKbmSelasa = offState.slots.find(
        (s) => s.day === 'Selasa' && s.kind === 'TEACHING' && s.active && s.jpNo !== undefined,
      )!;
      const offEval = evaluateSinglePlacementO1(
        offIdx,
        { classId: classB.id, subjectId: subject.id, teacherId: teacherWithDayOff.id },
        'Selasa',
        activeKbmSelasa.jpNo!,
      );
      expect(offEval.valid).toBe(false);
      expect(offEval.conflictCodes).toContain('HC-TEACHER-UNAVAILABLE-DAY');
    }

    // Slot Non-KBM / tidak aktif
    const invalidJpEval = evaluateSinglePlacementO1(
      index,
      { classId: classB.id, subjectId: subject.id, teacherId: teacher.id },
      'Senin',
      99,
    );
    expect(invalidJpEval.valid).toBe(false);
    expect(invalidJpEval.conflictCodes).toContain('HC-INVALID-SLOT');

    // Pastikan App.tsx saveSlotEditor memanggil evaluateSinglePlacementO1 & menolak draft bentrok
    const appSrc = readProjectFile('src/App.tsx');
    const saveStart = appSrc.indexOf('const saveSlotEditor =');
    const saveEnd = appSrc.indexOf('const handleClearSlot =', saveStart);
    const saveBlock = appSrc.slice(saveStart, saveEnd);
    expect(saveBlock).toContain('buildScheduleLookupIndex');
    expect(saveBlock).toContain('evaluateSinglePlacementO1');
    expect(saveBlock).toContain('if (!placementEval.valid)');
    expect(saveBlock).toContain('setLastMoveHistory');
  });

  it('3. Menghapus re-injeksi nama/NIP palsu & fallback brand daruttafsir saat field dikosongkan', () => {
    const base = createDemoState();
    const cleared = {
      ...base,
      settings: {
        ...base.settings,
        headmasterName: '',
        headmasterNip: '',
        curriculumLeaderName: '',
        curriculumLeaderNip: '',
      },
    };

    const { state: migrated } = migrateAppStateSchema(cleared);
    expect(migrated.settings.headmasterName).toBe('');
    expect(migrated.settings.headmasterNip).toBe('');
    expect(migrated.settings.curriculumLeaderName).toBe('');
    expect(migrated.settings.curriculumLeaderNip).toBe('');

    // exportScheduleTeacherPDF tetap valid tanpa error dan tidak menyuntikkan fallback nama palsu
    const doc = exportScheduleTeacherPDF(cleared, cleared.teachers[0]!.id);
    expect(doc).toBeDefined();
    const pdfBytes = new Uint8Array(doc!.output('arraybuffer'));
    expect(String.fromCharCode(...pdfBytes.slice(0, 5))).toBe('%PDF-');

    const pdfSrc = readProjectFile('src/utils/pdfExport.ts');
    expect(pdfSrc).not.toContain("'Ahmad Fauzi, S.Pd.'");
    expect(pdfSrc).not.toContain("'Drs. H. M. Zainuddin, M.Pd.I'");
    expect(pdfSrc).toContain("rawLeftName || '_________________________");

    // resolveWebsiteDisplay tidak memaksa mts-daruttafsir bila custom websiteUrl kosong
    const profile: InstitutionProfile = {
      id: 'default',
      institutionName: 'Madrasah Aliyah Darul Hikmah',
      subHeader: 'Kementerian Agama',
      accentColor: '#064E3B',
      leaderName: '',
      leaderNip: '',
      logoUrl: '',
      signatureUrl: '',
      stampUrl: '',
      updatedAt: '',
    };
    const emptyCustom: CardCustomization = {
      cardKind: 'student',
      roleCategory: 'pelajar',
      templateId: 'uploaded-portrait-navy-green',
      orientation: 'portrait',
      sizePreset: 'cr80',
      paletteId: 'emerald-sakala',
      cardTitle: 'KARTU PELAJAR',
      eventSubtitle: 'Tahun Pelajaran 2026/2027',
      validUntil: '2027',
      issuePlaceDate: 'Kota, 2026',
      showSignature: true,
      showQrCode: true,
      showBackSide: true,
      backHeading: 'Tata Tertib',
      backRules: ['Jaga kartu dengan baik.'],
      returnNote: 'Kembalikan ke madrasah.',
      websiteUrl: '',
    };
    expect(resolveWebsiteDisplay(emptyCustom, profile)).toBe('www.madrasah-aliyah-darul-hi.sch.id');
    expect(
      resolveWebsiteDisplay({ ...emptyCustom, websiteUrl: 'www.contoh-madrasah.sch.id' }, profile),
    ).toBe('www.contoh-madrasah.sch.id');

    // Audit sumber komponen Settings & Export tidak menyimpan fallback nama/NIP palsu
    const settingsSrc = readProjectFile('src/components/SettingsScreen.tsx');
    const schedPdfModalSrc = readProjectFile('src/components/SchedulePdfExportModal.tsx');
    const attPdfModalSrc = readProjectFile('src/components/AttendancePdfExportModal.tsx');
    const canvasSrc = readProjectFile('src/components/cards/CardStudioCanvas.tsx');
    expect(settingsSrc).not.toContain("'19750812");
    expect(settingsSrc).not.toContain("'19820315");
    expect(settingsSrc).not.toContain("'H. Ahmad Fauzi");
    expect(settingsSrc).not.toContain("'Siti Aminah");
    expect(schedPdfModalSrc).not.toContain("'19750812");
    expect(attPdfModalSrc).not.toContain("'19820315");
    expect(canvasSrc).not.toContain('MTSDTAH');
    expect(canvasSrc).not.toContain('Depok - Jawa Barat');
  });

  it('4. Modal Escape handling bersih, tidak bentrok dengan maximize preview, dan memiliki fokus trap Tab', () => {
    const kpiMotionSrc = readProjectFile('src/components/KpiMotion.tsx');
    const primitivesSrc = readProjectFile('src/components/ScreenPrimitives.tsx');
    const studioShellSrc = readProjectFile('src/components/PdfExportStudioShell.tsx');
    const paletteSrc = readProjectFile('src/components/CommandPaletteModal.tsx');

    expect(kpiMotionSrc).toContain('e.defaultPrevented');
    expect(kpiMotionSrc).toContain('[role="dialog"][aria-modal="true"]');
    expect(kpiMotionSrc).toContain("e.key === 'Tab'");
    expect(kpiMotionSrc).toContain('e.shiftKey');

    expect(primitivesSrc).toContain('<MotionModalDialog');
    expect(primitivesSrc).toContain('onClose={onClose}');

    expect(studioShellSrc).toContain('onClose={onClose}');
    expect(studioShellSrc).not.toContain("window.addEventListener('keydown'");

    expect(paletteSrc).toContain("if (e.key === 'Escape')");
    expect(paletteSrc).toContain('e.stopPropagation()');
  });

  it('5. beforeunload guard, attendanceDirty, dan Neon optimistic concurrency 409 berfungsi konsisten', async () => {
    expect(isRevisionConflict(null, null)).toBe(false);
    expect(isRevisionConflict('2026-12-01T10:00:00.123Z', null)).toBe(false);
    expect(
      isRevisionConflict('2026-12-01T10:00:00.123Z', '2026-12-01T10:00:00.123Z'),
    ).toBe(false);
    expect(
      isRevisionConflict('2026-12-01T10:00:05.000Z', '2026-12-01T10:00:00.000Z'),
    ).toBe(true);

    const conflictErr = new NeonConflictError('Konflik uji', '2026-12-01T10:00:05.000Z');
    expect(conflictErr.name).toBe('NeonConflictError');
    expect(conflictErr.serverUpdatedAt).toBe('2026-12-01T10:00:05.000Z');

    const prevDbUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/sakala_test';
    try {
      await expect(
        saveWorkspaceToNeon(createDemoState(), undefined, {
          expectedUpdatedAt: 'bukan-tanggal-iso',
        }),
      ).rejects.toThrow('Format expectedUpdatedAt tidak valid.');
    } finally {
      if (prevDbUrl === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = prevDbUrl;
      }
    }

    const serverSrc = readProjectFile('server.ts');
    const appSrc = readProjectFile('src/App.tsx');
    const conflictModalSrc = readProjectFile('src/components/NeonConflictModal.tsx');
    const attendanceSrc = readProjectFile('src/components/AttendanceScreen.tsx');

    expect(serverSrc).toContain('NeonConflictError');
    expect(serverSrc).toContain('res.status(409).json');
    expect(serverSrc).toContain('expectedUpdatedAt');
    expect(serverSrc).toContain('forceOverwrite');

    expect(appSrc).toContain('beforeunload');
    expect(appSrc).toContain('attendanceDirty');
    expect(appSrc).toContain('lastKnownNeonUpdatedAtRef');
    expect(appSrc).toContain('<NeonConflictModal');

    expect(conflictModalSrc).toContain('Konflik Revisi Database Neon');
    expect(conflictModalSrc).toContain('Muat Data Terbaru dari Neon');
    expect(conflictModalSrc).toContain('Timpa dengan Data Tab Ini');

    expect(attendanceSrc).toContain('onDirtyChange');
    expect(attendanceSrc).toContain('dailyDirty');
  });
});
