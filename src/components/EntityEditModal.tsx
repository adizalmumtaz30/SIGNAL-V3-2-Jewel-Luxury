import { useState, useEffect, useRef, type FormEvent } from 'react';
import {
  X,
  Save,
  GraduationCap,
  Users,
  BookOpen,
  CalendarCheck,
  AlertTriangle,
  CheckCircle2,
  Info,
} from 'lucide-react';
import type {
  AppState,
  SchoolClass,
  Teacher,
  Subject,
  Requirement,
} from '../domain/types';
import { teachingPeriodsForDay } from '../domain/time';
import { COMMON_TEACHER_POSITIONS } from '../utils/madrasahLogo';
import { MadrasahTeacherAvatar, detectTeacherGender } from './MadrasahTeacherAvatar';
import { TeacherGenderToggle } from './TeacherGenderToggle';
import { MotionModalDialog } from './KpiMotion';

export type EntityKind = 'class' | 'teacher' | 'subject' | 'requirement';

export interface EntityEditTarget {
  kind: EntityKind;
  isNew: boolean;
  item?: SchoolClass | Teacher | Subject | Requirement;
}

interface EntityEditModalProps {
  isOpen: boolean;
  target: EntityEditTarget | null;
  state: AppState;
  onClose: () => void;
  onSaveClass: (cls: SchoolClass, isNew: boolean) => void;
  onSaveTeacher: (tch: Teacher, isNew: boolean) => void;
  onSaveSubject: (sub: Subject, isNew: boolean) => void;
  onSaveRequirement: (req: Requirement, isNew: boolean) => void;
}

export function EntityEditModal({
  isOpen,
  target,
  state,
  onClose,
  onSaveClass,
  onSaveTeacher,
  onSaveSubject,
  onSaveRequirement,
}: EntityEditModalProps) {
  // Class state
  const [className, setClassName] = useState('');
  const [classLevel, setClassLevel] = useState('VII');
  const [classIsActive, setClassIsActive] = useState(true);

  // Teacher state
  const [teacherName, setTeacherName] = useState('');
  const [teacherCode, setTeacherCode] = useState('');
  const [teacherRoleTitle, setTeacherRoleTitle] = useState('Guru Mapel');
  const [teacherNip, setTeacherNip] = useState('');
  const [teacherGender, setTeacherGender] = useState<'male' | 'female'>('male');
  const [teacherSubjectIds, setTeacherSubjectIds] = useState<string[]>([]);
  const [teacherMaxJP, setTeacherMaxJP] = useState('24');
  const [teacherIsActive, setTeacherIsActive] = useState(true);

  // Subject state
  const [subjectName, setSubjectName] = useState('');
  const [subjectCode, setSubjectCode] = useState('');
  const [subjectColor, setSubjectColor] = useState('#2f7771');
  const [subjectIsActive, setSubjectIsActive] = useState(true);

  // Requirement state
  const [reqClassId, setReqClassId] = useState('');
  const [reqSubjectId, setReqSubjectId] = useState('');
  const [reqTeacherId, setReqTeacherId] = useState('');
  const [reqJP, setReqJP] = useState('4');

  const [error, setError] = useState<string | null>(null);

  // Sync state whenever target opens/changes
  useEffect(() => {
    if (!target) return;
    setError(null);

    if (target.kind === 'class') {
      const item = target.item as SchoolClass | undefined;
      setClassName(item?.name ?? '');
      setClassLevel(item?.level ?? 'VII');
      setClassIsActive(item?.isActive ?? true);
    } else if (target.kind === 'teacher') {
      const item = target.item as Teacher | undefined;
      const defaultMaxWeeklyJP =
        state.settings.maxWeeklyJP && state.settings.maxWeeklyJP > 0
          ? state.settings.maxWeeklyJP
          : 24;
      setTeacherName(item?.name ?? '');
      setTeacherCode(item?.code ?? '');
      setTeacherRoleTitle(item?.roleTitle ?? 'Guru Mapel');
      setTeacherNip(item?.nip ?? '');
      setTeacherGender(item?.gender ?? detectTeacherGender(item?.name ?? '', item?.roleTitle ?? ''));
      setTeacherSubjectIds(item?.subjectIds ?? []);
      setTeacherMaxJP(String(item?.maxWeeklyJP && item.maxWeeklyJP > 0 ? item.maxWeeklyJP : defaultMaxWeeklyJP));
      setTeacherIsActive(item?.isActive ?? true);
    } else if (target.kind === 'subject') {
      const item = target.item as Subject | undefined;
      setSubjectName(item?.name ?? '');
      setSubjectCode(item?.code ?? '');
      setSubjectColor(item?.color ?? '#2f7771');
      setSubjectIsActive(item?.isActive ?? true);
    } else if (target.kind === 'requirement') {
      const item = target.item as Requirement | undefined;
      const initialClass = item?.classId ?? state.classes.find((c) => c.isActive)?.id ?? '';
      const initialSub = item?.subjectId ?? state.subjects.find((s) => s.isActive)?.id ?? '';
      const initialTeacher =
        item?.teacherId ??
        state.teachers.find((t) => t.isActive && t.subjectIds.includes(initialSub))?.id ??
        '';

      setReqClassId(initialClass);
      setReqSubjectId(initialSub);
      setReqTeacherId(initialTeacher);
      setReqJP(String(item?.requiredJP ?? 4));
    }
  }, [target, state]);

  const lastTargetRef = useRef<EntityEditTarget | null>(null);
  if (isOpen && target) {
    lastTargetRef.current = target;
  }
  const activeTarget = target ?? lastTargetRef.current;

  if (!activeTarget) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (activeTarget.kind === 'class') {
      const trimmed = className.trim();
      if (!trimmed) {
        setError('Nama kelas wajib diisi.');
        return;
      }
      // Check duplicate name
      const duplicate = state.classes.some(
        (c) => c.name.toLowerCase() === trimmed.toLowerCase() && (!activeTarget.item || c.id !== activeTarget.item.id)
      );
      if (duplicate) {
        setError(`Kelas dengan nama "${trimmed}" sudah ada.`);
        return;
      }

      const item: SchoolClass = {
        id: activeTarget.item?.id ?? `CLS-${Date.now().toString(36)}`,
        name: trimmed,
        level: classLevel,
        isActive: classIsActive,
      };
      onSaveClass(item, activeTarget.isNew);
      onClose();
    } else if (activeTarget.kind === 'teacher') {
      const trimmed = teacherName.trim();
      if (!trimmed) {
        setError('Nama guru wajib diisi.');
        return;
      }
      if (teacherSubjectIds.length === 0) {
        setError('Pilih minimal satu kualifikasi mata pelajaran.');
        return;
      }
      const parsedMaxJP = Number(teacherMaxJP);
      if (!Number.isInteger(parsedMaxJP) || parsedMaxJP < 1 || parsedMaxJP > 80) {
        setError('Batas maksimum beban mengajar harus bilangan bulat antara 1 sampai 80 JP/minggu.');
        return;
      }
      const maxJP = parsedMaxJP;
      const code =
        teacherCode.trim() ||
        (activeTarget.item as Teacher)?.code ||
        `T-${state.teachers.length + 1}`;

      const item: Teacher = {
        id: activeTarget.item?.id ?? `TCH-${Date.now().toString(36)}`,
        name: trimmed,
        code,
        roleTitle: teacherRoleTitle.trim() || 'Guru Mapel',
        nip: teacherNip.trim() || undefined,
        gender: teacherGender,
        subjectIds: teacherSubjectIds,
        maxWeeklyJP: maxJP,
        isActive: teacherIsActive,
      };
      onSaveTeacher(item, activeTarget.isNew);
      onClose();
    } else if (activeTarget.kind === 'subject') {
      const trimmed = subjectName.trim();
      if (!trimmed) {
        setError('Nama mata pelajaran wajib diisi.');
        return;
      }
      const duplicate = state.subjects.some(
        (s) => s.name.toLowerCase() === trimmed.toLowerCase() && (!activeTarget.item || s.id !== activeTarget.item.id)
      );
      if (duplicate) {
        setError(`Mata pelajaran "${trimmed}" sudah terdaftar.`);
        return;
      }
      const code =
        subjectCode.trim() ||
        (activeTarget.item as Subject)?.code ||
        `MAP-${state.subjects.length + 1}`;

      const item: Subject = {
        id: activeTarget.item?.id ?? `SUB-${Date.now().toString(36)}`,
        name: trimmed,
        code,
        color: subjectColor,
        isActive: subjectIsActive,
      };
      onSaveSubject(item, activeTarget.isNew);
      onClose();
    } else if (activeTarget.kind === 'requirement') {
      if (!reqClassId || !reqSubjectId || !reqTeacherId) {
        setError('Kelas, mata pelajaran, dan guru pengampu wajib dipilih.');
        return;
      }
      const jp = Number(reqJP);
      if (!Number.isInteger(jp) || jp < 1 || jp > 50) {
        setError('Alokasi JP harus berupa bilangan bulat antara 1 sampai 50.');
        return;
      }
      // Ensure teacher exists
      const tch = state.teachers.find((t) => t.id === reqTeacherId);
      if (!tch) {
        setError('Pilih guru pengampu yang valid.');
        return;
      }
      // If teacher does not yet have subjectId, auto-register qualification
      if (reqSubjectId && !tch.subjectIds.includes(reqSubjectId)) {
        onSaveTeacher({
          ...tch,
          subjectIds: [...tch.subjectIds, reqSubjectId],
        }, false);
      }

      const item: Requirement = {
        id: activeTarget.item?.id ?? `REQ-${Date.now().toString(36)}`,
        classId: reqClassId,
        subjectId: reqSubjectId,
        teacherId: reqTeacherId,
        requiredJP: jp,
      };
      onSaveRequirement(item, activeTarget.isNew);
      onClose();
    }
  };

  const getTitle = () => {
    const action = activeTarget.isNew ? 'Tambah' : 'Edit';
    switch (activeTarget.kind) {
      case 'class':
        return `${action} Data Kelas`;
      case 'teacher':
        return `${action} Data Guru`;
      case 'subject':
        return `${action} Mata Pelajaran`;
      case 'requirement':
        return `${action} Alokasi JP & Kurikulum`;
    }
  };

  const getIcon = () => {
    switch (activeTarget.kind) {
      case 'class':
        return <GraduationCap size={20} color="#24635e" aria-hidden="true" />;
      case 'teacher':
        return <Users size={20} color="#24635e" aria-hidden="true" />;
      case 'subject':
        return <BookOpen size={20} color="#24635e" aria-hidden="true" />;
      case 'requirement':
        return <CalendarCheck size={20} color="#24635e" aria-hidden="true" />;
    }
  };

  return (
    <MotionModalDialog
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel={getTitle()}
      panelStyle={{ maxWidth: '560px', width: '92vw' }}
      onBackdropMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
        {/* Header */}
        <div className="modal-head">
          <div className="modal-title-icon" aria-hidden="true" style={{ background: '#eef5f2' }}>
            {getIcon()}
          </div>
          <div>
            <h2>{getTitle()}</h2>
            <p>
              {activeTarget.isNew
                ? 'Data baru disimpan di peramban ini dan siap dipakai di jadwal.'
                : 'Perubahan otomatis disinkronkan ke jadwal dan pemeriksaan konflik.'}
            </p>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Tutup">
            <X size={17} aria-hidden="true" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} style={{ padding: '20px' }}>
          {error && (
            <div id="eem-form-error" role="alert" className="s5-modal-banner is-danger" style={{ marginBottom: '16px' }}>
              <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
              <strong>{error}</strong>
            </div>
          )}

          {/* 1. CLASS FORM */}
          {activeTarget.kind === 'class' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="field-group">
                <label htmlFor="eem-class-name">Nama Kelas</label>
                <input
                  id="eem-class-name"
                  type="text"
                  required
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? 'eem-form-error' : undefined}
                  placeholder="Contoh: VII-A, VIII-1, atau IX Unggulan"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  autoFocus
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: '12px' }}>
                <div className="field-group">
                  <label htmlFor="eem-class-level">Tingkat</label>
                  <select id="eem-class-level" value={classLevel} onChange={(e) => setClassLevel(e.target.value)}>
                    <option value="VII">VII (Tujuh)</option>
                    <option value="VIII">VIII (Delapan)</option>
                    <option value="IX">IX (Sembilan)</option>
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="eem-class-status">Status Operasional</label>
                  <select
                    id="eem-class-status"
                    value={classIsActive ? 'active' : 'inactive'}
                    onChange={(e) => setClassIsActive(e.target.value === 'active')}
                  >
                    <option value="active">Aktif (Masuk Jadwal)</option>
                    <option value="inactive">Nonaktif</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* 2. TEACHER FORM */}
          {activeTarget.kind === 'teacher' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Avatar Preview & Gender Selection */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '16px',
                  background: '#f4f8f5',
                  padding: '12px 16px',
                  borderRadius: '10px',
                  border: '1px solid #dce8e0',
                }}
              >
                <MadrasahTeacherAvatar
                  teacher={{
                    id: activeTarget.item?.id || 'preview',
                    name: teacherName || 'Guru',
                    code: teacherCode || 'T',
                    roleTitle: teacherRoleTitle,
                    nip: teacherNip,
                    gender: teacherGender,
                    subjectIds: teacherSubjectIds,
                    maxWeeklyJP: Number(teacherMaxJP) || (state.settings.maxWeeklyJP ?? 24),
                    isActive: teacherIsActive,
                  }}
                  size={52}
                  showStatusDot={true}
                />
                <div style={{ flex: 1 }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#16483f', display: 'block', marginBottom: '6px' }}>
                    Tipe Avatar Madrasah
                  </span>
                  <TeacherGenderToggle value={teacherGender} onChange={setTeacherGender} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: '12px' }}>
                <div className="field-group">
                  <label htmlFor="eem-teacher-name">Nama Lengkap &amp; Gelar Guru</label>
                  <input
                    id="eem-teacher-name"
                    type="text"
                    required
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? 'eem-form-error' : undefined}
                    placeholder="Contoh: Drs. H. Ahmad Fauzi, M.Pd"
                    value={teacherName}
                    onChange={(e) => setTeacherName(e.target.value)}
                    autoFocus
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="eem-teacher-code">Kode Singkat</label>
                  <input
                    id="eem-teacher-code"
                    type="text"
                    className="s5-tnum"
                    placeholder="Contoh: AF atau T-01"
                    value={teacherCode}
                    onChange={(e) => setTeacherCode(e.target.value)}
                  />
                </div>
              </div>

              {/* Jabatan Guru (Isi Manual) & NIP */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: '12px' }}>
                <div className="field-group">
                  <label htmlFor="eem-teacher-role">Jabatan Guru (Isi Manual)</label>
                  <input
                    id="eem-teacher-role"
                    type="text"
                    required
                    placeholder="Contoh: Waka Kurikulum, Guru Mapel, Guru BK"
                    value={teacherRoleTitle}
                    onChange={(e) => setTeacherRoleTitle(e.target.value)}
                  />
                  <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '6px' }}>
                    {COMMON_TEACHER_POSITIONS.slice(0, 6).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        aria-pressed={teacherRoleTitle === pos}
                        onClick={() => setTeacherRoleTitle(pos)}
                        className={`s5-inline-chip ${teacherRoleTitle === pos ? 'is-active' : ''}`}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field-group">
                  <label htmlFor="eem-teacher-nip">NIP / NPK / NUPTK</label>
                  <input
                    id="eem-teacher-nip"
                    type="text"
                    className="s5-tnum"
                    placeholder="Contoh: 198204122008011015"
                    value={teacherNip}
                    onChange={(e) => setTeacherNip(e.target.value)}
                  />
                  <small style={{ color: '#526861', fontSize: '12px' }}>
                    Dicantumkan pada kolom tanda tangan &amp; rekap PDF resmi.
                  </small>
                </div>
              </div>

              <div className="field-group">
                <span id="eem-qual-label" style={{ fontSize: '12px', fontWeight: 700, color: '#0B2923', marginBottom: '4px', display: 'block' }}>
                  Kualifikasi Mata Pelajaran yang Diampu
                </span>
                <div
                  role="group"
                  aria-labelledby="eem-qual-label"
                  className="qualification-check-grid s5-qual-checklist"
                >
                  {state.subjects.map((sub) => {
                    const isChecked = teacherSubjectIds.includes(sub.id);
                    return (
                      <label
                        key={sub.id}
                        className={`qualification-check s5-qual-item ${isChecked ? 'checked is-selected' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setTeacherSubjectIds([...teacherSubjectIds, sub.id]);
                            } else {
                              setTeacherSubjectIds(teacherSubjectIds.filter((id) => id !== sub.id));
                            }
                          }}
                        />
                        <span
                          aria-hidden="true"
                          style={{
                            width: '8px',
                            height: '8px',
                            borderRadius: '50%',
                            background: sub.color,
                            display: 'inline-block',
                          }}
                        />
                        <span>{sub.name}</span>
                        <small className="s5-tnum" style={{ color: '#526861', marginLeft: 'auto' }}>({sub.code})</small>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: '12px' }}>
                <div className="field-group">
                  <label htmlFor="eem-teacher-maxjp">Batas Maksimum Beban (JP/minggu)</label>
                  <input
                    id="eem-teacher-maxjp"
                    type="number"
                    min="1"
                    max="80"
                    className="s5-tnum"
                    value={teacherMaxJP}
                    onChange={(e) => setTeacherMaxJP(e.target.value)}
                    placeholder="Isi manual 1–80 JP"
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="eem-teacher-status">Status Guru</label>
                  <select
                    id="eem-teacher-status"
                    value={teacherIsActive ? 'active' : 'inactive'}
                    onChange={(e) => setTeacherIsActive(e.target.value === 'active')}
                  >
                    <option value="active">Aktif Mengajar</option>
                    <option value="inactive">Nonaktif / Cuti</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* 3. SUBJECT FORM */}
          {activeTarget.kind === 'subject' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: '12px' }}>
                <div className="field-group">
                  <label htmlFor="eem-subject-name">Nama Mata Pelajaran</label>
                  <input
                    id="eem-subject-name"
                    type="text"
                    required
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? 'eem-form-error' : undefined}
                    placeholder="Contoh: Matematika, Bahasa Arab"
                    value={subjectName}
                    onChange={(e) => setSubjectName(e.target.value)}
                    autoFocus
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="eem-subject-code">Kode Mapel</label>
                  <input
                    id="eem-subject-code"
                    type="text"
                    className="s5-tnum"
                    placeholder="Contoh: MAT, ARB"
                    value={subjectCode}
                    onChange={(e) => setSubjectCode(e.target.value)}
                  />
                </div>
              </div>



              <div className="field-group">
                <label htmlFor="eem-subject-status">Status Mapel</label>
                <select
                  id="eem-subject-status"
                  value={subjectIsActive ? 'active' : 'inactive'}
                  onChange={(e) => setSubjectIsActive(e.target.value === 'active')}
                >
                  <option value="active">Aktif di Kurikulum</option>
                  <option value="inactive">Nonaktif</option>
                </select>
              </div>
            </div>
          )}

          {/* 4. REQUIREMENT FORM */}
          {activeTarget.kind === 'requirement' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="field-group">
                <label htmlFor="eem-req-class">Kelas Target</label>
                <select
                  id="eem-req-class"
                  required
                  value={reqClassId}
                  onChange={(e) => setReqClassId(e.target.value)}
                >
                  <option value="">Pilih Kelas</option>
                  {state.classes
                    .filter((c) => c.isActive)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        Kelas {c.name} ({c.level})
                      </option>
                    ))}
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="eem-req-subject">Mata Pelajaran</label>
                <select
                  id="eem-req-subject"
                  required
                  value={reqSubjectId}
                  onChange={(e) => {
                    const sid = e.target.value;
                    setReqSubjectId(sid);
                    // auto select teacher if available
                    const tch = state.teachers.find(
                      (t) => t.isActive && t.subjectIds.includes(sid)
                    );
                    setReqTeacherId(tch?.id ?? '');
                  }}
                >
                  <option value="">Pilih Mapel</option>
                  {state.subjects
                    .filter((s) => s.isActive)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="eem-req-teacher">Guru Pengampu</label>
                <select
                  id="eem-req-teacher"
                  required
                  value={reqTeacherId}
                  onChange={(e) => setReqTeacherId(e.target.value)}
                >
                  <option value="">Pilih Guru Pengampu</option>
                  {state.teachers.filter((t) => t.isActive && reqSubjectId && t.subjectIds.includes(reqSubjectId)).length > 0 && (
                    <optgroup label="Guru Sesuai Kualifikasi Mapel">
                      {state.teachers
                        .filter((t) => t.isActive && reqSubjectId && t.subjectIds.includes(reqSubjectId))
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} ({t.code}) - maks {t.maxWeeklyJP} JP
                          </option>
                        ))}
                    </optgroup>
                  )}
                  <optgroup label="Semua Guru Terdaftar Lainnya (Lintas Mapel)">
                    {state.teachers
                      .filter((t) => !reqSubjectId || !t.subjectIds.includes(reqSubjectId))
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.code}) - maks {t.maxWeeklyJP} JP
                        </option>
                      ))}
                  </optgroup>
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="eem-req-jp">Alokasi Jam Pelajaran (JP/minggu)</label>
                <input
                  id="eem-req-jp"
                  type="number"
                  min="1"
                  max="50"
                  required
                  className="s5-tnum"
                  aria-describedby={error ? 'eem-form-error eem-req-jp-hint' : 'eem-req-jp-hint'}
                  value={reqJP}
                  onChange={(e) => setReqJP(e.target.value)}
                />
                <small id="eem-req-jp-hint" style={{ color: '#526861' }}>
                  Jumlah JP mingguan yang akan dialokasikan ke rombel ini.
                </small>
              </div>

              {/* Real-Time Data Master Validation Preview */}
              {(() => {
                const selectedTeacher = state.teachers.find((t) => t.id === reqTeacherId);
                const selectedClass = state.classes.find((c) => c.id === reqClassId);
                const selectedSubject = state.subjects.find((s) => s.id === reqSubjectId);
                const isQualified = selectedTeacher && reqSubjectId ? selectedTeacher.subjectIds.includes(reqSubjectId) : false;

                const currentReqId = activeTarget.item ? (activeTarget.item as Requirement).id : null;
                const otherTeacherJP = state.requirements
                  .filter((r) => r.teacherId === reqTeacherId && r.id !== currentReqId)
                  .reduce((sum, r) => sum + r.requiredJP, 0);

                const otherClassJP = state.requirements
                  .filter((r) => r.classId === reqClassId && r.id !== currentReqId)
                  .reduce((sum, r) => sum + r.requiredJP, 0);

                const otherClassSubjectReqs = state.requirements.filter(
                  (r) => r.classId === reqClassId && r.subjectId === reqSubjectId && r.id !== currentReqId,
                );
                const otherClassSubjectJP = otherClassSubjectReqs.reduce((sum, r) => sum + r.requiredJP, 0);

                const newJP = Number(reqJP) || 0;
                const totalTeacherJP = otherTeacherJP + newJP;
                const combinedSubjectClassJP = otherClassSubjectJP + newJP;
                const teacherMaxJP =
                  selectedTeacher?.maxWeeklyJP && selectedTeacher.maxWeeklyJP > 0
                    ? selectedTeacher.maxWeeklyJP
                    : (state.settings.maxWeeklyJP ?? 24);
                const isTeacherOver = totalTeacherJP > teacherMaxJP;

                const totalWeeklySlots = state.settings.activeDays.reduce(
                  (sum, day) => sum + teachingPeriodsForDay(state.slots, day).length,
                  0
                );
                const totalClassJP = otherClassJP + newJP;
                const isClassOver = totalClassJP > totalWeeklySlots;
                const isClassExact = totalClassJP === totalWeeklySlots;

                if (!selectedClass || !selectedSubject || !selectedTeacher) return null;

                return (
                  <div className="s5-preflight-card" style={{ marginTop: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: '#16483f', letterSpacing: '0.02em' }}>
                        Validasi Langsung Data Master
                      </span>
                      {isTeacherOver || isClassOver ? (
                        <span style={{ fontSize: '12px', color: '#9e2a21', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <AlertTriangle size={13} aria-hidden="true" /> Berpotensi Melanggar Aturan
                        </span>
                      ) : (
                        <span style={{ fontSize: '12px', color: '#166534', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <CheckCircle2 size={13} aria-hidden="true" /> Sesuai Kapasitas &amp; Beban
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: '10px' }}>
                      {/* Class Capacity Simulation */}
                      <div className="s5-validation-preview-item" style={{ background: '#fff', borderColor: isClassOver ? '#f4c7c3' : '#e0e7e3' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                          <span style={{ color: '#435e58' }}>Kapasitas Kelas {selectedClass.name}:</span>
                          <strong className="s5-tnum" style={{ color: isClassOver ? '#9e2a21' : isClassExact ? '#166534' : '#173637' }}>
                            {totalClassJP} / {totalWeeklySlots} JP
                          </strong>
                        </div>
                        <div className="s5-load-meter-track">
                          <div
                            className={`s5-load-meter-fill ${isClassOver ? 'is-danger' : ''}`}
                            style={{
                              width: `${Math.min(100, (totalClassJP / (totalWeeklySlots || 1)) * 100)}%`,
                            }}
                          />
                        </div>
                        <span className="s5-tnum" style={{ fontSize: '12px', color: isClassOver ? '#9e2a21' : isClassExact ? '#166534' : '#526861' }}>
                          {isClassOver
                            ? `Kelebihan ${totalClassJP - totalWeeklySlots} JP dari slot mingguan`
                            : isClassExact
                            ? 'Pas 100% mengisi kapasitas mingguan'
                            : `Masih ada sisa ${totalWeeklySlots - totalClassJP} slot JP`}
                        </span>
                      </div>

                      {/* Teacher Load Simulation */}
                      <div className="s5-validation-preview-item" style={{ background: '#fff', borderColor: isTeacherOver ? '#f4c7c3' : '#e0e7e3' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                          <span style={{ color: '#435e58' }}>Beban Guru {selectedTeacher.code}:</span>
                          <strong className="s5-tnum" style={{ color: isTeacherOver ? '#9e2a21' : '#173637' }}>
                            {totalTeacherJP} / {teacherMaxJP} JP
                          </strong>
                        </div>
                        <div className="s5-load-meter-track">
                          <div
                            className={`s5-load-meter-fill ${isTeacherOver ? 'is-danger' : totalTeacherJP === teacherMaxJP ? '' : ''}`}
                            style={{
                              width: `${Math.min(100, (totalTeacherJP / (teacherMaxJP || 1)) * 100)}%`,
                              background: isTeacherOver ? undefined : totalTeacherJP === teacherMaxJP ? '#1f6952' : '#334f70',
                            }}
                          />
                        </div>
                        <span className="s5-tnum" style={{ fontSize: '12px', color: isTeacherOver ? '#9e2a21' : '#526861' }}>
                          {isTeacherOver
                            ? `Kelebihan beban ${totalTeacherJP - teacherMaxJP} JP dari batas maksimum`
                            : `${Math.round((totalTeacherJP / teacherMaxJP) * 100)}% dari batas maksimum guru`}
                        </span>
                      </div>
                    </div>

                    {otherClassSubjectReqs.length > 0 && (
                      <div className="s5-modal-banner is-warning s5-tnum">
                        <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
                        <span>
                          Alokasi terpecah: mapel <strong>{selectedSubject.name}</strong> di Kelas {selectedClass.name} sudah memiliki {otherClassSubjectJP} JP pada baris lain ({otherClassSubjectReqs.length} pengampu terpisah). Total gabungan mapel menjadi <strong>{combinedSubjectClassJP} JP/minggu</strong>.
                        </span>
                      </div>
                    )}

                    {!isQualified && (
                      <div className="s5-modal-banner is-info">
                        <Info size={14} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
                        <span>Kualifikasi mapel <strong>{selectedSubject.name}</strong> akan otomatis ditambahkan ke profil {selectedTeacher.name} di Data Master saat disimpan.</span>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* Action Footer */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '10px',
              marginTop: '22px',
              borderTop: '1px solid #efede5',
              paddingTop: '14px',
            }}
          >
            <button
              type="button"
              className="button button-secondary"
              onClick={onClose}
            >
              Batal
            </button>
            <button type="submit" className="button button-primary">
              <Save size={15} aria-hidden="true" /> Simpan Data
            </button>
          </div>
        </form>
    </MotionModalDialog>
  );
}
