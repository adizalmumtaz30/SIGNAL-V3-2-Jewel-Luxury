import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { autoUpdate, flip, offset, shift, useFloating } from '@floating-ui/react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  Edit2,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Filter,
  GraduationCap,
  LayoutGrid,
  LockKeyhole,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Undo2,
  Users,
  WandSparkles,
  XCircle,
} from 'lucide-react';
import type { AppState, Day, ScheduleEntry, SchoolClass, Subject, Teacher, TimeSlot } from '../domain/types';
import { getTimelineRows, isSlotBlocked, jpToAstronomical, type TimelineRow } from '../domain/time';
import type { validateSchedule } from '../domain/validator';
import {
  buildScheduleLookupIndex,
  evaluateSinglePlacementO1,
  getValidSwapTargets,
  type SwapTargetEvaluation,
} from '../domain/swapValidator';
import { getOfficialScheduleBasisStatus } from '../domain/persuratan/assignments/teacherIntegration';
import { compactSubjectName, compactTeacherName, getPrintableCellColor } from '../utils/pdfExport';
import { exportScheduleXLSX } from '../utils/scheduleXlsxExport';
import { groupClassesForMasterMatrix } from '../utils/matrixGrouping';
import { EditorialPageHeader } from '../components/EditorialPageHeader';
import { MotionPopover } from '../components/KpiMotion';
import {
  JewelSegmentedBar,
  JewelSegmentedControl,
} from '../components/ui/JewelSegmentedControl';
import { ScheduleClassViewport } from '../components/ScheduleClassViewport';
import {
  Button,
  EmptyState,
  TelemetrySpecPill,
  ViewCounterCapsule,
  type ScreenId,
} from '../components/ScreenPrimitives';

interface DropPreviewStatus {
  status: 'safe' | 'conflict' | 'swap' | 'blocked';
  message: string;
}

interface WeeklyClassMatrixTableProps {
  clsId: string;
  clsName: string;
  interactiveMode: 'matrix' | 'single';
  activeDays: Day[];
  timelineRows: TimelineRow[];
  agendaSlotByKey: Map<string, TimeSlot>;
  teachingSlotByKey: Map<string, TimeSlot>;
  entryByKey: Map<string, ScheduleEntry>;
  subjectMap: Map<string, Subject>;
  teacherMap: Map<string, Teacher>;
  filterTeacherId: string;
  filterSubjectId: string;
  colorizeCells: boolean;
  compactLabels: boolean;
  highlightedSlot?: { classId: string; day: Day; jpNo: number } | null;
  dragOverTarget: { classId?: string; day: Day; jpNo: number } | null;
  selectedUnplaced: {
    requirementId: string;
    subjectId: string;
    teacherId: string;
    subjectName: string;
  } | null;
  hasAnyDrag: boolean;
  draggedSlotClassId?: string;
  getDropPreviewStatus: (targetClassId: string, targetDay: Day, targetJpNo: number) => DropPreviewStatus;
  onEditSlot: (classId: string, day: Day, jpNo: number) => void;
  onAssignSlot?: (classId: string, day: Day, jpNo: number, subjectId: string, teacherId: string) => void;
  onClearSelectedUnplaced: () => void;
  onDropOnCell: (clsId: string, day: Day, jpNo: number) => void;
  onDragOverCell: (clsId: string, day: Day, jpNo: number) => void;
  onDragLeaveCell: (clsId: string, day: Day, jpNo: number) => void;
  onDragStartSlot: (clsId: string, day: Day, jpNo: number) => void;
  onDragEndSlot: () => void;
  onOpenCellMenu: (payload: { classId: string; day: Day; jpNo: number; x: number; y: number }) => void;
  swapSource: { classId: string; day: Day; jpNo: number } | null;
  swapTargetMap: Map<string, SwapTargetEvaluation> | null;
  onExecuteSwapTarget: (clsId: string, day: Day, jpNo: number) => void;
}

const WeeklyClassMatrixTable = memo(function WeeklyClassMatrixTable({
  clsId,
  clsName,
  interactiveMode,
  activeDays,
  timelineRows,
  agendaSlotByKey,
  teachingSlotByKey,
  entryByKey,
  subjectMap,
  teacherMap,
  filterTeacherId,
  filterSubjectId,
  colorizeCells,
  compactLabels,
  highlightedSlot,
  dragOverTarget,
  selectedUnplaced,
  hasAnyDrag,
  draggedSlotClassId,
  getDropPreviewStatus,
  onEditSlot,
  onAssignSlot,
  onClearSelectedUnplaced,
  onDropOnCell,
  onDragOverCell,
  onDragLeaveCell,
  onDragStartSlot,
  onDragEndSlot,
  onOpenCellMenu,
  swapSource,
  swapTargetMap,
  onExecuteSwapTarget,
}: WeeklyClassMatrixTableProps) {
  return (
    <table className={`master-class-weekly-table ${interactiveMode === 'single' ? 'is-single-mode' : ''}`}>
      <thead>
        <tr>
          <th scope="col" className="col-time-th">JP / WAKTU</th>
          {activeDays.map((day) => (
            <th key={day} scope="col">
              {day}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {timelineRows.map((tRow) => {
          const timeStr = `${tRow.start}-${tRow.end}`;
          if (!tRow.isKbm) {
            return (
              <tr key={`agenda-${tRow.order}`}>
                <th
                  scope="row"
                  className="jp-row-header non-kbm"
                  title={`${tRow.defaultLabel} (${timeStr})`}
                >
                  <strong>{tRow.defaultLabel}</strong>
                  <small className="s5-tnum">{timeStr}</small>
                </th>
                {activeDays.map((day) => {
                  const slotDef = agendaSlotByKey.get(`${day}|${tRow.order}`);
                  const actType = (slotDef?.activityType || tRow.activityType || '').toLowerCase();
                  const actClass = actType.includes('upacara')
                    ? 'upacara'
                    : actType.includes('religi') || actType.includes('sholat')
                    ? 'religi'
                    : actType.includes('istirahat')
                    ? 'istirahat'
                    : 'lainnya';
                  const label = slotDef?.activityName || slotDef?.label || tRow.defaultLabel;
                  return (
                    <td key={day}>
                      <div
                        className={`master-non-kbm-slot ${actClass}`}
                        title={`${label} (${day}, ${timeStr} WIB): Non-KBM / Terkunci`}
                      >
                        <LockKeyhole size={10} aria-hidden="true" style={{ display: 'inline-block', marginRight: 3, verticalAlign: -1 }} />
                        {label}
                      </div>
                    </td>
                  );
                })}
              </tr>
            );
          }

          const jpNo = tRow.jpNo!;
          return (
            <tr key={jpNo}>
              <th scope="row" className="jp-row-header">
                <strong className="s5-tnum">JP {String(jpNo).padStart(2, '0')}</strong>
                <small className="s5-tnum">{timeStr}</small>
              </th>

              {activeDays.map((day) => {
                const slotDef = teachingSlotByKey.get(`${day}|${jpNo}`);
                const blocked = isSlotBlocked(slotDef);
                const isOver =
                  (interactiveMode === 'single' || dragOverTarget?.classId === clsId) &&
                  dragOverTarget?.day === day &&
                  dragOverTarget?.jpNo === jpNo;
                const preview = isOver ? getDropPreviewStatus(clsId, day, jpNo) : null;
                const isTargetHighlighted =
                  highlightedSlot?.classId === clsId &&
                  highlightedSlot?.day === day &&
                  highlightedSlot?.jpNo === jpNo;

                if (blocked) {
                  const isOutOfKbm = !slotDef;
                  const actType = (slotDef?.activityType || '').toLowerCase();
                  const actClass = actType.includes('upacara')
                    ? 'upacara'
                    : actType.includes('religi') || actType.includes('sholat')
                    ? 'religi'
                    : actType.includes('istirahat')
                    ? 'istirahat'
                    : 'lainnya';

                  return (
                    <td key={day}>
                      <div
                        className={`master-non-kbm-slot ${actClass} ${isOutOfKbm ? 'out-of-kbm' : ''}`}
                        title={
                          isOutOfKbm
                            ? `Di Luar Jam KBM (${day}, JP ${jpNo})`
                            : `${slotDef?.activityName || slotDef?.activityType} (${day}, ${slotDef?.start}-${slotDef?.end} WIB)`
                        }
                      >
                        {isOutOfKbm ? 'Selesai' : (slotDef?.activityName || slotDef?.activityType || 'NON-KBM')}
                      </div>
                    </td>
                  );
                }

                const entry = entryByKey.get(`${clsId}|${day}|${jpNo}`);

                if (!entry) {
                  const assignReady = interactiveMode === 'single' && Boolean(selectedUnplaced);
                  return (
                    <td
                      key={day}
                      style={{ position: 'relative' }}
                      onDragOver={(e) => {
                        if (draggedSlotClassId === clsId || hasAnyDrag) {
                          e.preventDefault();
                          onDragOverCell(clsId, day, jpNo);
                        }
                      }}
                      onDragLeave={() => onDragLeaveCell(clsId, day, jpNo)}
                      onDrop={(e) => {
                        e.preventDefault();
                        onDropOnCell(clsId, day, jpNo);
                      }}
                    >
                      {isOver && preview && (
                        <div className={`drag-hud-overlay drag-hud-${preview.status}`}>
                          <span className="drag-hud-badge">{preview.message}</span>
                        </div>
                      )}
                      {(() => {
                        const slotKey = `${clsId}|${day}|${jpNo}`;
                        const isSwapActiveClass = Boolean(swapSource && swapSource.classId === clsId);
                        const swapEval = isSwapActiveClass ? swapTargetMap?.get(slotKey) : undefined;
                        const isSwapReady = isSwapActiveClass && (swapEval ? swapEval.valid : true);
                        const isSwapConflict = isSwapActiveClass && swapEval !== undefined && !swapEval.valid && swapEval.mode !== 'self';
                        return (
                      <button
                        type="button"
                        data-slot-key={slotKey}
                        className={`master-empty-slot ${assignReady ? 'is-assign-ready' : ''} ${
                          isTargetHighlighted ? 'schedule-cell-target-highlight' : ''
                        } ${isSwapReady ? 'is-swap-target-ready' : ''} ${
                          isSwapConflict ? 'is-swap-target-conflict' : ''
                        }`}
                        aria-label={
                          isSwapConflict && swapEval
                            ? `Tidak dapat dipindah ke ${day} JP ${jpNo}: ${swapEval.reason}`
                            : isSwapReady
                            ? `Pindahkan slot dari ${swapSource?.day} JP ${swapSource?.jpNo} ke ${day} JP ${jpNo}`
                            : assignReady && selectedUnplaced
                            ? `Pasang ${selectedUnplaced.subjectName} pada Kelas ${clsName} ${day} JP ${jpNo}`
                            : `Isi jadwal Kelas ${clsName} ${day} JP ${jpNo}`
                        }
                        onClick={() => {
                          if (isSwapActiveClass) {
                            onExecuteSwapTarget(clsId, day, jpNo);
                            return;
                          }
                          if (interactiveMode === 'single' && selectedUnplaced && onAssignSlot) {
                            onAssignSlot(
                              clsId,
                              day,
                              jpNo,
                              selectedUnplaced.subjectId,
                              selectedUnplaced.teacherId,
                            );
                            onClearSelectedUnplaced();
                            return;
                          }
                          onEditSlot(clsId, day, jpNo);
                        }}
                        title={
                          isSwapConflict && swapEval
                            ? swapEval.reason
                            : isSwapReady
                            ? swapEval?.reason || `Klik untuk memindahkan jadwal ke ${day}, JP ${jpNo}`
                            : assignReady && selectedUnplaced
                            ? `Klik untuk memasang ${selectedUnplaced.subjectName} pada ${day}, JP ${jpNo}`
                            : `Klik untuk mengisi jadwal Kelas ${clsName} pada ${day}, JP ${jpNo}`
                        }
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          {isSwapConflict ? (
                            <>
                              <XCircle size={12} aria-hidden="true" />
                              <span>Bentrok</span>
                            </>
                          ) : isSwapReady ? (
                            <>
                              <ArrowLeftRight size={12} aria-hidden="true" />
                              <span>Pindah Sini</span>
                            </>
                          ) : assignReady && selectedUnplaced ? (
                            '+ Pasang'
                          ) : (
                            '+ Isi'
                          )}
                        </span>
                      </button>
                        );
                      })()}
                    </td>
                  );
                }

                const subject = subjectMap.get(entry.subjectId);
                const teacher = teacherMap.get(entry.teacherId);

                const isHighlighted =
                  (filterTeacherId && entry.teacherId === filterTeacherId) ||
                  (filterSubjectId && entry.subjectId === filterSubjectId);

                let cellBg = '#f5f9f6';
                let cellBorder = '#d7e2da';
                let cellText = '#173637';

                if (colorizeCells && subject?.color) {
                  const { bg, text } = getPrintableCellColor(subject.color);
                  cellBg = `rgb(${bg.join(',')})`;
                  cellBorder = `rgb(${text.map((v) => Math.min(220, v + 80)).join(',')})`;
                  cellText = `rgb(${text.join(',')})`;
                }

                const subjLabel = compactLabels
                  ? compactSubjectName(subject?.name || '', subject?.code)
                  : subject?.name || 'Mapel';

                const teacherLabel = compactLabels
                  ? compactTeacherName(teacher?.name || '', teacher?.code)
                  : teacher?.name || '—';

                return (
                  <td
                    key={day}
                    style={{ position: 'relative' }}
                    onDragOver={(e) => {
                      if (draggedSlotClassId === clsId || hasAnyDrag) {
                        e.preventDefault();
                        onDragOverCell(clsId, day, jpNo);
                      }
                    }}
                    onDragLeave={() => onDragLeaveCell(clsId, day, jpNo)}
                    onDrop={(e) => {
                      e.preventDefault();
                      onDropOnCell(clsId, day, jpNo);
                    }}
                  >
                    {isOver && preview && (
                      <div className={`drag-hud-overlay drag-hud-${preview.status}`}>
                        <span className="drag-hud-badge">{preview.message}</span>
                      </div>
                    )}
                    {(() => {
                      const slotKey = `${clsId}|${day}|${jpNo}`;
                      const isSwapSource =
                        swapSource?.classId === clsId &&
                        swapSource?.day === day &&
                        swapSource?.jpNo === jpNo;
                      const isSwapActiveClass = Boolean(swapSource && swapSource.classId === clsId && !isSwapSource);
                      const swapEval = isSwapActiveClass ? swapTargetMap?.get(slotKey) : undefined;
                      const isSwapTargetReady = isSwapActiveClass && (swapEval ? swapEval.valid : true);
                      const isSwapTargetConflict = isSwapActiveClass && swapEval !== undefined && !swapEval.valid && swapEval.mode !== 'self';
                      const handlePrimaryActivate = () => {
                        if (swapSource && swapSource.classId === clsId) {
                          onExecuteSwapTarget(clsId, day, jpNo);
                          return;
                        }
                        onEditSlot(clsId, day, jpNo);
                      };
                      return (
                        <div className="master-slot-wrap">
                          <div
                            data-slot-key={slotKey}
                            role="button"
                            tabIndex={0}
                            draggable={true}
                            aria-label={
                              isSwapTargetConflict && swapEval
                                ? `Tidak dapat menukar dengan ${subject?.name || 'Mapel'} pada ${day} JP ${jpNo}: ${swapEval.reason}`
                                : isSwapTargetReady
                                ? `Tukar posisi dengan ${subject?.name || 'Mapel'} pada ${day} JP ${jpNo}`
                                : `${subject?.name || 'Mapel'}, ${teacher?.name || 'Guru'}, Kelas ${clsName}, ${day} JP ${jpNo}`
                            }
                            onDragStart={() => onDragStartSlot(clsId, day, jpNo)}
                            onDragEnd={onDragEndSlot}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handlePrimaryActivate();
                              }
                            }}
                            className={`master-slot-btn ${isHighlighted ? 'is-highlighted' : ''} ${
                              isTargetHighlighted ? 'schedule-cell-target-highlight' : ''
                            } ${isSwapSource ? 'is-swap-source' : ''} ${
                              isSwapTargetReady ? 'is-swap-target-ready' : ''
                            } ${isSwapTargetConflict ? 'is-swap-target-conflict' : ''}`}
                            onClick={handlePrimaryActivate}
                            style={{
                              background: isSwapTargetConflict ? undefined : cellBg,
                              borderColor: isSwapTargetConflict ? undefined : (isHighlighted ? '#bc945e' : cellBorder),
                              color: isSwapTargetConflict ? undefined : cellText,
                            }}
                            title={
                              isSwapTargetConflict && swapEval
                                ? swapEval.reason
                                : isSwapTargetReady
                                ? swapEval?.reason || `Klik untuk menukar dengan ${subject?.name || 'Mapel'} (${day}, JP ${jpNo})`
                                : `${subject?.name || 'Mapel'} (${teacher?.name || 'Guru'})${subject?.specialRoom ? `\nRuang Khusus: ${subject.specialRoom}` : ''}\nKelas ${clsName} · ${day}, JP ${jpNo} (${timeStr})\nKlik untuk mengedit atau seret untuk memindahkan alokasi`
                            }
                          >
                            <div className="master-slot-subject">{subjLabel}</div>
                            <div className="master-slot-teacher">
                              {teacher?.code && <span className="teacher-code-badge s5-tnum">{teacher.code}</span>}
                              <span className="teacher-name-text">{teacherLabel}</span>
                            </div>
                            {subject?.specialRoom && (
                              <div className="master-slot-room-tag">{subject.specialRoom}</div>
                            )}
                          </div>
                          <button
                            type="button"
                            className="quick-cell-trigger"
                            title="Menu Cepat Slot"
                            aria-label={`Menu cepat slot ${day} JP ${jpNo}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              const rect = e.currentTarget.getBoundingClientRect();
                              onOpenCellMenu({
                                classId: clsId,
                                day,
                                jpNo,
                                x: Math.min(window.innerWidth - 220, rect.left),
                                y: Math.min(window.innerHeight - 240, rect.bottom + 4),
                              });
                            }}
                          >
                            <MoreHorizontal size={11} aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })()}
                  </td>
                );
              })}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
});

export function ScheduleScreen({
  state,
  selectedClass,
  onSelectClass,
  highlightedSlot,
  onClearHighlightedSlot,
  onJumpToSlot,
  onEditSlot,
  onClearSlot,
  onAssignSlot,
  onDropSlot,
  onGenerate,
  isGenerating,
  onPublish,
  onExportCSV,
  onExportXLSX,
  onOpenPdfModal,
  onOpenValidationModal,
  onLaunchTeachingSk,
  onNavigate,
  report,
  lastMove,
  onUndoMove,
}: {
  state: AppState;
  selectedClass: string;
  onSelectClass: (value: string) => void;
  highlightedSlot?: { classId: string; day: Day; jpNo: number } | null;
  onClearHighlightedSlot?: () => void;
  onJumpToSlot?: (classId: string, day: Day, jpNo: number) => void;
  onEditSlot: (classId: string, day: Day, jpNo: number) => void;
  onClearSlot?: (classId: string, day: Day, jpNo: number) => void;
  onAssignSlot?: (classId: string, day: Day, jpNo: number, subjectId: string, teacherId: string) => void;
  onDropSlot: (source: { classId: string; day: Day; jpNo: number }, target: { day: Day; jpNo: number }) => void;
  onGenerate: () => void;
  isGenerating: boolean;
  onPublish: () => void;
  onExportCSV: () => void;
  onExportXLSX?: () => void;
  onOpenPdfModal: () => void;
  onOpenValidationModal: () => void;
  onLaunchTeachingSk?: (scheduleVersionId?: string | null) => void;
  onNavigate: (screen: ScreenId) => void;
  report: ReturnType<typeof validateSchedule>;
  lastMove: { entries: ScheduleEntry[]; description: string } | null;
  onUndoMove: () => void;
}) {
  const [draggedSlot, setDraggedSlot] = useState<{ classId: string; day: Day; jpNo: number } | null>(null);
  const [draggedUnplaced, setDraggedUnplaced] = useState<{ subjectId: string; teacherId: string } | null>(null);
  const [selectedUnplaced, setSelectedUnplaced] = useState<{
    requirementId: string;
    subjectId: string;
    teacherId: string;
    subjectName: string;
  } | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<{ classId?: string; day: Day; jpNo: number } | null>(null);
  const [cellMenu, setCellMenu] = useState<{ classId: string; day: Day; jpNo: number; x: number; y: number } | null>(null);
  const [swapSource, setSwapSource] = useState<{ classId: string; day: Day; jpNo: number } | null>(null);

  const [viewMode, setViewMode] = useState<'all' | 'single' | 'teacher'>('all');
  const [selectedTeacherFilter, setSelectedTeacherFilter] = useState<string>('all');

  useEffect(() => {
    if (!highlightedSlot) return;
    setViewMode('single');
    if (highlightedSlot.classId) {
      onSelectClass(highlightedSlot.classId);
    }
    const timer = window.setTimeout(() => {
      const el = document.querySelector(
        `[data-slot-key="${highlightedSlot.classId}|${highlightedSlot.day}|${highlightedSlot.jpNo}"]`,
      );
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      el?.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'center',
        inline: 'center',
      });
    }, 90);
    return () => window.clearTimeout(timer);
  }, [highlightedSlot, onSelectClass]);
  const [filterTeacherId, setFilterTeacherId] = useState<string>('');
  const [filterSubjectId, setFilterSubjectId] = useState<string>('');
  const [colorizeCells, setColorizeCells] = useState<boolean>(true);
  const [compactLabels, setCompactLabels] = useState<boolean>(true);
  const [filterLevel, setFilterLevel] = useState<string>('all');
  const [filterRombelRow, setFilterRombelRow] = useState<string>('all');

  useEffect(() => {
    setSelectedUnplaced(null);
  }, [selectedClass, viewMode]);

  const [viewOptionsOpen, setViewOptionsOpen] = useState<boolean>(false);
  const [filterPopoverOpen, setFilterPopoverOpen] = useState<boolean>(false);
  const viewOptionsRef = useRef<HTMLDivElement>(null);
  const filterPopoverRef = useRef<HTMLDivElement>(null);

  const filterFloating = useFloating({
    open: filterPopoverOpen,
    onOpenChange: setFilterPopoverOpen,
    placement: 'bottom-start',
    middleware: [offset(8), flip({ padding: 10 }), shift({ padding: 10 })],
    whileElementsMounted: autoUpdate,
  });

  const viewFloating = useFloating({
    open: viewOptionsOpen,
    onOpenChange: setViewOptionsOpen,
    placement: 'bottom-end',
    middleware: [offset(8), flip({ padding: 10 }), shift({ padding: 10 })],
    whileElementsMounted: autoUpdate,
  });

  const activeMatrixFilterCount =
    (filterLevel !== 'all' ? 1 : 0) +
    (filterRombelRow !== 'all' ? 1 : 0) +
    (filterTeacherId ? 1 : 0) +
    (filterSubjectId ? 1 : 0);

  const cellMenuRef = useRef<HTMLDivElement | null>(null);
  const cellMenuTriggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!viewOptionsOpen && !filterPopoverOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inViewTrigger = viewOptionsRef.current?.contains(target) ?? false;
      const inViewFloating = viewFloating.refs.floating.current?.contains(target) ?? false;
      if (!inViewTrigger && !inViewFloating) {
        setViewOptionsOpen(false);
      }
      const inFilterTrigger = filterPopoverRef.current?.contains(target) ?? false;
      const inFilterFloating = filterFloating.refs.floating.current?.contains(target) ?? false;
      if (!inFilterTrigger && !inFilterFloating) {
        setFilterPopoverOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !e.defaultPrevented &&
        document.querySelectorAll('[role="dialog"][aria-modal="true"]').length === 0
      ) {
        e.stopPropagation();
        setViewOptionsOpen(false);
        setFilterPopoverOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [viewOptionsOpen, filterPopoverOpen, filterFloating.refs.floating, viewFloating.refs.floating]);

  useEffect(() => {
    if (!cellMenu) {
      if (cellMenuTriggerRef.current?.isConnected) {
        cellMenuTriggerRef.current.focus();
      }
      cellMenuTriggerRef.current = null;
      return;
    }
    if (!cellMenuTriggerRef.current && document.activeElement instanceof HTMLElement) {
      cellMenuTriggerRef.current = document.activeElement;
    }
    const focusTimer = window.setTimeout(() => {
      const firstItem = cellMenuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]');
      firstItem?.focus();
    }, 15);
    const handleClose = () => setCellMenu(null);
    const handleScrollClose = (event: Event) => {
      const target = event.target as Node | null;
      if (target && cellMenuRef.current?.contains(target)) return;
      setCellMenu(null);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (document.querySelectorAll('[role="dialog"][aria-modal="true"]').length > 0) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        setCellMenu(null);
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const items = Array.from(
          cellMenuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [],
        );
        if (items.length === 0) return;
        e.preventDefault();
        const cur = items.indexOf(document.activeElement as HTMLButtonElement);
        const nextIdx =
          e.key === 'ArrowDown'
            ? (cur + 1) % items.length
            : (cur - 1 + items.length) % items.length;
        items[nextIdx]?.focus();
      }
    };
    window.addEventListener('click', handleClose);
    window.addEventListener('scroll', handleScrollClose, true);
    window.addEventListener('resize', handleClose);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('click', handleClose);
      window.removeEventListener('scroll', handleScrollClose, true);
      window.removeEventListener('resize', handleClose);
      window.removeEventListener('keydown', handleKey);
    };
  }, [cellMenu]);

  useEffect(() => {
    if (!swapSource) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !e.defaultPrevented &&
        document.querySelectorAll('[role="dialog"][aria-modal="true"]').length === 0
      ) {
        e.stopPropagation();
        setSwapSource(null);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [swapSource]);

  const scheduleEntries = useMemo(() => state.draft ?? state.activeSchedule ?? [], [state.draft, state.activeSchedule]);

  const {
    classMap,
    subjectMap,
    teacherMap,
    entryByKey,
    entriesCountByClass,
    reqJpByClass,
    agendaSlotByKey,
    teachingSlotByKey,
    activeTeachingSlotByKey,
  } = useMemo(() => {
    const cMap = new Map<string, SchoolClass>();
    for (const c of state.classes) cMap.set(c.id, c);

    const sMap = new Map<string, Subject>();
    for (const s of state.subjects) sMap.set(s.id, s);

    const tMap = new Map<string, Teacher>();
    for (const t of state.teachers) tMap.set(t.id, t);

    const eMap = new Map<string, ScheduleEntry>();
    const eCount = new Map<string, number>();
    for (const e of scheduleEntries) {
      eMap.set(`${e.classId}|${e.day}|${e.jpNo}`, e);
      eCount.set(e.classId, (eCount.get(e.classId) ?? 0) + 1);
    }

    const rMap = new Map<string, number>();
    for (const r of state.requirements) {
      rMap.set(r.classId, (rMap.get(r.classId) ?? 0) + r.requiredJP);
    }

    const agendaMap = new Map<string, TimeSlot>();
    const teachingMap = new Map<string, TimeSlot>();
    const activeTeachingMap = new Map<string, TimeSlot>();
    for (const s of state.slots) {
      agendaMap.set(`${s.day}|${s.order}`, s);
      if (s.kind === 'TEACHING' && s.jpNo !== undefined) {
        teachingMap.set(`${s.day}|${s.jpNo}`, s);
        if (s.active) activeTeachingMap.set(`${s.day}|${s.jpNo}`, s);
      }
    }

    return {
      classMap: cMap,
      subjectMap: sMap,
      teacherMap: tMap,
      entryByKey: eMap,
      entriesCountByClass: eCount,
      reqJpByClass: rMap,
      agendaSlotByKey: agendaMap,
      teachingSlotByKey: teachingMap,
      activeTeachingSlotByKey: activeTeachingMap,
    };
  }, [state.classes, state.subjects, state.teachers, state.requirements, state.slots, scheduleEntries]);

  const scheduleLookupIndex = useMemo(
    () => buildScheduleLookupIndex(state, scheduleEntries),
    [state, scheduleEntries],
  );

  const swapTargetMap = useMemo(
    () => (swapSource ? getValidSwapTargets(state, scheduleEntries, swapSource, scheduleLookupIndex) : null),
    [state, scheduleEntries, swapSource, scheduleLookupIndex],
  );

  const dragTargetMap = useMemo(
    () => (draggedSlot ? getValidSwapTargets(state, scheduleEntries, draggedSlot, scheduleLookupIndex) : null),
    [state, scheduleEntries, draggedSlot, scheduleLookupIndex],
  );

  const getDropPreviewStatus = useCallback((
    targetClassId: string,
    targetDay: Day,
    targetJpNo: number,
  ): DropPreviewStatus => {
    if (!activeTeachingSlotByKey.has(`${targetDay}|${targetJpNo}`)) {
      return { status: 'blocked', message: 'Bukan jam KBM aktif (Terkunci)' };
    }

    if (draggedUnplaced) {
      const evalPlacement = evaluateSinglePlacementO1(
        scheduleLookupIndex,
        {
          classId: targetClassId,
          subjectId: draggedUnplaced.subjectId,
          teacherId: draggedUnplaced.teacherId,
        },
        targetDay,
        targetJpNo,
      );
      if (!evalPlacement.valid) {
        return { status: 'conflict', message: evalPlacement.reason };
      }
      return {
        status: evalPlacement.mode === 'swap' ? 'swap' : 'safe',
        message: evalPlacement.reason,
      };
    }

    if (!draggedSlot || !dragTargetMap) return { status: 'safe', message: '' };
    const evalSwap = dragTargetMap.get(`${targetClassId}|${targetDay}|${targetJpNo}`);
    if (!evalSwap) {
      return { status: 'blocked', message: 'Di luar kelas sumber' };
    }
    if (evalSwap.mode === 'self') {
      return { status: 'blocked', message: 'Posisi saat ini' };
    }
    if (!evalSwap.valid) {
      return { status: 'conflict', message: evalSwap.reason };
    }
    return {
      status: evalSwap.mode === 'swap' ? 'swap' : 'safe',
      message: evalSwap.reason,
    };
  }, [activeTeachingSlotByKey, scheduleLookupIndex, draggedSlot, draggedUnplaced, dragTargetMap]);

  const handleClearSelectedUnplaced = useCallback(() => setSelectedUnplaced(null), []);
  const handleDragStartSlot = useCallback((clsId: string, day: Day, jpNo: number) => {
    setDraggedSlot({ classId: clsId, day, jpNo });
  }, []);
  const handleDragEndSlot = useCallback(() => {
    setDraggedSlot(null);
    setDragOverTarget(null);
  }, []);
  const handleDragOverCell = useCallback((clsId: string, day: Day, jpNo: number) => {
    setDragOverTarget((prev) =>
      prev?.classId === clsId && prev?.day === day && prev?.jpNo === jpNo ? prev : { classId: clsId, day, jpNo }
    );
  }, []);
  const handleDragLeaveCell = useCallback((clsId: string, day: Day, jpNo: number) => {
    setDragOverTarget((prev) =>
      prev?.classId === clsId && prev?.day === day && prev?.jpNo === jpNo ? null : prev
    );
  }, []);
  const handleDropOnCell = useCallback((clsId: string, day: Day, jpNo: number) => {
    setDragOverTarget(null);
    if (draggedSlot && draggedSlot.classId === clsId) {
      onDropSlot(draggedSlot, { day, jpNo });
      setDraggedSlot(null);
    } else if (draggedUnplaced && onAssignSlot) {
      onAssignSlot(clsId, day, jpNo, draggedUnplaced.subjectId, draggedUnplaced.teacherId);
      setDraggedUnplaced(null);
    }
  }, [draggedSlot, draggedUnplaced, onDropSlot, onAssignSlot]);

  const handleExecuteSwapTarget = useCallback(
    (targetClassId: string, day: Day, jpNo: number) => {
      if (!swapSource || swapSource.classId !== targetClassId) return;
      if (swapSource.day === day && swapSource.jpNo === jpNo) {
        setSwapSource(null);
        return;
      }
      onDropSlot(swapSource, { day, jpNo });
      setSwapSource(null);
    },
    [swapSource, onDropSlot],
  );

  const unplacedList = useMemo(() => {
    if (!selectedClass) return [];
    const classReqs = state.requirements.filter((r) => r.classId === selectedClass);
    return classReqs
      .map((r) => {
        const allocatedCount = scheduleEntries.filter(
          (e) => e.classId === selectedClass && e.subjectId === r.subjectId,
        ).length;
        const remaining = Math.max(0, r.requiredJP - allocatedCount);
        const subject = subjectMap.get(r.subjectId);
        const teacher = teacherMap.get(r.teacherId);
        return {
          requirementId: r.id,
          subjectId: r.subjectId,
          teacherId: r.teacherId,
          subjectName: subject?.name || 'Mapel',
          subjectCode: subject?.code || 'MAPEL',
          subjectColor: subject?.color || '#24635e',
          teacherName: teacher?.name || 'Guru',
          teacherCode: teacher?.code || '—',
          requiredJP: r.requiredJP,
          allocatedCount,
          remaining,
        };
      })
      .filter((item) => item.remaining > 0);
  }, [state.requirements, scheduleEntries, subjectMap, teacherMap, selectedClass]);

  const hasEntries = scheduleEntries.length > 0;
  const activeDays = state.settings.activeDays;
  const timelineRows = useMemo(
    () => getTimelineRows(state.slots, state.settings.teachingPeriodsPerDay),
    [state.slots, state.settings.teachingPeriodsPerDay],
  );
  const published = !state.draft && !!state.activeSchedule?.length;
  const activeClasses = useMemo(() => state.classes.filter((c) => c.isActive), [state.classes]);
  const activeTeachers = useMemo(() => state.teachers.filter((t) => t.isActive), [state.teachers]);
  const periodMinutes = state.settings.periodMinutes ?? 40;
  const totalAllocatedJp = scheduleEntries.length;
  const totalAstroHours = ((totalAllocatedJp * periodMinutes) / 60).toFixed(1);
  const targetRequiredJp = state.requirements.reduce((sum, r) => sum + r.requiredJP, 0);

  const rombelRows = useMemo(() => groupClassesForMasterMatrix(activeClasses), [activeClasses]);
  const uniqueLevels = useMemo(
    () => Array.from(new Set(activeClasses.map((c) => c.level).filter(Boolean))).sort(),
    [activeClasses],
  );
  const visibleRombelRows = useMemo(() => {
    return rombelRows
      .filter((row) => filterRombelRow === 'all' || row.sectionKey === filterRombelRow)
      .map((row) => ({
        ...row,
        classes: row.classes.filter((cls) => filterLevel === 'all' || cls.level === filterLevel),
      }))
      .filter((row) => row.classes.length > 0);
  }, [rombelRows, filterRombelRow, filterLevel]);

  const skBasis = getOfficialScheduleBasisStatus(state);

  return (
    <>
      <EditorialPageHeader
        kicker="MANAJEMEN JADWAL"
        title="Jadwal Pelajaran"
        subtitle="Atur jadwal mingguan tiap kelas dan guru."
        meta={
          <>
            <TelemetrySpecPill>{activeClasses.length} Rombel Aktif</TelemetrySpecPill>
            <TelemetrySpecPill showDot tone={unplacedList.length === 0 ? 'emerald' : 'amber'}>
              {totalAllocatedJp}/{targetRequiredJp > 0 ? targetRequiredJp : totalAllocatedJp} JP Teralokasi
            </TelemetrySpecPill>
            <TelemetrySpecPill>{totalAstroHours} Jam Efektif</TelemetrySpecPill>
          </>
        }
        ruleInfo={{
          title: 'Panduan Matriks Jadwal',
          items: [
            'Klik sel untuk menambah/mengedit slot atau seret kartu untuk menukar jadwal.',
            'Slot non-KBM (upacara, istirahat, religi) terkunci otomatis agar tidak tertabrak.',
            'Semua perpindahan langsung divalidasi dan bisa diurungkan melalui menu Ekspor & Aksi.',
          ],
        }}
        overflowLabel="Ekspor & Aksi"
        overflowIcon={<Download size={15} strokeWidth={1.5} />}
        overflowActions={[
          {
            id: 'export-pdf',
            label: 'Cetak & Ekspor PDF',
            description: 'Jadwal Induk, Semua Kelas A4, Per Kelas & Guru',
            icon: <FileText size={15} strokeWidth={1.5} />,
            onClick: onOpenPdfModal,
          },
          {
            id: 'export-xlsx',
            label: 'Unduh Excel (.xlsx)',
            description: 'Matriks Kelas, Matriks Guru & Rekap JTM berformula',
            icon: <FileSpreadsheet size={15} strokeWidth={1.5} />,
            onClick: () => (onExportXLSX ? onExportXLSX() : exportScheduleXLSX(state, scheduleEntries)),
          },
          {
            id: 'export-csv',
            label: 'Unduh Data CSV',
            description: 'Format spreadsheet datar siap olah',
            icon: <FileSpreadsheet size={15} strokeWidth={1.5} />,
            onClick: onExportCSV,
          },
          ...(lastMove
            ? [
                {
                  id: 'undo-move',
                  label: 'Urungkan Perpindahan Terakhir',
                  description: lastMove.description,
                  icon: <Undo2 size={15} strokeWidth={1.5} />,
                  onClick: onUndoMove,
                },
              ]
            : []),
          ...(onLaunchTeachingSk
            ? [
                {
                  id: 'teaching-sk',
                  label: 'Buat SK Mengajar',
                  description: skBasis.allowed
                    ? `Sumber resmi v${skBasis.selectedVersion?.version.version ?? ''}`
                    : 'Terbitkan jadwal resmi terlebih dahulu',
                  icon: <FileCheck2 size={15} strokeWidth={1.5} />,
                  disabled: !skBasis.allowed,
                  onClick: () => onLaunchTeachingSk(skBasis.selectedVersion?.version.id ?? null),
                },
              ]
            : []),
          {
            id: 'generator-rules',
            label: 'Aturan Solver & Generator',
            description: 'Atur seed, batas iterasi & kandidat susunan',
            icon: <SlidersHorizontal size={15} strokeWidth={1.5} />,
            onClick: () => onNavigate('generator'),
          },
        ]}
        primaryAction={{
          label: 'Susun Jadwal Otomatis',
          loadingLabel: 'Menyusun…',
          loading: isGenerating,
          icon: <WandSparkles size={15} strokeWidth={1.5} />,
          onClick: onGenerate,
          disabled: isGenerating,
        }}
      />

      <JewelSegmentedBar
        rightSlot={
          <ViewCounterCapsule className="s5-tabs-meta-strip" ariaLabel="Ringkasan rombel dan alokasi JP">
            <strong>{activeClasses.length}</strong>
            <span>Rombel</span>
            <span className="s5-counter-divider" aria-hidden="true" />
            <span>
              {totalAllocatedJp}/{targetRequiredJp > 0 ? targetRequiredJp : totalAllocatedJp} JP ({totalAstroHours}j)
            </span>
          </ViewCounterCapsule>
        }
      >
        <JewelSegmentedControl<'all' | 'single' | 'teacher'>
          ariaLabel="Mode tampilan jadwal"
          layoutId="scheduleViewPill"
          roleMode="radiogroup"
          className="s5-segmented-nav schedule-view-switcher"
          tabClassName="s5-segmented-btn view-switch-btn"
          activeClassName="active"
          activeId={viewMode}
          onChange={setViewMode}
          items={[
            {
              id: 'all',
              label: 'Matriks Seluruh Kelas',
              icon: <LayoutGrid size={15} />,
              title: 'Tampilan matriks terpadu semua kelas dalam satu layar',
            },
            {
              id: 'single',
              label: 'Editor Per-Kelas',
              icon: <GraduationCap size={15} />,
              title: 'Tampilan detail per kelas dengan drag-and-drop',
            },
            {
              id: 'teacher',
              label: 'Matriks Per Guru',
              icon: <Users size={15} />,
              title: 'Tampilan jadwal mengajar mingguan per guru',
            },
          ]}
        />
      </JewelSegmentedBar>

      <div className="toolbar-card s5-schedule-unified-toolbar">
        <div className="s5-schedule-toolbar-left">
          {viewMode === 'single' ? (
            <div className="class-selector-wrap">
              <div className="select-with-icon">
                <GraduationCap size={16} />
                <select
                  id="schedule-class"
                  aria-label="Pilih Kelas"
                  value={selectedClass}
                  onChange={(e) => onSelectClass(e.target.value)}
                >
                  <option value="">Pilih kelas</option>
                  {activeClasses.map((item) => (
                    <option key={item.id} value={item.id}>
                      Kelas {item.name}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} />
              </div>
            </div>
          ) : viewMode === 'teacher' ? (
            <div className="class-selector-wrap">
              <div className="select-with-icon">
                <Users size={16} />
                <select
                  id="schedule-teacher-filter"
                  aria-label="Pilih Guru"
                  value={selectedTeacherFilter}
                  onChange={(e) => setSelectedTeacherFilter(e.target.value)}
                >
                  <option value="all">Semua Guru ({activeTeachers.length})</option>
                  {activeTeachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.code} · {t.name}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} />
              </div>
            </div>
          ) : (
            <div className="s5-schedule-filter-wrap" ref={filterPopoverRef}>
              <button
                ref={filterFloating.refs.setReference}
                type="button"
                className={`button button-secondary ${filterPopoverOpen || activeMatrixFilterCount > 0 ? 'is-active' : ''}`}
                onClick={() => setFilterPopoverOpen((v) => !v)}
                aria-expanded={filterPopoverOpen}
                title="Saring tingkat, kelompok paralel, guru, atau mapel"
              >
                <Filter size={14} />
                <span>Filter</span>
                {activeMatrixFilterCount > 0 && (
                  <span className="s5-filter-count-badge">{activeMatrixFilterCount}</span>
                )}
                <ChevronDown
                  size={13}
                  aria-hidden="true"
                  className={`s5-chevron-toggle ${filterPopoverOpen ? 'is-open' : ''}`}
                />
              </button>

              {activeMatrixFilterCount > 0 && (
                <button
                  type="button"
                  className="button button-sm matrix-reset-filter-btn is-icon-only"
                  onClick={() => {
                    setFilterLevel('all');
                    setFilterRombelRow('all');
                    setFilterTeacherId('');
                    setFilterSubjectId('');
                  }}
                  aria-label="Reset seluruh filter aktif"
                  data-s5-tooltip={`Reset filter (${activeMatrixFilterCount})`}
                >
                  <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />
                </button>
              )}

              <MotionPopover
                isOpen={filterPopoverOpen}
                floatingRef={filterFloating.refs.setFloating}
                floatingStyle={{ ...filterFloating.floatingStyles, zIndex: 380, right: 'auto' }}
                className="s5-schedule-filter-popover"
                role="dialog"
                ariaLabel="Filter dan sorotan matriks jadwal"
              >
                <div className="s5-schedule-filter-popover-head">
                  <span className="s5-schedule-filter-popover-title">Filter &amp; Sorotan Matriks</span>
                  {activeMatrixFilterCount > 0 && (
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => {
                        setFilterLevel('all');
                        setFilterRombelRow('all');
                        setFilterTeacherId('');
                        setFilterSubjectId('');
                      }}
                    >
                      Reset ({activeMatrixFilterCount})
                    </button>
                  )}
                </div>
                <div className="s5-schedule-filter-grid">
                  <div className="s5-schedule-filter-field">
                    <label htmlFor="matrix-filter-level">Tingkat Kelas</label>
                    <select
                      id="matrix-filter-level"
                      className="master-filter-select"
                      value={filterLevel}
                      onChange={(e) => setFilterLevel(e.target.value)}
                    >
                      <option value="all">Semua Tingkat ({uniqueLevels.join(', ') || 'Semua'})</option>
                      {uniqueLevels.map((lvl) => (
                        <option key={lvl} value={lvl}>
                          Tingkat {lvl}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="s5-schedule-filter-field">
                    <label htmlFor="matrix-filter-row">Kelompok Paralel</label>
                    <select
                      id="matrix-filter-row"
                      className="master-filter-select"
                      value={filterRombelRow}
                      onChange={(e) => setFilterRombelRow(e.target.value)}
                    >
                      <option value="all">Semua Kelompok ({rombelRows.length})</option>
                      {rombelRows.map((r) => (
                        <option key={r.sectionKey} value={r.sectionKey}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="s5-schedule-filter-field">
                    <label htmlFor="matrix-filter-teacher">Sorot Guru</label>
                    <select
                      id="matrix-filter-teacher"
                      className="master-filter-select"
                      value={filterTeacherId}
                      onChange={(e) => setFilterTeacherId(e.target.value)}
                    >
                      <option value="">Semua Guru</option>
                      {activeTeachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="s5-schedule-filter-field">
                    <label htmlFor="matrix-filter-subject">Sorot Mapel</label>
                    <select
                      id="matrix-filter-subject"
                      className="master-filter-select"
                      value={filterSubjectId}
                      onChange={(e) => setFilterSubjectId(e.target.value)}
                    >
                      <option value="">Semua Mapel</option>
                      {state.subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.code})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </MotionPopover>
            </div>
          )}

          <button
            type="button"
            className={`interactive-status-badge ${
              state.draft ? (report.valid ? 'is-valid' : 'is-warning') : published ? 'is-published' : 'is-neutral'
            }`}
            onClick={onOpenValidationModal}
            title="Klik untuk membuka audit & detail validasi bentrok jadwal"
          >
            <ShieldCheck size={14} className="status-badge-icon" />
            <span className="status-badge-text">
              {state.draft
                ? report.valid
                  ? 'Draf Valid · Bebas Bentrok'
                  : `${report.hardErrorCount} Bentrok`
                : published
                ? `Terbit · v${state.history[0]?.version ?? '1'}`
                : 'Belum Dibuat'}
            </span>
          </button>
        </div>

        <div className="schedule-toolbar-actions">
          <div style={{ position: 'relative' }} ref={viewOptionsRef}>
            <button
              ref={viewFloating.refs.setReference}
              type="button"
              aria-expanded={viewOptionsOpen}
              className={`button button-secondary ${viewOptionsOpen ? 'is-active' : ''}`}
              onClick={() => setViewOptionsOpen((v) => !v)}
              title="Sesuaikan tampilan warna dan label sel jadwal"
            >
              <SlidersHorizontal size={14} aria-hidden="true" />
              <span>Tampilan</span>
              <ChevronDown
                size={13}
                aria-hidden="true"
                className={`s5-chevron-toggle ${viewOptionsOpen ? 'is-open' : ''}`}
              />
            </button>

            <MotionPopover
              isOpen={viewOptionsOpen}
              floatingRef={viewFloating.refs.setFloating}
              floatingStyle={{ ...viewFloating.floatingStyles, zIndex: 380, right: 'auto' }}
              className="view-options-popover"
              role="dialog"
              ariaLabel="Pengaturan tampilan sel jadwal"
            >
              <div>
                <div className="view-popover-title">Format Visual Sel</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <label className="master-toggle-label">
                    <input
                      type="checkbox"
                      checked={colorizeCells}
                      onChange={(e) => setColorizeCells(e.target.checked)}
                    />
                    <span>Warnai latar sel mapel</span>
                  </label>
                  <label className="master-toggle-label">
                    <input
                      type="checkbox"
                      checked={compactLabels}
                      onChange={(e) => setCompactLabels(e.target.checked)}
                    />
                    <span>Singkatkan nama guru &amp; mapel</span>
                  </label>
                </div>
              </div>
              <div className="view-popover-divider" />
              <p className="scv-popover-note">
                Kontrol zoom <strong>- / +</strong> dan tombol <strong>Maksimalkan</strong> tersedia langsung pada tiap kartu jadwal kelas.
              </p>
            </MotionPopover>
          </div>

          {lastMove && (
            <button
              type="button"
              className="button button-secondary"
              onClick={onUndoMove}
              title={`Urungkan: ${lastMove.description}`}
              aria-label={`Urungkan perubahan terakhir: ${lastMove.description}`}
            >
              <Undo2 size={14} aria-hidden="true" />
              <span>Urungkan</span>
            </button>
          )}

          <Button onClick={onPublish} disabled={!hasEntries || !report.valid}>
            <Check size={15} aria-hidden="true" /> Terbitkan Jadwal
          </Button>
        </div>
      </div>

      <div className="schedule-workspace">
        {(() => {
          const renderClassTable = (clsId: string, clsName: string, interactiveMode: 'matrix' | 'single') => (
            <WeeklyClassMatrixTable
              clsId={clsId}
              clsName={clsName}
              interactiveMode={interactiveMode}
              activeDays={activeDays}
              timelineRows={timelineRows}
              agendaSlotByKey={agendaSlotByKey}
              teachingSlotByKey={teachingSlotByKey}
              entryByKey={entryByKey}
              subjectMap={subjectMap}
              teacherMap={teacherMap}
              filterTeacherId={filterTeacherId}
              filterSubjectId={filterSubjectId}
              colorizeCells={colorizeCells}
              compactLabels={compactLabels}
              highlightedSlot={highlightedSlot}
              dragOverTarget={dragOverTarget}
              selectedUnplaced={selectedUnplaced}
              hasAnyDrag={Boolean(draggedUnplaced)}
              draggedSlotClassId={draggedSlot?.classId}
              getDropPreviewStatus={getDropPreviewStatus}
              onEditSlot={onEditSlot}
              onAssignSlot={onAssignSlot}
              onClearSelectedUnplaced={handleClearSelectedUnplaced}
              onDropOnCell={handleDropOnCell}
              onDragOverCell={handleDragOverCell}
              onDragLeaveCell={handleDragLeaveCell}
              onDragStartSlot={handleDragStartSlot}
              onDragEndSlot={handleDragEndSlot}
              onOpenCellMenu={setCellMenu}
              swapSource={swapSource}
              swapTargetMap={swapTargetMap}
              onExecuteSwapTarget={handleExecuteSwapTarget}
            />
          );

          const swapBanner = swapSource ? (() => {
            const swapClass = classMap.get(swapSource.classId);
            const swapEntry = entryByKey.get(`${swapSource.classId}|${swapSource.day}|${swapSource.jpNo}`);
            const swapSub = swapEntry ? subjectMap.get(swapEntry.subjectId) : undefined;
            return (
              <div className="s5-swap-banner" role="status">
                <div className="s5-swap-banner-copy">
                  <ArrowLeftRight size={15} aria-hidden="true" />
                  <span className="s5-tnum">
                    <strong>Mode Pindah / Tukar Slot:</strong> Memindahkan{' '}
                    <strong>{swapSub?.name || 'Jadwal'}</strong> (Kelas {swapClass?.name ?? swapSource.classId},{' '}
                    {swapSource.day} JP {swapSource.jpNo}). Klik sel KBM lain di kelas yang sama untuk menukar atau memindah.
                  </span>
                </div>
                <button
                  type="button"
                  className="button button-sm button-secondary"
                  onClick={() => setSwapSource(null)}
                >
                  Batal (Esc)
                </button>
              </div>
            );
          })() : null;

          if (viewMode === 'all') {
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {swapBanner}
                <div className="master-matrix-workspace">
                  {visibleRombelRows.length === 0 ? (
                    <div
                      className="surface-card"
                      style={{
                        padding: '36px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '12px',
                        textAlign: 'center',
                        color: '#526861',
                      }}
                    >
                      <p style={{ margin: 0, fontSize: '0.875rem', fontWeight: 600 }}>
                        Tidak ada kelas yang sesuai dengan filter yang dipilih.
                      </p>
                      <button
                        type="button"
                        className="button button-quiet"
                        onClick={() => {
                          setFilterLevel('all');
                          setFilterRombelRow('all');
                        }}
                      >
                        Tampilkan Semua Kelas
                      </button>
                    </div>
                  ) : (
                    visibleRombelRows.map((row) => (
                      <div key={row.rowId} className="master-matrix-row-container">
                        <div className="master-matrix-row-header">
                          <div className="row-title-area">
                            <span className="row-badge">Paralel</span>
                            <h3 className="row-title">{row.label}</h3>
                            <span className="row-count s5-tnum">
                              ({row.classes.length} Kelas Berdampingan:{' '}
                              {row.classes.map((c) => c.name).join(' | ')})
                            </span>
                          </div>
                          <div className="row-legend-hint">
                            Senin &ndash; {activeDays[activeDays.length - 1]} &bull; Gunakan slider -/+ di tiap kelas untuk zoom penuh
                          </div>
                        </div>

                        <div className="master-matrix-horizontal-track" data-lenis-prevent-horizontal="true">
                          {row.classes.map((cls) => {
                            const classFilledCount = entriesCountByClass.get(cls.id) ?? 0;
                            const classReqJp = reqJpByClass.get(cls.id) ?? 0;

                            return (
                              <ScheduleClassViewport
                                key={cls.id}
                                classNameValue={cls.name}
                                levelLabel={`Tingkat ${cls.level}`}
                                filledCount={classFilledCount}
                                requiredCount={classReqJp}
                                variant="matrix"
                                headerExtra={
                                  <button
                                    type="button"
                                    className="editor-shortcut-btn"
                                    onClick={() => {
                                      onSelectClass(cls.id);
                                      setViewMode('single');
                                    }}
                                    title={`Buka Kelas ${cls.name} di Editor Per-Kelas`}
                                  >
                                    <Edit2 size={11} aria-hidden="true" /> Editor
                                  </button>
                                }
                              >
                                {renderClassTable(cls.id, cls.name, 'matrix')}
                              </ScheduleClassViewport>
                            );
                          })}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="schedule-legend-row">
                  <span>
                    <i className="legend-dot dot-teal" aria-hidden="true" /> KBM Terisi
                  </span>
                  <span>
                    <i className="legend-dot dot-ivory" aria-hidden="true" /> Slot Kosong
                  </span>
                  <span>
                    <span
                      aria-hidden="true"
                      style={{
                        display: 'inline-block',
                        width: '10px',
                        height: '10px',
                        background: '#fef8e7',
                        border: '1px dashed #e6c884',
                        borderRadius: '2px',
                        verticalAlign: 'middle',
                        marginRight: '5px',
                      }}
                    />
                    Non-KBM
                  </span>
                  <span className="legend-spacer" />
                  <button type="button" className="text-link" onClick={onOpenValidationModal}>
                    Laporan Validasi <ArrowRight size={13} aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          }

          if (viewMode === 'teacher') {
            const visibleTeachers = activeTeachers.filter(
              (t) => selectedTeacherFilter === 'all' || t.id === selectedTeacherFilter,
            );
            const entriesByTeacherDayJp = new Map<string, ScheduleEntry[]>();
            const countByTeacher = new Map<string, number>();
            for (const e of scheduleEntries) {
              const k = `${e.teacherId}|${e.day}|${e.jpNo}`;
              const list = entriesByTeacherDayJp.get(k) ?? [];
              list.push(e);
              entriesByTeacherDayJp.set(k, list);
              countByTeacher.set(e.teacherId, (countByTeacher.get(e.teacherId) ?? 0) + 1);
            }

            return visibleTeachers.length === 0 ? (
              <EmptyState
                icon={Users}
                title="Belum ada guru aktif"
                description="Tambahkan data guru aktif pada Data Master untuk melihat matriks mengajar per guru."
                action={<Button onClick={() => onNavigate('master')}>Buka Data Master</Button>}
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="teacher-matrix-grid">
                  {visibleTeachers.map((teacher) => {
                    const jpTotal = countByTeacher.get(teacher.id) ?? 0;
                    const maxJP = teacher.maxWeeklyJP > 0 ? teacher.maxWeeklyJP : (state.settings.maxWeeklyJP ?? 24);
                    const astro = jpToAstronomical(jpTotal, periodMinutes);
                    return (
                      <ScheduleClassViewport
                        key={teacher.id}
                        classNameValue={`${teacher.code} · ${teacher.name}`}
                        levelLabel={`${astro.hours} Jam Efektif`}
                        filledCount={jpTotal}
                        requiredCount={maxJP}
                        variant="matrix"
                      >
                        <table className="master-class-weekly-table">
                          <thead>
                            <tr>
                              <th scope="col" className="col-time-th">JP / WAKTU</th>
                              {activeDays.map((day) => (
                                <th key={day} scope="col">{day}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {timelineRows.map((tRow) => {
                              const timeStr = `${tRow.start}-${tRow.end}`;
                              if (!tRow.isKbm) {
                                return (
                                  <tr key={`t-agenda-${teacher.id}-${tRow.order}`}>
                                    <th
                                      scope="row"
                                      className="jp-row-header non-kbm"
                                      title={`${tRow.defaultLabel} (${timeStr})`}
                                    >
                                      <strong>{tRow.defaultLabel}</strong>
                                      <small className="s5-tnum">{timeStr}</small>
                                    </th>
                                    {activeDays.map((day) => {
                                      const slotDef = agendaSlotByKey.get(`${day}|${tRow.order}`);
                                      const label = slotDef?.activityName || slotDef?.label || tRow.defaultLabel;
                                      return (
                                        <td key={day}>
                                          <div className="master-non-kbm-slot istirahat">{label}</div>
                                        </td>
                                      );
                                    })}
                                  </tr>
                                );
                              }
                              const jpNo = tRow.jpNo!;
                              return (
                                <tr key={`t-jp-${teacher.id}-${jpNo}`}>
                                  <th scope="row" className="jp-row-header">
                                    <strong className="s5-tnum">JP {String(jpNo).padStart(2, '0')}</strong>
                                    <small className="s5-tnum">{timeStr}</small>
                                  </th>
                                  {activeDays.map((day) => {
                                    const slotDef = teachingSlotByKey.get(`${day}|${jpNo}`);
                                    if (isSlotBlocked(slotDef)) {
                                      return (
                                        <td key={day}>
                                          <div className="master-non-kbm-slot out-of-kbm">
                                            {slotDef?.activityName || 'Non-KBM'}
                                          </div>
                                        </td>
                                      );
                                    }
                                    const isUnavailDay =
                                      teacher.availableDays &&
                                      teacher.availableDays.length > 0 &&
                                      !teacher.availableDays.includes(day);
                                    const isUnavailSlot = teacher.unavailableSlots?.some(
                                      (u) => u.day === day && u.jpNo === jpNo,
                                    );
                                    const matched = entriesByTeacherDayJp.get(`${teacher.id}|${day}|${jpNo}`) ?? [];
                                    if (matched.length === 0) {
                                      if (isUnavailDay || isUnavailSlot) {
                                        return (
                                          <td key={day}>
                                            <div
                                              className="master-non-kbm-slot out-of-kbm"
                                              title={`${teacher.name} tidak tersedia pada ${day} JP ${jpNo}`}
                                            >
                                              Libur
                                            </div>
                                          </td>
                                        );
                                      }
                                      return (
                                        <td key={day}>
                                          <div className="master-empty-slot" style={{ cursor: 'default', opacity: 0.45 }}>
                                            <span>—</span>
                                          </div>
                                        </td>
                                      );
                                    }
                                    const first = matched[0]!;
                                    const cls = classMap.get(first.classId);
                                    const sub = subjectMap.get(first.subjectId);
                                    const hasClash = matched.length > 1;
                                    let cellBg = '#f5f9f6';
                                    let cellBorder = '#d7e2da';
                                    let cellText = '#173637';
                                    if (!hasClash && colorizeCells && sub?.color) {
                                      const { bg, text } = getPrintableCellColor(sub.color);
                                      cellBg = `rgb(${bg.join(',')})`;
                                      cellBorder = `rgb(${text.map((v) => Math.min(220, v + 80)).join(',')})`;
                                      cellText = `rgb(${text.join(',')})`;
                                    }
                                    const subText = compactLabels
                                      ? compactSubjectName(sub?.name || '', sub?.code)
                                      : sub?.name || 'Mapel';
                                    const clsLabel = matched
                                      .map((m) => classMap.get(m.classId)?.name || m.classId)
                                      .join(' & ');
                                    return (
                                      <td key={day}>
                                        <button
                                          type="button"
                                          className={`teacher-matrix-slot-cell ${hasClash ? 'is-clash' : ''}`}
                                          style={
                                            hasClash
                                              ? undefined
                                              : { background: cellBg, borderColor: cellBorder, color: cellText }
                                          }
                                          title={
                                            hasClash
                                              ? `Bentrok! ${teacher.name} tercatat di ${clsLabel} pada ${day} JP ${jpNo}`
                                              : `Kelas ${clsLabel} · ${sub?.name || 'Mapel'}${sub?.specialRoom ? ` [${sub.specialRoom}]` : ''}\nKlik untuk membuka di Editor Per-Kelas`
                                          }
                                          onClick={() => {
                                            if (cls && onJumpToSlot) {
                                              onJumpToSlot(cls.id, day, jpNo);
                                            } else {
                                              if (cls) onSelectClass(cls.id);
                                              setViewMode('single');
                                            }
                                          }}
                                        >
                                          <div className="master-slot-subject s5-tnum">
                                            {hasClash ? `Bentrok: ${clsLabel}` : `Kls ${clsLabel}`}
                                          </div>
                                          <div className="master-slot-teacher">
                                            <span className="teacher-name-text">{subText}</span>
                                          </div>
                                          {sub?.specialRoom && (
                                            <div className="master-slot-room-tag">{sub.specialRoom}</div>
                                          )}
                                        </button>
                                      </td>
                                    );
                                  })}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </ScheduleClassViewport>
                    );
                  })}
                </div>
              </div>
            );
          }

          if (!selectedClass) {
            return (
              <EmptyState
                icon={GraduationCap}
                title="Pilih kelas untuk melihat jadwal"
                description="Pilih kelas melalui dropdown di atas atau tambahkan kelas baru pada Data Master."
                action={<Button onClick={() => onNavigate('master')}>Buka Data Master</Button>}
              />
            );
          }

          const selectedClsObj = classMap.get(selectedClass);
          const singleFilledCount = entriesCountByClass.get(selectedClass) ?? 0;
          const singleTargetCount = reqJpByClass.get(selectedClass) ?? 0;
          const singleDiff = singleFilledCount - singleTargetCount;

          return (
            <div className="schedule-single-stack">
              {swapBanner}
              <div className="schedule-summary-row">
                <div className="schedule-selected-class">
                  <div className="class-monogram" aria-hidden="true">{selectedClsObj?.name.slice(0, 2)}</div>
                  <div>
                    <strong>Kelas {selectedClsObj?.name}</strong>
                    <span className="s5-tnum">{state.settings.schoolName} · T.A. {state.settings.academicYear} ({state.settings.semester})</span>
                  </div>
                </div>
                <div className="schedule-summary-metric">
                  <span>Alokasi terisi</span>
                  <strong className="s5-tnum">
                    {singleFilledCount} <small>JP</small>
                  </strong>
                </div>
                <div className="schedule-summary-metric">
                  <span>Target Kebutuhan</span>
                  <strong className="s5-tnum">
                    {singleTargetCount} <small>JP</small>
                  </strong>
                </div>
                <div className="schedule-summary-metric">
                  <span>Kepatuhan JP</span>
                  <strong className={`s5-tnum ${singleDiff === 0 ? 'is-ok' : 'is-danger'}`}>
                    {singleDiff === 0 ? '100% Pas' : singleDiff > 0 ? `+${singleDiff} JP` : `${singleDiff} JP`}
                  </strong>
                </div>
                <div className="schedule-summary-metric">
                  <span>Hari Aktif</span>
                  <strong className="s5-tnum">{activeDays.length} <small>hari</small></strong>
                </div>
              </div>

              {highlightedSlot && highlightedSlot.classId === selectedClass && (
                <div className="s5-inline-callout is-warning" role="status">
                  <div className="s5-inline-callout-body">
                    <AlertTriangle size={15} className="s5-inline-callout-icon" aria-hidden="true" />
                    <span className="s5-tnum">
                      Menyorot slot sasaran hasil validasi: <strong>Kelas {selectedClsObj?.name}</strong> ·{' '}
                      <strong>{highlightedSlot.day}</strong> · <strong>JP {String(highlightedSlot.jpNo).padStart(2, '0')}</strong>. Klik sel tersorot untuk mengedit atau menukar posisi.
                    </span>
                  </div>
                  {onClearHighlightedSlot && (
                    <button
                      type="button"
                      className="button button-sm button-secondary"
                      onClick={onClearHighlightedSlot}
                    >
                      Tutup Sorotan
                    </button>
                  )}
                </div>
              )}

              <div className="s5-touch-swap-hint">
                <ArrowLeftRight size={14} aria-hidden="true" />
                <span>
                  Tip layar sentuh: ketuk tombol <strong>⋮</strong> atau sel mapel untuk ubah jadwal dan tukar posisi slot.
                </span>
              </div>

              <ScheduleClassViewport
                classNameValue={selectedClsObj?.name ?? selectedClass}
                levelLabel={`Tingkat ${selectedClsObj?.level ?? '-'}`}
                filledCount={singleFilledCount}
                requiredCount={singleTargetCount}
                variant="single"
              >
                {renderClassTable(selectedClass, selectedClsObj?.name ?? '', 'single')}
              </ScheduleClassViewport>

              <div className="schedule-legend-row">
                <span><i className="legend-dot dot-teal" aria-hidden="true" /> KBM Terisi</span>
                <span><i className="legend-dot dot-ivory" aria-hidden="true" /> Slot Kosong</span>
                <span><LockKeyhole size={12} aria-hidden="true" style={{ verticalAlign: -2, color: '#16483f' }} /> Non-KBM Terkunci</span>
                <span className="legend-spacer" />
                <button type="button" className="text-link" onClick={onOpenValidationModal}>
                  Laporan Validasi <ArrowRight size={13} aria-hidden="true" />
                </button>
              </div>

              <div className="unplaced-bank-dock">
                <div className="unplaced-dock-header" style={{ flexWrap: 'wrap', gap: '8px' }}>
                  <div className="unplaced-dock-title">
                    <BookOpen size={16} color="#154236" aria-hidden="true" />
                    <strong>Bank Kebutuhan Jam Kurikulum</strong>
                    <span className="s5-tnum">{unplacedList.length} Mapel Belum Lengkap</span>
                  </div>
                  {selectedUnplaced ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span className="s5-inline-badge tone-ok">
                        Mode Pasang Cepat: Klik slot kosong untuk {selectedUnplaced.subjectName}
                      </span>
                      <button
                        type="button"
                        className="button button-sm button-secondary"
                        onClick={() => setSelectedUnplaced(null)}
                      >
                        Batal Pilih
                      </button>
                    </div>
                  ) : unplacedList.length > 0 ? (
                    <span className="unplaced-dock-hint">
                      Tarik kartu ke slot kosong atau klik kartu untuk mode pasang cepat
                    </span>
                  ) : null}
                </div>

                {unplacedList.length === 0 ? (
                  <div className="unplaced-complete-banner">
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <span>Seluruh alokasi kebutuhan kurikulum untuk kelas ini telah lengkap terpenuhi (100%).</span>
                  </div>
                ) : (
                  <div className="unplaced-cards-grid">
                    {unplacedList.map((item) => {
                      const isSelected = selectedUnplaced?.requirementId === item.requirementId;
                      return (
                        <button
                          key={item.requirementId}
                          type="button"
                          className={`unplaced-card ${isSelected ? 'is-selected' : ''}`}
                          style={{ '--subject-color': item.subjectColor, textAlign: 'left' } as CSSProperties}
                          draggable={true}
                          aria-pressed={isSelected}
                          onClick={() =>
                            setSelectedUnplaced(
                              isSelected
                                ? null
                                : {
                                    requirementId: item.requirementId,
                                    subjectId: item.subjectId,
                                    teacherId: item.teacherId,
                                    subjectName: item.subjectName,
                                  },
                            )
                          }
                          onDragStart={() => {
                            setDraggedUnplaced({ subjectId: item.subjectId, teacherId: item.teacherId });
                          }}
                          onDragEnd={() => {
                            setDraggedUnplaced(null);
                          }}
                          title={`Tarik atau klik untuk mengalokasikan ${item.subjectName} (${item.teacherName}) ke slot kosong`}
                        >
                          <div className="unplaced-card-meta">
                            <span className="unplaced-card-sub">{item.subjectName}</span>
                            <span className="unplaced-card-tch">
                              <span className="teacher-code-badge s5-tnum">{item.teacherCode}</span>
                              {item.teacherName}
                            </span>
                          </div>
                          <span className="unplaced-card-badge s5-tnum">Sisa {item.remaining} JP</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

      {cellMenu && (
        <div
          ref={cellMenuRef}
          className="quick-cell-popover"
          role="menu"
          aria-label={`Aksi cepat slot ${cellMenu.day} JP ${cellMenu.jpNo}`}
          style={{
            top: Math.max(
              12,
              Math.min(
                cellMenu.y,
                (typeof window !== 'undefined' ? window.innerHeight : 760) - 224,
              ),
            ),
            left: Math.max(
              12,
              Math.min(
                cellMenu.x,
                (typeof window !== 'undefined' ? window.innerWidth : 1280) - 236,
              ),
            ),
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="quick-menu-header">
            <strong>Aksi Cepat Slot</strong>
            <small className="s5-tnum">{cellMenu.day}, JP {cellMenu.jpNo}</small>
          </div>
          <button
            type="button"
            role="menuitem"
            className="quick-menu-item"
            onClick={() => {
              onEditSlot(cellMenu.classId, cellMenu.day, cellMenu.jpNo);
              setCellMenu(null);
            }}
          >
            <Pencil size={13} aria-hidden="true" /> Edit Detail Lengkap
          </button>
          <button
            type="button"
            role="menuitem"
            className="quick-menu-item"
            onClick={() => {
              setSwapSource({ classId: cellMenu.classId, day: cellMenu.day, jpNo: cellMenu.jpNo });
              setCellMenu(null);
            }}
          >
            <ArrowLeftRight size={13} aria-hidden="true" /> Pindah / Tukar Slot
          </button>
          <button
            type="button"
            role="menuitem"
            className="quick-menu-item"
            onClick={() => {
              const entry = entryByKey.get(`${cellMenu.classId}|${cellMenu.day}|${cellMenu.jpNo}`);
              if (entry) setFilterTeacherId(entry.teacherId);
              setCellMenu(null);
            }}
          >
            <Search size={13} aria-hidden="true" /> Sorot Guru Ini
          </button>
          {onClearSlot && (
            <button
              type="button"
              role="menuitem"
              className="quick-menu-item danger"
              onClick={() => {
                onClearSlot(cellMenu.classId, cellMenu.day, cellMenu.jpNo);
                setCellMenu(null);
              }}
            >
              <Trash2 size={13} aria-hidden="true" /> Kosongkan Jam Ini
            </button>
          )}
        </div>
      )}
      </div>
    </>
  );
}
