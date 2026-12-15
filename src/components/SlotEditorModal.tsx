import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, CalendarDays, Clock, Save, ShieldCheck } from 'lucide-react';
import type { AppState, Day, ScheduleEntry } from '../domain/types';
import {
  buildScheduleLookupIndex,
  evaluateSinglePlacementO1,
} from '../domain/swapValidator';
import {
  Modal,
  getClass,
  getEntry,
  type EditSlotContext,
} from './ScreenPrimitives';

interface SlotEditorModalProps {
  workspace: AppState;
  editingSlot: EditSlotContext | null;
  editingSubject: string;
  editingTeacher: string;
  customTeacherName: string;
  onChangeSubject: (subjectId: string) => void;
  onChangeTeacher: (teacherId: string) => void;
  onChangeCustomTeacherName: (name: string) => void;
  onClearSlot: (classId: string, day: Day, jpNo: number) => void;
  onClose: () => void;
  onSubmit: (event: FormEvent) => void;
}

export function SlotEditorModal({
  workspace,
  editingSlot,
  editingSubject,
  editingTeacher,
  customTeacherName,
  onChangeSubject,
  onChangeTeacher,
  onChangeCustomTeacherName,
  onClearSlot,
  onClose,
  onSubmit,
}: SlotEditorModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setIsSubmitting(false);
  }, [editingSlot, editingSubject, editingTeacher, customTeacherName]);

  if (!editingSlot) return null;

  const slotKbmDef = workspace.slots.find(
    (s) =>
      s.day === editingSlot.day &&
      s.kind === 'TEACHING' &&
      s.active &&
      s.jpNo === editingSlot.jpNo,
  );
  const activeSched = workspace.draft ?? workspace.activeSchedule ?? [];
  const currentSlotEntry = getEntry(
    workspace,
    editingSlot.classId,
    editingSlot.day,
    editingSlot.jpNo,
  );

  const teacherLoadById = new Map<string, number>();
  for (const e of activeSched) {
    teacherLoadById.set(e.teacherId, (teacherLoadById.get(e.teacherId) ?? 0) + 1);
  }
  const defaultMaxWeeklyJP = workspace.settings.maxWeeklyJP ?? 24;
  const selectedTeacherObj =
    editingTeacher && editingTeacher !== '__NEW_CUSTOM__'
      ? workspace.teachers.find((t) => t.id === editingTeacher)
      : undefined;
  const selectedTeacherCurrentLoad = selectedTeacherObj
    ? (teacherLoadById.get(selectedTeacherObj.id) ?? 0)
    : 0;
  const selectedTeacherMax = selectedTeacherObj?.maxWeeklyJP ?? defaultMaxWeeklyJP;
  const willAddTeacherSlot = Boolean(
    selectedTeacherObj &&
      editingSubject &&
      currentSlotEntry?.teacherId !== selectedTeacherObj.id,
  );
  const projectedTeacherLoad = selectedTeacherCurrentLoad + (willAddTeacherSlot ? 1 : 0);
  const teacherOverloaded = Boolean(
    selectedTeacherObj && projectedTeacherLoad > selectedTeacherMax,
  );

  const teacherConflict =
    editingTeacher && editingTeacher !== '__NEW_CUSTOM__'
      ? activeSched.find(
          (e: ScheduleEntry) =>
            e.day === editingSlot.day &&
            e.jpNo === editingSlot.jpNo &&
            e.teacherId === editingTeacher &&
            e.classId !== editingSlot.classId,
        )
      : null;
  const conflictClass = teacherConflict
    ? getClass(workspace, teacherConflict.classId)
    : null;

  const placementPreview = (() => {
    if (!editingSubject || !editingTeacher || editingTeacher === '__NEW_CUSTOM__') {
      return null;
    }
    const withoutTarget = activeSched.filter(
      (entry) =>
        !(
          entry.classId === editingSlot.classId &&
          entry.day === editingSlot.day &&
          entry.jpNo === editingSlot.jpNo
        ),
    );
    const index = buildScheduleLookupIndex(workspace, withoutTarget);
    return evaluateSinglePlacementO1(
      index,
      {
        classId: editingSlot.classId,
        subjectId: editingSubject,
        teacherId: editingTeacher,
      },
      editingSlot.day,
      editingSlot.jpNo,
    );
  })();

  return (
    <Modal
      title="Penempatan Pelajaran Jam KBM"
      subtitle={`Kelas ${getClass(workspace, editingSlot.classId)?.name ?? ''} · ${editingSlot.day} · JP ke-${editingSlot.jpNo}`}
      onClose={onClose}
      icon={CalendarDays}
    >
      <div style={{ padding: '12px 20px 0 20px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 12px',
            background: '#edf6f2',
            borderRadius: '8px',
            border: '1px solid #c2ded0',
            gap: '8px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <Clock size={15} color="#16483f" aria-hidden="true" />
            <span className="s5-tnum" style={{ color: '#103f3e', fontSize: '12.5px', fontWeight: 700 }}>
              {slotKbmDef
                ? `${slotKbmDef.start} – ${slotKbmDef.end} WIB`
                : `JP ke-${editingSlot.jpNo}`}{' '}
              · {workspace.settings.periodMinutes || 40} mnt/JP
            </span>
          </div>
          <span
            style={{
              fontSize: '12px',
              fontWeight: 600,
              color: '#1f6952',
              background: '#d4eedf',
              padding: '2px 8px',
              borderRadius: '6px',
            }}
          >
            Jam KBM Aktif
          </span>
        </div>

        {teacherConflict && (
          <div className="s5-inline-callout is-danger" role="alert" style={{ marginTop: '10px' }}>
            <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
            <span>
              <strong>Peringatan Bentrok:</strong> Guru ini sudah terjadwal mengajar di{' '}
              <strong>Kelas {conflictClass?.name || 'Lain'}</strong> pada Jam KBM yang sama (
              {editingSlot.day}, JP {editingSlot.jpNo}{' '}
              {slotKbmDef ? `· ${slotKbmDef.start}–${slotKbmDef.end}` : ''}).
            </span>
          </div>
        )}

        {!teacherConflict && placementPreview && !placementPreview.valid && (
          <div className="s5-inline-callout is-danger" role="alert" style={{ marginTop: '10px' }}>
            <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
            <span>
              <strong>Validasi Penjadwalan:</strong> {placementPreview.reason}
            </span>
          </div>
        )}

        {!teacherConflict &&
          (!placementPreview || placementPreview.valid) &&
          teacherOverloaded &&
          selectedTeacherObj && (
            <div className="s5-inline-callout is-warning" role="status" style={{ marginTop: '10px' }}>
              <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
              <span className="s5-tnum">
                <strong>Beban Guru Penuh:</strong> Menambahkan slot ini membuat beban{' '}
                <strong>{selectedTeacherObj.name}</strong> menjadi{' '}
                <strong>
                  {projectedTeacherLoad}/{selectedTeacherMax} JP
                </strong>{' '}
                per minggu.
              </span>
            </div>
          )}
      </div>
      <form
        className="modal-form"
        onSubmit={(e) => {
          if (isSubmitting) {
            e.preventDefault();
            return;
          }
          setIsSubmitting(true);
          onSubmit(e);
          window.setTimeout(() => setIsSubmitting(false), 400);
        }}
      >
        <div className="field-group">
          <label htmlFor="slot-editor-subject">Mata pelajaran</label>
          <select
            id="slot-editor-subject"
            value={editingSubject}
            onChange={(e) => {
              const nextSub = e.target.value;
              onChangeSubject(nextSub);
              const firstTeacher = workspace.teachers.find(
                (teacher) => teacher.isActive && teacher.subjectIds.includes(nextSub),
              );
              onChangeTeacher(firstTeacher?.id ?? '');
            }}
          >
            <option value="">Kosongkan slot (opsional)</option>
            {workspace.subjects
              .filter((subject) => subject.isActive)
              .map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
          </select>
        </div>
        <div className="field-group">
          <label htmlFor="slot-editor-teacher">Guru pengampu</label>
          <select
            id="slot-editor-teacher"
            value={editingTeacher}
            onChange={(e) => onChangeTeacher(e.target.value)}
            disabled={!editingSubject}
          >
            <option value="">Pilih guru</option>
            <option value="__NEW_CUSTOM__">
              + Input Guru Baru / Tamu / Pengganti (Luar Master)
            </option>
            {workspace.teachers.filter(
              (teacher) =>
                teacher.isActive &&
                editingSubject &&
                teacher.subjectIds.includes(editingSubject),
            ).length > 0 && (
              <optgroup label="Guru Sesuai Kualifikasi Mapel">
                {workspace.teachers
                  .filter(
                    (teacher) =>
                      teacher.isActive &&
                      editingSubject &&
                      teacher.subjectIds.includes(editingSubject),
                  )
                  .map((teacher) => {
                    const used = teacherLoadById.get(teacher.id) ?? 0;
                    const max = teacher.maxWeeklyJP ?? defaultMaxWeeklyJP;
                    return (
                      <option key={teacher.id} value={teacher.id}>
                        {teacher.name} ({teacher.code} · {used}/{max} JP)
                      </option>
                    );
                  })}
              </optgroup>
            )}
            <optgroup label="Semua Guru Terdaftar Lainnya (Lintas Mapel)">
              {workspace.teachers
                .filter(
                  (teacher) =>
                    !editingSubject || !teacher.subjectIds.includes(editingSubject),
                )
                .map((teacher) => {
                  const used = teacherLoadById.get(teacher.id) ?? 0;
                  const max = teacher.maxWeeklyJP ?? defaultMaxWeeklyJP;
                  return (
                    <option key={teacher.id} value={teacher.id}>
                      {teacher.name} ({teacher.code} · {used}/{max} JP)
                    </option>
                  );
                })}
            </optgroup>
          </select>
        </div>

        {editingTeacher === '__NEW_CUSTOM__' && (
          <div
            className="field-group s5-inline-callout is-success"
            style={{ flexDirection: 'column', gap: '6px', marginTop: '6px' }}
          >
            <label htmlFor="slot-editor-custom-teacher" style={{ color: '#16483f' }}>
              Nama Guru Baru / Tamu / Pengganti
            </label>
            <input
              id="slot-editor-custom-teacher"
              type="text"
              required
              placeholder="Misal: Ustadz M. Syamsul Huda, S.Pd.I (Guru Tamu)"
              value={customTeacherName}
              onChange={(e) => onChangeCustomTeacherName(e.target.value)}
              autoFocus
            />
            <small style={{ color: '#27594e' }}>
              Guru ini akan otomatis didaftarkan dan dapat langsung dijadwalkan.
            </small>
          </div>
        )}
        <div className="modal-note">
          <ShieldCheck size={16} aria-hidden="true" />
          <span>Disimpan ke draf dan divalidasi otomatis agar bebas bentrok.</span>
        </div>
        <div
          className="modal-actions"
          style={{
            justifyContent: currentSlotEntry ? 'space-between' : 'flex-end',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          {currentSlotEntry && (
            <button
              type="button"
              className="button button-danger"
              onClick={() => {
                onClearSlot(editingSlot.classId, editingSlot.day, editingSlot.jpNo);
                onClose();
              }}
            >
              Kosongkan Slot
            </button>
          )}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              marginLeft: 'auto',
            }}
          >
            <button type="button" className="button button-secondary" onClick={onClose} disabled={isSubmitting}>
              Batal
            </button>
            <button className="button button-primary" type="submit" disabled={isSubmitting}>
              <Save size={15} aria-hidden="true" />
              <span className="s5-btn-label-stack">
                <span className={isSubmitting ? 'is-hidden-slot' : undefined} aria-hidden={isSubmitting}>
                  Simpan Draft
                </span>
                <span className={isSubmitting ? undefined : 'is-hidden-slot'} aria-hidden={!isSubmitting}>
                  Menyimpan…
                </span>
              </span>
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
