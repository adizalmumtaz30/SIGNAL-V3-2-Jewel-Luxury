import { AlertTriangle, RefreshCw } from 'lucide-react';

/**
 * In-shell route transition skeleton so lazy route chunks never hijack
 * the entire viewport with a blocking fullscreen splash screen.
 */
export function RouteContentSkeleton() {
  return (
    <div
      className="s5-route-skeleton"
      role="status"
      aria-live="polite"
      aria-label="Memuat halaman…"
    >
      <div className="s5-route-skeleton-header">
        <div className="s5-skeleton-block s5-skeleton-kicker" />
        <div className="s5-skeleton-block s5-skeleton-title" />
        <div className="s5-skeleton-block s5-skeleton-sub" />
      </div>

      <div className="s5-route-skeleton-kpis">
        <div className="s5-skeleton-block s5-skeleton-kpi" />
        <div className="s5-skeleton-block s5-skeleton-kpi" />
        <div className="s5-skeleton-block s5-skeleton-kpi" />
        <div className="s5-skeleton-block s5-skeleton-kpi" />
      </div>

      <div className="s5-skeleton-block s5-skeleton-panel" />
      <span className="sr-only">Memuat modul halaman…</span>
    </div>
  );
}

/**
 * Subtle responsive overlay shown while a lazy modal or drawer chunk loads,
 * preventing dead-click perception on slower connections.
 */
export function ModalSuspenseFallback() {
  return (
    <div
      className="s5-modal-suspense-scrim"
      role="status"
      aria-live="polite"
      aria-label="Memuat dialog…"
    >
      <div className="s5-modal-suspense-pill">
        <span className="s5-modal-suspense-spinner" aria-hidden="true" />
        <span>Membuka panel…</span>
      </div>
    </div>
  );
}

/**
 * Persistent synchronization warning bar when Neon PostgreSQL sync fails
 * or falls back to local session memory.
 */
export function NeonSyncStatusBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="s5-sync-warning-banner" role="alert">
      <div className="s5-sync-warning-copy">
        <span className="s5-sync-warning-icon" aria-hidden="true">
          <AlertTriangle size={16} />
        </span>
        <div>
          <strong>Sinkronisasi Database Neon Terganggu · Mode Lokal Aktif</strong>
          <p>{message}</p>
        </div>
      </div>
      <button
        type="button"
        className="button button-sm button-secondary s5-sync-warning-retry"
        onClick={onRetry}
      >
        <RefreshCw size={13} aria-hidden="true" />
        <span>Coba Sinkronkan Ulang</span>
      </button>
    </div>
  );
}
