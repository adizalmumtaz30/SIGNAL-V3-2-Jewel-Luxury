import { useState, type ChangeEvent } from 'react';
import { IdCard, Save, Upload } from 'lucide-react';
import { toast } from 'sonner';
import {
  DEFAULT_PHOTO_CROP,
  type CardKind,
  type GlobalCardIdentity,
} from '../../domain/cards/types';
import { optimizeImageToWebp } from '../../utils/webpOptimizer';
import { Button, Modal } from '../ScreenPrimitives';

export interface GlobalIdentityModalProps {
  initialIdentity?: GlobalCardIdentity | null;
  defaultCardKind?: CardKind;
  isNeonStudentEdit?: boolean;
  onSave: (identity: GlobalCardIdentity) => Promise<void> | void;
  onClose: () => void;
}

const ROLE_CONFIGS: Record<
  CardKind,
  {
    label: string;
    primaryIdLabel: string;
    primaryPlaceholder: string;
    secondaryIdLabel: string;
    unitLabel: string;
    unitPlaceholder: string;
    roleLabel: string;
    rolePlaceholder: string;
    roomLabel: string;
    roomPlaceholder: string;
    sessionLabel: string;
    sessionPlaceholder: string;
  }
> = {
  student: {
    label: 'Kartu Pelajar',
    primaryIdLabel: 'NISN',
    primaryPlaceholder: '0123456789',
    secondaryIdLabel: 'NIS / Induk',
    unitLabel: 'Kelas / Rombel',
    unitPlaceholder: 'VII-A',
    roleLabel: 'Status / Program',
    rolePlaceholder: 'Siswa Aktif · Tahfidz',
    roomLabel: 'Asrama / Gedung',
    roomPlaceholder: 'Putra Lt. 2',
    sessionLabel: 'Tahun Ajaran',
    sessionPlaceholder: '2026/2027',
  },
  participant: {
    label: 'Peserta Ujian / Lomba',
    primaryIdLabel: 'No. Peserta',
    primaryPlaceholder: 'UJ-2026-041',
    secondaryIdLabel: 'NISN / NIK',
    unitLabel: 'Kelas / Kontingen',
    unitPlaceholder: 'VIII-B · IPA',
    roleLabel: 'Kategori Lomba / Ujian',
    rolePlaceholder: 'Peserta ASAS / OSN',
    roomLabel: 'Ruang Ujian',
    roomPlaceholder: 'Ruang 04 · Lab IPA',
    sessionLabel: 'Sesi / Gelombang',
    sessionPlaceholder: 'Sesi 1 · 07.30 WIB',
  },
  committee: {
    label: 'Panitia / Acara',
    primaryIdLabel: 'ID Panitia',
    primaryPlaceholder: 'PAN-001',
    secondaryIdLabel: 'NIK / NPK',
    unitLabel: 'Nama Kegiatan / Acara',
    unitPlaceholder: 'Panitia PPDB & MPLS 2026',
    roleLabel: 'Jabatan Kepanitiaan',
    rolePlaceholder: 'Ketua Panitia / Koordinator',
    roomLabel: 'Pos Tugas / Area',
    roomPlaceholder: 'Sekretariat Utama',
    sessionLabel: 'Shift / Periode',
    sessionPlaceholder: 'Harian · 07.00–15.00',
  },
  teacher: {
    label: 'Guru & Tendik',
    primaryIdLabel: 'NIP / NPK',
    primaryPlaceholder: '198605122015031002',
    secondaryIdLabel: 'Kode Guru',
    unitLabel: 'Mapel / Bagian',
    unitPlaceholder: 'Bahasa Arab / TU',
    roleLabel: 'Jabatan Struktural',
    rolePlaceholder: 'Guru Madya / Wali Kelas',
    roomLabel: 'Ruang Kerja',
    roomPlaceholder: 'Ruang Guru Utama',
    sessionLabel: 'Status Kepegawaian',
    sessionPlaceholder: 'GTY / ASN',
  },
  library: {
    label: 'Perpustakaan',
    primaryIdLabel: 'No. Anggota',
    primaryPlaceholder: 'LIB-2026-109',
    secondaryIdLabel: 'NISN / Induk',
    unitLabel: 'Kelas / Unit',
    unitPlaceholder: 'IX-A',
    roleLabel: 'Jenis Keanggotaan',
    rolePlaceholder: 'Anggota Aktif',
    roomLabel: 'Koleksi Akses',
    roomPlaceholder: 'Sirkulasi & Referensi',
    sessionLabel: 'Batas Pinjam',
    sessionPlaceholder: 'Maks. 3 Buku / 7 Hari',
  },
  custom: {
    label: 'Identitas Lainnya',
    primaryIdLabel: 'No. ID Kartu',
    primaryPlaceholder: 'ID-2026-001',
    secondaryIdLabel: 'Nomor Pendukung',
    unitLabel: 'Unit / Instansi',
    unitPlaceholder: 'Komite / Tamu VIP',
    roleLabel: 'Peran / Keterangan',
    rolePlaceholder: 'Tamu Kehormatan / Staf',
    roomLabel: 'Area Akses',
    roomPlaceholder: 'Seluruh Area Sekolah',
    sessionLabel: 'Periode',
    sessionPlaceholder: '2026/2027',
  },
};

function createEmptyGlobalIdentity(kind: CardKind): GlobalCardIdentity {
  const cfg = ROLE_CONFIGS[kind];
  return {
    id: `gid_${Date.now()}`,
    cardKind: kind,
    fullName: '',
    gender: 'L',
    primaryIdLabel: cfg.primaryIdLabel,
    primaryIdValue: '',
    secondaryIdLabel: cfg.secondaryIdLabel,
    secondaryIdValue: '',
    unitOrClass: '',
    roleOrPosition: '',
    birthPlace: '',
    birthDate: '',
    addressShort: '',
    guardianName: '',
    guardianPhone: '',
    bloodType: '',
    examRoomOrPost: '',
    sessionOrShift: '',
    validUntilOverride: '',
    photoDataUrl: '',
    photoCrop: { ...DEFAULT_PHOTO_CROP },
  };
}

export function GlobalIdentityModal({
  initialIdentity,
  defaultCardKind = 'student',
  isNeonStudentEdit = false,
  onSave,
  onClose,
}: GlobalIdentityModalProps) {
  const [form, setForm] = useState<GlobalCardIdentity>(() =>
    initialIdentity
      ? { ...initialIdentity }
      : createEmptyGlobalIdentity(defaultCardKind)
  );
  const [saving, setSaving] = useState(false);

  const roleCfg = ROLE_CONFIGS[form.cardKind] ?? ROLE_CONFIGS.student;

  const handleRoleSwitch = (nextKind: CardKind) => {
    const nextCfg = ROLE_CONFIGS[nextKind];
    setForm((prev) => ({
      ...prev,
      cardKind: nextKind,
      primaryIdLabel: nextCfg.primaryIdLabel,
      secondaryIdLabel: nextCfg.secondaryIdLabel,
    }));
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const opt = await optimizeImageToWebp(file, {
        kind: 'portrait',
        quality: 0.85,
      });
      setForm((prev) => ({ ...prev, photoDataUrl: opt.dataUrl }));
      toast.success(`Pas foto dikompres WebP (${Math.round(opt.byteSize / 1024)} KB).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memproses foto.');
    }
  };

  const handleSubmit = async () => {
    if (!form.fullName.trim()) {
      toast.warning('Nama lengkap pemegang kartu wajib diisi.');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        ...form,
        fullName: form.fullName.trim(),
        primaryIdValue: form.primaryIdValue.trim() || `ID-${String(Date.now()).slice(-6)}`,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={initialIdentity ? 'Edit Identitas Kartu Global' : 'Tambah Identitas Kartu Global'}
      subtitle="Satu form terpadu untuk Kartu Pelajar, Peserta Ujian, Panitia, Guru, Perpustakaan, maupun Tamu."
      icon={IdCard}
      onClose={onClose}
    >
      <div className="s5-student-modal-body s5-global-id-modal">
        {/* Step 1: Jenis Kartu + Upload Pas Foto */}
        <div className="s5-global-role-bar" role="group" aria-label="Pilih Jenis Identitas Kartu">
          {(Object.keys(ROLE_CONFIGS) as CardKind[]).map((kind) => {
            const active = form.cardKind === kind;
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={active}
                disabled={isNeonStudentEdit && kind !== 'student'}
                className={`s5-palette-chip ${active ? 'is-selected' : ''}`}
                onClick={() => handleRoleSwitch(kind)}
              >
                {ROLE_CONFIGS[kind].label}
              </button>
            );
          })}
        </div>

        <div className="s5-student-photo-edit-row">
          <div className="s5-student-photo-preview-box">
            {form.photoDataUrl ? (
              <img src={form.photoDataUrl} alt={form.fullName || 'Pas foto'} />
            ) : (
              <span>{(form.fullName || 'ID').slice(0, 2).toUpperCase()}</span>
            )}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <strong style={{ display: 'block', fontSize: '13px', color: '#0f2922' }}>
              Pas Foto Pemegang Kartu (Otomatis WebP 300 DPI)
            </strong>
            <span style={{ display: 'block', fontSize: '11.5px', color: '#526861', marginTop: '2px' }}>
              Foto langsung terpasang ke template kartu & bebas diatur fokus wajahnya di kanvas.
            </span>
          </div>
          <label className="button button-secondary button-sm s5-file-trigger-label">
            <Upload size={13} aria-hidden="true" />
            <span>{form.photoDataUrl ? 'Ganti Foto' : 'Unggah Foto'}</span>
            <input
              type="file"
              accept="image/*"
              className="s5-sr-only"
              onChange={(e) => void handlePhotoUpload(e)}
            />
          </label>
        </div>

        {/* Bagian 1: Identitas Pokok */}
        <div className="s5-student-form-grid">
          <label className="field">
            <span>Nama Lengkap & Gelar (Jika Ada) *</span>
            <input
              value={form.fullName}
              placeholder="Mis. Sakala Aysar Sakhi Al-Mumtaz"
              onChange={(e) => setForm((prev) => ({ ...prev, fullName: e.target.value }))}
            />
          </label>

          <label className="field">
            <span>Jenis Kelamin</span>
            <select
              value={form.gender}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, gender: e.target.value === 'P' ? 'P' : 'L' }))
              }
            >
              <option value="L">Laki-laki (L)</option>
              <option value="P">Perempuan (P)</option>
            </select>
          </label>

          <label className="field">
            <span>{roleCfg.primaryIdLabel}</span>
            <input
              value={form.primaryIdValue}
              placeholder={roleCfg.primaryPlaceholder}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  primaryIdLabel: roleCfg.primaryIdLabel,
                  primaryIdValue: e.target.value,
                }))
              }
            />
          </label>

          <label className="field">
            <span>{roleCfg.secondaryIdLabel}</span>
            <input
              value={form.secondaryIdValue}
              placeholder="Opsional"
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  secondaryIdLabel: roleCfg.secondaryIdLabel,
                  secondaryIdValue: e.target.value,
                }))
              }
            />
          </label>

          <label className="field">
            <span>{roleCfg.unitLabel}</span>
            <input
              value={form.unitOrClass}
              placeholder={roleCfg.unitPlaceholder}
              onChange={(e) => setForm((prev) => ({ ...prev, unitOrClass: e.target.value }))}
            />
          </label>

          <label className="field">
            <span>{roleCfg.roleLabel}</span>
            <input
              value={form.roleOrPosition}
              placeholder={roleCfg.rolePlaceholder}
              onChange={(e) => setForm((prev) => ({ ...prev, roleOrPosition: e.target.value }))}
            />
          </label>
        </div>

        {/* Bagian 2: Biodata Lengkap, Ujian / Pos & Kontak */}
        <div className="s5-student-form-grid">
          <label className="field">
            <span>Tempat Lahir</span>
            <input
              value={form.birthPlace}
              placeholder="Depok"
              onChange={(e) => setForm((prev) => ({ ...prev, birthPlace: e.target.value }))}
            />
          </label>

          <label className="field">
            <span>Tanggal Lahir</span>
            <input
              value={form.birthDate}
              placeholder="12 Agustus 2013"
              onChange={(e) => setForm((prev) => ({ ...prev, birthDate: e.target.value }))}
            />
          </label>

          <label className="field">
            <span>{roleCfg.roomLabel}</span>
            <input
              value={form.examRoomOrPost}
              placeholder={roleCfg.roomPlaceholder}
              onChange={(e) => setForm((prev) => ({ ...prev, examRoomOrPost: e.target.value }))}
            />
          </label>

          <label className="field">
            <span>{roleCfg.sessionLabel}</span>
            <input
              value={form.sessionOrShift}
              placeholder={roleCfg.sessionPlaceholder}
              onChange={(e) => setForm((prev) => ({ ...prev, sessionOrShift: e.target.value }))}
            />
          </label>

          <label className="field">
            <span>Nama Wali / Penanggung Jawab</span>
            <input
              value={form.guardianName}
              placeholder="Nama orang tua / koordinator"
              onChange={(e) => setForm((prev) => ({ ...prev, guardianName: e.target.value }))}
            />
          </label>

          <label className="field">
            <span>No. HP / WhatsApp Darurat</span>
            <input
              value={form.guardianPhone}
              placeholder="0812-xxxx-xxxx"
              onChange={(e) => setForm((prev) => ({ ...prev, guardianPhone: e.target.value }))}
            />
          </label>

          <label className="field">
            <span>Golongan Darah</span>
            <select
              value={form.bloodType}
              onChange={(e) => setForm((prev) => ({ ...prev, bloodType: e.target.value }))}
            >
              <option value="">Belum diisi</option>
              <option value="A">A</option>
              <option value="B">B</option>
              <option value="AB">AB</option>
              <option value="O">O</option>
            </select>
          </label>

          <label className="field">
            <span>Masa Berlaku Khusus (Opsional)</span>
            <input
              value={form.validUntilOverride}
              placeholder="Kosongkan untuk ikut pengaturan desain"
              onChange={(e) =>
                setForm((prev) => ({ ...prev, validUntilOverride: e.target.value }))
              }
            />
          </label>
        </div>

        <label className="field">
          <span>Alamat Singkat / Domisili</span>
          <input
            value={form.addressShort}
            placeholder="Jl. Melati No. 25, Depok, Jawa Barat"
            onChange={(e) => setForm((prev) => ({ ...prev, addressShort: e.target.value }))}
          />
        </label>

        <div className="modal-actions" style={{ justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
          <Button variant="quiet" onClick={onClose}>
            Batal
          </Button>
          <Button icon={Save} disabled={saving} onClick={() => void handleSubmit()}>
            {saving
              ? 'Menyimpan…'
              : isNeonStudentEdit
              ? 'Simpan & Perbarui ke Neon'
              : 'Simpan & Gunakan di Kartu'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
