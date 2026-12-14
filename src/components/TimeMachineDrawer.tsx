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
import { MotionSlideDrawer } from './KpiMotion';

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
  const [hasLoaded, setHasLoaded] = useState(false);
  const [busyAction, setBusyAction] = useState<'create' | 'restore' | 'export' | 'import' | null>(null);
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
      setHasLoaded(true);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setConfirmRestoreId(null);
      setPendingImport(null);
      setBusyAction(null);
      setHasLoaded(false);
      setLoading(true);
      void loadData();
    }
  }, [isOpen]);

  const handleCreateMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim() || busyAction) return;
    setBusyAction('create');
    try {
      await createSnapshot(currentState, newLabel.trim(), 'manual_milestone', true);
      setNewLabel('');
      setIsCreating(false);
      onNotify('Titik tonggak baru berhasil disimpan dan diamankan!', 'success');
      await loadData();
    } catch {
      onNotify('Gagal menyimpan titik tonggak.', 'error');
    } finally {
      setBusyAction(null);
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
    if (busyAction) return;
    setBusyAction('restore');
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
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportFile = async () => {
    if (busyAction) return;
    setBusyAction('export');
    try {
      await exportSignalFile(currentState);
      onNotify('Berkas cadangan .sakala (ber-checksum SHA-256) berhasil diunduh.', 'success');
    } catch {
      onNotify('Gagal mengekspor berkas cadangan.', 'error');
    } finally {
      setBusyAction(null);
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
    if (!pendingImport || busyAction) return;
    setBusyAction('import');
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
    } finally {
      setBusyAction(null);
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
        <div className="s5-drawer-body" data-lenis-prevent="true">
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
              disabled={busyAction !== null}
              className="button button-primary button-sm"
              style={{ flex: 1 }}
            >
              <Plus size={14} aria-hidden="true" />
              <span>Titik Baru</span>
            </button>
            <button
              type="button"
              onClick={handleExportFile}
              disabled={busyAction !== null}
              className="button button-secondary button-sm"
              style={{ minWidth: '126px' }}
              title="Unduh Berkas Cadangan Terverifikasi SHA-256 .sakala"
            >
              <Download size={14} aria-hidden="true" />
              <span>{busyAction === 'export' ? 'Mengekspor…' : 'Ekspor .sakala'}</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={busyAction !== null}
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

          {/* Inline Confirmation for File Import (.sakala / .signal / .json) */}
          {pendingImport && (
            <div
              role="region"
              aria-label="Konfirmasi Impor Berkas Cadangan"
              style={{
                padding: '12px 14px',
                borderRadius: '10px',
                background: pendingImport.parsed.verification === 'legacy_unverified' ? '#FDF6E9' : '#EEF6F2',
                border: `1px solid ${pendingImport.parsed.verification === 'legacy_unverified' ? '#DEC082' : '#9EBDB1'}`,
                marginBottom: '16px',
                display: 'grid',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px', color: '#0B2923' }}>
                  <AlertTriangle
                    size={15}
                    color={pendingImport.parsed.verification === 'legacy_unverified' ? '#855318' : '#124037'}
                    aria-hidden="true"
                  />
                  <strong style={{ fontSize: '12.5px' }}>
                    {pendingImport.parsed.verification === 'legacy_unverified'
                      ? 'Berkas Lama Tanpa Checksum SHA-256'
                      : 'Konfirmasi Impor Berkas Terverifikasi'}
                  </strong>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingImport(null)}
                  aria-label="Batalkan impor berkas"
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#4B635D',
                    cursor: 'pointer',
                    padding: '2px',
                  }}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
              <p style={{ margin: 0, fontSize: '12px', lineHeight: 1.45, color: '#2F443E' }}>
                {pendingImport.parsed.verification === 'legacy_unverified'
                  ? pendingImport.parsed.warnings[0]
                  : 'Checksum SHA-256 valid. Salinan keselamatan (pre-rollback) dibuat otomatis sebelum impor.'}
              </p>
              <p className="s5-tnum" style={{ margin: 0, fontSize: '12px', lineHeight: 1.45, color: '#0F201C' }}>
                <strong>{pendingImport.fileName}</strong>: {pendingImport.parsed.state.classes.length} kelas,{' '}
                {pendingImport.parsed.state.teachers.length} guru,{' '}
                {pendingImport.parsed.state.subjects.length} mapel,{' '}
                {pendingImport.parsed.state.teacherAssignments?.length ?? 0} penugasan.
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '2px' }}>
                <button
                  type="button"
                  className="button button-sm button-secondary"
                  disabled={busyAction !== null}
                  onClick={() => setPendingImport(null)}
                >
                  Batal
                </button>
                <button
                  type="button"
                  className="button button-sm button-primary"
                  disabled={busyAction !== null}
                  style={{ minWidth: '148px' }}
                  onClick={confirmExecuteImport}
                >
                  {busyAction === 'import'
                    ? 'Memulihkan…'
                    : pendingImport.parsed.verification === 'legacy_unverified'
                    ? 'Tetap Pulihkan'
                    : 'Ya, Pulihkan Sekarang'}
                </button>
              </div>
            </div>
          )}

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
                  disabled={busyAction !== null}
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
                  disabled={busyAction !== null || !newLabel.trim()}
                  style={{
                    padding: '5px 12px',
                    borderRadius: '6px',
                    border: 'none',
                    background: '#124037',
                    color: '#FFFFFF',
                    fontSize: '12px',
                    fontWeight: 700,
                    minWidth: '104px',
                    cursor: busyAction !== null ? 'not-allowed' : 'pointer',
                  }}
                >
                  {busyAction === 'create' ? 'Menyimpan…' : 'Simpan Titik'}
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
            {(loading || !hasLoaded) && (
              <div
                aria-busy="true"
                aria-label="Memuat riwayat titik pemulihan"
                style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '4px 0' }}
              >
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    style={{
                      height: '88px',
                      borderRadius: '10px',
                      background: '#F0F4F1',
                      border: '1px solid #E1E9E5',
                      padding: '12px',
                      display: 'grid',
                      gap: '8px',
                    }}
                  >
                    <div style={{ width: '58%', height: '14px', borderRadius: '4px', background: '#DCE6E1' }} />
                    <div style={{ width: '40%', height: '11px', borderRadius: '4px', background: '#E5ECE8' }} />
                    <div style={{ width: '78%', height: '11px', borderRadius: '4px', background: '#E8EFEA' }} />
                  </div>
                ))}
              </div>
            )}
            {!loading && hasLoaded && autoSnapshots.length === 0 && starredSnapshots.length === 0 && (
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
            {!loading && hasLoaded && autoSnapshots.map((snap) => renderSnapshotCard(snap))}
          </div>
        </div>

        {/* Footer */}
        <div className="s5-drawer-footer">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Tutup (Esc)
          </button>
        </div>
      </MotionSlideDrawer>
    </>
  );

  function renderSnapshotCard(snap: StateSnapshot) {
    const isConfirming = confirmRestoreId === snap.id;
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

        {isConfirming ? (
          <div
            role="region"
            aria-label={`Konfirmasi pemulihan ${snap.label}`}
            style={{
              padding: '10px 12px',
              borderRadius: '8px',
              background: '#FDF6E9',
              border: '1px solid #DEC082',
              display: 'grid',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: '#6B4413' }}>
              <AlertTriangle size={13} aria-hidden="true" />
              <span>Cadangan otomatis kondisi aktif akan dibuat sebelum pulih.</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
              <button
                type="button"
                className="button button-sm button-secondary"
                disabled={busyAction !== null}
                onClick={() => setConfirmRestoreId(null)}
              >
                Batal
              </button>
              <button
                type="button"
                className="button button-sm button-primary"
                disabled={busyAction !== null}
                style={{ minWidth: '132px' }}
                onClick={() => executeRestore(snap.id)}
              >
                {busyAction === 'restore' ? 'Memulihkan…' : 'Ya, Pulihkan Titik Ini'}
              </button>
            </div>
          </div>
        ) : (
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
        )}
      </div>
    );
  }
};
