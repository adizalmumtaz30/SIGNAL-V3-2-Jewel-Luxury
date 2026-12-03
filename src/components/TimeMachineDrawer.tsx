import React, { useState, useEffect, useRef } from 'react';
import {
  Clock,
  RotateCcw,
  Star,
  Download,
  Upload,
  Plus,
  Trash2,
  X,
  HardDrive,
  Calendar,
  AlertTriangle,
} from 'lucide-react';
import type { AppState } from '../domain/types';
import {
  type StateSnapshot,
  getSnapshots,
  createSnapshot,
  toggleStarSnapshot,
  deleteSnapshot,
  restoreSnapshot,
  exportSignalFile,
  parseSignalFileDetailed,
  getStorageEstimate,
} from '../storage/snapshotEngine';
import type { BackupParseResult } from '../storage/db';
import { validateAndRestoreBackupBlobs } from '../domain/persuratan/attachments/attachmentStore';
import { MotionModalDialog, MotionSlideDrawer } from './KpiMotion';

interface TimeMachineDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentState: AppState;
  onStateRestored: (newState: AppState) => void;
  onNotify: (message: string, kind?: 'success' | 'warning' | 'error' | 'info') => void;
}

export const TimeMachineDrawer: React.FC<TimeMachineDrawerProps> = ({
  isOpen,
  onClose,
  currentState,
  onStateRestored,
  onNotify,
}) => {
  const [snapshots, setSnapshots] = useState<StateSnapshot[]>([]);
  const [loading, setLoading] = useState(false);
  const [storageInfo, setStorageInfo] = useState({ usageMb: '1.2', quotaMb: '500', percent: 1 });
  const [newLabel, setNewLabel] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{ fileName: string; parsed: BackupParseResult } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const list = await getSnapshots();
      setSnapshots(list);
      const est = await getStorageEstimate();
      setStorageInfo(est);
    } catch (e) {
      console.error('Failed to load snapshots:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen]);

  const handleCreateMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    try {
      await createSnapshot(currentState, newLabel.trim(), 'manual_milestone', true);
      setNewLabel('');
      setIsCreating(false);
      onNotify('Titik tonggak baru berhasil disimpan dan diamankan!', 'success');
      loadData();
    } catch (err) {
      onNotify('Gagal menyimpan titik tonggak.', 'error');
    }
  };

  const handleToggleStar = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const nowStarred = await toggleStarSnapshot(id);
      setSnapshots((prev) =>
        prev.map((s) => (s.id === id ? { ...s, isStarred: nowStarred } : s))
      );
      onNotify(
        nowStarred
          ? 'Snapshot dibintangi (kebal dari auto-purge).'
          : 'Bintang dihapus dari snapshot.',
        'info'
      );
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await deleteSnapshot(id);
      setSnapshots((prev) => prev.filter((s) => s.id !== id));
      onNotify('Snapshot berhasil dihapus dari riwayat snapshot.', 'info');
    } catch (err) {
      console.error(err);
    }
  };

  const executeRestore = async (id: string) => {
    try {
      const restored = await restoreSnapshot(currentState, id);
      if (restored) {
        onStateRestored(restored);
        setConfirmRestoreId(null);
        onNotify('Data madrasah berhasil dipulihkan dan terverifikasi dari titik snapshot!', 'success');
        onClose();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memulihkan data dari snapshot.';
      onNotify(msg, 'error');
    }
  };

  const handleExportFile = async () => {
    try {
      await exportSignalFile(currentState);
      onNotify('Berkas cadangan .sakala (ber-checksum SHA-256) berhasil diunduh.', 'success');
    } catch (err) {
      onNotify('Gagal mengekspor berkas cadangan.', 'error');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseSignalFileDetailed(file);
      setPendingImport({ fileName: file.name, parsed });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Berkas tidak valid';
      onNotify(msg, 'error');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const confirmExecuteImport = async () => {
    if (!pendingImport) return;
    const { fileName, parsed } = pendingImport;
    try {
      await createSnapshot(currentState, `Pra-Impor Berkas: ${fileName}`, 'pre_rollback', true);
      if (parsed.blobs && parsed.blobs.length > 0) {
        await validateAndRestoreBackupBlobs(parsed.blobs);
      }
      onStateRestored(parsed.state);
      setPendingImport(null);
      const blobNote =
        parsed.blobs && parsed.blobs.length > 0
          ? ` (${parsed.blobs.length} berkas PDF/lampiran ikut dipulihkan)`
          : '';
      onNotify(
        parsed.verification === 'legacy_unverified'
          ? `Berkas lama "${fileName}" dipulihkan (tanpa verifikasi SHA-256)${blobNote}.`
          : `Berhasil memulihkan madrasah dari berkas terverifikasi "${fileName}"${blobNote}!`,
        parsed.verification === 'legacy_unverified' ? 'warning' : 'success'
      );
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memulihkan berkas cadangan.';
      onNotify(msg, 'error');
    }
  };

  const formatTimestamp = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  const starredSnapshots = snapshots.filter((s) => s.isStarred);
  const autoSnapshots = snapshots.filter((s) => !s.isStarred);

  return (
    <>
      <MotionSlideDrawer
        isOpen={isOpen}
        onClose={onClose}
        onBackdropClick={onClose}
        ariaLabelledBy="s5-time-machine-title"
        panelStyle={{ width: '480px', maxWidth: '100%' }}
      >
        {/* Header */}
        <div className="s5-drawer-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              aria-hidden="true"
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'rgba(77, 115, 104, 0.12)',
                border: '1px solid #CBD8D1',
                display: 'grid',
                placeItems: 'center',
                color: '#124037',
              }}
            >
              <Clock size={16} aria-hidden="true" />
            </div>
            <div>
              <strong id="s5-time-machine-title" style={{ fontSize: '14.5px', color: '#0B2923', display: 'block' }}>
                Riwayat Versi &amp; Cadangan
              </strong>
              <small style={{ fontSize: '12px', color: '#4B635D' }}>
                Titik Pemulihan &amp; Keamanan Data Madrasah
              </small>
            </div>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            style={{ color: '#4B635D' }}
            aria-label="Tutup Riwayat Versi"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="s5-drawer-body">
          {/* Storage Health Ribbon */}
          <div
            style={{
              padding: '10px 14px',
              borderRadius: '9px',
              background: '#F0F4F1',
              border: '0.75px solid #CCD8D2',
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#124037' }}>
              <HardDrive size={15} />
              <span>
                <strong>{storageInfo.usageMb} MB</strong> terpakai dari {storageInfo.quotaMb} MB
              </span>
            </div>
            <span
              style={{
                padding: '2px 8px',
                borderRadius: '8px',
                background: '#E8F5EE',
                color: '#1B5E43',
                fontWeight: 600,
                fontSize: '12px',
              }}
            >
              Status Aman
            </span>
          </div>

          {/* Action Ribbon: New Milestone + Export .sakala + Import */}
          <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setIsCreating(!isCreating)}
              className="button button-primary button-sm"
              style={{ flex: 1 }}
            >
              <Plus size={14} aria-hidden="true" />
              <span>Titik Baru</span>
            </button>
            <button
              type="button"
              onClick={handleExportFile}
              className="button button-secondary button-sm"
              title="Unduh Berkas Cadangan Terverifikasi SHA-256 .sakala"
            >
              <Download size={14} aria-hidden="true" />
              <span>Ekspor .sakala</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="button button-secondary button-sm"
              title="Pulihkan dari Berkas .sakala, .signal, atau .json"
            >
              <Upload size={14} aria-hidden="true" />
              <span>Impor</span>
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".sakala,.signal,.json"
              style={{ display: 'none' }}
            />
          </div>

          {/* Form Create Milestone */}
          {isCreating && (
            <form
              onSubmit={handleCreateMilestone}
              style={{
                padding: '12px',
                borderRadius: '9px',
                background: '#F8FAF7',
                border: '1px solid #124037',
                marginBottom: '18px',
              }}
            >
              <label
                htmlFor="tm-new-label"
                style={{
                  display: 'block',
                  fontSize: '12px',
                  fontWeight: 700,
                  color: '#0B2923',
                  marginBottom: '6px',
                }}
              >
                Label Titik Pemulihan Manual
              </label>
              <input
                id="tm-new-label"
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="Misal: Baseline Awal Tahun Ajaran 2026/2027"
                autoFocus
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  border: '1px solid #CCD8D2',
                  fontSize: '12px',
                  marginBottom: '10px',
                }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '6px',
                    border: '0.75px solid #CCD8D2',
                    background: '#FFFFFF',
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  style={{
                    padding: '5px 12px',
                    borderRadius: '6px',
                    border: 'none',
                    background: '#124037',
                    color: '#FFFFFF',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Simpan Titik
                </button>
              </div>
            </form>
          )}

          {/* Section 1: Starred Milestones */}
          {starredSnapshots.length > 0 && (
            <div style={{ marginBottom: '22px' }}>
              <div
                style={{
                  fontSize: '12px',
                  fontWeight: 600,
                  letterSpacing: '0.07em',
                  color: '#855318',
                  textTransform: 'uppercase',
                  marginBottom: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Star size={12} fill="#C68B2C" color="#C68B2C" />
                <span>Titik Tonggak Permanen ({starredSnapshots.length})</span>
              </div>
              {starredSnapshots.map((snap) => renderSnapshotCard(snap))}
            </div>
          )}

          {/* Section 2: Recent Auto-Snapshots */}
          <div>
            <div
              style={{
                fontSize: '12px',
                fontWeight: 600,
                letterSpacing: '0.07em',
                color: '#526861',
                textTransform: 'uppercase',
                marginBottom: '8px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Clock size={12} />
              <span>Snapshot Otomatis ({autoSnapshots.length})</span>
            </div>
            {loading && (
              <div style={{ textAlign: 'center', padding: '20px 10px', color: '#687E77', fontSize: '12px' }}>
                Memuat riwayat titik pemulihan...
              </div>
            )}
            {!loading && autoSnapshots.length === 0 && starredSnapshots.length === 0 && (
              <div
                style={{
                  textAlign: 'center',
                  padding: '30px 10px',
                  color: '#687E77',
                  fontSize: '12px',
                }}
              >
                Belum ada snapshot tersimpan. Snapshot akan dibuat otomatis saat Anda menyusun jadwal.
              </div>
            )}
            {autoSnapshots.map((snap) => renderSnapshotCard(snap))}
          </div>
        </div>

        {/* Footer */}
        <div className="s5-drawer-footer">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Tutup (Esc)
          </button>
        </div>
      </MotionSlideDrawer>

      {/* Confirmation Modal for Restore */}
      <MotionModalDialog
        isOpen={Boolean(confirmRestoreId)}
        onClose={() => setConfirmRestoreId(null)}
        ariaLabel="Konfirmasi Pemulihan Data"
        panelStyle={{ width: 'min(440px, 94vw)' }}
        onBackdropMouseDown={(e) => e.target === e.currentTarget && setConfirmRestoreId(null)}
      >
        <div className="modal-head">
          <div className="modal-title-icon" style={{ background: '#fef2f0', color: '#9e3223' }} aria-hidden="true">
            <AlertTriangle size={20} aria-hidden="true" />
          </div>
          <div>
            <h2>Konfirmasi Pemulihan Data</h2>
            <p>Titik penyelamatan kondisi aktif akan dibuat sebelum pemulihan.</p>
          </div>
          <button type="button" className="icon-button" onClick={() => setConfirmRestoreId(null)} aria-label="Tutup dialog">
            <X size={17} aria-hidden="true" />
          </button>
        </div>
        <div className="s5-confirm-modal-body">
          <p className="s5-confirm-copy">
            Anda akan memulihkan data madrasah ke titik snapshot ini. Sistem akan secara otomatis
            membuat salinan keselamatan dari kondisi saat ini, sehingga tindakan ini aman dan dapat
            dibatalkan kembali.
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="button" className="button button-secondary" onClick={() => setConfirmRestoreId(null)}>
              Batal
            </button>
            <button
              type="button"
              className="button button-primary"
              onClick={() => confirmRestoreId && executeRestore(confirmRestoreId)}
            >
              Ya, Pulihkan Sekarang
            </button>
          </div>
        </div>
      </MotionModalDialog>

      {/* Confirmation Modal for File Import (.signal / .json) */}
      <MotionModalDialog
        isOpen={Boolean(pendingImport)}
        onClose={() => setPendingImport(null)}
        ariaLabel="Konfirmasi Impor Berkas Cadangan"
        panelStyle={{ width: 'min(480px, 94vw)' }}
        onBackdropMouseDown={(e) => e.target === e.currentTarget && setPendingImport(null)}
      >
        {pendingImport && (
          <>
            <div className="modal-head">
              <div
                className="modal-title-icon"
                style={{
                  background: pendingImport.parsed.verification === 'legacy_unverified' ? '#fdf6e9' : '#eef7f2',
                  color: pendingImport.parsed.verification === 'legacy_unverified' ? '#855318' : '#124037',
                }}
                aria-hidden="true"
              >
                <AlertTriangle size={20} aria-hidden="true" />
              </div>
              <div>
                <h2>
                  {pendingImport.parsed.verification === 'legacy_unverified'
                    ? 'Berkas Lama Tanpa Checksum SHA-256'
                    : 'Pemulihan Berkas Terverifikasi SHA-256'}
                </h2>
                <p>Salinan keselamatan (pre-rollback) akan dibuat otomatis.</p>
              </div>
              <button type="button" className="icon-button" onClick={() => setPendingImport(null)} aria-label="Tutup dialog">
                <X size={17} aria-hidden="true" />
              </button>
            </div>

            <div className="s5-confirm-modal-body">
              <div
                className={`s5-modal-banner ${pendingImport.parsed.verification === 'legacy_unverified' ? 'is-warning' : ''}`}
              >
                {pendingImport.parsed.verification === 'legacy_unverified'
                  ? pendingImport.parsed.warnings[0]
                  : 'Checksum SHA-256 cocok. Checksum hanya memverifikasi keutuhan berkas dari kerusakan/perubahan, bukan enkripsi maupun tanda tangan digital.'}
              </div>

              <p className="s5-confirm-copy s5-tnum">
                Berkas <strong>{pendingImport.fileName}</strong> berisi{' '}
                <strong>{pendingImport.parsed.state.classes.length} kelas</strong>,{' '}
                <strong>{pendingImport.parsed.state.teachers.length} guru</strong>,{' '}
                <strong>{pendingImport.parsed.state.subjects.length} mapel</strong>, dan{' '}
                <strong>{pendingImport.parsed.state.teacherAssignments?.length ?? 0} penugasan guru</strong>.
              </p>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="button button-secondary" onClick={() => setPendingImport(null)}>
                  Batal
                </button>
                <button type="button" className="button button-primary" onClick={confirmExecuteImport}>
                  {pendingImport.parsed.verification === 'legacy_unverified'
                    ? 'Tetap Pulihkan (Tanpa Verifikasi)'
                    : 'Ya, Pulihkan Sekarang'}
                </button>
              </div>
            </div>
          </>
        )}
      </MotionModalDialog>
    </>
  );

  function renderSnapshotCard(snap: StateSnapshot) {
    return (
      <div key={snap.id} className={`s5-snapshot-card ${snap.isStarred ? 'starred' : ''}`}>
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '8px',
            marginBottom: '4px',
          }}
        >
          <div>
            <strong
              style={{
                fontSize: '13px',
                color: '#0F201C',
                display: 'block',
                lineHeight: 1.3,
              }}
            >
              {snap.label}
            </strong>
            <small
              className="s5-tnum"
              style={{
                fontSize: '12px',
                color: '#526861',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                marginTop: '2px',
              }}
            >
              <Calendar size={11} aria-hidden="true" /> {formatTimestamp(snap.timestamp)}
            </small>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button
              type="button"
              onClick={(e) => handleToggleStar(snap.id, e)}
              title={snap.isStarred ? 'Hapus Bintang' : 'Tandai Bintang (Kebal Purge)'}
              aria-label={snap.isStarred ? `Hapus bintang dari ${snap.label}` : `Tandai bintang ${snap.label}`}
              style={{
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                color: snap.isStarred ? '#C68B2C' : '#A1B2AC',
                padding: '4px',
              }}
            >
              <Star size={15} fill={snap.isStarred ? '#C68B2C' : 'none'} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={(e) => handleDelete(snap.id, e)}
              title="Hapus Snapshot Ini"
              aria-label={`Hapus snapshot ${snap.label}`}
              style={{
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                color: '#A1B2AC',
                padding: '4px',
              }}
            >
              <Trash2 size={13} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          style={{
            fontSize: '12px',
            color: '#3B504A',
            marginBottom: '10px',
            lineHeight: 1.4,
          }}
        >
          {snap.diffSummary?.description}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="button button-sm button-secondary"
            onClick={() => setConfirmRestoreId(snap.id)}
          >
            <RotateCcw size={12} aria-hidden="true" />
            <span>Pulihkan Titik Ini</span>
          </button>
        </div>
      </div>
    );
  }
};
