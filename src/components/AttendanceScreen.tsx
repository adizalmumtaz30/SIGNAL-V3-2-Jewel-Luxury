import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BellRing,
  BookOpen,
  Calendar,
  CalendarCheck2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit2,
  HelpCircle,
  Minus,
  Plus,
  Save,
  Sparkles,
  ToggleRight,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AppState, AttendanceRecord, AttendanceStatus, Day, Holiday, Teacher } from '../domain/types';
import {
  AVAILABLE_HOLIDAY_YEARS,
  computeEffectiveAttendanceDates,
  getOfficialEventByDate,
  getOfficialEventsForMonth,
  getOfficialEventsForYear,
  isOfficialRedDate,
  type OfficialCalendarEvent,
  type OfficialHolidayCategory,
} from '../domain/indonesianHolidays';
import {
  applyMassAttendanceRecords,
  computeRangeAttendanceRecap,
} from '../domain/attendanceRecap';
import { motion, useReducedMotion } from 'framer-motion';
import { AttendancePdfExportModal } from './AttendancePdfExportModal';
import { MadrasahTeacherAvatar } from './MadrasahTeacherAvatar';
import { KpiAnimatedNumber, KpiMotionCard } from './KpiMotion';
import { UnifiedPagination } from './UnifiedPagination';
import { EditorialPageHeader } from './EditorialPageHeader';
import { TableRowActions } from './TableRowActions';
import {
  JewelSegmentedBar,
  JewelSegmentedControl,
} from './ui/JewelSegmentedControl';
import { ExpandableSearchBar } from './ExpandableSearchBar';
import { TelemetrySpecPill, ViewCounterCapsule } from './ScreenPrimitives';

interface AttendanceScreenProps {
  state: AppState;
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
  onNotify: (message: string, kind?: 'success' | 'warning' | 'error' | 'info') => void;
  onDirtyChange?: (dirty: boolean) => void;
}

type AttendanceTab = 'daily' | 'monthly' | 'teacher' | 'recap' | 'holidays';
type CatalogFilter = 'ALL' | OfficialHolidayCategory;

const STATUS_CONFIG: Record<
  AttendanceStatus,
  { label: string; short: string; color: string; bg: string; border: string }
> = {
  HADIR: { label: 'Hadir', short: 'H', color: '#1B5E43', bg: '#E8F5EE', border: '#B8E3CD' },
  DINAS_LUAR: { label: 'Dinas Luar', short: 'DL', color: '#5D478B', bg: '#F3EFFA', border: '#D7C7ED' },
  IZIN: { label: 'Izin', short: 'I', color: '#7D5618', bg: '#FBF4E8', border: '#EBD8B6' },
  SAKIT: { label: 'Sakit', short: 'S', color: '#36648B', bg: '#EDF4F9', border: '#C3DBED' },
  ALPA: { label: 'Alpa', short: 'A', color: '#9E2A21', bg: '#FDF0EE', border: '#F7C8C1' },
};

const QUICK_STATUS_ORDER: AttendanceStatus[] = ['HADIR', 'DINAS_LUAR', 'IZIN', 'SAKIT', 'ALPA'];

const SHORT_MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTHS_FULL_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function formatLocalDate(dateStr: string) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-');
  const date = new Date(Number(y), Number(m) - 1, Number(d));
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function formatCompactDate(dateStr: string) {
  if (!dateStr) return '';
  const [, m, d] = dateStr.split('-');
  return `${Number(d)} ${SHORT_MONTHS_ID[Number(m) - 1] ?? m}`;
}

function getLocalIsoDate(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getLocalYearMonth(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function getMonthRangeBounds(ym: string): { start: string; end: string } | null {
  if (!/^\d{4}-\d{2}$/.test(ym)) return null;
  const [yNum, mNum] = ym.split('-').map(Number);
  if (!yNum || !mNum || mNum < 1 || mNum > 12) return null;
  const lastDay = new Date(yNum, mNum, 0).getDate();
  return {
    start: `${ym}-01`,
    end: `${ym}-${String(lastDay).padStart(2, '0')}`,
  };
}

function shiftIsoDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(utc.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function getCategoryLabel(category: OfficialHolidayCategory): string {
  if (category === 'NASIONAL') return 'Libur Nasional';
  if (category === 'CUTI_BERSAMA') return 'Cuti Bersama';
  return 'Kaldik Kemenag RI';
}

function csvCellValue(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

function downloadAttendanceCsv(rows: string[][], fileName: string) {
  const csvBody = '\uFEFF' + rows.map((row) => row.map((cell) => csvCellValue(cell)).join(',')).join('\r\n');
  const blob = new Blob([csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

interface DailyAttendanceRowProps {
  teacher: Teacher;
  globalIdx: number;
  status: AttendanceStatus;
  notes: string;
  isSelected: boolean;
  onToggleSelect: (teacherId: string) => void;
  onChangeStatus: (teacherId: string, status: AttendanceStatus) => void;
  onChangeNote: (teacherId: string, notes: string) => void;
}

const DailyAttendanceRow = memo(function DailyAttendanceRow({
  teacher,
  globalIdx,
  status,
  notes,
  isSelected,
  onToggleSelect,
  onChangeStatus,
  onChangeNote,
}: DailyAttendanceRowProps) {
  const rowStateClass =
    status === 'ALPA' ? 'is-alpa' : status !== 'HADIR' ? 'is-non-present' : '';

  return (
    <tr className={`s5-daily-row ${rowStateClass} ${isSelected ? 's5-row-selected' : ''}`}>
      <td className="s5-checkbox-col">
        <label className="s5-checkbox-label" title={`Pilih ${teacher.name}`}>
          <input
            type="checkbox"
            className="s5-checkbox-input"
            checked={isSelected}
            onChange={() => onToggleSelect(teacher.id)}
            aria-label={`Pilih ${teacher.name}`}
          />
          <span className="s5-checkbox-box">
            {isSelected && <Check size={12} strokeWidth={3} aria-hidden="true" />}
          </span>
        </label>
      </td>
      <td className="s5-tnum" style={{ textAlign: 'center', color: '#526861', fontSize: '0.75rem' }}>
        {globalIdx}
      </td>
      <td
        className="s5-tnum"
        style={{
          textAlign: 'center',
          fontWeight: 700,
          color: '#124037',
          fontSize: '0.75rem',
        }}
      >
        {teacher.code}
      </td>
      <td>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <MadrasahTeacherAvatar teacher={teacher} size={34} showStatusDot={false} />
          <div>
            <strong style={{ fontSize: '0.8125rem', color: '#0F201C', display: 'block' }}>
              {teacher.name}
            </strong>
            <span className="s5-tnum" style={{ fontSize: '0.75rem', color: '#526861' }}>
              {teacher.roleTitle || 'Guru Mapel'}
              {teacher.nip ? ` · NIP. ${teacher.nip}` : ''}
            </span>
          </div>
        </div>
      </td>
      <td style={{ textAlign: 'center' }}>
        <div className="s5-status-segmented" role="group" aria-label={`Status ${teacher.name}`}>
          {QUICK_STATUS_ORDER.map((statusKey) => {
            const cfg = STATUS_CONFIG[statusKey];
            const isActive = status === statusKey;
            return (
              <button
                key={statusKey}
                type="button"
                className={`s5-status-chip ${statusKey} ${isActive ? 'is-active' : ''}`}
                onClick={() => onChangeStatus(teacher.id, statusKey)}
                data-s5-tooltip={cfg.label}
                aria-label={`${cfg.label} untuk ${teacher.name}`}
                aria-pressed={isActive}
              >
                {cfg.short}
              </button>
            );
          })}
        </div>
      </td>
      <td>
        <input
          type="text"
          className="s5-daily-note-input"
          aria-label={`Keterangan kehadiran ${teacher.name}`}
          placeholder="Catatan opsional…"
          value={notes}
          onChange={(e) => onChangeNote(teacher.id, e.target.value)}
        />
      </td>
    </tr>
  );
});

export function AttendanceScreen({ state, onUpdateState, onNotify, onDirtyChange }: AttendanceScreenProps) {
  const [activeTab, setActiveTab] = useState<AttendanceTab>('daily');
  const [currentDate, setCurrentDate] = useState(() => getLocalIsoDate());
  const [currentMonth, setCurrentMonth] = useState(() => getLocalYearMonth());
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(() => state.teachers[0]?.id ?? '');
  const [recapSelectedTeachers, setRecapSelectedTeachers] = useState<string[]>(() =>
    state.teachers.filter((t) => t.isActive !== false).map((t) => t.id),
  );
  const [pdfModalOpen, setPdfModalOpen] = useState(false);

  // Daily Mass Entry Working State
  const [dailyEntries, setDailyEntries] = useState<
    Record<string, { status: AttendanceStatus; notes: string }>
  >({});
  const [dailyInitializedDate, setDailyInitializedDate] = useState<string>('');
  const [dailyDirty, setDailyDirty] = useState(false);
  const [dailySearch, setDailySearch] = useState('');
  const [dailyStatusFilter, setDailyStatusFilter] = useState<string>('all');
  const [dailyPage, setDailyPage] = useState(1);
  const [dailyPageSize, setDailyPageSize] = useState<number>(10);

  // Mass Monthly Entry Working State
  const [massMonthStatus, setMassMonthStatus] = useState<AttendanceStatus>('HADIR');
  const [massMonthTarget, setMassMonthTarget] = useState<'all' | 'selected'>('all');
  const [massMonthSelectedTeachers, setMassMonthSelectedTeachers] = useState<string[]>([]);
  const [massMonthStartDate, setMassMonthStartDate] = useState(() => `${getLocalYearMonth()}-01`);
  const [massMonthEndDate, setMassMonthEndDate] = useState(() => {
    const ym = getLocalYearMonth();
    return getMonthRangeBounds(ym)?.end ?? `${ym}-28`;
  });
  const [autoSkipNationalHolidays, setAutoSkipNationalHolidays] = useState(true);
  const [autoSkipCutiBersama, setAutoSkipCutiBersama] = useState(true);
  const [autoSkipKaldikMadrasah, setAutoSkipKaldikMadrasah] = useState(true);

  // Teacher Ledger Working State
  const [ledgerPage, setLedgerPage] = useState(1);
  const [ledgerPageSize, setLedgerPageSize] = useState<number>(15);
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'workdays' | 'leaves'>('all');

  // Recap Working State (Supports 1 Bulan & Rentang Multi-Bulan)
  const [recapMode, setRecapMode] = useState<'single' | 'range'>('single');
  const [recapEndMonth, setRecapEndMonth] = useState<string>(() => getLocalYearMonth());
  const [recapSearch, setRecapSearch] = useState('');
  const [recapSortKey, setRecapSortKey] = useState<'no' | 'name' | 'rate' | 'hadir'>('no');
  const [recapSortOrder, setRecapSortOrder] = useState<'asc' | 'desc'>('asc');
  const [recapPage, setRecapPage] = useState(1);
  const [recapPageSize, setRecapPageSize] = useState<number>(10);
  const [recapChartMode, setRecapChartMode] = useState<'status' | 'monthly'>('status');

  // Holiday Form & Official Calendar Catalog State
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayName, setNewHolidayName] = useState('');
  const [editingHolidayId, setEditingHolidayId] = useState<string | null>(null);
  const [holidaySearch, setHolidaySearch] = useState('');
  const [holidayPage, setHolidayPage] = useState(1);
  const [holidayPageSize, setHolidayPageSize] = useState<number>(6);
  const [catalogYear, setCatalogYear] = useState<number>(() => {
    const curY = new Date().getFullYear();
    return AVAILABLE_HOLIDAY_YEARS.includes(curY as (typeof AVAILABLE_HOLIDAY_YEARS)[number])
      ? curY
      : 2026;
  });
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>('ALL');
  const [catalogMonth, setCatalogMonth] = useState<number | 'ALL'>('ALL');

  // Bulk Row Selection States Across Presensi Tables
  const [dailySelectedIds, setDailySelectedIds] = useState<string[]>([]);
  const [ledgerSelectedDates, setLedgerSelectedDates] = useState<string[]>([]);
  const [holidaySelectedIds, setHolidaySelectedIds] = useState<string[]>([]);
  const [recapBulkEngaged, setRecapBulkEngaged] = useState(false);
  const [attBulkConfirmDelete, setAttBulkConfirmDelete] = useState(false);
  const [attBulkStatusMode, setAttBulkStatusMode] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const activeTeachers = useMemo(
    () => state.teachers.filter((t) => t.isActive !== false),
    [state.teachers],
  );
  const holidays = useMemo(() => state.holidays ?? [], [state.holidays]);
  const attendanceList = useMemo(() => state.attendance ?? [], [state.attendance]);

  const switchTabSafe = (nextTab: AttendanceTab) => {
    setActiveTab(nextTab);
    setAttBulkConfirmDelete(false);
    setAttBulkStatusMode(false);
  };

  const handleToggleRecapSort = (key: 'no' | 'name' | 'rate' | 'hadir') => {
    if (recapSortKey === key) {
      setRecapSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setRecapSortKey(key);
      setRecapSortOrder('asc');
    }
  };

  // Automatically include newly added active teachers across recap, mass-selection, and individual picker
  const prevActiveTeacherIdsRef = useRef<string[]>(activeTeachers.map((t) => t.id));
  useEffect(() => {
    const currentIds = activeTeachers.map((t) => t.id);
    const currentSet = new Set(currentIds);
    const prevIds = prevActiveTeacherIdsRef.current;
    const prevSet = new Set(prevIds);
    const newlyAddedIds = currentIds.filter((id) => !prevSet.has(id));

    if (newlyAddedIds.length > 0 || prevIds.some((id) => !currentSet.has(id))) {
      setRecapSelectedTeachers((prev) =>
        Array.from(new Set([...prev.filter((id) => currentSet.has(id)), ...newlyAddedIds])),
      );
      setMassMonthSelectedTeachers((prev) => {
        if (prev.length === 0) return prev;
        const validPrev = prev.filter((id) => currentSet.has(id));
        const hadAllPrevious = prevIds.length > 0 && prevIds.every((id) => prev.includes(id));
        return hadAllPrevious ? Array.from(new Set([...validPrev, ...newlyAddedIds])) : validPrev;
      });
    }

    if (currentIds.length > 0 && !currentIds.includes(selectedTeacherId)) {
      setSelectedTeacherId(currentIds[0]);
    }

    prevActiveTeacherIdsRef.current = currentIds;
  }, [activeTeachers, selectedTeacherId]);

  // Sync daily entries whenever date, attendance records, or active teachers change
  useEffect(() => {
    const existingForDate = attendanceList.filter((a) => a.date === currentDate);
    if (dailyInitializedDate !== currentDate) {
      const map: Record<string, { status: AttendanceStatus; notes: string }> = {};
      for (const t of activeTeachers) {
        const match = existingForDate.find((e) => e.teacherId === t.id);
        map[t.id] = {
          status: match?.status ?? 'HADIR',
          notes: match?.notes ?? '',
        };
      }
      setDailyEntries(map);
      setDailyInitializedDate(currentDate);
      setDailyDirty(false);
      return;
    }

    // Ensure any newly added teacher or updated attendance records are reflected immediately
    setDailyEntries((prev) => {
      let changed = false;
      const next: Record<string, { status: AttendanceStatus; notes: string }> = { ...prev };
      for (const t of activeTeachers) {
        const match = existingForDate.find((e) => e.teacherId === t.id);
        if (!next[t.id]) {
          next[t.id] = {
            status: match?.status ?? 'HADIR',
            notes: match?.notes ?? '',
          };
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [currentDate, dailyInitializedDate, attendanceList, activeTeachers]);

  useEffect(() => {
    onDirtyChange?.(dailyDirty);
  }, [dailyDirty, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  // Toggle official calendar event in 1 click (add if absent, remove if already registered)
  const handleQuickToggleOfficialEvent = (event: OfficialCalendarEvent) => {
    const existing = holidays.find((h) => h.date === event.date);
    if (existing) {
      if (editingHolidayId === existing.id) {
        setEditingHolidayId(null);
        setNewHolidayDate('');
        setNewHolidayName('');
      }
      onUpdateState((prev) => ({
        ...prev,
        holidays: (prev.holidays ?? []).filter((h) => h.id !== existing.id),
      }));
      onNotify(`"${existing.name}" (${formatCompactDate(existing.date)}) dihapus dari daftar libur.`, 'info');
      return;
    }

    const holiday: Holiday = {
      id: `HOL-${event.date}-${Date.now().toString(36)}`,
      date: event.date,
      name: event.name,
    };
    onUpdateState((prev) => ({
      ...prev,
      holidays: [...(prev.holidays ?? []), holiday].sort((a, b) => a.date.localeCompare(b.date)),
    }));
    onNotify(`"${event.name}" (${formatCompactDate(event.date)}) ditambahkan ke kalender libur.`, 'success');
  };

  // Batch add all unadded red dates for selected year or month
  const handleBatchImportHolidays = (eventsToImport: OfficialCalendarEvent[], label: string) => {
    const existingDates = new Set(holidays.map((h) => h.date));
    const toAdd = eventsToImport.filter((ev) => !existingDates.has(ev.date));

    if (toAdd.length === 0) {
      onNotify(`Seluruh tanggal merah ${label} sudah terdaftar.`, 'info');
      return;
    }

    onUpdateState((prev) => {
      const prevList = prev.holidays ?? [];
      const existingSet = new Set(prevList.map((h) => h.date));
      const newItems: Holiday[] = toAdd
        .filter((ev) => !existingSet.has(ev.date))
        .map((ev, idx) => ({
          id: `HOL-${ev.date}-${idx}-${Date.now().toString(36)}`,
          date: ev.date,
          name: ev.name,
        }));
      return {
        ...prev,
        holidays: [...prevList, ...newItems].sort((a, b) => a.date.localeCompare(b.date)),
      };
    });
    onNotify(`${toAdd.length} Tanggal Merah (${label}) berhasil ditambahkan otomatis.`, 'success');
  };

  // 1. Save Daily Mass Attendance
  const handleSaveDaily = () => {
    if (isSaving) return;
    setIsSaving(true);
    const nowIso = new Date().toISOString();
    onUpdateState((prev) => {
      const prevActiveTeachers = prev.teachers.filter((t) => t.isActive !== false);
      const currentList = prev.attendance ?? [];
      const withoutCurrentDate = currentList.filter((a) => a.date !== currentDate);
      const newRecords: AttendanceRecord[] = prevActiveTeachers.map((teacher) => {
        const entry = dailyEntries[teacher.id] ?? { status: 'HADIR', notes: '' };
        return {
          id: `ATT-${currentDate}-${teacher.id}`,
          date: currentDate,
          teacherId: teacher.id,
          status: entry.status,
          notes: entry.notes,
          recordedAt: nowIso,
        };
      });
      return {
        ...prev,
        attendance: [...withoutCurrentDate, ...newRecords],
      };
    });
    setDailyDirty(false);
    onNotify(`Presensi harian ${formatLocalDate(currentDate)} berhasil disimpan.`, 'success');
    window.setTimeout(() => setIsSaving(false), 350);
  };

  const handleSetAllPresent = () => {
    const updated = { ...dailyEntries };
    for (const t of activeTeachers) {
      updated[t.id] = { ...(updated[t.id] ?? { notes: '' }), status: 'HADIR' };
    }
    setDailyEntries(updated);
    setDailyDirty(true);
    onNotify('Seluruh guru disetel Hadir untuk tanggal aktif.', 'info');
  };

  const handleSetAllPresentAndSave = () => {
    if (isSaving) return;
    setIsSaving(true);
    const updated: Record<string, { status: AttendanceStatus; notes: string }> = { ...dailyEntries };
    for (const t of activeTeachers) {
      updated[t.id] = { notes: updated[t.id]?.notes ?? '', status: 'HADIR' };
    }
    setDailyEntries(updated);

    const nowIso = new Date().toISOString();
    onUpdateState((prev) => {
      const prevActiveTeachers = prev.teachers.filter((t) => t.isActive !== false);
      const currentList = prev.attendance ?? [];
      const withoutCurrentDate = currentList.filter((a) => a.date !== currentDate);
      const newRecords: AttendanceRecord[] = prevActiveTeachers.map((teacher) => ({
        id: `ATT-${currentDate}-${teacher.id}`,
        date: currentDate,
        teacherId: teacher.id,
        status: 'HADIR',
        notes: updated[teacher.id]?.notes ?? '',
        recordedAt: nowIso,
      }));
      return {
        ...prev,
        attendance: [...withoutCurrentDate, ...newRecords],
      };
    });
    setDailyDirty(false);
    onNotify(`Seluruh ${activeTeachers.length} guru ditandai Hadir & disimpan (${formatLocalDate(currentDate)}).`, 'success');
    window.setTimeout(() => setIsSaving(false), 350);
  };

  const applyMassMonthRange = (ym: string) => {
    const bounds = getMonthRangeBounds(ym);
    if (!bounds) return;
    setCurrentMonth(ym);
    setMassMonthStartDate(bounds.start);
    setMassMonthEndDate(bounds.end);
  };

  const applyMassPreset = (preset: 'month' | 'week' | 'fortnight') => {
    if (preset === 'month') {
      const targetMonth =
        /^\d{4}-\d{2}/.test(massMonthStartDate) ? massMonthStartDate.slice(0, 7) : currentMonth;
      applyMassMonthRange(targetMonth);
      return;
    }
    const baseDate = currentDate;
    const delta = preset === 'week' ? -6 : -13;
    setMassMonthStartDate(shiftIsoDate(baseDate, delta));
    setMassMonthEndDate(baseDate);
  };

  const activeMassPreset = useMemo(() => {
    const ym = massMonthStartDate.slice(0, 7);
    const bounds = getMonthRangeBounds(ym);
    if (bounds && massMonthStartDate === bounds.start && massMonthEndDate === bounds.end) {
      return 'month';
    }
    if (massMonthEndDate === currentDate && massMonthStartDate === shiftIsoDate(currentDate, -6)) {
      return 'week';
    }
    if (massMonthEndDate === currentDate && massMonthStartDate === shiftIsoDate(currentDate, -13)) {
      return 'fortnight';
    }
    return 'custom';
  }, [massMonthStartDate, massMonthEndDate, currentDate]);

  // Live preview of Mass Monthly Date Range (auto-skipping Sundays, registered holidays, & official National + Kaldik holidays)
  const massPreview = useMemo(
    () =>
      computeEffectiveAttendanceDates({
        startDate: massMonthStartDate,
        endDate: massMonthEndDate,
        registeredHolidays: holidays,
        includeOfficialRedDates: autoSkipNationalHolidays,
        includeCutiBersama: autoSkipCutiBersama,
        includeKaldikLibur: autoSkipKaldikMadrasah,
      }),
    [
      massMonthStartDate,
      massMonthEndDate,
      holidays,
      autoSkipNationalHolidays,
      autoSkipCutiBersama,
      autoSkipKaldikMadrasah,
    ],
  );

  // Build calendar cells for Visual Range Mosaic (up to 45 days in range)
  const massRangeMosaic = useMemo(() => {
    if (!massMonthStartDate || !massMonthEndDate || massMonthStartDate > massMonthEndDate) return [];
    const [sy, sm, sd] = massMonthStartDate.split('-').map(Number);
    const [ey, em, ed] = massMonthEndDate.split('-').map(Number);
    if (!sy || !sm || !sd || !ey || !em || !ed) return [];

    const skippedOfficialMap = new Map(
      massPreview.skippedOfficialHolidays.map((h) => [h.date, h]),
    );
    const skippedRegMap = new Map(
      massPreview.skippedRegisteredHolidays.map((h) => [h.date, h]),
    );
    const sundaySet = new Set(massPreview.skippedSundays);

    const cells: Array<{
      dateStr: string;
      dayNum: number;
      kind: 'effective' | 'sunday' | 'holiday' | 'kemenag';
      tooltip: string;
    }> = [];

    const cursor = new Date(Date.UTC(sy, sm - 1, sd));
    const endUtc = new Date(Date.UTC(ey, em - 1, ed));
    while (cursor.getTime() <= endUtc.getTime() && cells.length < 45) {
      const yy = cursor.getUTCFullYear();
      const mm = String(cursor.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(cursor.getUTCDate()).padStart(2, '0');
      const dateStr = `${yy}-${mm}-${dd}`;
      const off = skippedOfficialMap.get(dateStr);
      const reg = skippedRegMap.get(dateStr);

      if (sundaySet.has(dateStr)) {
        cells.push({
          dateStr,
          dayNum: Number(dd),
          kind: 'sunday',
          tooltip: `${formatCompactDate(dateStr)} · Minggu (Libur)`,
        });
      } else if (reg) {
        cells.push({
          dateStr,
          dayNum: Number(dd),
          kind: 'holiday',
          tooltip: `${formatCompactDate(dateStr)} · ${reg.name}`,
        });
      } else if (off) {
        cells.push({
          dateStr,
          dayNum: Number(dd),
          kind: off.category === 'KALDIK_KEMENAG' ? 'kemenag' : 'holiday',
          tooltip: `${formatCompactDate(dateStr)} · ${off.name}`,
        });
      } else {
        cells.push({
          dateStr,
          dayNum: Number(dd),
          kind: 'effective',
          tooltip: `${formatCompactDate(dateStr)} · Hari Efektif KBM`,
        });
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return cells;
  }, [massMonthStartDate, massMonthEndDate, massPreview]);

  // 2. Save Mass Monthly Attendance (always resolves latest active teachers inside state updater)
  const handleSaveMassMonthly = () => {
    if (isSaving) return;
    if (!massMonthStartDate || !massMonthEndDate || massMonthStartDate > massMonthEndDate) {
      onNotify('Rentang tanggal tidak valid. Pastikan tanggal mulai tidak melewati tanggal akhir.', 'warning');
      return;
    }

    const activeIdSet = new Set(activeTeachers.map((t) => t.id));
    const selectedTargetTeachers =
      massMonthTarget === 'all'
        ? activeTeachers.map((t) => t.id)
        : massMonthSelectedTeachers.filter((id) => activeIdSet.has(id));

    if (!selectedTargetTeachers.length) {
      onNotify('Pilih setidaknya satu guru sasaran terlebih dahulu.', 'warning');
      return;
    }

    const dates = massPreview.effectiveDates;
    if (dates.length === 0) {
      onNotify('Tidak ada hari KBM efektif dalam rentang tanggal tersebut.', 'warning');
      return;
    }

    setIsSaving(true);
    const nowIso = new Date().toISOString();
    const noteText = `Input massal ${STATUS_CONFIG[massMonthStatus].label}`;

    onUpdateState((prev) => {
      const resolvedTeachers =
        massMonthTarget === 'all'
          ? prev.teachers.filter((t) => t.isActive !== false).map((t) => t.id)
          : selectedTargetTeachers;

      return {
        ...prev,
        attendance: applyMassAttendanceRecords({
          existingAttendance: prev.attendance ?? [],
          targetTeacherIds: resolvedTeachers,
          startDate: massMonthStartDate,
          endDate: massMonthEndDate,
          effectiveDates: dates,
          status: massMonthStatus,
          notes: noteText,
          recordedAt: nowIso,
        }),
      };
    });
    window.setTimeout(() => setIsSaving(false), 350);

    // Sync Daily tab entries immediately if currentDate falls inside the applied range
    if (dates.includes(currentDate)) {
      setDailyEntries((prev) => {
        const next = { ...prev };
        for (const tId of selectedTargetTeachers) {
          next[tId] = { status: massMonthStatus, notes: noteText };
        }
        return next;
      });
    }

    // Align active month view if applied month differs
    const appliedMonthPrefix = dates[0]?.slice(0, 7);
    if (appliedMonthPrefix && appliedMonthPrefix !== currentMonth) {
      setCurrentMonth(appliedMonthPrefix);
    }

    const skippedHolidaysCount =
      massPreview.skippedRegisteredHolidays.length + massPreview.skippedOfficialHolidays.length;
    onNotify(
      `Presensi ${STATUS_CONFIG[massMonthStatus].label} diterapkan untuk ${selectedTargetTeachers.length} guru pada ${dates.length} hari efektif` +
        (skippedHolidaysCount > 0 ? ` (${skippedHolidaysCount} tanggal merah otomatis dilewati).` : '.'),
      'success',
    );
  };

  // 3. Direct 1-click Single Teacher Day Status Set
  const handleSetSingleTeacherDay = (dateStr: string, status: AttendanceStatus) => {
    onUpdateState((prev) => {
      const list = (prev.attendance ?? []).filter(
        (a) => !(a.date === dateStr && a.teacherId === selectedTeacherId),
      );
      return {
        ...prev,
        attendance: [
          ...list,
          {
            id: `ATT-${dateStr}-${selectedTeacherId}`,
            date: dateStr,
            teacherId: selectedTeacherId,
            status,
            recordedAt: new Date().toISOString(),
          },
        ],
      };
    });
    if (dateStr === currentDate && selectedTeacherId) {
      setDailyEntries((prev) => ({
        ...prev,
        [selectedTeacherId]: { notes: prev[selectedTeacherId]?.notes ?? '', status },
      }));
    }
  };

  // 4. Monthly Statistics Calculation
  const [currentYearNum, currentMonthNum] = useMemo(() => {
    const [yStr, mStr] = currentMonth.split('-');
    return [Number(yStr), Number(mStr)];
  }, [currentMonth]);

  const daysInCurrentMonth = useMemo(() => {
    return new Date(currentYearNum, currentMonthNum, 0).getDate();
  }, [currentYearNum, currentMonthNum]);

  const effectiveDaysInMonth = useMemo(() => {
    let count = 0;
    const activeDays = state.settings.activeDays;
    const dayNames: Day[] = ['Minggu' as Day, 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    for (let d = 1; d <= daysInCurrentMonth; d++) {
      const curDate = new Date(currentYearNum, currentMonthNum - 1, d);
      const dayName = dayNames[curDate.getDay()];
      const dateStr = `${currentYearNum}-${String(currentMonthNum).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isHol = holidays.some((h) => h.date === dateStr);
      const isOfficialRed = Boolean(
        isOfficialRedDate(dateStr, { includeCutiBersama: true, includeKaldikLibur: true }),
      );
      if (curDate.getDay() !== 0 && activeDays.includes(dayName) && !isHol && !isOfficialRed) {
        count++;
      }
    }
    return count > 0 ? count : 24;
  }, [currentYearNum, currentMonthNum, daysInCurrentMonth, holidays, state.settings.activeDays]);

  const holidaysInMonth = useMemo(() => {
    const registered = holidays.filter((h) => h.date.startsWith(currentMonth));
    const official = getOfficialEventsForMonth(currentMonth).filter((e) => e.isRedDate);
    const seen = new Set(registered.map((h) => h.date));
    return [...registered, ...official.filter((o) => !seen.has(o.date))];
  }, [holidays, currentMonth]);

  // Official red dates in active month that haven't been imported to state.holidays yet
  const activeViewMonth = activeTab === 'daily' ? currentDate.slice(0, 7) : currentMonth;
  const unaddedOfficialRedDatesInMonth = useMemo(() => {
    const registeredDates = new Set(holidays.map((h) => h.date));
    return getOfficialEventsForMonth(activeViewMonth).filter(
      (ev) => ev.isRedDate && !registeredDates.has(ev.date),
    );
  }, [activeViewMonth, holidays]);

  // Unadded official red dates in selected catalog year/month for instant 1-click chips inside Tab Hari Libur
  const quickSuggestOfficialEvents = useMemo(() => {
    const registeredDates = new Set(holidays.map((h) => h.date));
    const pool = getOfficialEventsForYear(catalogYear).filter(
      (ev) => ev.isRedDate && !registeredDates.has(ev.date),
    );
    if (catalogMonth !== 'ALL') {
      const mStr = String(catalogMonth).padStart(2, '0');
      const monthMatches = pool.filter((ev) => ev.date.slice(5, 7) === mStr);
      if (monthMatches.length > 0) return monthMatches.slice(0, 3);
    }
    return pool.slice(0, 3);
  }, [catalogYear, catalogMonth, holidays]);

  // Recap Data Calculation across ALL activeTeachers (single month OR multi-month range)
  const recapSummaryAll = useMemo(
    () =>
      computeRangeAttendanceRecap(
        attendanceList,
        activeTeachers,
        currentMonth,
        recapMode === 'range' ? recapEndMonth : undefined,
      ),
    [attendanceList, activeTeachers, currentMonth, recapMode, recapEndMonth],
  );

  const effectiveRecapDays = useMemo(() => {
    if (!recapSummaryAll.isMultiMonth) return effectiveDaysInMonth;
    const activeDays = state.settings.activeDays;
    const dayNames: Day[] = ['Minggu' as Day, 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    let total = 0;
    for (const ym of recapSummaryAll.months) {
      const [yNum, mNum] = ym.split('-').map(Number);
      if (!yNum || !mNum) continue;
      const daysInM = new Date(yNum, mNum, 0).getDate();
      let monthCount = 0;
      for (let d = 1; d <= daysInM; d++) {
        const curDate = new Date(yNum, mNum - 1, d);
        const dayName = dayNames[curDate.getDay()];
        const dateStr = `${yNum}-${String(mNum).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const isHol = holidays.some((h) => h.date === dateStr);
        const isOfficialRed = Boolean(
          isOfficialRedDate(dateStr, { includeCutiBersama: true, includeKaldikLibur: true }),
        );
        if (curDate.getDay() !== 0 && activeDays.includes(dayName) && !isHol && !isOfficialRed) {
          monthCount++;
        }
      }
      total += monthCount > 0 ? monthCount : 24;
    }
    return total;
  }, [recapSummaryAll.isMultiMonth, recapSummaryAll.months, effectiveDaysInMonth, state.settings.activeDays, holidays]);

  const recapDataAll = useMemo(() => {
    return recapSummaryAll.rows.map((r) => ({
      no: r.no,
      teacher: r.teacher,
      hadir: r.hadirOnly,
      izin: r.izin,
      sakit: r.sakit,
      alpa: r.alpa,
      dinas: r.dinas,
      total: r.totalRecorded,
      hasData: r.hasData,
      rate: r.rate,
      predikat: r.predikat,
      monthlyBreakdown: r.monthlyBreakdown,
    }));
  }, [recapSummaryAll]);

  const selectedRecapSet = useMemo(() => new Set(recapSelectedTeachers), [recapSelectedTeachers]);

  const overallAvgRate = useMemo(() => {
    const selectedRowsWithData = recapDataAll.filter(
      (r) => selectedRecapSet.has(r.teacher.id) && r.hasData,
    );
    if (selectedRowsWithData.length === 0) return 0;
    const sum = selectedRowsWithData.reduce((acc, r) => acc + r.rate, 0);
    return Math.round(sum / selectedRowsWithData.length);
  }, [recapDataAll, selectedRecapSet]);

  const recapAnalytics = useMemo(() => {
    const totals = {
      hadir: 0,
      dinas: 0,
      izin: 0,
      sakit: 0,
      alpa: 0,
      totalRecorded: 0,
      disciplineHighCount: 0,
      coachingCount: 0,
      recordedTeachersCount: 0,
    };
    for (const r of recapDataAll) {
      totals.hadir += r.hadir;
      totals.dinas += r.dinas;
      totals.izin += r.izin;
      totals.sakit += r.sakit;
      totals.alpa += r.alpa;
      totals.totalRecorded += r.total;
      if (r.hasData) {
        totals.recordedTeachersCount += 1;
        if (r.rate >= 95) totals.disciplineHighCount += 1;
        if (r.rate < 75) totals.coachingCount += 1;
      }
    }
    const statusData = [
      { key: 'HADIR', label: 'Hadir', count: totals.hadir, fill: '#1B5E43' },
      { key: 'DINAS_LUAR', label: 'Dinas Luar', count: totals.dinas, fill: '#4D7368' },
      { key: 'IZIN', label: 'Izin', count: totals.izin, fill: '#8C6226' },
      { key: 'SAKIT', label: 'Sakit', count: totals.sakit, fill: '#3B5D7D' },
      { key: 'ALPA', label: 'Alpa', count: totals.alpa, fill: '#9E3223' },
    ];
    const monthlyTrendData = recapSummaryAll.monthSummaries.map((mb) => ({
      monthYear: mb.monthYear,
      shortLabel: mb.shortLabel,
      rate: mb.overallAvgRate,
      recordedDaysCount: mb.recordedDaysCount,
      fill: mb.recordedDaysCount > 0 ? '#124037' : '#CFDAD4',
    }));
    const globalAvgRate =
      totals.recordedTeachersCount > 0
        ? Math.round(
            recapDataAll
              .filter((r) => r.hasData)
              .reduce((acc, r) => acc + r.rate, 0) / totals.recordedTeachersCount,
          )
        : 0;

    return {
      totals,
      statusData,
      monthlyTrendData,
      globalAvgRate,
    };
  }, [recapDataAll, recapSummaryAll.monthSummaries]);

  // Contextual Daily Statistics
  const dailyPresentCount = useMemo(() => {
    return activeTeachers.filter((t) => (dailyEntries[t.id]?.status ?? 'HADIR') === 'HADIR').length;
  }, [activeTeachers, dailyEntries]);

  const dailyPermitCount = useMemo(() => {
    return activeTeachers.filter((t) =>
      ['IZIN', 'SAKIT', 'DINAS_LUAR'].includes(dailyEntries[t.id]?.status),
    ).length;
  }, [activeTeachers, dailyEntries]);

  const dailyAbsentCount = useMemo(() => {
    return activeTeachers.filter((t) => dailyEntries[t.id]?.status === 'ALPA').length;
  }, [activeTeachers, dailyEntries]);

  const dailyAttendanceRate = useMemo(() => {
    return activeTeachers.length > 0
      ? Math.round((dailyPresentCount / activeTeachers.length) * 100)
      : 100;
  }, [dailyPresentCount, activeTeachers]);

  // 5. Add / Edit / Delete Holiday
  const handleSaveHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    if (!newHolidayDate || !newHolidayName.trim()) {
      onNotify('Tanggal dan nama hari libur harus diisi.', 'warning');
      return;
    }
    if (editingHolidayId) {
      setIsSaving(true);
      onUpdateState((prev) => ({
        ...prev,
        holidays: (prev.holidays ?? [])
          .map((h) =>
            h.id === editingHolidayId
              ? { ...h, date: newHolidayDate, name: newHolidayName.trim() }
              : h,
          )
          .sort((a, b) => a.date.localeCompare(b.date)),
      }));
      setEditingHolidayId(null);
      setNewHolidayDate('');
      setNewHolidayName('');
      onNotify('Hari libur berhasil diperbarui.', 'success');
      window.setTimeout(() => setIsSaving(false), 350);
      return;
    }
    if (holidays.some((h) => h.date === newHolidayDate)) {
      onNotify('Tanggal ini sudah terdaftar dalam kalender libur madrasah.', 'warning');
      return;
    }
    setIsSaving(true);
    const holiday: Holiday = {
      id: `HOL-${Date.now().toString(36)}`,
      date: newHolidayDate,
      name: newHolidayName.trim(),
    };
    onUpdateState((prev) => ({
      ...prev,
      holidays: [...(prev.holidays ?? []), holiday].sort((a, b) => a.date.localeCompare(b.date)),
    }));
    setNewHolidayDate('');
    setNewHolidayName('');
    onNotify(`Hari libur "${holiday.name}" ditambahkan.`, 'success');
    window.setTimeout(() => setIsSaving(false), 350);
  };

  const handleHolidayDatePickerChange = (dateVal: string) => {
    setNewHolidayDate(dateVal);
    if (!editingHolidayId && dateVal) {
      const match = getOfficialEventByDate(dateVal);
      if (match && !newHolidayName.trim()) {
        setNewHolidayName(match.name);
      }
    }
  };

  const handleStartEditHoliday = (hol: Holiday) => {
    setEditingHolidayId(hol.id);
    setNewHolidayDate(hol.date);
    setNewHolidayName(hol.name);
  };

  const handleCancelEditHoliday = () => {
    setEditingHolidayId(null);
    setNewHolidayDate('');
    setNewHolidayName('');
  };

  const handleDeleteHoliday = (id: string) => {
    if (editingHolidayId === id) {
      handleCancelEditHoliday();
    }
    onUpdateState((prev) => ({
      ...prev,
      holidays: (prev.holidays ?? []).filter((h) => h.id !== id),
    }));
    onNotify('Hari libur dihapus.', 'info');
  };

  const isCurrentDateHoliday = holidays.find((h) => h.date === currentDate);
  const officialCurrentDateEvent = useMemo(() => getOfficialEventByDate(currentDate), [currentDate]);
  const isCurrentDateSunday = useMemo(() => {
    if (!currentDate) return false;
    const [y, m, d] = currentDate.split('-').map(Number);
    return new Date(y, m - 1, d).getDay() === 0;
  }, [currentDate]);
  const recordedForDateSet = useMemo(
    () => new Set(attendanceList.filter((a) => a.date === currentDate).map((a) => a.teacherId)),
    [attendanceList, currentDate],
  );
  const isDateRecorded = recordedForDateSet.size > 0;
  const unrecordedTeachersCount = useMemo(
    () => activeTeachers.filter((t) => !recordedForDateSet.has(t.id)).length,
    [activeTeachers, recordedForDateSet],
  );

  // Filtered & Paginated Daily Teachers
  const filteredDailyTeachers = useMemo(() => {
    return activeTeachers.filter((t) => {
      if (dailySearch.trim()) {
        const query = dailySearch.toLowerCase();
        const matchName = t.name.toLowerCase().includes(query);
        const matchCode = t.code.toLowerCase().includes(query);
        if (!matchName && !matchCode) return false;
      }
      if (dailyStatusFilter !== 'all') {
        const entry = dailyEntries[t.id] ?? { status: 'HADIR' };
        if (dailyStatusFilter === 'PERMIT') {
          if (!['DINAS_LUAR', 'IZIN', 'SAKIT'].includes(entry.status)) return false;
        } else if (entry.status !== dailyStatusFilter) {
          return false;
        }
      }
      return true;
    });
  }, [activeTeachers, dailySearch, dailyStatusFilter, dailyEntries]);

  const totalDailyPages = Math.max(
    1,
    Math.ceil(filteredDailyTeachers.length / (dailyPageSize || 1)),
  );
  const safeDailyPage = Math.min(dailyPage, totalDailyPages);

  const paginatedDailyTeachers = useMemo(() => {
    if (dailyPageSize <= 0) return filteredDailyTeachers;
    const start = (safeDailyPage - 1) * dailyPageSize;
    return filteredDailyTeachers.slice(start, start + dailyPageSize);
  }, [filteredDailyTeachers, safeDailyPage, dailyPageSize]);

  // Full 30-day Mosaic & Filtered Ledger Rows for Tab "Per Guru"
  const teacherMonthDays = useMemo(() => {
    const list: Array<{
      dayNum: number;
      dateStr: string;
      dayName: string;
      isSunday: boolean;
      hol: Holiday | undefined;
      officialHol: OfficialCalendarEvent | undefined;
      record: AttendanceRecord | undefined;
      cfg: (typeof STATUS_CONFIG)[AttendanceStatus] | null;
    }> = [];
    for (let d = 1; d <= daysInCurrentMonth; d++) {
      const dateStr = `${currentYearNum}-${String(currentMonthNum).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const curDate = new Date(currentYearNum, currentMonthNum - 1, d);
      const dayName = new Intl.DateTimeFormat('id-ID', { weekday: 'long' }).format(curDate);
      const isSunday = curDate.getDay() === 0;
      const hol = holidays.find((h) => h.date === dateStr);
      const officialHol = isOfficialRedDate(dateStr, {
        includeCutiBersama: true,
        includeKaldikLibur: true,
      });
      const record = attendanceList.find(
        (a) => a.teacherId === selectedTeacherId && a.date === dateStr,
      );
      list.push({
        dayNum: d,
        dateStr,
        dayName,
        isSunday,
        hol,
        officialHol,
        record,
        cfg: record ? STATUS_CONFIG[record.status] : null,
      });
    }
    return list;
  }, [daysInCurrentMonth, currentYearNum, currentMonthNum, holidays, attendanceList, selectedTeacherId]);

  const ledgerRows = useMemo(() => {
    return teacherMonthDays.filter((item) => {
      const isRed = Boolean(item.hol || item.officialHol);
      if (ledgerFilter === 'workdays' && (item.isSunday || isRed)) return false;
      if (ledgerFilter === 'leaves' && !item.isSunday && !isRed) return false;
      return true;
    });
  }, [teacherMonthDays, ledgerFilter]);

  const totalLedgerPages = Math.max(1, Math.ceil(ledgerRows.length / (ledgerPageSize || 1)));
  const safeLedgerPage = Math.min(ledgerPage, totalLedgerPages);
  const paginatedLedgerRows = useMemo(() => {
    if (ledgerPageSize <= 0) return ledgerRows;
    const start = (safeLedgerPage - 1) * ledgerPageSize;
    return ledgerRows.slice(start, start + ledgerPageSize);
  }, [ledgerRows, safeLedgerPage, ledgerPageSize]);

  // Filtered & Paginated Recap Rows
  const sortedRecapRows = useMemo(() => {
    let rows = [...recapDataAll];
    if (recapSearch.trim()) {
      const q = recapSearch.toLowerCase();
      rows = rows.filter(
        (r) => r.teacher.name.toLowerCase().includes(q) || r.teacher.code.toLowerCase().includes(q),
      );
    }
    rows.sort((a, b) => {
      let diff = 0;
      if (recapSortKey === 'no') diff = a.no - b.no;
      else if (recapSortKey === 'name') diff = a.teacher.name.localeCompare(b.teacher.name);
      else if (recapSortKey === 'rate') diff = a.rate - b.rate;
      else if (recapSortKey === 'hadir') diff = a.hadir - b.hadir;
      return recapSortOrder === 'asc' ? diff : -diff;
    });
    return rows;
  }, [recapDataAll, recapSearch, recapSortKey, recapSortOrder]);

  const totalRecapPages = Math.max(1, Math.ceil(sortedRecapRows.length / (recapPageSize || 1)));
  const safeRecapPage = Math.min(recapPage, totalRecapPages);

  const paginatedRecapRows = useMemo(() => {
    if (recapPageSize <= 0) return sortedRecapRows;
    const start = (safeRecapPage - 1) * recapPageSize;
    return sortedRecapRows.slice(start, start + recapPageSize);
  }, [sortedRecapRows, safeRecapPage, recapPageSize]);

  const validRecapSelectedIds = useMemo(() => {
    const validSet = new Set(activeTeachers.map((t) => t.id));
    return recapSelectedTeachers.filter((id) => validSet.has(id));
  }, [activeTeachers, recapSelectedTeachers]);

  const allVisibleRecapSelected =
    paginatedRecapRows.length > 0 &&
    paginatedRecapRows.every((r) => selectedRecapSet.has(r.teacher.id));
  const someVisibleRecapSelected =
    paginatedRecapRows.some((r) => selectedRecapSet.has(r.teacher.id)) && !allVisibleRecapSelected;

  const toggleAllVisibleRecap = () => {
    setRecapBulkEngaged(true);
    setAttBulkConfirmDelete(false);
    setAttBulkStatusMode(false);
    if (allVisibleRecapSelected) {
      const visibleIds = new Set(paginatedRecapRows.map((r) => r.teacher.id));
      setRecapSelectedTeachers((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      setRecapSelectedTeachers((prev) => {
        const next = new Set(prev);
        for (const r of paginatedRecapRows) next.add(r.teacher.id);
        return Array.from(next);
      });
    }
  };

  const toggleSingleRecapTeacher = (id: string) => {
    setRecapBulkEngaged(true);
    setAttBulkConfirmDelete(false);
    setAttBulkStatusMode(false);
    setRecapSelectedTeachers((prev) =>
      prev.includes(id) ? prev.filter((tId) => tId !== id) : [...prev, id],
    );
  };

  // --- Daily Table Bulk Selection & Handlers ---
  const validDailySelectedIds = useMemo(() => {
    const activeIdSet = new Set(activeTeachers.map((t) => t.id));
    return dailySelectedIds.filter((id) => activeIdSet.has(id));
  }, [activeTeachers, dailySelectedIds]);
  const dailySelectedSet = useMemo(() => new Set(validDailySelectedIds), [validDailySelectedIds]);
  const isAllDailyPageSelected =
    paginatedDailyTeachers.length > 0 &&
    paginatedDailyTeachers.every((t) => dailySelectedSet.has(t.id));
  const isSomeDailyPageSelected =
    paginatedDailyTeachers.some((t) => dailySelectedSet.has(t.id)) && !isAllDailyPageSelected;

  const toggleDailySelectPage = () => {
    setAttBulkConfirmDelete(false);
    setAttBulkStatusMode(false);
    const pageIds = paginatedDailyTeachers.map((t) => t.id);
    if (isAllDailyPageSelected) {
      const pageSet = new Set(pageIds);
      setDailySelectedIds((prev) => prev.filter((id) => !pageSet.has(id)));
    } else {
      setDailySelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const toggleDailySelectOne = useCallback((id: string) => {
    setAttBulkConfirmDelete(false);
    setAttBulkStatusMode(false);
    setDailySelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }, []);

  const handleDailyStatusChange = useCallback((teacherId: string, status: AttendanceStatus) => {
    setDailyEntries((prev) => ({
      ...prev,
      [teacherId]: { ...(prev[teacherId] ?? { status: 'HADIR', notes: '' }), status },
    }));
    setDailyDirty(true);
  }, []);

  const handleDailyNoteChange = useCallback((teacherId: string, notes: string) => {
    setDailyEntries((prev) => ({
      ...prev,
      [teacherId]: { ...(prev[teacherId] ?? { status: 'HADIR', notes: '' }), notes },
    }));
    setDailyDirty(true);
  }, []);

  const handleDailyBulkStatus = (status: AttendanceStatus) => {
    if (validDailySelectedIds.length === 0) return;
    const idSet = new Set(validDailySelectedIds);
    const nextEntries = { ...dailyEntries };
    for (const id of validDailySelectedIds) {
      nextEntries[id] = { ...(nextEntries[id] ?? { status: 'HADIR', notes: '' }), status };
    }
    setDailyEntries(nextEntries);
    onUpdateState((prev) => {
      const remaining = (prev.attendance ?? []).filter(
        (a) => !(a.date === currentDate && idSet.has(a.teacherId)),
      );
      const updatedRecords: AttendanceRecord[] = validDailySelectedIds.map((teacherId) => ({
        id: `ATT-${currentDate}-${teacherId}`,
        date: currentDate,
        teacherId,
        status,
        notes: nextEntries[teacherId]?.notes ?? '',
        recordedAt: new Date().toISOString(),
      }));
      return { ...prev, attendance: [...remaining, ...updatedRecords] };
    });
    setDailyDirty(false);
    onNotify(
      `Status ${validDailySelectedIds.length} pendidik terpilih diubah ke "${STATUS_CONFIG[status].label}" (${formatCompactDate(currentDate)}).`,
      'success',
    );
    setDailySelectedIds([]);
    setAttBulkStatusMode(false);
    setAttBulkConfirmDelete(false);
  };

  const handleDailyBulkExportCsv = () => {
    if (validDailySelectedIds.length === 0) return;
    const selectedList = activeTeachers.filter((t) => dailySelectedSet.has(t.id));
    const rows: string[][] = [
      ['No', 'Kode', 'Nama Pendidik', 'NIP/NPK', 'Jabatan', 'Tanggal', 'Status', 'Catatan'],
    ];
    selectedList.forEach((t, idx) => {
      const entry = dailyEntries[t.id] ?? { status: 'HADIR' as AttendanceStatus, notes: '' };
      rows.push([
        String(idx + 1),
        t.code,
        t.name,
        t.nip ?? '-',
        t.roleTitle ?? 'Guru Mapel',
        currentDate,
        STATUS_CONFIG[entry.status].label,
        entry.notes || '-',
      ]);
    });
    downloadAttendanceCsv(rows, `SAKALA-presensi-harian-${currentDate}-terpilih.csv`);
    onNotify(`${selectedList.length} data presensi harian terpilih berhasil diekspor ke CSV.`, 'success');
  };

  const handleDailyBulkDelete = () => {
    if (validDailySelectedIds.length === 0) return;
    const idSet = new Set(validDailySelectedIds);
    const nextEntries = { ...dailyEntries };
    for (const id of validDailySelectedIds) {
      nextEntries[id] = { status: 'HADIR', notes: '' };
    }
    setDailyEntries(nextEntries);
    onUpdateState((prev) => ({
      ...prev,
      attendance: (prev.attendance ?? []).filter(
        (a) => !(a.date === currentDate && idSet.has(a.teacherId)),
      ),
    }));
    setDailyDirty(false);
    onNotify(
      `Catatan presensi ${validDailySelectedIds.length} pendidik pada ${formatCompactDate(currentDate)} berhasil dihapus.`,
      'info',
    );
    setDailySelectedIds([]);
    setAttBulkConfirmDelete(false);
    setAttBulkStatusMode(false);
  };

  // --- Teacher Ledger Bulk Selection & Handlers ---
  const validLedgerSelectedDates = useMemo(() => {
    const validSet = new Set(ledgerRows.map((r) => r.dateStr));
    return ledgerSelectedDates.filter((d) => validSet.has(d));
  }, [ledgerRows, ledgerSelectedDates]);
  const ledgerSelectedSet = useMemo(() => new Set(validLedgerSelectedDates), [validLedgerSelectedDates]);
  const isAllLedgerPageSelected =
    paginatedLedgerRows.length > 0 &&
    paginatedLedgerRows.every((r) => ledgerSelectedSet.has(r.dateStr));
  const isSomeLedgerPageSelected =
    paginatedLedgerRows.some((r) => ledgerSelectedSet.has(r.dateStr)) && !isAllLedgerPageSelected;

  const toggleLedgerSelectPage = () => {
    setAttBulkConfirmDelete(false);
    setAttBulkStatusMode(false);
    const pageDates = paginatedLedgerRows.map((r) => r.dateStr);
    if (isAllLedgerPageSelected) {
      const pageSet = new Set(pageDates);
      setLedgerSelectedDates((prev) => prev.filter((d) => !pageSet.has(d)));
    } else {
      setLedgerSelectedDates((prev) => Array.from(new Set([...prev, ...pageDates])));
    }
  };

  const toggleLedgerSelectOne = (dateStr: string) => {
    setAttBulkConfirmDelete(false);
    setAttBulkStatusMode(false);
    setLedgerSelectedDates((prev) =>
      prev.includes(dateStr) ? prev.filter((d) => d !== dateStr) : [...prev, dateStr],
    );
  };

  const handleLedgerBulkStatus = (status: AttendanceStatus) => {
    if (validLedgerSelectedDates.length === 0 || !selectedTeacherId) return;
    const dateSet = new Set(validLedgerSelectedDates);
    onUpdateState((prev) => {
      const remaining = (prev.attendance ?? []).filter(
        (a) => !(a.teacherId === selectedTeacherId && dateSet.has(a.date)),
      );
      const added: AttendanceRecord[] = validLedgerSelectedDates.map((d) => ({
        id: `ATT-${d}-${selectedTeacherId}`,
        date: d,
        teacherId: selectedTeacherId,
        status,
        recordedAt: new Date().toISOString(),
      }));
      return { ...prev, attendance: [...remaining, ...added] };
    });
    onNotify(
      `Status ${validLedgerSelectedDates.length} tanggal terpilih diubah menjadi "${STATUS_CONFIG[status].label}".`,
      'success',
    );
    setLedgerSelectedDates([]);
    setAttBulkStatusMode(false);
    setAttBulkConfirmDelete(false);
  };

  const handleLedgerBulkExportCsv = () => {
    if (validLedgerSelectedDates.length === 0) return;
    const rowsSelected = ledgerRows.filter((r) => ledgerSelectedSet.has(r.dateStr));
    const rows: string[][] = [
      ['Tanggal', 'Hari', 'Keterangan Kalender', 'Pendidik', 'Status', 'Catatan'],
    ];
    for (const item of rowsSelected) {
      rows.push([
        item.dateStr,
        item.dayName,
        item.hol?.name || item.officialHol?.name || (item.isSunday ? 'Hari Minggu' : 'Hari KBM'),
        selectedTeacherObj?.name ?? '-',
        item.cfg?.label ?? (item.isSunday || item.hol || item.officialHol ? 'Libur' : 'Belum diisi'),
        item.record?.notes ?? '-',
      ]);
    }
    const safeCode = selectedTeacherObj?.code || 'guru';
    downloadAttendanceCsv(rows, `SAKALA-ledger-${safeCode}-${currentMonth}-terpilih.csv`);
    onNotify(`${rowsSelected.length} baris riwayat presensi terpilih berhasil diekspor ke CSV.`, 'success');
  };

  const handleLedgerBulkDelete = () => {
    if (validLedgerSelectedDates.length === 0 || !selectedTeacherId) return;
    const dateSet = new Set(validLedgerSelectedDates);
    onUpdateState((prev) => ({
      ...prev,
      attendance: (prev.attendance ?? []).filter(
        (a) => !(a.teacherId === selectedTeacherId && dateSet.has(a.date)),
      ),
    }));
    onNotify(
      `${validLedgerSelectedDates.length} catatan presensi terpilih berhasil dihapus.`,
      'info',
    );
    setLedgerSelectedDates([]);
    setAttBulkConfirmDelete(false);
    setAttBulkStatusMode(false);
  };

  // --- Recap Bulk Actions (Status Aktif Guru, Ekspor CSV Terpilih, Hapus Catatan Bulan Terpilih) ---
  const handleRecapBulkToggleActive = (nextActive: boolean) => {
    if (validRecapSelectedIds.length === 0) return;
    const idSet = new Set(validRecapSelectedIds);
    onUpdateState((prev) => ({
      ...prev,
      teachers: prev.teachers.map((t) => (idSet.has(t.id) ? { ...t, isActive: nextActive } : t)),
    }));
    onNotify(
      `Status ${validRecapSelectedIds.length} pendidik terpilih diubah menjadi ${nextActive ? 'Aktif' : 'Nonaktif'}.`,
      'success',
    );
    setRecapBulkEngaged(false);
    setAttBulkStatusMode(false);
    setAttBulkConfirmDelete(false);
  };

  const handleRecapBulkExportCsv = () => {
    if (validRecapSelectedIds.length === 0) return;
    const idSet = new Set(validRecapSelectedIds);
    const rowsSelected = sortedRecapRows.filter((r) => idSet.has(r.teacher.id));
    const extraMonthHeaders = recapSummaryAll.isMultiMonth
      ? recapSummaryAll.monthSummaries.map((m) => `${m.shortLabel} (%)`)
      : [];
    const rows: string[][] = [
      [
        'No',
        'Kode',
        'Nama Pendidik',
        'NIP/NPK',
        ...extraMonthHeaders,
        'Hadir',
        'Dinas Luar',
        'Sakit',
        'Izin',
        'Alpa',
        'H+DL',
        'Target Hari',
        'Kehadiran (%)',
      ],
    ];
    rowsSelected.forEach((r) => {
      const monthCells = recapSummaryAll.isMultiMonth
        ? recapSummaryAll.monthSummaries.map((m) => {
            const b = r.monthlyBreakdown[m.monthYear];
            return b?.hasData ? `${b.rate}%` : '-';
          })
        : [];
      rows.push([
        String(r.no),
        r.teacher.code,
        r.teacher.name,
        r.teacher.nip ?? '-',
        ...monthCells,
        String(r.hadir),
        String(r.dinas),
        String(r.sakit),
        String(r.izin),
        String(r.alpa),
        String(r.hadir + r.dinas),
        String(effectiveRecapDays),
        `${r.rate}%`,
      ]);
    });
    const periodSlug = recapSummaryAll.isMultiMonth
      ? `${recapSummaryAll.startMonth}_sd_${recapSummaryAll.endMonth}`
      : currentMonth;
    downloadAttendanceCsv(rows, `SAKALA-rekap-presensi-${periodSlug}-terpilih.csv`);
    onNotify(`${rowsSelected.length} data rekap pendidik terpilih berhasil diekspor ke CSV.`, 'success');
  };

  const handleRecapBulkDelete = () => {
    if (validRecapSelectedIds.length === 0) return;
    const idSet = new Set(validRecapSelectedIds);
    const monthSet = new Set(recapSummaryAll.months);
    onUpdateState((prev) => ({
      ...prev,
      attendance: (prev.attendance ?? []).filter(
        (a) => !(monthSet.has(a.date.slice(0, 7)) && idSet.has(a.teacherId)),
      ),
    }));
    onNotify(
      `Catatan presensi periode ${recapSummaryAll.periodLabel} untuk ${validRecapSelectedIds.length} pendidik terpilih berhasil dihapus.`,
      'info',
    );
    setRecapBulkEngaged(false);
    setAttBulkConfirmDelete(false);
    setAttBulkStatusMode(false);
  };

  // Filtered & Paginated Registered Holidays
  const filteredHolidays = useMemo(() => {
    let list = holidays;
    if (catalogMonth !== 'ALL') {
      const ymPrefix = `${catalogYear}-${String(catalogMonth).padStart(2, '0')}`;
      const monthMatches = list.filter((h) => h.date.startsWith(ymPrefix));
      // Only filter registered holidays if searching isn't set AND user clicked a month? Keep all if search is active, or show all filtered cleanly
      if (!holidaySearch.trim() && monthMatches.length > 0) {
        list = monthMatches;
      }
    }
    if (!holidaySearch.trim()) return list;
    const q = holidaySearch.toLowerCase();
    return holidays.filter((h) => h.name.toLowerCase().includes(q) || h.date.includes(q));
  }, [holidays, holidaySearch, catalogMonth, catalogYear]);

  const totalHolidayPages = Math.max(
    1,
    Math.ceil(filteredHolidays.length / (holidayPageSize || 1)),
  );
  const safeHolidayPage = Math.min(holidayPage, totalHolidayPages);

  const paginatedHolidays = useMemo(() => {
    if (holidayPageSize <= 0) return filteredHolidays;
    const start = (safeHolidayPage - 1) * holidayPageSize;
    return filteredHolidays.slice(start, start + holidayPageSize);
  }, [filteredHolidays, safeHolidayPage, holidayPageSize]);

  // --- Holiday Table Bulk Selection & Handlers ---
  const validHolidaySelectedIds = useMemo(() => {
    const holSet = new Set(holidays.map((h) => h.id));
    return holidaySelectedIds.filter((id) => holSet.has(id));
  }, [holidays, holidaySelectedIds]);
  const holidaySelectedSet = useMemo(() => new Set(validHolidaySelectedIds), [validHolidaySelectedIds]);
  const isAllHolidayPageSelected =
    paginatedHolidays.length > 0 &&
    paginatedHolidays.every((h) => holidaySelectedSet.has(h.id));
  const isSomeHolidayPageSelected =
    paginatedHolidays.some((h) => holidaySelectedSet.has(h.id)) && !isAllHolidayPageSelected;

  const toggleHolidaySelectPage = () => {
    setAttBulkConfirmDelete(false);
    setAttBulkStatusMode(false);
    const pageIds = paginatedHolidays.map((h) => h.id);
    if (isAllHolidayPageSelected) {
      const pageSet = new Set(pageIds);
      setHolidaySelectedIds((prev) => prev.filter((id) => !pageSet.has(id)));
    } else {
      setHolidaySelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const toggleHolidaySelectOne = (id: string) => {
    setAttBulkConfirmDelete(false);
    setAttBulkStatusMode(false);
    setHolidaySelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleHolidayBulkExportCsv = () => {
    if (validHolidaySelectedIds.length === 0) return;
    const selectedList = holidays.filter((h) => holidaySelectedSet.has(h.id));
    const rows: string[][] = [['Tanggal', 'Hari', 'Nama Hari Libur']];
    for (const h of selectedList) {
      rows.push([h.date, formatLocalDate(h.date), h.name]);
    }
    downloadAttendanceCsv(rows, `SAKALA-hari-libur-terpilih-${catalogYear}.csv`);
    onNotify(`${selectedList.length} hari libur terpilih berhasil diekspor ke CSV.`, 'success');
  };

  const handleHolidayBulkDelete = () => {
    if (validHolidaySelectedIds.length === 0) return;
    const idSet = new Set(validHolidaySelectedIds);
    if (editingHolidayId && idSet.has(editingHolidayId)) {
      handleCancelEditHoliday();
    }
    onUpdateState((prev) => ({
      ...prev,
      holidays: (prev.holidays ?? []).filter((h) => !idSet.has(h.id)),
    }));
    onNotify(`${validHolidaySelectedIds.length} hari libur terpilih berhasil dihapus.`, 'info');
    setHolidaySelectedIds([]);
    setAttBulkConfirmDelete(false);
    setAttBulkStatusMode(false);
  };

  // Month event counts for the 12-month quick-jump strip
  const catalogMonthCounts = useMemo(() => {
    const counts = Array(12).fill(0) as number[];
    const allForYear = getOfficialEventsForYear(catalogYear).filter((e) =>
      catalogFilter === 'ALL' ? true : e.category === catalogFilter,
    );
    for (const ev of allForYear) {
      const mIdx = Number(ev.date.slice(5, 7)) - 1;
      if (mIdx >= 0 && mIdx < 12) counts[mIdx]++;
    }
    return counts;
  }, [catalogYear, catalogFilter]);

  // Official Calendar Catalog for Selected Year, Category & Month
  const catalogEvents = useMemo(() => {
    let events = getOfficialEventsForYear(catalogYear);
    if (catalogFilter !== 'ALL') {
      events = events.filter((e) => e.category === catalogFilter);
    }
    if (catalogMonth !== 'ALL') {
      const mStr = String(catalogMonth).padStart(2, '0');
      events = events.filter((e) => e.date.slice(5, 7) === mStr);
    }
    return events;
  }, [catalogYear, catalogFilter, catalogMonth]);

  const groupedCatalogEvents = useMemo(() => {
    const groups = new Map<string, OfficialCalendarEvent[]>();
    for (const ev of catalogEvents) {
      const ym = ev.date.slice(0, 7);
      const bucket = groups.get(ym);
      if (bucket) bucket.push(ev);
      else groups.set(ym, [ev]);
    }
    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [catalogEvents]);

  const unaddedCatalogEventsInYear = useMemo(() => {
    const registeredSet = new Set(holidays.map((h) => h.date));
    return getOfficialEventsForYear(catalogYear).filter(
      (e) => e.isRedDate && e.category === 'NASIONAL' && !registeredSet.has(e.date),
    );
  }, [catalogYear, holidays]);

  const detectedOfficialManualDate = useMemo(
    () => (newHolidayDate ? getOfficialEventByDate(newHolidayDate) : undefined),
    [newHolidayDate],
  );

  const selectedTeacherObj = useMemo(
    () => activeTeachers.find((t) => t.id === selectedTeacherId) ?? activeTeachers[0],
    [activeTeachers, selectedTeacherId],
  );

  const selectedTeacherMonthSummary = useMemo(() => {
    const recs = attendanceList.filter(
      (a) => a.teacherId === selectedTeacherId && a.date.startsWith(currentMonth),
    );
    return {
      hadir: recs.filter((r) => r.status === 'HADIR').length,
      dinas: recs.filter((r) => r.status === 'DINAS_LUAR').length,
      izin: recs.filter((r) => r.status === 'IZIN').length,
      sakit: recs.filter((r) => r.status === 'SAKIT').length,
      alpa: recs.filter((r) => r.status === 'ALPA').length,
    };
  }, [attendanceList, selectedTeacherId, currentMonth]);

  // Composition ratios for Luxury Footbar hairline strip
  const dailyTotal = Math.max(1, activeTeachers.length);
  const dailyHadirPct = (dailyPresentCount / dailyTotal) * 100;
  const dailyPermitPct = (dailyPermitCount / dailyTotal) * 100;
  const dailyAlpaPct = (dailyAbsentCount / dailyTotal) * 100;

  const teacherTotalDays = Math.max(
    1,
    selectedTeacherMonthSummary.hadir +
      selectedTeacherMonthSummary.dinas +
      selectedTeacherMonthSummary.izin +
      selectedTeacherMonthSummary.sakit +
      selectedTeacherMonthSummary.alpa,
  );
  const teacherHadirPct =
    ((selectedTeacherMonthSummary.hadir + selectedTeacherMonthSummary.dinas) / teacherTotalDays) *
    100;
  const teacherPermitPct =
    ((selectedTeacherMonthSummary.izin + selectedTeacherMonthSummary.sakit) / teacherTotalDays) *
    100;
  const teacherAlpaPct = (selectedTeacherMonthSummary.alpa / teacherTotalDays) * 100;

  const shouldReduceMotion = useReducedMotion();

  // SVG Ring progress math
  const ringPercent = activeTab === 'daily' ? dailyAttendanceRate : overallAvgRate;
  const ringRadius = 18;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.min(100, Math.max(0, ringPercent)) / 100);

  return (
    <div className="attendance-screen">
      {/* A. Unified Editorial Header */}
      <EditorialPageHeader
        kicker="PRESENSI PENDIDIK"
        title="Presensi Guru"
        subtitle="Catat kehadiran harian dan rekap bulanan guru."
        meta={
          <>
            <TelemetrySpecPill>Periode {activeViewMonth}</TelemetrySpecPill>
            <TelemetrySpecPill showDot tone="emerald">
              {activeTeachers.length} Pendidik Aktif
            </TelemetrySpecPill>
            <TelemetrySpecPill>{holidays.length} Hari Libur</TelemetrySpecPill>
          </>
        }
        ruleInfo={{
          title: 'Aturan Presensi & Kalender',
          items: [
            'Presensi massal otomatis melewati hari libur nasional, cuti bersama, dan kalender Kemenag.',
            'Status kehadiran mendukung Hadir, Dinas Luar, Izin, Sakit, dan Alpa.',
            'Rekap bulanan dapat diekspor menjadi laporan PDF resmi A4 / F4.',
          ],
        }}
        secondaryAction={{
          label: 'Kalender Kemenag',
          icon: <CalendarCheck2 size={15} strokeWidth={1.5} />,
          onClick: () => {
            setActiveTab('holidays');
            setHolidayPage(1);
          },
          title: 'Lihat daftar hari libur Kemenag 2025–2028',
        }}
        primaryAction={{
          label: 'Ekspor PDF Resmi',
          icon: <Download size={15} strokeWidth={1.5} />,
          onClick: () => setPdfModalOpen(true),
          title: 'Cetak laporan resmi rekap kehadiran A4 / F4',
        }}
      />

      {/* B. KPI Cards (Diselaraskan dengan Desain Beban Guru) */}
      <div className="stat-grid" role="region" aria-label="Ringkasan statistik presensi guru">
        {activeTab === 'daily' ? (
          <>
            <KpiMotionCard key="att-daily-0" className="stat-card tone-teal" index={0}>
              <div className="stat-top">
                <span>Guru Hadir Hari Ini</span>
                <div className="stat-icon" aria-hidden="true">
                  <UserCheck size={17} />
                </div>
              </div>
              <div className="stat-value-row">
                <strong>
                  <KpiAnimatedNumber value={dailyPresentCount} />
                </strong>
                <span className="stat-unit">/ {activeTeachers.length} guru</span>
              </div>
              <div className="stat-sub">{formatCompactDate(currentDate)}</div>
            </KpiMotionCard>

            <KpiMotionCard key="att-daily-1" className="stat-card tone-sand" index={1}>
              <div className="stat-top">
                <span>Tingkat Kehadiran</span>
                <div className="stat-icon" aria-hidden="true">
                  <svg width="24" height="24" viewBox="0 0 46 46">
                    <circle cx="23" cy="23" r={ringRadius} fill="none" stroke="rgba(23, 61, 50, 0.16)" strokeWidth="4.5" />
                    <motion.circle
                      cx="23"
                      cy="23"
                      r={ringRadius}
                      fill="none"
                      stroke={
                        dailyAttendanceRate >= 90
                          ? '#173D32'
                          : dailyAttendanceRate >= 75
                          ? '#74551D'
                          : '#8F2D24'
                      }
                      strokeWidth="4.5"
                      strokeDasharray={ringCircumference}
                      strokeLinecap="round"
                      transform="rotate(-90 23 23)"
                      initial={shouldReduceMotion ? false : { strokeDashoffset: ringCircumference }}
                      animate={{ strokeDashoffset: ringOffset }}
                      transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.68, ease: [0.16, 1, 0.3, 1] }}
                    />
                  </svg>
                </div>
              </div>
              <div className="stat-value-row">
                <strong>
                  <KpiAnimatedNumber value={dailyAttendanceRate} suffix="%" />
                </strong>
                <span className="stat-unit">hadir</span>
              </div>
              <div className="stat-sub">Rasio kehadiran pendidik aktif</div>
            </KpiMotionCard>

            <KpiMotionCard key="att-daily-2" className="stat-card tone-blue" index={2}>
              <div className="stat-top">
                <span>Dinas Luar / Izin / Sakit</span>
                <div className="stat-icon" aria-hidden="true">
                  <BookOpen size={17} />
                </div>
              </div>
              <div className="stat-value-row">
                <strong>
                  <KpiAnimatedNumber value={dailyPermitCount} />
                </strong>
                <span className="stat-unit">guru</span>
              </div>
              <div className="stat-sub">Pendidik dengan keterangan resmi</div>
            </KpiMotionCard>

            <KpiMotionCard
              key="att-daily-3"
              className="stat-card tone-rose"
              index={3}
            >
              <div className="stat-top">
                <span>Tanpa Keterangan (Alpa)</span>
                <div className="stat-icon" aria-hidden="true">
                  {dailyAbsentCount > 0 ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}
                </div>
              </div>
              <div className="stat-value-row">
                <strong>
                  <KpiAnimatedNumber value={dailyAbsentCount} />
                </strong>
                <span className="stat-unit">guru</span>
              </div>
              <div className="stat-sub">
                {dailyAbsentCount === 0 ? 'Tertib seluruh pendidik' : 'Perlu tindak lanjut'}
              </div>
            </KpiMotionCard>
          </>
        ) : (
          <>
            <KpiMotionCard key="att-recap-0" className="stat-card tone-teal" index={0}>
              <div className="stat-top">
                <span>Pendidik Terpilih</span>
                <div className="stat-icon" aria-hidden="true">
                  <Users size={17} />
                </div>
              </div>
              <div className="stat-value-row">
                <strong>
                  <KpiAnimatedNumber value={recapSelectedTeachers.length} />
                </strong>
                <span className="stat-unit">/ {activeTeachers.length} guru</span>
              </div>
              <div className="stat-sub">Siap direkap &amp; ekspor PDF</div>
            </KpiMotionCard>

            <KpiMotionCard key="att-recap-1" className="stat-card tone-sand" index={1}>
              <div className="stat-top">
                <span>Hari Efektif KBM</span>
                <div className="stat-icon" aria-hidden="true">
                  <CalendarDays size={17} />
                </div>
              </div>
              <div className="stat-value-row">
                <strong>
                  <KpiAnimatedNumber value={effectiveDaysInMonth} />
                </strong>
                <span className="stat-unit">hari</span>
              </div>
              <div className="stat-sub">Periode {currentMonth}</div>
            </KpiMotionCard>

            <KpiMotionCard key="att-recap-2" className="stat-card tone-blue" index={2}>
              <div className="stat-top">
                <span>Rata-rata Kehadiran</span>
                <div className="stat-icon" aria-hidden="true">
                  <svg width="24" height="24" viewBox="0 0 46 46">
                    <circle cx="23" cy="23" r={ringRadius} fill="none" stroke="rgba(255, 255, 255, 0.22)" strokeWidth="4.5" />
                    <motion.circle
                      cx="23"
                      cy="23"
                      r={ringRadius}
                      fill="none"
                      stroke={
                        overallAvgRate >= 90 ? '#E4EFEA' : overallAvgRate >= 75 ? '#A8C8BA' : '#FCA5A5'
                      }
                      strokeWidth="4.5"
                      strokeDasharray={ringCircumference}
                      strokeLinecap="round"
                      transform="rotate(-90 23 23)"
                      initial={shouldReduceMotion ? false : { strokeDashoffset: ringCircumference }}
                      animate={{ strokeDashoffset: ringOffset }}
                      transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.68, ease: [0.16, 1, 0.3, 1] }}
                    />
                  </svg>
                </div>
              </div>
              <div className="stat-value-row">
                <strong>
                  <KpiAnimatedNumber value={overallAvgRate} suffix="%" />
                </strong>
                <span className="stat-unit">akumulasi</span>
              </div>
              <div className="stat-sub">Akumulasi pendidik terpilih</div>
            </KpiMotionCard>

            <KpiMotionCard key="att-recap-3" className="stat-card tone-rose" index={3}>
              <div className="stat-top">
                <span>Tanggal Merah Bulan Ini</span>
                <div className="stat-icon" aria-hidden="true">
                  <Calendar size={17} />
                </div>
              </div>
              <div className="stat-value-row">
                <strong>
                  <KpiAnimatedNumber value={holidaysInMonth.length} />
                </strong>
                <span className="stat-unit">hari</span>
              </div>
              <div className="stat-sub">Libur madrasah &amp; nasional</div>
            </KpiMotionCard>
          </>
        )}
      </div>

      {/* C. Sub-navigasi Tugas (Segmented Navigation) */}
      <JewelSegmentedBar
        rightSlot={
          <ViewCounterCapsule className="s5-tabs-meta-strip" ariaLabel="Ringkasan periode presensi">
            <span>Periode <strong>{activeViewMonth}</strong></span>
            <span className="s5-counter-divider" aria-hidden="true" />
            <span>{activeTeachers.length} Pendidik Aktif</span>
          </ViewCounterCapsule>
        }
      >
        <JewelSegmentedControl<AttendanceTab>
          ariaLabel="Sub-navigasi Presensi Guru"
          layoutId="attendanceTabPill"
          className="s5-segmented-nav"
          tabClassName="s5-segmented-btn"
          activeClassName="active"
          activeId={activeTab}
          onChange={(tab) => {
            switchTabSafe(tab);
            if (tab === 'daily') setDailyPage(1);
            else if (tab === 'teacher') setLedgerPage(1);
            else if (tab === 'recap') setRecapPage(1);
            else if (tab === 'holidays') setHolidayPage(1);
          }}
          items={[
            { id: 'daily', label: 'Harian', icon: <CalendarDays size={15} /> },
            { id: 'monthly', label: 'Massal Bulanan', icon: <Calendar size={15} /> },
            { id: 'teacher', label: 'Per Guru', icon: <Users size={15} /> },
            { id: 'recap', label: 'Rekap & PDF', icon: <UserCheck size={15} /> },
            {
              id: 'holidays',
              label: 'Hari Libur',
              icon: <Clock size={15} />,
              count: holidays.length,
            },
          ]}
        />
      </JewelSegmentedBar>

      {/* Proactive Smart National Holiday & Kaldik Kemenag Banner (with direct 1-click chips) */}
      {unaddedOfficialRedDatesInMonth.length > 0 && activeTab !== 'holidays' && (
        <div className="s5-holiday-alert-banner kemenag">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px 10px', flex: 1, minWidth: '260px', flexWrap: 'wrap' }}>
            <div className="s5-att-kpi-icon gold" style={{ width: '28px', height: '28px', flexShrink: 0 }}>
              <BellRing size={14} />
            </div>
            <strong style={{ fontSize: '0.78125rem', color: '#5F4311' }}>
              {unaddedOfficialRedDatesInMonth.length} Tanggal Merah ({activeViewMonth}):
            </strong>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {unaddedOfficialRedDatesInMonth.slice(0, 2).map((ev) => (
                <button
                  key={ev.date}
                  type="button"
                  className="s5-quick-red-chip"
                  onClick={() => handleQuickToggleOfficialEvent(ev)}
                  data-s5-tooltip={`${ev.decree} · Klik untuk menambahkan langsung`}
                >
                  <Plus size={12} />
                  <span>
                    {formatCompactDate(ev.date)} · {ev.name}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="button button-secondary button-sm"
              onClick={() =>
                handleBatchImportHolidays(
                  unaddedOfficialRedDatesInMonth,
                  `Bulan ${activeViewMonth}`,
                )
              }
            >
              <CheckCircle2 size={14} /> Tambah Semua ({unaddedOfficialRedDatesInMonth.length})
            </button>
            <button
              type="button"
              className="button button-quiet button-sm"
              onClick={() => {
                setCatalogYear(Number(activeViewMonth.slice(0, 4)) || 2026);
                setCatalogMonth(Number(activeViewMonth.slice(5, 7)) || 'ALL');
                setActiveTab('holidays');
              }}
            >
              Buka Katalog
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 1: INPUT HARIAN                                                       */}
      {/* ========================================================================= */}
      {activeTab === 'daily' && (
        <div className="s5-att-panel">
          <div className="s5-att-panel-header">
            <div>
              <div className="s5-page-kicker">PRESENSI HARIAN</div>
              <h3 style={{ margin: '0.25rem 0 0', fontSize: '1.0625rem', color: '#0B2923', fontWeight: 700 }}>
                Pencatatan Kehadiran Pendidik
              </h3>
            </div>
            <button
              type="button"
              className="button button-secondary"
              onClick={handleSetAllPresent}
              data-s5-tooltip="Setel seluruh pendidik aktif menjadi Hadir"
              style={{ height: '38px' }}
            >
              <CheckCircle2 size={14} /> Set Semua Hadir
            </button>
          </div>

          {/* Contextual Date Stepper & Quick Filter Toolbar */}
          <div className="s5-att-toolbar">
            <div className="s5-field-chip">
              <label htmlFor="daily-date">Tanggal</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <button
                  type="button"
                  className="s5-date-stepper-btn"
                  onClick={() => {
                    setCurrentDate(shiftIsoDate(currentDate, -1));
                    setDailyPage(1);
                  }}
                  data-s5-tooltip="Hari sebelumnya"
                  aria-label="Hari sebelumnya"
                >
                  <ChevronLeft size={15} />
                </button>
                <div className="s5-input-shell">
                  <CalendarDays size={14} color="#124037" />
                  <input
                    id="daily-date"
                    type="date"
                    value={currentDate}
                    onChange={(e) => {
                      setCurrentDate(e.target.value);
                      setDailyPage(1);
                    }}
                  />
                </div>
                <button
                  type="button"
                  className="s5-date-stepper-btn"
                  onClick={() => {
                    setCurrentDate(shiftIsoDate(currentDate, 1));
                    setDailyPage(1);
                  }}
                  data-s5-tooltip="Hari berikutnya"
                  aria-label="Hari berikutnya"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>

            <div className="s5-field-chip" style={{ flex: '0 1 auto' }}>
              <label htmlFor="daily-search">Cari Guru</label>
              <ExpandableSearchBar
                id="daily-search"
                size="sm"
                ariaLabel="Cari Guru Harian"
                placeholder="Nama atau kode guru…"
                value={dailySearch}
                onChange={(val) => {
                  setDailySearch(val);
                  setDailyPage(1);
                }}
              />
            </div>

            <div className="s5-field-chip">
              <label>Filter Cepat</label>
              <div className="s5-jewel-seg-scroll">
                <JewelSegmentedControl<string>
                  ariaLabel="Filter status kehadiran"
                  roleMode="radiogroup"
                  size="sm"
                  activeId={dailyStatusFilter}
                  onChange={(id) => {
                    setDailyStatusFilter(id);
                    setDailyPage(1);
                  }}
                  items={[
                    { id: 'all', label: 'Semua', count: activeTeachers.length },
                    { id: 'HADIR', label: 'Hadir', count: dailyPresentCount },
                    { id: 'PERMIT', label: 'DL/I/S', count: dailyPermitCount },
                    { id: 'ALPA', label: 'Alpa', count: dailyAbsentCount },
                  ]}
                />
              </div>
            </div>

            <div className="toolbar-spacer" />

            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.78125rem', fontWeight: 700, color: '#0B2923' }}>
                {formatLocalDate(currentDate)}
              </div>
              <div className="s5-tnum" style={{ fontSize: '0.75rem', color: '#526861' }}>
                Menampilkan {filteredDailyTeachers.length} dari {activeTeachers.length} pendidik
              </div>
            </div>
          </div>

          {/* Red-Date / Official Holiday / Sunday Alert on Current Date */}
          {(isCurrentDateHoliday ||
            (officialCurrentDateEvent && officialCurrentDateEvent.isRedDate) ||
            isCurrentDateSunday) && (
            <div className="s5-holiday-alert-banner">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div className="s5-att-kpi-icon rose" style={{ width: '38px', height: '38px' }}>
                  <Calendar size={17} />
                </div>
                <div>
                  <strong style={{ fontSize: '0.8125rem', color: '#8F2D24', display: 'block' }}>
                    {isCurrentDateHoliday
                      ? `Hari Libur Terdaftar: ${isCurrentDateHoliday.name}`
                      : officialCurrentDateEvent
                      ? `Tanggal Merah (${getCategoryLabel(officialCurrentDateEvent.category)}): ${officialCurrentDateEvent.name}`
                      : 'Hari Minggu — Libur Akhir Pekan'}
                  </strong>
                  <span style={{ fontSize: '0.75rem', color: '#7D3C36' }}>
                    {isCurrentDateHoliday
                      ? 'Tanggal ini otomatis dikecualikan pada rekap KBM efektif.'
                      : officialCurrentDateEvent
                      ? `Terdeteksi dari ${officialCurrentDateEvent.decree}.`
                      : 'Tidak ada jadwal KBM reguler pada hari Ahad.'}
                  </span>
                </div>
              </div>
              {officialCurrentDateEvent && !isCurrentDateHoliday && (
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => handleQuickToggleOfficialEvent(officialCurrentDateEvent)}
                  style={{ height: '34px', fontSize: '0.75rem' }}
                >
                  <Plus size={14} /> Daftarkan Libur Ini
                </button>
              )}
            </div>
          )}

          {/* Calm Notice When Date Has No Saved Records OR Newly Added Unrecorded Teachers */}
          {(!isDateRecorded || unrecordedTeachersCount > 0) &&
            !isCurrentDateHoliday &&
            !(officialCurrentDateEvent && officialCurrentDateEvent.isRedDate) &&
            !isCurrentDateSunday && (
              <div className="s5-holiday-alert-banner calm">
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div className="s5-att-kpi-icon emerald" style={{ width: '36px', height: '36px' }}>
                    <Sparkles size={16} />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: '0.8125rem', color: '#0B2923' }}>
                      {!isDateRecorded
                        ? 'Presensi tanggal ini belum tersimpan'
                        : `${unrecordedTeachersCount} pendidik baru belum tercatat pada tanggal ini`}
                    </strong>
                    <button
                      type="button"
                      className="s5-info-icon-trigger s5-tooltip-bottom"
                      aria-label="Petunjuk pengisian cepat presensi"
                      data-s5-tooltip="Klik status cepat (H / DL / I / S / A) pada tabel atau simpan langsung seluruh guru hadir."
                      onClick={(e) => {
                        if (document.activeElement === e.currentTarget) e.currentTarget.blur();
                        else e.currentTarget.focus();
                      }}
                    >
                      <HelpCircle size={12} aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  className="button button-primary"
                  disabled={isSaving}
                  onClick={handleSetAllPresentAndSave}
                  style={{ height: '36px', fontSize: '0.75rem' }}
                >
                  <CheckCircle2 size={14} /> {isSaving ? 'Menyimpan…' : 'Tandai Semua Hadir & Simpan'}
                </button>
              </div>
            )}

          {/* Dedicated Figma Pro Daily Attendance Table (.s5-daily-table) */}
          <div className="s5-daily-table-wrap" data-lenis-inline-scroll="true" data-lenis-prevent-horizontal="true">
            <table className="data-table s5-daily-table">
              <thead>
                <tr>
                  <th scope="col" className="s5-checkbox-col">
                    <label
                      className="s5-checkbox-label"
                      title={isAllDailyPageSelected ? 'Batal pilih halaman ini' : 'Pilih semua di halaman ini'}
                    >
                      <input
                        type="checkbox"
                        className="s5-checkbox-input"
                        checked={isAllDailyPageSelected}
                        onChange={toggleDailySelectPage}
                        aria-label="Pilih semua pendidik di halaman ini"
                      />
                      <span className={`s5-checkbox-box ${isSomeDailyPageSelected ? 'indeterminate' : ''}`}>
                        {isAllDailyPageSelected ? (
                          <Check size={12} strokeWidth={3} aria-hidden="true" />
                        ) : isSomeDailyPageSelected ? (
                          <Minus size={12} strokeWidth={3} aria-hidden="true" />
                        ) : null}
                      </span>
                    </label>
                  </th>
                  <th scope="col" style={{ width: '52px', textAlign: 'center' }}>No</th>
                  <th scope="col" style={{ width: '88px', textAlign: 'center' }}>Kode</th>
                  <th scope="col">Pendidik</th>
                  <th scope="col" style={{ width: '250px', textAlign: 'center' }}>Status Kehadiran (1-Klik)</th>
                  <th scope="col">Keterangan</th>
                </tr>
              </thead>
              <tbody>
                {paginatedDailyTeachers.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '32px', color: '#526861' }}>
                      Tidak ada pendidik yang cocok dengan filter aktif.
                    </td>
                  </tr>
                ) : (
                  paginatedDailyTeachers.map((teacher, index) => {
                    const entry = dailyEntries[teacher.id] ?? { status: 'HADIR', notes: '' };
                    const globalIdx =
                      (safeDailyPage - 1) * (dailyPageSize || filteredDailyTeachers.length) +
                      index +
                      1;
                    return (
                      <DailyAttendanceRow
                        key={teacher.id}
                        teacher={teacher}
                        globalIdx={globalIdx}
                        status={entry.status}
                        notes={entry.notes}
                        isSelected={dailySelectedSet.has(teacher.id)}
                        onToggleSelect={toggleDailySelectOne}
                        onChangeStatus={handleDailyStatusChange}
                        onChangeNote={handleDailyNoteChange}
                      />
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Unified Luxury Pagination Footbar */}
          <UnifiedPagination
            className="s5-att-unified-footbar"
            totalItems={filteredDailyTeachers.length}
            page={safeDailyPage}
            pageSize={dailyPageSize}
            pageSizeOptions={[10, 20, 25]}
            allowShowAll
            itemLabel="guru"
            selectAriaLabel="Jumlah baris tabel harian"
            navAriaLabel="Navigasi halaman tabel harian"
            onPageChange={(next) => setDailyPage(next)}
            onPageSizeChange={(size) => {
              setDailyPageSize(size);
              setDailyPage(1);
            }}
            topSlot={
              <div className="s5-footbar-composition" aria-hidden="true">
                <div className="s5-footbar-seg hadir" style={{ width: `${dailyHadirPct}%` }} />
                <div className="s5-footbar-seg permit" style={{ width: `${dailyPermitPct}%` }} />
                <div className="s5-footbar-seg alpa" style={{ width: `${dailyAlpaPct}%` }} />
              </div>
            }
            leftExtra={
              <span className="s5-tnum">
                Hadir <strong style={{ color: '#1B5E43' }}>{dailyPresentCount}</strong> · Ket.{' '}
                <strong style={{ color: '#7D5618' }}>{dailyPermitCount}</strong> · Alpa{' '}
                <strong style={{ color: dailyAbsentCount > 0 ? '#9E2A21' : undefined }}>
                  {dailyAbsentCount}
                </strong>
              </span>
            }
            rightExtra={
              <button
                type="button"
                className="button button-primary button-sm"
                disabled={isSaving}
                onClick={handleSaveDaily}
              >
                <Save size={14} /> {isSaving ? 'Menyimpan…' : 'Simpan Presensi'}
              </button>
            }
          />
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: INPUT MASSAL BULANAN (AUTO-SKIP TANGGAL MERAH & KALDIK KEMENAG)    */}
      {/* ========================================================================= */}
      {activeTab === 'monthly' && (
        <div className="s5-att-panel">
          <div className="s5-att-panel-header">
            <div>
              <div className="s5-page-kicker">PRESENSI MASSAL BULANAN</div>
              <h3 style={{ margin: '0.25rem 0 0', fontSize: '1.0625rem', color: '#0B2923', fontWeight: 700 }}>
                Terapkan Status Kehadiran Rentang Tanggal
              </h3>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <div className="s5-input-shell" style={{ height: '34px' }}>
                <Calendar size={14} color="#124037" />
                <input
                  id="mass-month-quick"
                  aria-label="Pilih bulan penuh untuk input massal"
                  type="month"
                  value={massMonthStartDate.slice(0, 7)}
                  onChange={(e) => applyMassMonthRange(e.target.value)}
                />
              </div>

              <JewelSegmentedControl<'week' | 'fortnight' | 'month'>
                ariaLabel="Preset rentang tanggal"
                roleMode="radiogroup"
                size="sm"
                activeId={activeMassPreset === 'custom' ? null : activeMassPreset}
                onChange={applyMassPreset}
                items={[
                  { id: 'week', label: '7 Hari' },
                  { id: 'fortnight', label: '14 Hari' },
                  { id: 'month', label: 'Bulan Penuh' },
                ]}
              />
            </div>
          </div>

          {/* Clean Form Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))',
              gap: '16px',
              padding: '16px',
              background: '#F8FAF8',
              border: '0.75px solid #DCE5E0',
              borderRadius: '14px',
            }}
          >
            <div className="s5-field-chip">
              <label htmlFor="mass-status">Status Diterapkan</label>
              <div className="s5-input-shell">
                <select
                  id="mass-status"
                  value={massMonthStatus}
                  onChange={(e) => setMassMonthStatus(e.target.value as AttendanceStatus)}
                  style={{ width: '100%' }}
                >
                  <option value="HADIR">Hadir (H)</option>
                  <option value="DINAS_LUAR">Dinas Luar (DL)</option>
                  <option value="IZIN">Izin (I)</option>
                  <option value="SAKIT">Sakit (S)</option>
                  <option value="ALPA">Alpa (A)</option>
                </select>
              </div>
            </div>

            <div className="s5-field-chip">
              <label htmlFor="mass-target">Sasaran Pendidik</label>
              <div className="s5-input-shell">
                <select
                  id="mass-target"
                  value={massMonthTarget}
                  onChange={(e) => {
                    const nextTarget = e.target.value as 'all' | 'selected';
                    setMassMonthTarget(nextTarget);
                    if (nextTarget === 'selected' && massMonthSelectedTeachers.length === 0) {
                      setMassMonthSelectedTeachers(activeTeachers.map((t) => t.id));
                    }
                  }}
                  style={{ width: '100%' }}
                >
                  <option value="all">Seluruh Guru Aktif ({activeTeachers.length})</option>
                  <option value="selected">Guru Pilihan ({massMonthSelectedTeachers.length})</option>
                </select>
              </div>
            </div>

            <div className="s5-field-chip">
              <label htmlFor="mass-start">Mulai Tanggal</label>
              <div className="s5-input-shell">
                <input
                  id="mass-start"
                  type="date"
                  value={massMonthStartDate}
                  onChange={(e) => setMassMonthStartDate(e.target.value)}
                  style={{ width: '100%' }}
                />
              </div>
            </div>

            <div className="s5-field-chip">
              <label htmlFor="mass-end">Sampai Tanggal</label>
              <div className="s5-input-shell">
                <input
                  id="mass-end"
                  type="date"
                  value={massMonthEndDate}
                  onChange={(e) => setMassMonthEndDate(e.target.value)}
                  style={{ width: '100%' }}
                />
              </div>
            </div>
          </div>

          {/* 3 Automatic Red-Date Exclusion Switches */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '16px',
              paddingLeft: '4px',
            }}
          >
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.78125rem',
                fontWeight: 600,
                color: '#0F201C',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={autoSkipNationalHolidays}
                onChange={(e) => setAutoSkipNationalHolidays(e.target.checked)}
                style={{ width: '16px', height: '16px', accentColor: '#124037' }}
              />
              <span>Kecualikan Libur Nasional (SKB 3 Menteri)</span>
            </label>

            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.78125rem',
                fontWeight: 600,
                color: '#2F443E',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={autoSkipCutiBersama}
                disabled={!autoSkipNationalHolidays}
                onChange={(e) => setAutoSkipCutiBersama(e.target.checked)}
                style={{ width: '16px', height: '16px', accentColor: '#124037' }}
              />
              <span>Kecualikan Cuti Bersama</span>
            </label>

            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.78125rem',
                fontWeight: 600,
                color: '#2F443E',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={autoSkipKaldikMadrasah}
                disabled={!autoSkipNationalHolidays}
                onChange={(e) => setAutoSkipKaldikMadrasah(e.target.checked)}
                style={{ width: '16px', height: '16px', accentColor: '#124037' }}
              />
              <span>Kecualikan Libur Kaldik Kemenag RI</span>
            </label>
          </div>

          {/* Live Date Range Preview & Visual Mosaic Calendar Strip */}
          <div className="s5-mass-preview-box">
            <div className="s5-mass-stat-row">
              <div>
                <div
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    letterSpacing: '0.02em',
                    color: '#526861',
                  }}
                >
                  Hari Efektif Diisi
                </div>
                <strong className="s5-tnum" style={{ fontSize: '1.25rem', fontWeight: 700, color: '#1B5E43' }}>
                  {massPreview.effectiveDates.length} Hari KBM
                </strong>
              </div>

              <div className="s5-topbar-divider" style={{ height: '30px' }} />

              <div>
                <div
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    letterSpacing: '0.02em',
                    color: '#526861',
                  }}
                >
                  Minggu Dilewati
                </div>
                <strong className="s5-tnum" style={{ fontSize: '1rem', fontWeight: 700, color: '#2F443E' }}>
                  {massPreview.skippedSundays.length} Hari
                </strong>
              </div>

              <div>
                <div
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    letterSpacing: '0.02em',
                    color: '#526861',
                  }}
                >
                  Tanggal Merah Dikecualikan
                </div>
                <strong className="s5-tnum" style={{ fontSize: '1rem', fontWeight: 700, color: '#A63A2E' }}>
                  {massPreview.skippedRegisteredHolidays.length +
                    massPreview.skippedOfficialHolidays.length}{' '}
                  Hari
                </strong>
              </div>
            </div>

            {massRangeMosaic.length > 0 && (
              <div className="s5-range-mosaic" aria-label="Peta hari efektif rentang tanggal">
                {massRangeMosaic.map((cell) => (
                  <span
                    key={cell.dateStr}
                    className={`s5-mosaic-cell s5-tnum ${cell.kind}`}
                    data-s5-tooltip={cell.tooltip}
                  >
                    {cell.dayNum}
                  </span>
                ))}
              </div>
            )}

            {(massPreview.skippedRegisteredHolidays.length > 0 ||
              massPreview.skippedOfficialHolidays.length > 0) && (
              <div className="s5-excluded-date-list">
                {massPreview.skippedRegisteredHolidays.map((h) => (
                  <span key={`reg-${h.date}`} className="s5-excluded-date-item">
                    {formatCompactDate(h.date)} · {h.name}
                  </span>
                ))}
                {massPreview.skippedOfficialHolidays.map((h) => (
                  <span key={`off-${h.date}`} className="s5-excluded-date-item">
                    {formatCompactDate(h.date)} · {h.name}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Teacher Checklist when target is 'selected' */}
          {massMonthTarget === 'selected' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    color: '#2F443E',
                    letterSpacing: '0.02em',
                  }}
                >
                  Pilih Guru Sasaran ({massMonthSelectedTeachers.length} terpilih)
                </span>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="button button-quiet"
                    style={{ fontSize: '0.75rem', padding: '4px 8px' }}
                    onClick={() => setMassMonthSelectedTeachers(activeTeachers.map((t) => t.id))}
                  >
                    Pilih Semua
                  </button>
                  <button
                    type="button"
                    className="button button-quiet"
                    style={{ fontSize: '0.75rem', padding: '4px 8px' }}
                    onClick={() => setMassMonthSelectedTeachers([])}
                  >
                    Reset
                  </button>
                </div>
              </div>
              <div
                data-lenis-prevent="true"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))',
                  gap: '8px',
                  maxHeight: '165px',
                  overflowY: 'auto',
                  overscrollBehavior: 'contain',
                  border: '0.75px solid #D5E0DA',
                  padding: '12px',
                  borderRadius: '12px',
                  background: '#FFFFFF',
                }}
              >
                {activeTeachers.map((teacher) => (
                  <label
                    key={teacher.id}
                    style={{
                      display: 'flex',
                      gap: '8px',
                      alignItems: 'center',
                      fontSize: '0.75rem',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={massMonthSelectedTeachers.includes(teacher.id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setMassMonthSelectedTeachers([...massMonthSelectedTeachers, teacher.id]);
                        } else {
                          setMassMonthSelectedTeachers(
                            massMonthSelectedTeachers.filter((id) => id !== teacher.id),
                          );
                        }
                      }}
                    />
                    <span>
                      {teacher.name} <span style={{ color: '#526861' }}>({teacher.code})</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Mass Monthly Luxury Footbar */}
          <div className="s5-att-footbar">
            <div className="s5-att-footbar-row">
              <div className="s5-footbar-meta s5-tnum">
                <span>
                  Sasaran:{' '}
                  <strong>
                    {massMonthTarget === 'all'
                      ? activeTeachers.length
                      : massMonthSelectedTeachers.length}{' '}
                    Guru
                  </strong>
                </span>
                <span>·</span>
                <span>
                  Hari KBM Efektif:{' '}
                  <strong style={{ color: '#1B5E43' }}>{massPreview.effectiveDates.length} hari</strong>
                </span>
                <span>·</span>
                <span>
                  Dilewati:{' '}
                  <strong style={{ color: '#A63A2E' }}>
                    {massPreview.skippedSundays.length +
                      massPreview.skippedRegisteredHolidays.length +
                      massPreview.skippedOfficialHolidays.length}{' '}
                    hari
                  </strong>
                </span>
              </div>

              <button
                type="button"
                className="button button-primary"
                disabled={isSaving}
                onClick={handleSaveMassMonthly}
                style={{ height: '38px', padding: '0 20px', fontSize: '0.78125rem' }}
              >
                <Check size={15} /> {isSaving ? 'Menerapkan…' : `Terapkan Presensi (${massPreview.effectiveDates.length} Hari Efektif)`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: PER GURU (INDIVIDUAL LEDGER + 30-DAY MOSAIC + 1-CLICK INLINE)      */}
      {/* ========================================================================= */}
      {activeTab === 'teacher' && (
        <div className="s5-att-panel">
          <div className="s5-att-panel-header">
            <div>
              <div className="s5-page-kicker">LEDGER INDIVIDUAL</div>
              <h3 style={{ margin: '0.25rem 0 0', fontSize: '1.0625rem', color: '#0B2923', fontWeight: 700 }}>
                Riwayat Kalender Presensi per Pendidik
              </h3>
            </div>
            {selectedTeacherObj && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <MadrasahTeacherAvatar teacher={selectedTeacherObj} size={36} showStatusDot={false} />
                <div>
                  <strong style={{ fontSize: '0.8125rem', color: '#0B2923', display: 'block' }}>
                    {selectedTeacherObj.name}
                  </strong>
                  <span className="s5-tnum" style={{ fontSize: '0.75rem', color: '#526861' }}>
                    H: {selectedTeacherMonthSummary.hadir} · DL: {selectedTeacherMonthSummary.dinas} · I:{' '}
                    {selectedTeacherMonthSummary.izin} · S: {selectedTeacherMonthSummary.sakit} · A:{' '}
                    {selectedTeacherMonthSummary.alpa}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Contextual Toolbar */}
          <div className="s5-att-toolbar">
            <div className="s5-field-chip" style={{ minWidth: '210px' }}>
              <label htmlFor="teacher-picker">Pilih Pendidik</label>
              <div className="s5-input-shell">
                <Users size={14} color="#124037" />
                <select
                  id="teacher-picker"
                  value={selectedTeacherId}
                  onChange={(e) => {
                    setSelectedTeacherId(e.target.value);
                    setLedgerPage(1);
                  }}
                  style={{ width: '100%' }}
                >
                  {activeTeachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="s5-field-chip">
              <label htmlFor="month-picker">Bulan &amp; Tahun</label>
              <div className="s5-input-shell">
                <Calendar size={14} color="#124037" />
                <input
                  id="month-picker"
                  type="month"
                  value={currentMonth}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCurrentMonth(val);
                    setLedgerPage(1);
                    if (/^\d{4}-\d{2}$/.test(val)) {
                      const [yNum, mNum] = val.split('-').map(Number);
                      const lastDay = new Date(yNum, mNum, 0).getDate();
                      setMassMonthStartDate(`${val}-01`);
                      setMassMonthEndDate(`${val}-${String(lastDay).padStart(2, '0')}`);
                    }
                  }}
                />
              </div>
            </div>

            <div className="s5-field-chip">
              <label htmlFor="ledger-filter">Filter Tanggal</label>
              <div className="s5-input-shell">
                <select
                  id="ledger-filter"
                  value={ledgerFilter}
                  onChange={(e) => {
                    setLedgerFilter(e.target.value as 'all' | 'workdays' | 'leaves');
                    setLedgerPage(1);
                  }}
                >
                  <option value="all">Semua Tanggal</option>
                  <option value="workdays">Hari Efektif KBM</option>
                  <option value="leaves">Libur &amp; Tanggal Merah</option>
                </select>
              </div>
            </div>
          </div>

          {/* 30-Day Mini Attendance Mosaic */}
          <div className="s5-teacher-mosaic" aria-label="Ringkasan visual presensi bulan aktif">
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 600,
                color: '#2F443E',
                marginRight: '6px',
                letterSpacing: '0.02em',
              }}
            >
              Pola {currentMonth}:
            </span>
            {teacherMonthDays.map((d) => {
              const isHol = d.isSunday || Boolean(d.hol || d.officialHol);
              const cls = d.record ? d.record.status : isHol ? 'LIBUR' : '';
              const tip = d.record
                ? `${formatCompactDate(d.dateStr)} · ${STATUS_CONFIG[d.record.status].label}`
                : isHol
                ? `${formatCompactDate(d.dateStr)} · ${d.hol?.name || d.officialHol?.name || 'Hari Minggu'}`
                : `${formatCompactDate(d.dateStr)} · Belum diisi`;
              return (
                <span key={d.dateStr} className={`s5-teacher-mosaic-dot s5-tnum ${cls}`} data-s5-tooltip={tip}>
                  {d.dayNum}
                </span>
              );
            })}
          </div>

          {/* Interactive Date Ledger Table */}
          <div className="data-table-wrap s5-figma-table-wrap" data-lenis-prevent-horizontal="true">
            <table className="data-table s5-figma-table">
              <thead>
                <tr>
                  <th className="s5-checkbox-col">
                    <label
                      className="s5-checkbox-label"
                      title={isAllLedgerPageSelected ? 'Batal pilih halaman ini' : 'Pilih semua tanggal di halaman ini'}
                    >
                      <input
                        type="checkbox"
                        className="s5-checkbox-input"
                        checked={isAllLedgerPageSelected}
                        onChange={toggleLedgerSelectPage}
                        aria-label="Pilih semua tanggal di halaman ini"
                      />
                      <span className={`s5-checkbox-box ${isSomeLedgerPageSelected ? 'indeterminate' : ''}`}>
                        {isAllLedgerPageSelected ? (
                          <Check size={12} strokeWidth={3} />
                        ) : isSomeLedgerPageSelected ? (
                          <Minus size={12} strokeWidth={3} />
                        ) : null}
                      </span>
                    </label>
                  </th>
                  <th style={{ width: '120px' }}>Tanggal</th>
                  <th style={{ width: '230px' }}>Hari / Keterangan Kalender</th>
                  <th style={{ width: '130px', textAlign: 'center' }}>Status</th>
                  <th>Catatan</th>
                  <th style={{ width: '215px', textAlign: 'center' }}>Ubah Cepat (1-Klik)</th>
                </tr>
              </thead>
              <tbody>
                {paginatedLedgerRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '28px', color: '#526861' }}>
                      Tidak ada tanggal sesuai filter yang dipilih.
                    </td>
                  </tr>
                ) : (
                  paginatedLedgerRows.map((item) => {
                    const isRed = Boolean(item.hol || item.officialHol);
                    const rowClass = isRed ? 's5-row-holiday' : item.isSunday ? 's5-row-sunday' : '';
                    const isSelected = ledgerSelectedSet.has(item.dateStr);
                    return (
                      <tr
                        key={item.dateStr}
                        className={`${rowClass} ${isSelected ? 's5-row-selected' : ''}`.trim()}
                      >
                        <td className="s5-checkbox-col">
                          <label className="s5-checkbox-label" title={`Pilih tanggal ${item.dateStr}`}>
                            <input
                              type="checkbox"
                              className="s5-checkbox-input"
                              checked={isSelected}
                              onChange={() => toggleLedgerSelectOne(item.dateStr)}
                              aria-label={`Pilih tanggal ${item.dateStr}`}
                            />
                            <span className="s5-checkbox-box">
                              {isSelected && <Check size={12} strokeWidth={3} />}
                            </span>
                          </label>
                        </td>
                        <td className="s5-tnum" style={{ fontWeight: 700, color: '#0F201C' }}>
                          {item.dateStr}
                        </td>
                        <td>
                          <span
                            style={{
                              fontWeight: item.isSunday || isRed ? 700 : 500,
                              color: item.isSunday || isRed ? '#A63A2E' : '#274744',
                            }}
                          >
                            {item.dayName}
                          </span>
                          {(item.hol || item.officialHol) && (
                            <span style={{ display: 'block', fontSize: '0.75rem', color: '#A63A2E', fontWeight: 600 }}>
                              {item.hol?.name || item.officialHol?.name}
                            </span>
                          )}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          {item.record ? (
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '4px 12px',
                                borderRadius: '7px',
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                background: item.cfg?.bg,
                                color: item.cfg?.color,
                                border: `0.75px solid ${item.cfg?.border}`,
                              }}
                            >
                              {item.cfg?.label}
                            </span>
                          ) : item.isSunday || isRed ? (
                            <span style={{ fontSize: '0.75rem', color: '#9C4238', fontWeight: 600 }}>
                              Libur
                            </span>
                          ) : (
                            <span style={{ fontSize: '0.75rem', color: '#526861' }}>Belum diisi</span>
                          )}
                        </td>
                        <td style={{ fontSize: '0.75rem', color: '#526861' }}>
                          {item.record?.notes || '—'}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <div className="s5-status-segmented" role="group" aria-label={`Status ${item.dateStr}`}>
                            {QUICK_STATUS_ORDER.map((statusKey) => {
                              const cfg = STATUS_CONFIG[statusKey];
                              const active = item.record?.status === statusKey;
                              return (
                                <button
                                  key={statusKey}
                                  type="button"
                                  className={`s5-status-chip compact ${statusKey} ${active ? 'is-active' : ''}`}
                                  onClick={() => handleSetSingleTeacherDay(item.dateStr, statusKey)}
                                  data-s5-tooltip={`${cfg.label} (${item.dateStr})`}
                                  aria-label={`Set ${cfg.label} tanggal ${item.dateStr}`}
                                  aria-pressed={active}
                                >
                                  {cfg.short}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Ledger Unified Pagination Footbar */}
          <UnifiedPagination
            className="s5-att-unified-footbar"
            totalItems={ledgerRows.length}
            page={safeLedgerPage}
            pageSize={ledgerPageSize}
            pageSizeOptions={[10, 15]}
            allowShowAll
            itemLabel="hari"
            selectAriaLabel="Jumlah baris kalender pendidik"
            navAriaLabel="Navigasi halaman ledger guru"
            onPageChange={(next) => setLedgerPage(next)}
            onPageSizeChange={(size) => {
              setLedgerPageSize(size);
              setLedgerPage(1);
            }}
            topSlot={
              <div className="s5-footbar-composition" aria-hidden="true">
                <div className="s5-footbar-seg hadir" style={{ width: `${teacherHadirPct}%` }} />
                <div className="s5-footbar-seg permit" style={{ width: `${teacherPermitPct}%` }} />
                <div className="s5-footbar-seg alpa" style={{ width: `${teacherAlpaPct}%` }} />
              </div>
            }
            leftExtra={
              <span className="s5-tnum">
                H: <strong>{selectedTeacherMonthSummary.hadir}</strong> · DL:{' '}
                <strong>{selectedTeacherMonthSummary.dinas}</strong> · I/S:{' '}
                <strong>{selectedTeacherMonthSummary.izin + selectedTeacherMonthSummary.sakit}</strong> · A:{' '}
                <strong>{selectedTeacherMonthSummary.alpa}</strong>
              </span>
            }
          />
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: REKAP BULANAN & EKSPOR PDF RESMI (CHECKBOX SYNC KE PDF)            */}
      {/* ========================================================================= */}
      {activeTab === 'recap' && (
        <div className="s5-att-panel">
          <div className="s5-att-panel-header">
            <div>
              <div className="s5-page-kicker">REKAPITULASI &amp; DOKUMEN RESMI</div>
              <h3 style={{ margin: '0.25rem 0 0', fontSize: '1.0625rem', color: '#0B2923', fontWeight: 700 }}>
                {recapSummaryAll.isMultiMonth
                  ? `Rekap Kehadiran Multi-Bulan · ${recapSummaryAll.periodLabel}`
                  : `Rekap Persentase Kehadiran · ${recapSummaryAll.periodLabel}`}
              </h3>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <div
                style={{
                  display: 'inline-flex',
                  padding: '3px',
                  borderRadius: '9px',
                  background: '#EAF0EC',
                  border: '0.75px solid #D0DDD6',
                  gap: '3px',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setRecapMode('single');
                    setRecapPage(1);
                  }}
                  className={`s5-studio-preset-btn ${recapMode === 'single' ? 'is-active' : ''}`}
                  style={{ height: '28px', border: 'none' }}
                >
                  1 Bulan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRecapMode('range');
                    if (recapEndMonth <= currentMonth) {
                      const [y, m] = currentMonth.split('-').map(Number);
                      const nextM = Math.min(12, (m || 1) + 2);
                      setRecapEndMonth(`${y || new Date().getFullYear()}-${String(nextM).padStart(2, '0')}`);
                    }
                    setRecapPage(1);
                  }}
                  className={`s5-studio-preset-btn ${recapMode === 'range' ? 'is-active' : ''}`}
                  style={{ height: '28px', border: 'none' }}
                >
                  Multi-Bulan
                </button>
              </div>

              <button
                type="button"
                className="s5-studio-preset-btn"
                style={{ height: '30px' }}
                onClick={() => {
                  const yr = currentYearNum || new Date().getFullYear();
                  setRecapMode('range');
                  setCurrentMonth(`${yr}-07`);
                  setRecapEndMonth(`${yr}-12`);
                  setRecapPage(1);
                }}
                title="Pilih rentang Semester Ganjil (Juli – Desember)"
              >
                Jul–Des
              </button>
              <button
                type="button"
                className="s5-studio-preset-btn"
                style={{ height: '30px' }}
                onClick={() => {
                  const yr = currentYearNum || new Date().getFullYear();
                  setRecapMode('range');
                  setCurrentMonth(`${yr}-01`);
                  setRecapEndMonth(`${yr}-06`);
                  setRecapPage(1);
                }}
                title="Pilih rentang Semester Genap (Januari – Juni)"
              >
                Jan–Jun
              </button>

              <span className="s5-tnum" style={{ fontSize: '0.75rem', color: '#526861', marginLeft: '4px' }}>
                <strong>{recapSelectedTeachers.length}</strong> guru terpilih untuk PDF
              </span>
            </div>
          </div>

          {/* Contextual Month / Range & Teacher Filter Toolbar */}
          <div className="s5-att-toolbar">
            <div className="s5-field-chip">
              <label htmlFor="recap-month">{recapMode === 'range' ? 'Dari Bulan' : 'Bulan Rekap'}</label>
              <div className="s5-input-shell">
                <Calendar size={14} color="#124037" />
                <input
                  id="recap-month"
                  type="month"
                  value={currentMonth}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCurrentMonth(val);
                    setRecapPage(1);
                    if (/^\d{4}-\d{2}$/.test(val)) {
                      const [yNum, mNum] = val.split('-').map(Number);
                      const lastDay = new Date(yNum, mNum, 0).getDate();
                      setMassMonthStartDate(`${val}-01`);
                      setMassMonthEndDate(`${val}-${String(lastDay).padStart(2, '0')}`);
                    }
                  }}
                />
              </div>
            </div>

            {recapMode === 'range' && (
              <div className="s5-field-chip">
                <label htmlFor="recap-end-month">Sampai Bulan</label>
                <div className="s5-input-shell">
                  <Calendar size={14} color="#124037" />
                  <input
                    id="recap-end-month"
                    type="month"
                    value={recapEndMonth}
                    onChange={(e) => {
                      setRecapEndMonth(e.target.value);
                      setRecapPage(1);
                    }}
                  />
                </div>
              </div>
            )}

            <div className="s5-field-chip" style={{ flex: '0 1 auto' }}>
              <label htmlFor="recap-search">Cari Guru</label>
              <ExpandableSearchBar
                id="recap-search"
                size="sm"
                ariaLabel="Cari Guru Rekap Presensi"
                placeholder="Ketik nama atau kode guru…"
                value={recapSearch}
                onChange={(val) => {
                  setRecapSearch(val);
                  setRecapPage(1);
                }}
              />
            </div>

            <div className="toolbar-spacer" />

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                className="button button-quiet"
                style={{ height: '34px', fontSize: '0.75rem' }}
                onClick={() => {
                  setRecapSelectedTeachers(activeTeachers.map((t) => t.id));
                  setRecapBulkEngaged(true);
                  setAttBulkConfirmDelete(false);
                  setAttBulkStatusMode(false);
                }}
              >
                Pilih Semua ({activeTeachers.length})
              </button>
              <button
                type="button"
                className="button button-quiet"
                style={{ height: '34px', fontSize: '0.75rem', color: '#A63A2E' }}
                onClick={() => {
                  setRecapSelectedTeachers([]);
                  setRecapBulkEngaged(false);
                  setAttBulkConfirmDelete(false);
                  setAttBulkStatusMode(false);
                }}
              >
                Kosongkan
              </button>
            </div>
          </div>

          {recapSummaryAll.isMultiMonth && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                flexWrap: 'wrap',
                padding: '12px 16px',
                borderRadius: '11px',
                background: '#F4F8F5',
                border: '0.75px solid #D5E2DB',
              }}
            >
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#124037', marginRight: '4px' }}>
                Ringkasan Per Bulan:
              </span>
              {recapSummaryAll.monthSummaries.map((mb) => (
                <span
                  key={mb.monthYear}
                  className="s5-tnum"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 12px',
                    borderRadius: '8px',
                    background: '#FFFFFF',
                    border: `0.75px solid ${mb.recordedDaysCount > 0 ? '#BFD8CC' : '#DCE2DE'}`,
                    fontSize: '0.75rem',
                    color: '#0F201C',
                  }}
                >
                  <strong style={{ color: '#124037' }}>{mb.shortLabel}</strong>
                  <span style={{ color: '#526861' }}>
                    {mb.recordedDaysCount > 0 ? `${mb.recordedDaysCount} hr` : 'kosong'}
                  </span>
                  <strong className="s5-tnum" style={{ color: mb.recordedDaysCount > 0 ? '#1B5E43' : '#526861' }}>
                    {mb.recordedDaysCount > 0 ? `${mb.overallAvgRate}%` : '—'}
                  </strong>
                </span>
              ))}
            </div>
          )}

          {/* Recap Visual Analytics Card (Recharts) */}
          {(() => {
            const effectiveRecapChartMode = recapSummaryAll.isMultiMonth ? recapChartMode : 'status';
            return (
              <section className="s5-att-chart-card" aria-label="Grafik Rekapitulasi Kehadiran Pendidik">
                <div className="s5-att-chart-head">
                  <div>
                    <div className="card-eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <BarChart3 size={13} aria-hidden="true" />
                      <span>
                        {effectiveRecapChartMode === 'monthly'
                          ? 'TREN KEDISIPLINAN BULANAN'
                          : 'DISTRIBUSI STATUS KEHADIRAN'}
                      </span>
                    </div>
                    <h3 style={{ margin: '2px 0 0', fontSize: '16px', color: '#0B2923' }}>
                      {effectiveRecapChartMode === 'monthly'
                        ? 'Persentase Kehadiran Rata-Rata per Bulan (%)'
                        : 'Komposisi Catatan Presensi Seluruh Pendidik'}
                    </h3>
                  </div>

                  {recapSummaryAll.isMultiMonth && (
                    <JewelSegmentedControl<'status' | 'monthly'>
                      ariaLabel="Pilih grafik rekap"
                      roleMode="radiogroup"
                      size="sm"
                      tone="slate"
                      activeId={effectiveRecapChartMode}
                      onChange={setRecapChartMode}
                      items={[
                        { id: 'status', label: 'Distribusi Status' },
                        { id: 'monthly', label: 'Tren Bulanan' },
                      ]}
                    />
                  )}
                </div>

                <div className="s5-att-chart-grid">
                  <div className="s5-att-chart-canvas">
                    {recapAnalytics.totals.totalRecorded === 0 ? (
                      <div className="s5-att-empty-chart">
                        <strong style={{ color: '#0B2923' }}>Belum ada catatan presensi pada periode ini</strong>
                        <span>Simpan presensi harian atau input massal terlebih dahulu untuk melihat grafik analitik.</span>
                      </div>
                    ) : effectiveRecapChartMode === 'monthly' ? (
                      <ResponsiveContainer width="100%" height={210} debounce={50} initialDimension={{ width: 520, height: 210 }}>
                        <BarChart
                          data={recapAnalytics.monthlyTrendData}
                          margin={{ top: 14, right: 12, left: -12, bottom: 4 }}
                        >
                          <CartesianGrid strokeDasharray="4 4" stroke="#E3ECE7" vertical={false} />
                          <XAxis
                            dataKey="shortLabel"
                            tick={{ fill: '#0B2923', fontSize: 12, fontWeight: 600 }}
                            axisLine={{ stroke: '#BCCBC3' }}
                            tickLine={false}
                          />
                          <YAxis
                            domain={[0, 100]}
                            tick={{ fill: '#526861', fontSize: 11, fontWeight: 600 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            cursor={{ fill: 'rgba(18, 64, 55, 0.05)' }}
                            content={({ active, payload }) => {
                              if (!active || !payload?.length) return null;
                              const m = payload[0].payload as (typeof recapAnalytics.monthlyTrendData)[number];
                              return (
                                <div className="s5-recharts-tooltip">
                                  <div className="s5-recharts-tooltip-title">{m.shortLabel}</div>
                                  <div className="s5-recharts-tooltip-row">
                                    <span>Rata-rata Hadir</span>
                                    <strong>{m.recordedDaysCount > 0 ? `${m.rate}%` : '—'}</strong>
                                  </div>
                                  <div className="s5-recharts-tooltip-row">
                                    <span>Hari Tercatat</span>
                                    <strong>{m.recordedDaysCount} hari</strong>
                                  </div>
                                </div>
                              );
                            }}
                          />
                          <Bar dataKey="rate" name="Kehadiran (%)" radius={[6, 6, 0, 0]} maxBarSize={44}>
                            {recapAnalytics.monthlyTrendData.map((entry) => (
                              <Cell key={entry.monthYear} fill={entry.fill} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <ResponsiveContainer width="100%" height={210} debounce={50} initialDimension={{ width: 520, height: 210 }}>
                        <BarChart
                          data={recapAnalytics.statusData}
                          margin={{ top: 14, right: 12, left: -12, bottom: 4 }}
                        >
                          <CartesianGrid strokeDasharray="4 4" stroke="#E3ECE7" vertical={false} />
                          <XAxis
                            dataKey="label"
                            tick={{ fill: '#0B2923', fontSize: 12, fontWeight: 600 }}
                            axisLine={{ stroke: '#BCCBC3' }}
                            tickLine={false}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fill: '#526861', fontSize: 11, fontWeight: 600 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            cursor={{ fill: 'rgba(18, 64, 55, 0.05)' }}
                            content={({ active, payload }) => {
                              if (!active || !payload?.length) return null;
                              const s = payload[0].payload as (typeof recapAnalytics.statusData)[number];
                              const pct =
                                recapAnalytics.totals.totalRecorded > 0
                                  ? Math.round((s.count / recapAnalytics.totals.totalRecorded) * 100)
                                  : 0;
                              return (
                                <div className="s5-recharts-tooltip">
                                  <div className="s5-recharts-tooltip-title">{s.label}</div>
                                  <div className="s5-recharts-tooltip-row">
                                    <span>Jumlah Catatan</span>
                                    <strong>{s.count} entri</strong>
                                  </div>
                                  <div className="s5-recharts-tooltip-row">
                                    <span>Proporsi</span>
                                    <strong>{pct}%</strong>
                                  </div>
                                </div>
                              );
                            }}
                          />
                          <Bar dataKey="count" name="Jumlah Catatan" radius={[6, 6, 0, 0]} maxBarSize={48}>
                            {recapAnalytics.statusData.map((entry) => (
                              <Cell key={entry.key} fill={entry.fill} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>

                  <div className="s5-att-insight-box">
                    <div>
                      <div style={{ fontSize: '12px', fontWeight: 700, color: '#526861', letterSpacing: '0.02em' }}>
                        Ringkasan Kedisiplinan Periode
                      </div>
                      <div className="s5-tnum" style={{ fontSize: '22px', fontWeight: 700, color: '#0B2923', marginTop: '4px' }}>
                        {recapAnalytics.globalAvgRate}% Rata-rata Hadir
                      </div>
                      <div className="s5-tnum" style={{ fontSize: '12px', color: '#465D56', marginTop: '2px' }}>
                        {recapAnalytics.totals.recordedTeachersCount} dari {activeTeachers.length} pendidik memiliki catatan aktif
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: '8px',
                        paddingTop: '10px',
                        borderTop: '1px solid #DCE6E0',
                      }}
                    >
                      <div>
                        <span style={{ display: 'block', fontSize: '12px', color: '#526861', fontWeight: 600 }}>
                          Disiplin ≥ 95%
                        </span>
                        <strong className="s5-tnum" style={{ fontSize: '13px', color: '#1B5E43' }}>
                          {recapAnalytics.totals.disciplineHighCount} guru
                        </strong>
                      </div>
                      <div>
                        <span style={{ display: 'block', fontSize: '12px', color: '#526861', fontWeight: 600 }}>
                          Perlu Pembinaan &lt; 75%
                        </span>
                        <strong
                          className="s5-tnum"
                          style={{ fontSize: '13px', color: recapAnalytics.totals.coachingCount > 0 ? '#9E3223' : '#124037' }}
                        >
                          {recapAnalytics.totals.coachingCount} guru
                        </strong>
                      </div>
                      <div style={{ gridColumn: 'span 2' }}>
                        <span style={{ display: 'block', fontSize: '12px', color: '#526861', fontWeight: 600 }}>
                          Total Catatan Tersimpan
                        </span>
                        <strong className="s5-tnum" style={{ fontSize: '13px', color: '#0B2923' }}>
                          {recapAnalytics.totals.totalRecorded} entri ({recapAnalytics.totals.hadir} hadir · {recapAnalytics.totals.alpa} alpa)
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            );
          })()}

          {/* Recap Summary Table with Figma Pro Checkboxes */}
          <div className="data-table-wrap s5-figma-table-wrap" data-lenis-prevent-horizontal="true">
            <table className="data-table s5-figma-table">
              <thead>
                <tr>
                  <th scope="col" className="s5-checkbox-col">
                    <label
                      className="s5-checkbox-label"
                      title={allVisibleRecapSelected ? 'Batal pilih halaman ini' : 'Pilih semua guru di halaman ini'}
                    >
                      <input
                        type="checkbox"
                        className="s5-checkbox-input"
                        checked={allVisibleRecapSelected}
                        onChange={toggleAllVisibleRecap}
                        aria-label="Pilih semua guru rekap"
                      />
                      <span className={`s5-checkbox-box ${someVisibleRecapSelected ? 'indeterminate' : ''}`}>
                        {allVisibleRecapSelected ? (
                          <Check size={12} strokeWidth={3} aria-hidden="true" />
                        ) : someVisibleRecapSelected ? (
                          <Minus size={12} strokeWidth={3} aria-hidden="true" />
                        ) : null}
                      </span>
                    </label>
                  </th>
                  <th
                    scope="col"
                    aria-sort={recapSortKey === 'no' ? (recapSortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                    style={{ width: '54px', textAlign: 'center' }}
                  >
                    <button
                      type="button"
                      className="s5-th-sort-btn"
                      style={{ justifyContent: 'center' }}
                      onClick={() => handleToggleRecapSort('no')}
                    >
                      <span>No</span>
                      <span aria-hidden="true">{recapSortKey === 'no' ? (recapSortOrder === 'asc' ? '▲' : '▼') : ''}</span>
                    </button>
                  </th>
                  <th scope="col" style={{ width: '76px', textAlign: 'center' }}>Kode</th>
                  <th
                    scope="col"
                    aria-sort={recapSortKey === 'name' ? (recapSortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                  >
                    <button
                      type="button"
                      className="s5-th-sort-btn"
                      onClick={() => handleToggleRecapSort('name')}
                    >
                      <span>Pendidik</span>
                      <span aria-hidden="true">{recapSortKey === 'name' ? (recapSortOrder === 'asc' ? '▲' : '▼') : ''}</span>
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={recapSortKey === 'hadir' ? (recapSortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                    style={{ width: '64px', textAlign: 'center' }}
                  >
                    <button
                      type="button"
                      className="s5-th-sort-btn"
                      style={{ justifyContent: 'center' }}
                      onClick={() => handleToggleRecapSort('hadir')}
                    >
                      <span>H</span>
                      <span aria-hidden="true">{recapSortKey === 'hadir' ? (recapSortOrder === 'asc' ? '▲' : '▼') : ''}</span>
                    </button>
                  </th>
                  <th scope="col" style={{ width: '60px', textAlign: 'center' }}>DL</th>
                  <th scope="col" style={{ width: '56px', textAlign: 'center' }}>S</th>
                  <th scope="col" style={{ width: '56px', textAlign: 'center' }}>I</th>
                  <th scope="col" style={{ width: '56px', textAlign: 'center' }}>A</th>
                  <th scope="col" style={{ width: '82px', textAlign: 'center' }}>H + DL</th>
                  <th scope="col" style={{ width: '72px', textAlign: 'center' }}>Target</th>
                  <th
                    scope="col"
                    aria-sort={recapSortKey === 'rate' ? (recapSortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                    style={{ width: '126px', textAlign: 'center' }}
                  >
                    <button
                      type="button"
                      className="s5-th-sort-btn"
                      style={{ justifyContent: 'center' }}
                      onClick={() => handleToggleRecapSort('rate')}
                    >
                      <span>Kehadiran</span>
                      <span aria-hidden="true">{recapSortKey === 'rate' ? (recapSortOrder === 'asc' ? '▲' : '▼') : ''}</span>
                    </button>
                  </th>
                  <th scope="col" style={{ width: '116px', textAlign: 'center' }}>Predikat</th>
                </tr>
              </thead>
              <tbody>
                {paginatedRecapRows.length === 0 ? (
                  <tr>
                    <td colSpan={13} style={{ textAlign: 'center', padding: '28px', color: '#526861' }}>
                      Tidak ada data guru untuk pencarian aktif.
                    </td>
                  </tr>
                ) : (
                  paginatedRecapRows.map((r) => {
                    const isChecked = selectedRecapSet.has(r.teacher.id);
                    const totalPresent = r.hadir + r.dinas;
                    const predikat = r.predikat;
                    let predikatColor = '#1B5E43';
                    if (!r.hasData) {
                      predikatColor = '#526861';
                    } else if (r.rate < 75) {
                      predikatColor = '#9E2A21';
                    } else if (r.rate < 85) {
                      predikatColor = '#7D5618';
                    } else if (r.rate < 95) {
                      predikatColor = '#215B56';
                    }
                    return (
                      <tr
                        key={r.teacher.id}
                        className={isChecked ? 's5-row-selected' : ''}
                        style={{ opacity: isChecked ? 1 : 0.62 }}
                      >
                        <td className="s5-checkbox-col">
                          <label className="s5-checkbox-label" title={`Pilih ${r.teacher.name}`}>
                            <input
                              type="checkbox"
                              className="s5-checkbox-input"
                              checked={isChecked}
                              onChange={() => toggleSingleRecapTeacher(r.teacher.id)}
                              aria-label={`Pilih ${r.teacher.name} untuk tindakan massal dan PDF`}
                            />
                            <span className="s5-checkbox-box">
                              {isChecked && <Check size={12} strokeWidth={3} />}
                            </span>
                          </label>
                        </td>
                        <td
                          className="s5-tnum"
                          style={{ textAlign: 'center', color: '#526861', fontSize: '0.75rem' }}
                        >
                          {r.no}
                        </td>
                        <td
                          className="s5-tnum"
                          style={{ textAlign: 'center', fontWeight: 700, color: '#124037' }}
                        >
                          {r.teacher.code}
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <MadrasahTeacherAvatar teacher={r.teacher} size={32} showStatusDot={false} />
                            <div>
                              <strong style={{ fontSize: '0.78125rem', color: '#0F201C', display: 'block' }}>
                                {r.teacher.name}
                              </strong>
                              <span style={{ fontSize: '0.75rem', color: '#526861' }}>
                                {r.teacher.roleTitle || 'Guru Mapel'}
                                {r.teacher.nip ? ` · NIP. ${r.teacher.nip}` : ''}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td
                          className="s5-tnum"
                          style={{ textAlign: 'center', fontWeight: 700, color: '#1B5E43' }}
                        >
                          {r.hadir}
                        </td>
                        <td
                          className="s5-tnum"
                          style={{ textAlign: 'center', fontWeight: 600, color: '#5D478B' }}
                        >
                          {r.dinas}
                        </td>
                        <td className="s5-tnum" style={{ textAlign: 'center', color: '#36648B' }}>
                          {r.sakit}
                        </td>
                        <td className="s5-tnum" style={{ textAlign: 'center', color: '#7D5618' }}>
                          {r.izin}
                        </td>
                        <td
                          className="s5-tnum"
                          style={{
                            textAlign: 'center',
                            color: r.alpa > 0 ? '#9E2A21' : '#526861',
                            fontWeight: r.alpa > 0 ? 700 : 400,
                          }}
                        >
                          {r.alpa}
                        </td>
                        <td
                          className="s5-tnum"
                          style={{ textAlign: 'center', fontWeight: 700, color: '#0B2923' }}
                        >
                          {totalPresent}
                        </td>
                        <td className="s5-tnum" style={{ textAlign: 'center', color: '#526861' }}>
                          {effectiveRecapDays}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          {r.hasData ? (
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                              <span className="s5-rate-bar-track">
                                <span
                                  className="s5-rate-bar-fill"
                                  style={{ width: `${r.rate}%`, background: predikatColor }}
                                />
                              </span>
                              <strong className="s5-tnum" style={{ fontSize: '0.75rem', color: predikatColor }}>
                                {r.rate}%
                              </strong>
                            </div>
                          ) : (
                            <span className="s5-tnum" style={{ fontSize: '0.75rem', color: '#526861' }}>
                              —
                            </span>
                          )}
                        </td>
                        <td
                          style={{
                            textAlign: 'center',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            color: predikatColor,
                          }}
                        >
                          {predikat}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Recap Unified Pagination Footbar */}
          <UnifiedPagination
            className="s5-att-unified-footbar"
            totalItems={sortedRecapRows.length}
            page={safeRecapPage}
            pageSize={recapPageSize}
            pageSizeOptions={[10, 20, 25]}
            allowShowAll
            itemLabel="guru"
            selectAriaLabel="Jumlah baris tabel rekap"
            navAriaLabel="Navigasi halaman tabel rekap"
            onPageChange={(next) => setRecapPage(next)}
            onPageSizeChange={(size) => {
              setRecapPageSize(size);
              setRecapPage(1);
            }}
            topSlot={
              <div className="s5-footbar-composition" aria-hidden="true">
                <div className="s5-footbar-seg hadir" style={{ width: `${overallAvgRate}%` }} />
              </div>
            }
            leftExtra={
              <span className="s5-tnum">
                <strong>{recapSelectedTeachers.length}</strong> terpilih · Rata-rata{' '}
                <strong>{overallAvgRate}%</strong>
              </span>
            }
            rightExtra={
              <button
                type="button"
                className="button button-primary button-sm"
                onClick={() => setPdfModalOpen(true)}
                disabled={recapSelectedTeachers.length === 0}
              >
                <Download size={14} /> Ekspor PDF ({recapSelectedTeachers.length} Guru)
              </button>
            }
          />

          {/* Recap Visual Analytics Card (Recharts) */}
          {(() => {
            const effectiveRecapChartMode = recapSummaryAll.isMultiMonth ? recapChartMode : 'status';
            return (
              <section className="s5-att-chart-card" aria-label="Grafik Rekapitulasi Kehadiran Pendidik">
                <div className="s5-att-chart-head">
                  <div>
                    <div className="card-eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <BarChart3 size={13} aria-hidden="true" />
                      <span>
                        {effectiveRecapChartMode === 'monthly'
                          ? 'TREN KEDISIPLINAN BULANAN'
                          : 'DISTRIBUSI STATUS KEHADIRAN'}
                      </span>
                    </div>
                    <h3 style={{ margin: '2px 0 0', fontSize: '16px', color: '#0B2923' }}>
                      {effectiveRecapChartMode === 'monthly'
                        ? 'Persentase Kehadiran Rata-Rata per Bulan (%)'
                        : 'Komposisi Catatan Presensi Seluruh Pendidik'}
                    </h3>
                  </div>

                  {recapSummaryAll.isMultiMonth && (
                    <JewelSegmentedControl<'status' | 'monthly'>
                      ariaLabel="Pilih grafik rekap"
                      roleMode="radiogroup"
                      size="sm"
                      tone="slate"
                      activeId={effectiveRecapChartMode}
                      onChange={setRecapChartMode}
                      items={[
                        { id: 'status', label: 'Distribusi Status' },
                        { id: 'monthly', label: 'Tren Bulanan' },
                      ]}
                    />
                  )}
                </div>

                <div className="s5-att-chart-grid">
                  <div className="s5-att-chart-canvas">
                    {recapAnalytics.totals.totalRecorded === 0 ? (
                      <div className="s5-att-empty-chart">
                        <strong style={{ color: '#0B2923' }}>Belum ada catatan presensi pada periode ini</strong>
                        <span>Simpan presensi harian atau input massal terlebih dahulu untuk melihat grafik analitik.</span>
                      </div>
                    ) : effectiveRecapChartMode === 'monthly' ? (
                      <ResponsiveContainer width="100%" height={210} debounce={50} initialDimension={{ width: 520, height: 210 }}>
                        <BarChart
                          data={recapAnalytics.monthlyTrendData}
                          margin={{ top: 14, right: 12, left: -12, bottom: 4 }}
                        >
                          <CartesianGrid strokeDasharray="4 4" stroke="#E3ECE7" vertical={false} />
                          <XAxis
                            dataKey="shortLabel"
                            tick={{ fill: '#0B2923', fontSize: 12, fontWeight: 600 }}
                            axisLine={{ stroke: '#BCCBC3' }}
                            tickLine={false}
                          />
                          <YAxis
                            domain={[0, 100]}
                            tick={{ fill: '#526861', fontSize: 11, fontWeight: 600 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            cursor={{ fill: 'rgba(18, 64, 55, 0.05)' }}
                            content={({ active, payload }) => {
                              if (!active || !payload?.length) return null;
                              const m = payload[0].payload as (typeof recapAnalytics.monthlyTrendData)[number];
                              return (
                                <div className="s5-recharts-tooltip">
                                  <div className="s5-recharts-tooltip-title">{m.shortLabel}</div>
                                  <div className="s5-recharts-tooltip-row">
                                    <span>Rata-rata Hadir</span>
                                    <strong>{m.recordedDaysCount > 0 ? `${m.rate}%` : '—'}</strong>
                                  </div>
                                  <div className="s5-recharts-tooltip-row">
                                    <span>Hari Tercatat</span>
                                    <strong>{m.recordedDaysCount} hari</strong>
                                  </div>
                                </div>
                              );
                            }}
                          />
                          <Bar dataKey="rate" name="Kehadiran (%)" radius={[6, 6, 0, 0]} maxBarSize={44}>
                            {recapAnalytics.monthlyTrendData.map((entry) => (
                              <Cell key={entry.monthYear} fill={entry.fill} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <ResponsiveContainer width="100%" height={210} debounce={50} initialDimension={{ width: 520, height: 210 }}>
                        <BarChart
                          data={recapAnalytics.statusData}
                          margin={{ top: 14, right: 12, left: -12, bottom: 4 }}
                        >
                          <CartesianGrid strokeDasharray="4 4" stroke="#E3ECE7" vertical={false} />
                          <XAxis
                            dataKey="label"
                            tick={{ fill: '#0B2923', fontSize: 12, fontWeight: 600 }}
                            axisLine={{ stroke: '#BCCBC3' }}
                            tickLine={false}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fill: '#526861', fontSize: 11, fontWeight: 600 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            cursor={{ fill: 'rgba(18, 64, 55, 0.05)' }}
                            content={({ active, payload }) => {
                              if (!active || !payload?.length) return null;
                              const s = payload[0].payload as (typeof recapAnalytics.statusData)[number];
                              const pct =
                                recapAnalytics.totals.totalRecorded > 0
                                  ? Math.round((s.count / recapAnalytics.totals.totalRecorded) * 100)
                                  : 0;
                              return (
                                <div className="s5-recharts-tooltip">
                                  <div className="s5-recharts-tooltip-title">{s.label}</div>
                                  <div className="s5-recharts-tooltip-row">
                                    <span>Jumlah Catatan</span>
                                    <strong>{s.count} entri</strong>
                                  </div>
                                  <div className="s5-recharts-tooltip-row">
                                    <span>Proporsi</span>
                                    <strong>{pct}%</strong>
                                  </div>
                                </div>
                              );
                            }}
                          />
                          <Bar dataKey="count" name="Jumlah Catatan" radius={[6, 6, 0, 0]} maxBarSize={48}>
                            {recapAnalytics.statusData.map((entry) => (
                              <Cell key={entry.key} fill={entry.fill} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>

                  <div className="s5-att-insight-box">
                    <div>
                      <div style={{ fontSize: '12px', fontWeight: 700, color: '#526861', letterSpacing: '0.02em' }}>
                        Ringkasan Kedisiplinan Periode
                      </div>
                      <div className="s5-tnum" style={{ fontSize: '22px', fontWeight: 700, color: '#0B2923', marginTop: '4px' }}>
                        {recapAnalytics.globalAvgRate}% Rata-rata Hadir
                      </div>
                      <div className="s5-tnum" style={{ fontSize: '12px', color: '#465D56', marginTop: '2px' }}>
                        {recapAnalytics.totals.recordedTeachersCount} dari {activeTeachers.length} pendidik memiliki catatan aktif
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: '8px',
                        paddingTop: '10px',
                        borderTop: '1px solid #DCE6E0',
                      }}
                    >
                      <div>
                        <span style={{ display: 'block', fontSize: '12px', color: '#526861', fontWeight: 600 }}>
                          Disiplin ≥ 95%
                        </span>
                        <strong className="s5-tnum" style={{ fontSize: '13px', color: '#1B5E43' }}>
                          {recapAnalytics.totals.disciplineHighCount} guru
                        </strong>
                      </div>
                      <div>
                        <span style={{ display: 'block', fontSize: '12px', color: '#526861', fontWeight: 600 }}>
                          Perlu Pembinaan &lt; 75%
                        </span>
                        <strong
                          className="s5-tnum"
                          style={{ fontSize: '13px', color: recapAnalytics.totals.coachingCount > 0 ? '#9E2A21' : '#124037' }}
                        >
                          {recapAnalytics.totals.coachingCount} guru
                        </strong>
                      </div>
                      <div style={{ gridColumn: 'span 2' }}>
                        <span style={{ display: 'block', fontSize: '12px', color: '#526861', fontWeight: 600 }}>
                          Total Catatan Tersimpan
                        </span>
                        <strong className="s5-tnum" style={{ fontSize: '13px', color: '#0B2923' }}>
                          {recapAnalytics.totals.totalRecorded} entri ({recapAnalytics.totals.hadir} hadir · {recapAnalytics.totals.alpa} alpa)
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            );
          })()}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: DUAL-PANE ZERO-SCROLL HARI LIBUR & KALDIK KEMENAG RI               */}
      {/* ========================================================================= */}
      {activeTab === 'holidays' && (
        <div className="s5-att-panel">
          <div className="s5-att-panel-header">
            <div>
              <div className="s5-page-kicker">KALENDER RESMI NASIONAL &amp; KEMENAG RI</div>
              <h3 style={{ margin: '0.25rem 0 0', fontSize: '1.0625rem', color: '#0B2923', fontWeight: 700 }}>
                Daftar Tanggal Merah, Cuti Bersama &amp; Libur Madrasah
              </h3>
            </div>
            <button
              type="button"
              className="button button-primary"
              onClick={() =>
                handleBatchImportHolidays(
                  unaddedCatalogEventsInYear,
                  `Nasional ${catalogYear}`,
                )
              }
              disabled={unaddedCatalogEventsInYear.length === 0}
              style={{ height: '38px', fontSize: '0.75rem' }}
            >
              <Plus size={14} />
              {unaddedCatalogEventsInYear.length > 0
                ? `Sinkronkan Nasional ${catalogYear} (${unaddedCatalogEventsInYear.length})`
                : `Nasional ${catalogYear} Lengkap`}
            </button>
          </div>

          {/* Single-Row Top Controls (Year 2025–2028 + Category) */}
          <div className="s5-holidays-topbar">
            <JewelSegmentedControl<string>
              ariaLabel="Pilih tahun kalender"
              roleMode="radiogroup"
              size="sm"
              tone="slate"
              activeId={String(catalogYear)}
              onChange={(val) => {
                setCatalogYear(Number(val));
                setHolidayPage(1);
              }}
              items={AVAILABLE_HOLIDAY_YEARS.map((y) => ({
                id: String(y),
                label: String(y),
              }))}
            />

            <div className="s5-jewel-seg-scroll">
              <JewelSegmentedControl<'ALL' | OfficialHolidayCategory>
                ariaLabel="Filter kategori libur"
                roleMode="radiogroup"
                size="sm"
                activeId={catalogFilter}
                onChange={setCatalogFilter}
                items={[
                  { id: 'ALL', label: 'Semua' },
                  { id: 'NASIONAL', label: 'Libur Nasional' },
                  { id: 'CUTI_BERSAMA', label: 'Cuti Bersama' },
                  { id: 'KALDIK_KEMENAG', label: 'Kaldik Kemenag' },
                ]}
              />
            </div>
          </div>

          {/* 12-Month Instant Quick-Jump Strip (Zero Scroll Across 12 Months) */}
          <div className="s5-month-strip" role="group" aria-label="Lompat cepat bulan">
            <button
              type="button"
              className={`s5-month-pill ${catalogMonth === 'ALL' ? 'is-active' : ''}`}
              aria-pressed={catalogMonth === 'ALL'}
              onClick={() => {
                setCatalogMonth('ALL');
                setHolidayPage(1);
              }}
            >
              Semua Bulan
            </button>
            {SHORT_MONTHS_ID.map((mLabel, mIdx) => {
              const monthNum = mIdx + 1;
              const cnt = catalogMonthCounts[mIdx] ?? 0;
              const isActive = catalogMonth === monthNum;
              return (
                <button
                  key={mLabel}
                  type="button"
                  className={`s5-month-pill ${isActive ? 'is-active' : ''}`}
                  aria-pressed={isActive}
                  onClick={() => {
                    setCatalogMonth(monthNum);
                    setHolidayPage(1);
                  }}
                >
                  <span>{mLabel}</span>
                  {cnt > 0 && <span className="s5-month-pill-count s5-tnum">({cnt})</span>}
                </button>
              );
            })}
          </div>

          {/* Dual-Pane Zero-Scroll Split Workspace */}
          <div className="s5-holidays-split">
            {/* LEFT PANE: Compact Official SKB 3 Menteri & Kaldik Kemenag 1-Click Catalog */}
            <div>
              <div className="s5-holidays-pane-head">
                <strong style={{ fontSize: '0.8125rem', color: '#0B2923' }}>
                  Tanggal Merah Otomatis {catalogYear}
                  {catalogMonth !== 'ALL' ? ` · ${MONTHS_FULL_ID[catalogMonth - 1]}` : ''}
                </strong>
                <span className="s5-tnum" style={{ fontSize: '0.75rem', color: '#526861' }}>
                  {catalogEvents.length} agenda · 1-klik Tambah / Lepas
                </span>
              </div>

              <div className="s5-kaldik-scroll" data-lenis-inline-scroll="true">
                {groupedCatalogEvents.length === 0 ? (
                  <div style={{ padding: '28px 16px', textAlign: 'center', fontSize: '0.75rem', color: '#526861' }}>
                    Tidak ada agenda libur resmi pada bulan ini. Pilih bulan lain atau &ldquo;Semua Bulan&rdquo;.
                  </div>
                ) : (
                  groupedCatalogEvents.map(([ym, events]) => {
                    const monthIndex = Number(ym.slice(5, 7)) - 1;
                    const monthTitle = `${MONTHS_FULL_ID[monthIndex] ?? ym} ${ym.slice(0, 4)}`;
                    return (
                      <div key={ym}>
                        <div className="s5-kaldik-month-label">{monthTitle}</div>
                        {events.map((ev) => {
                          const isRegistered = holidays.some((h) => h.date === ev.date);
                          const [, mStr, dStr] = ev.date.split('-');
                          const monthShort = SHORT_MONTHS_ID[Number(mStr) - 1] ?? mStr;
                          const boxType =
                            ev.category === 'KALDIK_KEMENAG'
                              ? 'kemenag'
                              : ev.category === 'CUTI_BERSAMA'
                              ? 'cuti'
                              : '';
                          return (
                            <div
                              key={`${ev.date}-${ev.category}`}
                              className={`s5-kaldik-row ${isRegistered ? 'is-registered' : ''}`}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                                <div className={`s5-kaldik-datebox ${boxType}`}>
                                  <span className="s5-kaldik-day s5-tnum">{Number(dStr)}</span>
                                  <span className="s5-kaldik-mon">{monthShort}</span>
                                </div>
                                <div style={{ minWidth: 0 }}>
                                  <strong
                                    style={{
                                      fontSize: '0.78125rem',
                                      color: '#0F201C',
                                      display: 'block',
                                      lineHeight: 1.25,
                                      whiteSpace: 'nowrap',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                    }}
                                  >
                                    {ev.name}
                                  </strong>
                                  <span
                                    style={{ fontSize: '0.75rem', color: '#526861' }}
                                    data-s5-tooltip={ev.decree}
                                  >
                                    {getCategoryLabel(ev.category)}
                                    {ev.isRedDate ? ' · Tanggal Merah' : ' · Agenda Madrasah'}
                                  </span>
                                </div>
                              </div>

                              <button
                                type="button"
                                className={`button ${isRegistered ? 'button-quiet' : 'button-secondary'}`}
                                onClick={() => handleQuickToggleOfficialEvent(ev)}
                                data-s5-tooltip={
                                  isRegistered
                                    ? 'Klik untuk melepas dari daftar libur madrasah'
                                    : 'Klik untuk menambahkan ke libur madrasah'
                                }
                                style={{
                                  height: '30px',
                                  padding: '0 12px',
                                  fontSize: '0.75rem',
                                  flexShrink: 0,
                                  color: isRegistered ? '#1B5E43' : undefined,
                                }}
                              >
                                {isRegistered ? (
                                  <>
                                    <Check size={13} /> Aktif
                                  </>
                                ) : (
                                  <>
                                    <Plus size={13} /> Tambah
                                  </>
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* RIGHT PANE: Compact Form + Instant Official Red-Date Suggestions + Registered Table + Footbar */}
            <div>
              <div className="s5-holidays-pane-head">
                <strong style={{ fontSize: '0.8125rem', color: '#0B2923' }}>
                  Kalender Libur Madrasah Terdaftar
                </strong>
                <span className="s5-tnum" style={{ fontSize: '0.75rem', color: '#526861' }}>
                  {filteredHolidays.length} tanggal tersimpan
                </span>
              </div>

              {/* Compact 1-Row Inline Add / Edit Form */}
              <form
                onSubmit={handleSaveHoliday}
                style={{
                  display: 'flex',
                  gap: '8px',
                  alignItems: 'flex-end',
                  flexWrap: 'wrap',
                  padding: '10px 12px',
                  background: '#F8FAF8',
                  border: '0.75px solid #D5E0DA',
                  borderRadius: '12px',
                }}
              >
                <div className="s5-field-chip">
                  <label htmlFor="manual-hol-date">Tanggal</label>
                  <div className="s5-input-shell" style={{ height: '34px' }}>
                    <input
                      id="manual-hol-date"
                      type="date"
                      value={newHolidayDate}
                      onChange={(e) => handleHolidayDatePickerChange(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="s5-field-chip" style={{ flex: 1, minWidth: '160px' }}>
                  <label htmlFor="manual-hol-name">Keterangan Hari Libur</label>
                  <div className="s5-input-shell" style={{ width: '100%', height: '34px' }}>
                    <input
                      id="manual-hol-name"
                      type="text"
                      placeholder="Contoh: Milad Madrasah…"
                      value={newHolidayName}
                      onChange={(e) => setNewHolidayName(e.target.value)}
                      style={{ width: '100%' }}
                      required
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="submit"
                    className="button button-primary"
                    disabled={isSaving}
                    style={{ height: '34px', padding: '0 12px', fontSize: '0.75rem' }}
                  >
                    {editingHolidayId ? <Save size={14} /> : <Plus size={14} />}
                    {isSaving ? 'Menyimpan…' : editingHolidayId ? 'Simpan' : 'Tambah'}
                  </button>
                  {editingHolidayId && (
                    <button
                      type="button"
                      className="button button-quiet"
                      onClick={handleCancelEditHoliday}
                      style={{ height: '34px', padding: '0 12px' }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </form>

              {/* Auto-Suggested Official Dates Right Inside Form Area (1-Click Fill/Add) */}
              {detectedOfficialManualDate && !editingHolidayId ? (
                <div
                  className="s5-holiday-alert-banner calm"
                  style={{ padding: '8px 12px' }}
                >
                  <span style={{ fontSize: '0.75rem', color: '#124037', fontWeight: 600 }}>
                    {formatCompactDate(detectedOfficialManualDate.date)}:{' '}
                    <strong>{detectedOfficialManualDate.name}</strong>
                  </span>
                  <button
                    type="button"
                    className="button button-quiet"
                    onClick={() => setNewHolidayName(detectedOfficialManualDate.name)}
                    style={{ height: '32px', fontSize: '0.75rem' }}
                  >
                    Pakai Nama Resmi
                  </button>
                </div>
              ) : (
                quickSuggestOfficialEvents.length > 0 &&
                !editingHolidayId && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#526861' }}>
                      Tambah cepat:
                    </span>
                    {quickSuggestOfficialEvents.map((ev) => (
                      <button
                        key={ev.date}
                        type="button"
                        className="s5-quick-red-chip"
                        onClick={() => handleQuickToggleOfficialEvent(ev)}
                      >
                        <Plus size={11} />
                        <span>
                          {formatCompactDate(ev.date)} · {ev.name.split('(')[0].trim()}
                        </span>
                      </button>
                    ))}
                  </div>
                )
              )}

              {/* Compact Search Bar */}
              <div className="s5-att-toolbar" style={{ padding: '8px 12px' }}>
                <ExpandableSearchBar
                  id="hol-search"
                  size="sm"
                  ariaLabel="Cari hari libur terdaftar"
                  placeholder="Cari tanggal atau nama hari libur…"
                  value={holidaySearch}
                  fullWidthWhenExpanded
                  onChange={(val) => {
                    setHolidaySearch(val);
                    setHolidayPage(1);
                  }}
                />
              </div>

              {/* Registered Holiday Figma Pro Table (Fixed Compact Height = Zero Outer Scroll) */}
              <div className="data-table-wrap s5-figma-table-wrap s5-holiday-table-scroll" data-lenis-inline-scroll="true" data-lenis-prevent-horizontal="true">
                <table className="data-table s5-figma-table">
                  <thead>
                    <tr>
                      <th className="s5-checkbox-col">
                        <label
                          className="s5-checkbox-label"
                          title={isAllHolidayPageSelected ? 'Batal pilih halaman ini' : 'Pilih semua di halaman ini'}
                        >
                          <input
                            type="checkbox"
                            className="s5-checkbox-input"
                            checked={isAllHolidayPageSelected}
                            onChange={toggleHolidaySelectPage}
                            aria-label="Pilih semua hari libur di halaman ini"
                          />
                          <span className={`s5-checkbox-box ${isSomeHolidayPageSelected ? 'indeterminate' : ''}`}>
                            {isAllHolidayPageSelected ? (
                              <Check size={12} strokeWidth={3} />
                            ) : isSomeHolidayPageSelected ? (
                              <Minus size={12} strokeWidth={3} />
                            ) : null}
                          </span>
                        </label>
                      </th>
                      <th style={{ width: '44px', textAlign: 'center' }}>No</th>
                      <th style={{ width: '110px' }}>Tanggal</th>
                      <th>Nama Hari Libur</th>
                      <th style={{ width: '88px', textAlign: 'center' }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedHolidays.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', padding: '24px', color: '#526861' }}>
                          Belum ada hari libur terdaftar. Klik + Tambah di sebelah kiri.
                        </td>
                      </tr>
                    ) : (
                      paginatedHolidays.map((hol, idx) => {
                        const globalIdx =
                          (safeHolidayPage - 1) * (holidayPageSize || filteredHolidays.length) +
                          idx +
                          1;
                        const isSelected = holidaySelectedSet.has(hol.id);
                        return (
                          <tr key={hol.id} className={isSelected ? 's5-row-selected' : undefined}>
                            <td className="s5-checkbox-col">
                              <label className="s5-checkbox-label" title={`Pilih ${hol.name}`}>
                                <input
                                  type="checkbox"
                                  className="s5-checkbox-input"
                                  checked={isSelected}
                                  onChange={() => toggleHolidaySelectOne(hol.id)}
                                  aria-label={`Pilih ${hol.name}`}
                                />
                                <span className="s5-checkbox-box">
                                  {isSelected && <Check size={12} strokeWidth={3} />}
                                </span>
                              </label>
                            </td>
                            <td
                              className="s5-tnum"
                              style={{ textAlign: 'center', color: '#526861', fontSize: '0.75rem' }}
                            >
                              {globalIdx}
                            </td>
                            <td className="s5-tnum" style={{ fontWeight: 700, color: '#A63A2E' }}>
                              {hol.date}
                            </td>
                            <td style={{ fontWeight: 600, color: '#0F201C' }}>{hol.name}</td>
                            <td style={{ textAlign: 'right' }}>
                              <TableRowActions
                                ariaLabel={`Opsi ${hol.name}`}
                                primary={{
                                  label: 'Edit',
                                  icon: <Edit2 size={13} strokeWidth={1.75} />,
                                  iconOnly: true,
                                  onClick: () => handleStartEditHoliday(hol),
                                  ariaLabel: `Edit ${hol.name}`,
                                }}
                                items={[
                                  {
                                    id: 'delete',
                                    label: 'Hapus Hari Libur',
                                    icon: <Trash2 size={13} />,
                                    tone: 'danger',
                                    onClick: () => handleDeleteHoliday(hol.id),
                                  },
                                ]}
                              />
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Holiday Unified Pagination Footbar */}
              <UnifiedPagination
                className="s5-att-unified-footbar"
                totalItems={filteredHolidays.length}
                page={safeHolidayPage}
                pageSize={holidayPageSize}
                pageSizeOptions={[6, 10, 20]}
                allowShowAll
                itemLabel="hari libur"
                selectAriaLabel="Jumlah baris tabel hari libur"
                navAriaLabel="Navigasi halaman hari libur"
                onPageChange={(next) => setHolidayPage(next)}
                onPageSizeChange={(size) => {
                  setHolidayPageSize(size);
                  setHolidayPage(1);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Floating Bulk Action Toolbar for Presensi Guru Tables */}
      {(() => {
        const showDaily = activeTab === 'daily' && validDailySelectedIds.length > 0;
        const showLedger = activeTab === 'teacher' && validLedgerSelectedDates.length > 0;
        const showRecap = activeTab === 'recap' && recapBulkEngaged && validRecapSelectedIds.length > 0;
        const showHolidays = activeTab === 'holidays' && validHolidaySelectedIds.length > 0;
        if (!showDaily && !showLedger && !showRecap && !showHolidays) return null;

        const selectedCount = showDaily
          ? validDailySelectedIds.length
          : showLedger
          ? validLedgerSelectedDates.length
          : showRecap
          ? validRecapSelectedIds.length
          : validHolidaySelectedIds.length;

        const totalAvailableCount = showDaily
          ? filteredDailyTeachers.length
          : showLedger
          ? ledgerRows.length
          : showRecap
          ? sortedRecapRows.length
          : filteredHolidays.length;

        const entityLabel = showDaily
          ? 'Pendidik'
          : showLedger
          ? 'Tanggal'
          : showRecap
          ? 'Pendidik'
          : 'Hari Libur';

        const handleSelectAllScope = () => {
          setAttBulkConfirmDelete(false);
          setAttBulkStatusMode(false);
          if (showDaily) setDailySelectedIds(filteredDailyTeachers.map((t) => t.id));
          else if (showLedger) setLedgerSelectedDates(ledgerRows.map((r) => r.dateStr));
          else if (showRecap) setRecapSelectedTeachers(sortedRecapRows.map((r) => r.teacher.id));
          else if (showHolidays) setHolidaySelectedIds(filteredHolidays.map((h) => h.id));
        };

        const handleCloseBar = () => {
          setAttBulkConfirmDelete(false);
          setAttBulkStatusMode(false);
          if (showDaily) setDailySelectedIds([]);
          else if (showLedger) setLedgerSelectedDates([]);
          else if (showRecap) setRecapBulkEngaged(false);
          else if (showHolidays) setHolidaySelectedIds([]);
        };

        return (
          <div className="s5-bulk-floating-bar" role="region" aria-label="Toolbar Tindakan Massal Presensi Guru">
            <div className="s5-bulk-selection-meta">
              <span className="s5-bulk-count-badge s5-tnum">{selectedCount}</span>
              <span className="s5-bulk-label">{entityLabel} Terpilih</span>
              {totalAvailableCount > selectedCount && (
                <button type="button" className="s5-bulk-select-all-link" onClick={handleSelectAllScope}>
                  Pilih Semua ({totalAvailableCount})
                </button>
              )}
            </div>

            <div className="s5-bulk-divider" aria-hidden="true" />

            <div className="s5-bulk-actions">
              {!attBulkConfirmDelete && !attBulkStatusMode ? (
                <>
                  {(showDaily || showLedger || showRecap) && (
                    <button
                      type="button"
                      className="s5-bulk-btn status"
                      onClick={() => setAttBulkStatusMode(true)}
                      title={
                        showRecap
                          ? `Ubah status aktif ${selectedCount} pendidik terpilih`
                          : `Ubah status kehadiran ${selectedCount} ${entityLabel.toLowerCase()} terpilih`
                      }
                    >
                      <ToggleRight size={14} />
                      <span>{showRecap ? 'Ubah Status Aktif' : 'Ubah Status'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="s5-bulk-btn export"
                    onClick={() => {
                      if (showDaily) handleDailyBulkExportCsv();
                      else if (showLedger) handleLedgerBulkExportCsv();
                      else if (showRecap) handleRecapBulkExportCsv();
                      else if (showHolidays) handleHolidayBulkExportCsv();
                    }}
                    title={`Ekspor ${selectedCount} ${entityLabel.toLowerCase()} terpilih ke CSV`}
                  >
                    <Download size={14} />
                    <span>Ekspor CSV Terpilih</span>
                  </button>

                  <button
                    type="button"
                    className="s5-bulk-btn danger"
                    onClick={() => setAttBulkConfirmDelete(true)}
                    title={`Hapus data ${selectedCount} ${entityLabel.toLowerCase()} terpilih`}
                  >
                    <Trash2 size={14} />
                    <span>Hapus Terpilih</span>
                  </button>
                </>
              ) : attBulkStatusMode ? (
                showRecap ? (
                  <>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#C7DCD2', marginRight: '2px' }}>
                      Status {selectedCount} Pendidik:
                    </span>
                    <button
                      type="button"
                      className="s5-bulk-btn activate"
                      onClick={() => handleRecapBulkToggleActive(true)}
                    >
                      <CheckCircle2 size={14} />
                      <span>Aktifkan</span>
                    </button>
                    <button
                      type="button"
                      className="s5-bulk-btn deactivate"
                      onClick={() => handleRecapBulkToggleActive(false)}
                    >
                      <XCircle size={14} />
                      <span>Nonaktifkan</span>
                    </button>
                    <button
                      type="button"
                      className="s5-bulk-btn subtle"
                      onClick={() => setAttBulkStatusMode(false)}
                    >
                      Batal
                    </button>
                  </>
                ) : (
                  <>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#C7DCD2', marginRight: '2px' }}>
                      Set {selectedCount} {entityLabel}:
                    </span>
                    {QUICK_STATUS_ORDER.map((statusKey) => (
                      <button
                        key={statusKey}
                        type="button"
                        className={`s5-bulk-btn att-${statusKey}`}
                        onClick={() => {
                          if (showDaily) handleDailyBulkStatus(statusKey);
                          else if (showLedger) handleLedgerBulkStatus(statusKey);
                        }}
                      >
                        <span>{STATUS_CONFIG[statusKey].label}</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      className="s5-bulk-btn subtle"
                      onClick={() => setAttBulkStatusMode(false)}
                    >
                      Batal
                    </button>
                  </>
                )
              ) : (
                <>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#FCA5A5', marginRight: '2px' }}>
                    {showRecap
                      ? `Hapus presensi ${recapSummaryAll.periodLabel} (${selectedCount} guru)?`
                      : `Hapus ${selectedCount} ${entityLabel}?`}
                  </span>
                  <button
                    type="button"
                    className="s5-bulk-btn confirm-danger"
                    onClick={() => {
                      if (showDaily) handleDailyBulkDelete();
                      else if (showLedger) handleLedgerBulkDelete();
                      else if (showRecap) handleRecapBulkDelete();
                      else if (showHolidays) handleHolidayBulkDelete();
                    }}
                  >
                    <Check size={14} />
                    <span>Ya, Hapus</span>
                  </button>
                  <button
                    type="button"
                    className="s5-bulk-btn subtle"
                    onClick={() => setAttBulkConfirmDelete(false)}
                  >
                    Batal
                  </button>
                </>
              )}
            </div>

            <button
              type="button"
              className="s5-bulk-close"
              onClick={handleCloseBar}
              title={showRecap ? 'Tutup bilah tindakan' : 'Batalkan pilihan'}
              aria-label={showRecap ? 'Tutup bilah tindakan' : 'Batalkan pilihan'}
            >
              <X size={15} />
            </button>
          </div>
        );
      })()}

      {/* Ekspor PDF Studio Modal (Synced with Selected Recap Teachers & Month Range) */}
      {pdfModalOpen && (
        <AttendancePdfExportModal
          state={state}
          isOpen={pdfModalOpen}
          initialMonth={recapMode === 'range' ? recapSummaryAll.startMonth : currentMonth}
          initialEndMonth={recapMode === 'range' ? recapSummaryAll.endMonth : undefined}
          initialSelectedTeacherIds={validRecapSelectedIds}
          onClose={() => setPdfModalOpen(false)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
