import type { ReactNode } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CircleHelp,
  Info,
  X,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import type { AppState, Day } from '../domain/types';
import { MotionModalDialog } from './KpiMotion';
import { SakalaSplashScreen } from './SakalaSplashScreen';

export type ScreenId =
  | 'overview'
  | 'schedule'
  | 'workload'
  | 'attendance'
  | 'persuratan'
  | 'cards'
  | 'generator'
  | 'master'
  | 'requirements'
  | 'validation'
  | 'history'
  | 'backup'
  | 'settings';

export type MasterTab = 'classes' | 'teachers' | 'subjects' | 'students';
export type AddType = 'class' | 'teacher' | 'subject' | null;
export interface EditSlotContext {
  classId: string;
  day: Day;
  jpNo: number;
}
export interface ToastData {
  message: string;
  kind: 'success' | 'warning' | 'error' | 'info';
}

export const emptyMasterForm = {
  name: '',
  level: 'VII',
  code: '',
  roleTitle: 'Guru Mapel',
  nip: '',
  gender: 'male' as 'male' | 'female',
  maxWeeklyJP: '24',
  selectedSubjectIds: [] as string[],
  color: '#2f7771',
};

export function titleForScreen(screen: ScreenId) {
  const titles: Record<ScreenId, string> = {
    overview: 'Ringkasan Operasional',
    schedule: 'Jadwal Pelajaran',
    workload: 'Statistik Beban Guru',
    attendance: 'Presensi Guru',
    persuratan: 'Pusat Persuratan & Arsip',
    cards: 'Studio Kartu Sekolah',
    generator: 'Penyusun Jadwal Otomatis',
    master: 'Data Master Madrasah',
    requirements: 'Kebutuhan & Alokasi JP',
    validation: 'Validasi & Kepatuhan Aturan',
    history: 'Riwayat Versi & Cadangan Data',
    backup: 'Ekspor & Cadangan Data',
    settings: 'Pengaturan Workspace',
  };
  return titles[screen] || 'SAKALA';
}

export function formatShortDate(dateString: string) {
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(dateString));
}

export function getEntry(state: AppState, classId: string, day: Day, jpNo: number) {
  const entries = state.draft ?? state.activeSchedule ?? [];
  return entries.find(
    (entry) => entry.classId === classId && entry.day === day && entry.jpNo === jpNo,
  );
}

export function getSubject(state: AppState, id: string) {
  return state.subjects.find((subject) => subject.id === id);
}

export function getTeacher(state: AppState, id: string) {
  return state.teachers.find((teacher) => teacher.id === id);
}

export function getClass(state: AppState, id: string) {
  return state.classes.find((schoolClass) => schoolClass.id === id);
}

export function LoadingScreen() {
  return <SakalaSplashScreen mode="loading" />;
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  icon: Icon,
  onClick,
  disabled,
  type = 'button',
  className = '',
  title,
  'aria-expanded': ariaExpanded,
  'aria-pressed': ariaPressed,
  'aria-controls': ariaControls,
  'aria-label': ariaLabel,
  'data-s5-tooltip': dataS5Tooltip,
}: {
  children: ReactNode;
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger' | 'hero-ghost';
  size?: 'sm' | 'md' | 'lg';
  icon?: LucideIcon;
  onClick?: () => void;
  disabled?: boolean;
  type?: 'button' | 'submit';
  className?: string;
  title?: string;
  'aria-expanded'?: boolean;
  'aria-pressed'?: boolean;
  'aria-controls'?: string;
  'aria-label'?: string;
  'data-s5-tooltip'?: string;
}) {
  const sizeClass = size === 'sm' ? 'button-sm' : size === 'lg' ? 'button-lg' : '';
  const iconSize = size === 'sm' ? 13 : size === 'lg' ? 17 : 15;
  return (
    <button
      type={type}
      disabled={disabled}
      title={title}
      aria-expanded={ariaExpanded}
      aria-pressed={ariaPressed}
      aria-controls={ariaControls}
      aria-label={ariaLabel}
      data-s5-tooltip={dataS5Tooltip}
      className={`button button-${variant} ${sizeClass} ${className}`.trim()}
      onClick={onClick}
    >
      {Icon && <Icon size={iconSize} strokeWidth={1.5} className="btn-icon" aria-hidden="true" />}
      <span className="btn-label">{children}</span>
    </button>
  );
}

export function Card({
  children,
  className = '',
  title,
  eyebrow,
  action,
}: {
  children: ReactNode;
  className?: string;
  title?: string;
  eyebrow?: string;
  action?: ReactNode;
}) {
  return (
    <section className={`surface-card s5-card-luxury ${className}`}>
      {(title || eyebrow || action) && (
        <div className="card-heading">
          <div>
            {eyebrow && <div className="card-eyebrow">{eyebrow}</div>}
            {title && <h3>{title}</h3>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function StatusPill({
  status,
  children,
  icon: CustomIcon,
  className = '',
}: {
  status: 'success' | 'warning' | 'danger' | 'neutral' | 'info';
  children: ReactNode;
  icon?: LucideIcon;
  className?: string;
}) {
  const Icon =
    CustomIcon ||
    (status === 'success'
      ? CheckCircle2
      : status === 'warning'
      ? AlertTriangle
      : status === 'danger'
      ? XCircle
      : status === 'info'
      ? Info
      : Activity);
  return (
    <span className={`status-pill status-${status} ${className}`.trim()} role="status">
      <Icon size={12} strokeWidth={1.5} className="status-pill-icon" aria-hidden="true" />
      <span className="status-pill-text">{children}</span>
    </span>
  );
}

export function TelemetrySpecPill({
  children,
  tone = 'neutral',
  showDot = false,
  icon: Icon,
  className = '',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'emerald' | 'amber' | 'rose';
  showDot?: boolean;
  icon?: LucideIcon;
  className?: string;
}) {
  return (
    <span className={`s5-telemetry-pill is-tone-${tone} s5-tnum ${className}`.trim()}>
      {showDot && <span className="s5-telemetry-dot" aria-hidden="true" />}
      {Icon && <Icon size={12} strokeWidth={1.5} aria-hidden="true" />}
      <span>{children}</span>
    </span>
  );
}

export function ViewCounterCapsule({
  children,
  icon: Icon,
  className = '',
  ariaLabel,
}: {
  children: ReactNode;
  icon?: LucideIcon;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div className={`s5-view-counter-capsule s5-tnum ${className}`.trim()} aria-label={ariaLabel}>
      {Icon && <Icon size={13} strokeWidth={1.5} className="s5-view-counter-icon" aria-hidden="true" />}
      {children}
    </div>
  );
}

export function EmptyState({
  icon: Icon = CircleHelp,
  title,
  description,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon" aria-hidden="true">
        <Icon size={25} aria-hidden="true" />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function Modal({
  title,
  subtitle,
  icon: Icon,
  children,
  onClose,
}: {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <MotionModalDialog
      ariaLabel={title}
      onClose={onClose}
      onBackdropMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-head">
        <div className="modal-title-icon" aria-hidden="true">
          <Icon size={20} aria-hidden="true" />
        </div>
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Tutup dialog">
          <X size={17} aria-hidden="true" />
        </button>
      </div>
      {children}
    </MotionModalDialog>
  );
}
