import { AlertTriangle, RefreshCw, Upload } from 'lucide-react';
import { Modal } from './ScreenPrimitives';

interface NeonConflictModalProps {
  isOpen: boolean;
  busy?: boolean;
  serverUpdatedAt: string | null;
  expectedUpdatedAt: string | null;
  onReloadLatest: () => void;
  onForceOverwrite: () => void;
  onClose: () => void;
}

function formatRevisionTime(iso: string | null): string {
  if (!iso) return 'Tidak tercatat';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(parsed);
}

export function NeonConflictModal({
  isOpen,
  busy = false,
  serverUpdatedAt,
  expectedUpdatedAt,
  onReloadLatest,
  onForceOverwrite,
  onClose,
}: NeonConflictModalProps) {
  if (!isOpen) return null;

  return (
    <Modal
      title="Konflik Revisi Database Neon"
      subtitle="Data workspace pada server lebih baru daripada sesi tab ini."
      icon={AlertTriangle}
      onClose={onClose}
    >
      <div style={{ padding: '18px 22px 22px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div className="s5-inline-callout is-danger" role="alert">
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
          <span style={{ lineHeight: 1.55 }}>
            Perubahan lain sudah tersimpan lebih dahulu ke database Neon PostgreSQL. Untuk
            mencegah data saling menimpa secara diam-diam, pilih tindakan resolusi revisi di bawah ini.
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '10px',
            padding: '12px 14px',
            borderRadius: '10px',
            background: '#edf6f2',
            border: '1px solid #c2ded0',
          }}
        >
          <div>
            <span style={{ display: 'block', fontSize: '11.5px', color: '#4a6b62' }}>
              Revisi Terakhir Tab Ini
            </span>
            <strong className="s5-tnum" style={{ fontSize: '13px', color: '#103f3e' }}>
              {formatRevisionTime(expectedUpdatedAt)}
            </strong>
          </div>
          <div>
            <span style={{ display: 'block', fontSize: '11.5px', color: '#4a6b62' }}>
              Revisi Terbaru di Neon
            </span>
            <strong className="s5-tnum" style={{ fontSize: '13px', color: '#103f3e' }}>
              {formatRevisionTime(serverUpdatedAt)}
            </strong>
          </div>
        </div>

        <div className="modal-actions" style={{ justifyContent: 'flex-end', flexWrap: 'wrap', gap: '8px' }}>
          <button
            type="button"
            className="button button-quiet"
            onClick={onClose}
            disabled={busy}
          >
            Tutup
          </button>
          <button
            type="button"
            className="button button-secondary"
            onClick={onReloadLatest}
            disabled={busy}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>Muat Data Terbaru dari Neon</span>
          </button>
          <button
            type="button"
            className="button button-danger"
            onClick={onForceOverwrite}
            disabled={busy}
          >
            <Upload size={14} aria-hidden="true" />
            <span>Timpa dengan Data Tab Ini</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
