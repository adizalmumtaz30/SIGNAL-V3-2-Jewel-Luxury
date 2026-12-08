import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  User,
  GraduationCap,
  BookOpen,
  ChevronDown,
  Save,
} from 'lucide-react';
import type { AppState, Teacher, SchoolClass, Subject, Day } from '../domain/types';
import { MadrasahTeacherAvatar, detectTeacherGender } from './MadrasahTeacherAvatar';
import { TeacherGenderToggle } from './TeacherGenderToggle';
import { MotionSlideDrawer } from './KpiMotion';

export type InspectorTarget =
  | { type: 'teacher'; data: Teacher }
  | { type: 'class'; data: SchoolClass }
  | { type: 'subject'; data: Subject };

interface InspectorSlideDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  target: InspectorTarget | null;
  state: AppState;
  onSaveTeacher?: (updated: Teacher) => void;
  onSaveClass?: (updated: SchoolClass) => void;
  onSaveSubject?: (updated: Subject) => void;
  onNotify: (message: string, kind?: 'success' | 'warning' | 'error' | 'info') => void;
}

export const InspectorSlideDrawer: React.FC<InspectorSlideDrawerProps> = ({
  isOpen,
  onClose,
  target,
  state,
  onSaveTeacher,
  onSaveClass: _onSaveClass,
  onSaveSubject,
  onNotify,
}) => {
  const defaultMaxWeeklyJP =
    state.settings.maxWeeklyJP && state.settings.maxWeeklyJP > 0
      ? state.settings.maxWeeklyJP
      : 24;
  const initialTeacher = target?.type === 'teacher' ? target.data : undefined;
  const initialSubject = target?.type === 'subject' ? target.data : undefined;

  // Teacher form state
  const [teacherName, setTeacherName] = useState(() => initialTeacher?.name ?? '');
  const [teacherCode, setTeacherCode] = useState(() => initialTeacher?.code ?? '');
  const [teacherNip, setTeacherNip] = useState(() => initialTeacher?.nip || '');
  const [teacherRole, setTeacherRole] = useState(() => initialTeacher?.roleTitle || 'Guru Mapel');
  const [teacherMaxJp, setTeacherMaxJp] = useState(() =>
    String(initialTeacher?.maxWeeklyJP && initialTeacher.maxWeeklyJP > 0 ? initialTeacher.maxWeeklyJP : defaultMaxWeeklyJP),
  );
  const [teacherGender, setTeacherGender] = useState<'male' | 'female'>(() =>
    initialTeacher ? detectTeacherGender(initialTeacher.name, initialTeacher.roleTitle, initialTeacher.gender) : 'male',
  );
  const [teacherDays, setTeacherDays] = useState<Day[]>(() =>
    initialTeacher?.availableDays && initialTeacher.availableDays.length > 0
      ? initialTeacher.availableDays
      : [...state.settings.activeDays],
  );
  const [teacherUnavailableSlots, setTeacherUnavailableSlots] = useState<Array<{ day: Day; jpNo: number }>>(() =>
    initialTeacher?.unavailableSlots ? [...initialTeacher.unavailableSlots] : [],
  );
  const [showUnavailableGrid, setShowUnavailableGrid] = useState(false);
  const [teacherSubjectIds, setTeacherSubjectIds] = useState<string[]>(() => initialTeacher?.subjectIds || []);
  const [teacherIsActive, setTeacherIsActive] = useState(() => initialTeacher?.isActive ?? true);

  // Subject form state
  const [subjectSpecialRoom, setSubjectSpecialRoom] = useState(() => initialSubject?.specialRoom ?? '');
  const [subjectPreferredBlockJP, setSubjectPreferredBlockJP] = useState(() =>
    initialSubject?.preferredBlockJP ? String(initialSubject.preferredBlockJP) : '',
  );
  const [subjectIsActive, setSubjectIsActive] = useState(() => initialSubject?.isActive ?? true);

  // Sync state when target changes
  useEffect(() => {
    if (!target) return;

    if (target.type === 'teacher') {
      const t = target.data;
      setTeacherName(t.name);
      setTeacherCode(t.code);
      setTeacherNip(t.nip || '');
      setTeacherRole(t.roleTitle || 'Guru Mapel');
      setTeacherMaxJp(String(t.maxWeeklyJP && t.maxWeeklyJP > 0 ? t.maxWeeklyJP : defaultMaxWeeklyJP));
      setTeacherGender(detectTeacherGender(t.name, t.roleTitle, t.gender));
      setTeacherDays(t.availableDays && t.availableDays.length > 0 ? t.availableDays : [...state.settings.activeDays]);
      setTeacherUnavailableSlots(t.unavailableSlots ? [...t.unavailableSlots] : []);
      setShowUnavailableGrid(false);
      setTeacherSubjectIds(t.subjectIds || []);
      setTeacherIsActive(t.isActive);
    } else if (target.type === 'subject') {
      const s = target.data;
      setSubjectSpecialRoom(s.specialRoom ?? '');
      setSubjectPreferredBlockJP(s.preferredBlockJP ? String(s.preferredBlockJP) : '');
      setSubjectIsActive(s.isActive);
    }
  }, [target, defaultMaxWeeklyJP, state.settings.activeDays]);

  const panelRef = useRef<HTMLDivElement>(null);

  const lastTargetRef = useRef<InspectorTarget | null>(null);
  if (isOpen && target) {
    lastTargetRef.current = target;
  }
  const activeTarget = target ?? lastTargetRef.current;

  if (!activeTarget) return null;

  const handleSaveTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTarget.type !== 'teacher' || !onSaveTeacher) return;

    const parsedMaxJp = Number(teacherMaxJp);
    if (!Number.isInteger(parsedMaxJp) || parsedMaxJp < 1 || parsedMaxJp > 80) {
      onNotify('Batas kuota JP harus berupa bilangan bulat antara 1 sampai 80 JP/minggu.', 'warning');
      return;
    }

    const activeDaySet = new Set(teacherDays);
    const cleanedUnavailable = teacherUnavailableSlots.filter(
      (slot) => activeDaySet.has(slot.day) && slot.jpNo >= 1 && slot.jpNo <= state.settings.teachingPeriodsPerDay,
    );

    const updated: Teacher = {
      ...activeTarget.data,
      name: teacherName.trim(),
      code: teacherCode.trim().toUpperCase(),
      nip: teacherNip.trim() || undefined,
      roleTitle: teacherRole.trim(),
      maxWeeklyJP: parsedMaxJp,
      gender: teacherGender,
      availableDays: teacherDays,
      unavailableSlots: cleanedUnavailable.length > 0 ? cleanedUnavailable : undefined,
      subjectIds: teacherSubjectIds,
      isActive: teacherIsActive,
    };

    onSaveTeacher(updated);
    onNotify(`Data ustadz/ustadzah ${updated.name} berhasil diperbarui!`, 'success');
    onClose();
  };

  const handleSaveSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTarget.type !== 'subject' || !onSaveSubject) return;
    const trimmedRoom = subjectSpecialRoom.trim();
    const parsedBlock = subjectPreferredBlockJP ? Number(subjectPreferredBlockJP) : undefined;
    const validBlock =
      parsedBlock && Number.isInteger(parsedBlock) && parsedBlock >= 2 && parsedBlock <= 4
        ? parsedBlock
        : undefined;
    const updated: Subject = {
      ...activeTarget.data,
      isActive: subjectIsActive,
      specialRoom: trimmedRoom || undefined,
      preferredBlockJP: validBlock,
      maxBlockJP:
        validBlock === 4
          ? 4
          : activeTarget.data.maxBlockJP && validBlock
            ? Math.max(activeTarget.data.maxBlockJP, validBlock)
            : activeTarget.data.maxBlockJP,
    };
    onSaveSubject(updated);
    onNotify(`Pengaturan mapel ${updated.name} diperbarui!`, 'success');
    onClose();
  };

  const toggleDay = (day: Day) => {
    if (teacherDays.includes(day)) {
      if (teacherDays.length === 1) {
        onNotify('Guru harus tersedia minimal 1 hari KBM.', 'warning');
        return;
      }
      setTeacherDays(teacherDays.filter((d) => d !== day));
    } else {
      setTeacherDays([...teacherDays, day]);
    }
  };

  const toggleSubject = (subId: string) => {
    if (teacherSubjectIds.includes(subId)) {
      setTeacherSubjectIds(teacherSubjectIds.filter((id) => id !== subId));
    } else {
      setTeacherSubjectIds([...teacherSubjectIds, subId]);
    }
  };

  // Compute teaching load stats for teacher
  const teacherLoadStats = () => {
    if (activeTarget.type !== 'teacher') return null;
    const reqs = state.requirements.filter((r) => r.teacherId === activeTarget.data.id);
    const assignedJP = reqs.reduce((sum, r) => sum + r.requiredJP, 0);
    const parsedPreview = Number(teacherMaxJp);
    const maxJP = parsedPreview > 0 ? parsedPreview : defaultMaxWeeklyJP;
    const pct = Math.round((assignedJP / maxJP) * 100);
    const classCount = new Set(reqs.map((r) => r.classId)).size;
    return { assignedJP, maxJP, pct, classCount };
  };

  const stats = teacherLoadStats();

  return (
    <MotionSlideDrawer
      isOpen={isOpen}
      onClose={onClose}
      scrimClassName="s5-drawer-overlay"
      panelClassName="s5-drawer-panel"
      panelRef={panelRef}
      ariaLabelledBy="s5-inspector-drawer-title"
      onBackdropClick={onClose}
    >
        {/* Drawer Header */}
        <div className="s5-drawer-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              aria-hidden="true"
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: '#E8F2EE',
                border: '1px solid #124037',
                display: 'grid',
                placeItems: 'center',
                color: '#124037',
              }}
            >
              {activeTarget.type === 'teacher' && <User size={16} aria-hidden="true" />}
              {activeTarget.type === 'class' && <GraduationCap size={16} aria-hidden="true" />}
              {activeTarget.type === 'subject' && <BookOpen size={16} aria-hidden="true" />}
            </div>
            <div>
              <strong id="s5-inspector-drawer-title" style={{ fontSize: '14px', color: '#0B2923', display: 'block' }}>
                {activeTarget.type === 'teacher' && 'Inspektur Pendidik'}
                {activeTarget.type === 'class' && 'Inspektur Rombel'}
                {activeTarget.type === 'subject' && 'Inspektur Mapel'}
              </strong>
              <small style={{ fontSize: '12px', color: '#526861' }}>
                Panel Cepat · Tanpa Alih Konteks
              </small>
            </div>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            style={{ color: '#526861' }}
            aria-label="Tutup Panel"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="s5-drawer-body">
          {activeTarget.type === 'teacher' && (
            <form id="inspector-teacher-form" onSubmit={handleSaveTeacher}>
              {/* Profile Card Header with Live Avatar */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '16px',
                  padding: '14px',
                  borderRadius: '12px',
                  background: 'var(--s5-canvas-base)',
                  border: '0.75px solid #CCD8D2',
                  marginBottom: '20px',
                }}
              >
                <div style={{ flexShrink: 0 }}>
                  <MadrasahTeacherAvatar
                    teacher={{
                      ...activeTarget.data,
                      name: teacherName || activeTarget.data.name,
                      gender: teacherGender,
                      isActive: teacherIsActive,
                    }}
                    size={64}
                    showStatusDot={true}
                  />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ marginBottom: '8px' }}>
                    <TeacherGenderToggle
                      value={teacherGender}
                      onChange={setTeacherGender}
                      compact
                    />
                  </div>
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '12px',
                      cursor: 'pointer',
                      color: teacherIsActive ? '#1B5E43' : '#8F2D24',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={teacherIsActive}
                      onChange={(e) => setTeacherIsActive(e.target.checked)}
                    />
                    <strong>{teacherIsActive ? 'Pendidik Aktif (EMIS)' : 'Nonaktif'}</strong>
                  </label>
                </div>
              </div>

              {/* Teaching Load Mini-Bar */}
              {stats && (
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: '9px',
                    background: '#FFFFFF',
                    border: '0.75px solid #CCD8D2',
                    marginBottom: '18px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                      marginBottom: '6px',
                    }}
                  >
                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#3B504A' }}>
                      Rencana Kebutuhan JP (Planning)
                    </span>
                    <strong
                      className="s5-tnum"
                      style={{
                        fontSize: '13px',
                        color: stats.assignedJP > stats.maxJP ? '#8F2D24' : '#124037',
                      }}
                    >
                      {stats.assignedJP} / {stats.maxJP} JP ({stats.pct}%)
                    </strong>
                  </div>
                  <div
                    style={{
                      height: '6px',
                      borderRadius: '3px',
                      background: '#E1E8E4',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: '100%',
                        transformOrigin: 'left',
                        transform: `scaleX(${Math.max(0, Math.min(1, stats.pct / 100))})`,
                        background:
                          stats.assignedJP > stats.maxJP
                            ? '#8F2D24'
                            : stats.pct >= 80
                            ? '#1B5E43'
                            : '#4D7368',
                        transition: 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
                      }}
                    />
                  </div>
                  <small className="s5-tnum" style={{ fontSize: '12px', color: '#526861', marginTop: '4px', display: 'block' }}>
                    Berdasarkan rencana Kebutuhan JP di {stats.classCount} rombel (bukan jadwal terbit)
                  </small>
                </div>
              )}

              {/* Field: Nama Lengkap & Gelar */}
              <div style={{ marginBottom: '14px' }}>
                <label
                  htmlFor="inspector-teacher-name"
                  style={{
                    display: 'block',
                    fontSize: '12px',
                    fontWeight: 700,
                    color: '#0B2923',
                    marginBottom: '5px',
                  }}
                >
                  Nama Lengkap &amp; Gelar Akademik
                </label>
                <input
                  id="inspector-teacher-name"
                  type="text"
                  required
                  value={teacherName}
                  onChange={(e) => setTeacherName(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '7px',
                    border: '1px solid #CCD8D2',
                    fontSize: '12.5px',
                  }}
                />
              </div>

              {/* Row: Kode & NIP */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '10px', marginBottom: '14px' }}>
                <div>
                  <label
                    htmlFor="inspector-teacher-code"
                    style={{
                      display: 'block',
                      fontSize: '12px',
                      fontWeight: 700,
                      color: '#0B2923',
                      marginBottom: '5px',
                    }}
                  >
                    Kode Guru
                  </label>
                  <input
                    id="inspector-teacher-code"
                    type="text"
                    required
                    maxLength={6}
                    value={teacherCode}
                    onChange={(e) => setTeacherCode(e.target.value)}
                    className="s5-tnum"
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '7px',
                      border: '1px solid #CCD8D2',
                      fontSize: '12px',
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 700,
                    }}
                  />
                </div>
                <div>
                  <label
                    htmlFor="inspector-teacher-nip"
                    style={{
                      display: 'block',
                      fontSize: '12px',
                      fontWeight: 700,
                      color: '#0B2923',
                      marginBottom: '5px',
                    }}
                  >
                    NIP / NUPTK / PegID
                  </label>
                  <input
                    id="inspector-teacher-nip"
                    type="text"
                    value={teacherNip}
                    onChange={(e) => setTeacherNip(e.target.value)}
                    placeholder="18 digit NIP resmi"
                    className="s5-tnum"
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '7px',
                      border: '1px solid #CCD8D2',
                      fontSize: '12px',
                      fontFamily: 'var(--font-mono)',
                    }}
                  />
                </div>
              </div>

              {/* Row: Jabatan & Batas JP */}
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '10px', marginBottom: '18px' }}>
                <div>
                  <label
                    htmlFor="inspector-teacher-role"
                    style={{
                      display: 'block',
                      fontSize: '12px',
                      fontWeight: 700,
                      color: '#0B2923',
                      marginBottom: '5px',
                    }}
                  >
                    Tugas Tambahan / Jabatan
                  </label>
                  <input
                    id="inspector-teacher-role"
                    type="text"
                    value={teacherRole}
                    onChange={(e) => setTeacherRole(e.target.value)}
                    placeholder="Kepala Madrasah, Waka, dsb."
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '7px',
                      border: '1px solid #CCD8D2',
                      fontSize: '12px',
                    }}
                  />
                </div>
                <div>
                  <label
                    htmlFor="inspector-teacher-maxjp"
                    style={{
                      display: 'block',
                      fontSize: '12px',
                      fontWeight: 700,
                      color: '#0B2923',
                      marginBottom: '5px',
                    }}
                  >
                    Batas Kuota JP (Manual)
                  </label>
                  <input
                    id="inspector-teacher-maxjp"
                    type="number"
                    min={1}
                    max={80}
                    value={teacherMaxJp}
                    onChange={(e) => setTeacherMaxJp(e.target.value)}
                    className="s5-tnum"
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '7px',
                      border: '1px solid #CCD8D2',
                      fontSize: '12px',
                      fontWeight: 700,
                    }}
                  />
                </div>
              </div>

              {/* Ketersediaan Hari Mengajar */}
              <div style={{ marginBottom: '18px' }}>
                <span
                  id="inspector-teacher-days-label"
                  style={{
                    display: 'block',
                    fontSize: '12px',
                    fontWeight: 700,
                    color: '#0B2923',
                    marginBottom: '6px',
                  }}
                >
                  Hari Siap Mengajar (Senin - Sabtu)
                </span>
                <div role="group" aria-labelledby="inspector-teacher-days-label" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {state.settings.activeDays.map((day) => {
                    const isAvailable = teacherDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        aria-pressed={isAvailable}
                        onClick={() => toggleDay(day)}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '6px',
                          border: isAvailable ? '1.5px solid #124037' : '1px solid #CCD8D2',
                          background: isAvailable ? '#E8F2EE' : '#FFFFFF',
                          color: isAvailable ? '#0B2923' : '#526861',
                          fontWeight: isAvailable ? 700 : 500,
                          fontSize: '12px',
                          cursor: 'pointer',
                        }}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Jam Berhalangan Tetap (Opsional) */}
              <div style={{ marginBottom: '18px' }}>
                <section className={`s5-collapsible-section ${showUnavailableGrid ? 'is-open' : ''}`}>
                  <button
                    type="button"
                    className="s5-collapsible-trigger"
                    aria-expanded={showUnavailableGrid}
                    onClick={() => setShowUnavailableGrid((v) => !v)}
                    style={{ padding: '10px 12px' }}
                  >
                    <span className="s5-collapsible-trigger-left">
                      <span>
                        <span className="s5-collapsible-trigger-title" style={{ fontSize: '12.5px' }}>
                          Jam Berhalangan Tetap (Opsional)
                        </span>
                        <span className="s5-collapsible-trigger-summary s5-tnum" style={{ fontSize: '11.5px' }}>
                          {teacherUnavailableSlots.length} slot dikunci dari penjadwalan
                        </span>
                      </span>
                    </span>
                    <ChevronDown size={15} className="s5-collapsible-chevron" aria-hidden="true" />
                  </button>
                  {showUnavailableGrid && (
                    <div className="s5-collapsible-body" style={{ padding: '10px 12px', overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
                        <thead>
                          <tr>
                            <th style={{ textAlign: 'left', padding: '4px', color: '#526861' }}>JP</th>
                            {state.settings.activeDays.map((day) => (
                              <th key={day} style={{ textAlign: 'center', padding: '4px', color: '#16483f' }}>
                                {day.slice(0, 3)}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {Array.from({ length: state.settings.teachingPeriodsPerDay }, (_, idx) => idx + 1).map((jpNo) => (
                            <tr key={jpNo} style={{ borderTop: '1px solid #eef3f0' }}>
                              <td className="s5-tnum" style={{ padding: '3px 4px', fontWeight: 700 }}>
                                {jpNo}
                              </td>
                              {state.settings.activeDays.map((day) => {
                                const dayDisabled = !teacherDays.includes(day);
                                const isBlockedSlot = teacherUnavailableSlots.some(
                                  (s) => s.day === day && s.jpNo === jpNo,
                                );
                                return (
                                  <td key={day} style={{ padding: '2px', textAlign: 'center' }}>
                                    <button
                                      type="button"
                                      disabled={dayDisabled}
                                      aria-pressed={isBlockedSlot}
                                      onClick={() => {
                                        if (isBlockedSlot) {
                                          setTeacherUnavailableSlots(
                                            teacherUnavailableSlots.filter((s) => !(s.day === day && s.jpNo === jpNo)),
                                          );
                                        } else {
                                          setTeacherUnavailableSlots([...teacherUnavailableSlots, { day, jpNo }]);
                                        }
                                      }}
                                      style={{
                                        width: '100%',
                                        minHeight: '26px',
                                        borderRadius: '5px',
                                        border: dayDisabled
                                          ? '1px dashed #d8e2dc'
                                          : isBlockedSlot
                                            ? '1px solid #e09f96'
                                            : '1px solid #d5e2db',
                                        background: dayDisabled
                                          ? '#f5f7f6'
                                          : isBlockedSlot
                                            ? '#fdf0ee'
                                            : '#f7fbf9',
                                        color: dayDisabled
                                          ? '#94a8a1'
                                          : isBlockedSlot
                                            ? '#9e2a21'
                                            : '#27594e',
                                        fontWeight: 700,
                                        fontSize: '10.5px',
                                        cursor: dayDisabled ? 'not-allowed' : 'pointer',
                                      }}
                                    >
                                      {dayDisabled ? '—' : isBlockedSlot ? 'Tutup' : 'Siap'}
                                    </button>
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>

              {/* Kualifikasi Mata Pelajaran */}
              <div style={{ marginBottom: '18px' }}>
                <span
                  id="inspector-qual-label"
                  style={{
                    display: 'block',
                    fontSize: '12px',
                    fontWeight: 700,
                    color: '#0B2923',
                    marginBottom: '6px',
                  }}
                >
                  Kualifikasi Mapel yang Diampu
                </span>
                <div
                  role="group"
                  aria-labelledby="inspector-qual-label"
                  className="s5-qual-checklist"
                >
                  {state.subjects.map((sub) => {
                    const checked = teacherSubjectIds.includes(sub.id);
                    return (
                      <label
                        key={sub.id}
                        className={`s5-qual-item ${checked ? 'is-selected' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSubject(sub.id)}
                        />
                        <span
                          aria-hidden="true"
                          style={{
                            width: '8px',
                            height: '8px',
                            borderRadius: '50%',
                            background: sub.color,
                            flexShrink: 0,
                          }}
                        />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {sub.name}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </form>
          )}

          {activeTarget.type === 'class' && (
            <div>
              <div
                style={{
                  padding: '16px',
                  borderRadius: '10px',
                  background: 'var(--s5-canvas-base)',
                  border: '0.75px solid #CCD8D2',
                  marginBottom: '16px',
                }}
              >
                <strong style={{ fontSize: '15px', color: '#0B2923', display: 'block' }}>
                  Kelas {activeTarget.data.name} (Tingkat {activeTarget.data.level})
                </strong>
                <span className="s5-tnum" style={{ fontSize: '12px', color: '#526861' }}>
                  Rombel ID: {activeTarget.data.id}
                </span>
              </div>
              <p style={{ fontSize: '12px', color: '#3B504A', lineHeight: 1.5 }}>
                Gunakan tab Jadwal Pelajaran untuk melihat alokasi slot KBM per hari pada rombel ini.
              </p>
            </div>
          )}

          {activeTarget.type === 'subject' && (
            <form id="inspector-subject-form" onSubmit={handleSaveSubject}>
              <div
                style={{
                  padding: '16px',
                  borderRadius: '10px',
                  background: 'var(--s5-canvas-base)',
                  border: '0.75px solid #CCD8D2',
                  marginBottom: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: '16px',
                    height: '16px',
                    borderRadius: '50%',
                    background: activeTarget.data.color,
                  }}
                />
                <div>
                  <strong style={{ fontSize: '15px', color: '#0B2923', display: 'block' }}>
                    {activeTarget.data.name} ({activeTarget.data.code})
                  </strong>
                  <span style={{ fontSize: '12px', color: '#526861' }}>
                    {subjectIsActive ? 'Mata Pelajaran KBM Aktif' : 'Nonaktif'}
                  </span>
                </div>
              </div>

              {onSaveSubject && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div className="field-group">
                    <label htmlFor="inspector-subject-room">Ruang Khusus Eksklusif (Opsional)</label>
                    <input
                      id="inspector-subject-room"
                      type="text"
                      placeholder="Contoh: Lab IPA, Lab Komputer, Lapangan"
                      value={subjectSpecialRoom}
                      onChange={(e) => setSubjectSpecialRoom(e.target.value)}
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="inspector-subject-block">Preferensi Blok JP</label>
                    <select
                      id="inspector-subject-block"
                      value={subjectPreferredBlockJP}
                      onChange={(e) => setSubjectPreferredBlockJP(e.target.value)}
                    >
                      <option value="">Standar (2–3 JP berturut)</option>
                      <option value="2">Blok 2 JP</option>
                      <option value="3">Blok 3 JP</option>
                      <option value="4">Blok 4 JP (Praktik / Khusus)</option>
                    </select>
                  </div>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', cursor: 'pointer', color: '#0B2923' }}>
                    <input
                      type="checkbox"
                      checked={subjectIsActive}
                      onChange={(e) => setSubjectIsActive(e.target.checked)}
                    />
                    <span>Mapel aktif di kurikulum</span>
                  </label>
                </div>
              )}
            </form>
          )}
        </div>

        {/* Drawer Footer */}
        <div className="s5-drawer-footer">
          <button
            type="button"
            className="button button-secondary"
            onClick={onClose}
          >
            Batal
          </button>
          {activeTarget.type === 'teacher' && (
            <button
              type="submit"
              form="inspector-teacher-form"
              className="button button-primary"
            >
              <Save size={14} aria-hidden="true" />
              <span>Simpan Perubahan</span>
            </button>
          )}
          {activeTarget.type === 'subject' && onSaveSubject && (
            <button
              type="submit"
              form="inspector-subject-form"
              className="button button-primary"
            >
              <Save size={14} aria-hidden="true" />
              <span>Simpan Perubahan</span>
            </button>
          )}
        </div>
    </MotionSlideDrawer>
  );
};
