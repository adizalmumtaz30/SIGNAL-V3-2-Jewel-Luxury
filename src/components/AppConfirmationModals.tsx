import { useEffect, useState } from 'react';
import { AlertTriangle, Save } from 'lucide-react';
import type { BackupParseResult } from '../storage/db';
import { Modal, titleForScreen, type MasterTab, type ScreenId } from './ScreenPrimitives';

interface AppConfirmationModalsProps {
  screen: ScreenId;
  pendingNavScreen: ScreenId | null;
  persuratanDirtySource: 'intake' | 'studio' | null;
  onCancelPendingNav: () => void;
  onDiscardAndNavigate: (target: ScreenId) => void;
  onSaveSettingsAndNavigate: (target: ScreenId) => void;
  pendingBackupRestore: { fileName: string; result: BackupParseResult } | null;
  isRestoringBackup: boolean;
  onCancelBackupRestore: () => void;
  onConfirmBackupRestore: () => void;
  pendingMasterDelete: { kind: MasterTab; id: string; label: string } | null;
  onCancelMasterDelete: () => void;
  onConfirmMasterDelete: () => void;
}

export function AppConfirmationModals({
  screen,
  pendingNavScreen,
  persuratanDirtySource,
  onCancelPendingNav,
  onDiscardAndNavigate,
  onSaveSettingsAndNavigate,
  pendingBackupRestore,
  isRestoringBackup,
  onCancelBackupRestore,
  onConfirmBackupRestore,
  pendingMasterDelete,
  onCancelMasterDelete,
  onConfirmMasterDelete,
}: AppConfirmationModalsProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    setConfirmingDelete(false);
  }, [pendingMasterDelete]);

  return (
    <>
      {pendingNavScreen && (
        <Modal
          title="Perubahan Belum Disimpan"
          subtitle={
            screen === 'persuratan'
              ? persuratanDirtySource === 'studio'
                ? 'Editor Naskah memiliki suntingan surat yang belum disimpan sebagai draf.'
                : 'Formulir Data Awal memiliki isian yang belum disimpan sebagai draf.'
              : screen === 'attendance'
              ? 'Daftar presensi harian memiliki perubahan yang belum disimpan.'
              : 'Pengaturan ruang kerja memiliki suntingan yang belum diterapkan.'
          }
          icon={AlertTriangle}
          onClose={onCancelPendingNav}
        >
          <div style={{ padding: '18px 22px 22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.55, color: 'var(--s5-ink-secondary)' }}>
              {screen === 'persuratan'
                ? persuratanDirtySource === 'studio'
                  ? `Anda hendak berpindah ke menu ${titleForScreen(pendingNavScreen)}. Kembali ke Editor Naskah untuk menyimpan draf, atau abaikan perubahan tersebut.`
                  : `Anda hendak berpindah ke menu ${titleForScreen(pendingNavScreen)}. Kembali ke Formulir Data Awal untuk menyimpan draf, atau abaikan isian sementara tersebut.`
                : screen === 'attendance'
                ? `Anda hendak berpindah ke menu ${titleForScreen(pendingNavScreen)}. Kembali ke Presensi Guru untuk menyimpan presensi harian, atau abaikan perubahan sementara.`
                : `Anda hendak berpindah ke menu ${titleForScreen(pendingNavScreen)}. Simpan perubahan pengaturan terlebih dahulu atau abaikan agar perubahan dikembalikan seperti semula.`}
            </p>
            <div className="modal-actions" style={{ justifyContent: 'flex-end', flexWrap: 'wrap', gap: '8px' }}>
              <button
                type="button"
                className="button button-quiet"
                onClick={onCancelPendingNav}
              >
                {screen === 'persuratan'
                  ? persuratanDirtySource === 'studio'
                    ? 'Kembali ke Editor Naskah'
                    : 'Lanjutkan Mengisi Form'
                  : screen === 'attendance'
                  ? 'Kembali ke Presensi'
                  : 'Tetap di Pengaturan'}
              </button>
              <button
                type="button"
                className="button button-secondary"
                onClick={() => onDiscardAndNavigate(pendingNavScreen)}
              >
                Abaikan Perubahan
              </button>
              {screen === 'settings' && (
                <button
                  type="button"
                  className="button button-primary"
                  onClick={() => onSaveSettingsAndNavigate(pendingNavScreen)}
                >
                  <Save size={14} />
                  <span>Simpan &amp; Lanjutkan</span>
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}

      {pendingBackupRestore && (
        <Modal
          title={
            pendingBackupRestore.result.verification === 'legacy_unverified'
              ? 'Peringatan: Backup Lama Tanpa Checksum SHA-256'
              : 'Konfirmasi Pemulihan Backup Terverifikasi SHA-256'
          }
          subtitle={`Berkas: ${pendingBackupRestore.fileName}`}
          icon={AlertTriangle}
          onClose={onCancelBackupRestore}
        >
          <div style={{ padding: '18px 22px 22px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div
              style={{
                padding: '10px 12px',
                borderRadius: '8px',
                background:
                  pendingBackupRestore.result.verification === 'legacy_unverified' ? '#FEF3C7' : '#ECFDF5',
                border: `1px solid ${
                  pendingBackupRestore.result.verification === 'legacy_unverified' ? '#F59E0B' : '#A7F3D0'
                }`,
                color:
                  pendingBackupRestore.result.verification === 'legacy_unverified' ? '#92400E' : '#065F46',
                fontSize: '12.5px',
                lineHeight: 1.5,
              }}
            >
              {pendingBackupRestore.result.verification === 'legacy_unverified'
                ? pendingBackupRestore.result.warnings[0]
                : 'Checksum SHA-256 cocok. Checksum memverifikasi keutuhan berkas dari kerusakan atau perubahan, bukan enkripsi maupun tanda tangan digital.'}
            </div>
            <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.55, color: 'var(--s5-ink-secondary)' }}>
              Data workspace pada database Neon PostgreSQL saat ini akan diganti dengan cadangan berisi{' '}
              <strong>{pendingBackupRestore.result.state.classes.length} kelas</strong>,{' '}
              <strong>{pendingBackupRestore.result.state.teachers.length} guru</strong>,{' '}
              <strong>{pendingBackupRestore.result.state.subjects.length} mapel</strong>, dan{' '}
              <strong>{pendingBackupRestore.result.state.teacherAssignments?.length ?? 0} penugasan guru</strong>.
            </p>
            <div className="modal-actions" style={{ justifyContent: 'flex-end', flexWrap: 'wrap', gap: '8px' }}>
              <button
                type="button"
                className="button button-quiet"
                disabled={isRestoringBackup}
                onClick={onCancelBackupRestore}
              >
                Batal
              </button>
              <button
                type="button"
                className="button button-primary"
                disabled={isRestoringBackup}
                onClick={onConfirmBackupRestore}
              >
                <span className="s5-btn-label-stack">
                  <span className={isRestoringBackup ? 'is-hidden-slot' : undefined} aria-hidden={isRestoringBackup}>
                    {pendingBackupRestore.result.verification === 'legacy_unverified'
                      ? 'Tetap Pulihkan (Tanpa Verifikasi)'
                      : 'Pulihkan Sekarang'}
                  </span>
                  <span className={isRestoringBackup ? undefined : 'is-hidden-slot'} aria-hidden={!isRestoringBackup}>
                    Memulihkan…
                  </span>
                </span>
              </button>
            </div>
          </div>
        </Modal>
      )}

      {pendingMasterDelete && (
        <Modal
          title="Konfirmasi Penghapusan Data Master"
          subtitle={pendingMasterDelete.label}
          icon={AlertTriangle}
          onClose={onCancelMasterDelete}
        >
          <div style={{ padding: '18px 22px 22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.55, color: 'var(--s5-ink-secondary)' }}>
              Hapus <strong>{pendingMasterDelete.label}</strong>? Penempatan jadwal atau alokasi kebutuhan JP yang terkait juga akan ikut dibersihkan secara otomatis.
            </p>
            <div className="modal-actions" style={{ justifyContent: 'flex-end', flexWrap: 'wrap', gap: '8px' }}>
              <button
                type="button"
                className="button button-quiet"
                disabled={confirmingDelete}
                onClick={onCancelMasterDelete}
              >
                Batal
              </button>
              <button
                type="button"
                className="button button-danger"
                disabled={confirmingDelete}
                onClick={() => {
                  if (confirmingDelete) return;
                  setConfirmingDelete(true);
                  onConfirmMasterDelete();
                }}
              >
                {confirmingDelete ? 'Menghapus…' : 'Hapus Permanen'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
