import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CreditCard,
  Database,
  Edit2,
  FileSpreadsheet,
  GraduationCap,
  ImagePlus,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import type { SchoolClass } from '../../domain/types';
import { DEFAULT_PHOTO_CROP, type PhotoCrop, type StudentRecord, type StudentStatus } from '../../domain/cards/types';
import {
  mapAiRosterToStudents,
  mapTabularSheetToStudents,
  matchPhotoFilesToStudents,
  parseDelimitedText,
  parseXlsxFile,
  type BulkPhotoMatchPreview,
} from '../../domain/cards/rosterParser';
import { optimizeImageToWebp } from '../../utils/webpOptimizer';
import {
  aiParseRosterText,
  bulkImportStudentsToNeon,
  bulkUploadStudentPhotosToNeon,
  deleteStudentsFromNeon,
  fetchStudentsFromNeon,
  saveStudentToNeon,
  updateStudentsStatusInNeon,
} from '../../storage/studentsApi';
import { ExpandableSearchBar } from '../ExpandableSearchBar';
import { UnifiedPagination } from '../UnifiedPagination';
import { TableRowActions } from '../TableRowActions';
import { Button, Card, Modal, StatusPill } from '../ScreenPrimitives';

export interface StudentNeonPanelProps {
  classes: SchoolClass[];
  academicYear: string;
  onOpenCardStudio?: (preselectedStudentIds: string[]) => void;
}

interface StudentFormState {
  id?: string;
  nis: string;
  nisn: string;
  fullName: string;
  classId: string;
  gender: 'L' | 'P';
  birthPlace: string;
  birthDate: string;
  guardianName: string;
  guardianPhone: string;
  addressShort: string;
  photoDataUrl: string;
  photoCrop?: PhotoCrop;
  status: StudentStatus;
}

const EMPTY_FORM: StudentFormState = {
  nis: '',
  nisn: '',
  fullName: '',
  classId: '',
  gender: 'L',
  birthPlace: '',
  birthDate: '',
  guardianName: '',
  guardianPhone: '',
  addressShort: '',
  photoDataUrl: '',
  photoCrop: DEFAULT_PHOTO_CROP,
  status: 'active',
};

function studentInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SW';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

function statusMeta(status: StudentStatus): {
  label: string;
  tone: 'success' | 'neutral' | 'warning';
} {
  if (status === 'graduated') return { label: 'Lulus', tone: 'neutral' };
  if (status === 'transferred') return { label: 'Mutasi', tone: 'warning' };
  return { label: 'Aktif', tone: 'success' };
}

export function StudentNeonPanel({
  classes,
  academicYear,
  onOpenCardStudio,
}: StudentNeonPanelProps) {
  const activeClasses = useMemo(() => classes.filter((c) => c.isActive), [classes]);

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [neonConfigured, setNeonConfigured] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | StudentStatus>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [formState, setFormState] = useState<StudentFormState>(EMPTY_FORM);
  const [savingForm, setSavingForm] = useState(false);

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importFallbackClassId, setImportFallbackClassId] = useState('');
  const [importPreview, setImportPreview] = useState<Array<Omit<StudentRecord, 'id'>>>([]);
  const [importingBusy, setImportingBusy] = useState(false);

  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiRawText, setAiRawText] = useState('');
  const [aiFallbackClassId, setAiFallbackClassId] = useState('');
  const [aiParsing, setAiParsing] = useState(false);
  const [aiPreview, setAiPreview] = useState<Array<Omit<StudentRecord, 'id'>>>([]);
  const [aiSaving, setAiSaving] = useState(false);

  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [photoClassId, setPhotoClassId] = useState('all');
  const [photoMatches, setPhotoMatches] = useState<BulkPhotoMatchPreview[]>([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);

  const [deleteConfirmIds, setDeleteConfirmIds] = useState<string[] | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetchStudentsFromNeon();
      setNeonConfigured(res.configured);
      setStudents(res.students);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat data siswa dari Neon.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStudents();
  }, [loadStudents]);

  useEffect(() => {
    setPage(1);
  }, [search, classFilter, statusFilter]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (classFilter !== 'all' && s.classId !== classFilter && s.className !== classFilter) {
        return false;
      }
      if (statusFilter !== 'all' && s.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const hay = `${s.fullName} ${s.nis} ${s.nisn} ${s.className} ${s.guardianName}`.toLowerCase();
      return hay.includes(q);
    });
  }, [students, search, classFilter, statusFilter]);

  const paginatedStudents = useMemo(() => {
    if (pageSize <= 0) return filteredStudents;
    const start = (page - 1) * pageSize;
    return filteredStudents.slice(start, start + pageSize);
  }, [filteredStudents, page, pageSize]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const pageIds = useMemo(() => paginatedStudents.map((s) => s.id), [paginatedStudents]);
  const isAllPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedSet.has(id));
  const isSomePageSelected = pageIds.some((id) => selectedSet.has(id)) && !isAllPageSelected;

  const activeCount = useMemo(() => students.filter((s) => s.status === 'active').length, [students]);
  const withPhotoCount = useMemo(
    () => students.filter((s) => Boolean(s.photoDataUrl)).length,
    [students]
  );

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectPage = () => {
    if (isAllPageSelected) {
      const pageSet = new Set(pageIds);
      setSelectedIds((prev) => prev.filter((id) => !pageSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const openCreateModal = () => {
    const defaultClass = activeClasses[0];
    setFormState({
      ...EMPTY_FORM,
      classId: defaultClass?.id ?? '',
    });
    setFormOpen(true);
  };

  const openEditModal = (s: StudentRecord) => {
    setFormState({
      id: s.id,
      nis: s.nis,
      nisn: s.nisn,
      fullName: s.fullName,
      classId: s.classId,
      gender: s.gender,
      birthPlace: s.birthPlace,
      birthDate: s.birthDate,
      guardianName: s.guardianName,
      guardianPhone: s.guardianPhone,
      addressShort: s.addressShort,
      photoDataUrl: s.photoDataUrl,
      photoCrop: s.photoCrop ?? DEFAULT_PHOTO_CROP,
      status: s.status,
    });
    setFormOpen(true);
  };

  const handleSinglePhotoPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await optimizeImageToWebp(file, { kind: 'portrait', quality: 0.85 });
      setFormState((prev) => ({ ...prev, photoDataUrl: res.dataUrl }));
      if (res.isLowResolution) {
        toast.warning(
          `Foto dikompres WebP, tetapi resolusi asli (${res.originalWidth}×${res.originalHeight} px) < 300 px.`
        );
      } else {
        toast.success('Foto siswa dikompres ke WebP (300 DPI siap cetak).');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memproses berkas foto.');
    }
  };

  const handleSaveStudent = async (e: FormEvent) => {
    e.preventDefault();
    if (!formState.fullName.trim()) {
      toast.error('Nama lengkap siswa wajib diisi.');
      return;
    }
    setSavingForm(true);
    try {
      const cls = classes.find((c) => c.id === formState.classId);
      const saved = await saveStudentToNeon({
        id: formState.id,
        nis: formState.nis.trim(),
        nisn: formState.nisn.trim(),
        fullName: formState.fullName.trim(),
        classId: cls?.id ?? formState.classId,
        className: cls?.name ?? '',
        gender: formState.gender,
        birthPlace: formState.birthPlace.trim(),
        birthDate: formState.birthDate.trim(),
        guardianName: formState.guardianName.trim(),
        guardianPhone: formState.guardianPhone.trim(),
        addressShort: formState.addressShort.trim(),
        photoDataUrl: formState.photoDataUrl,
        photoCrop: formState.photoCrop ?? DEFAULT_PHOTO_CROP,
        status: formState.status,
        academicYear,
      });
      setStudents((prev) => {
        const exists = prev.some((item) => item.id === saved.id);
        return exists
          ? prev.map((item) => (item.id === saved.id ? saved : item))
          : [saved, ...prev];
      });
      setFormOpen(false);
      toast.success(`Data siswa ${saved.fullName} tersimpan di Neon PostgreSQL.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan data siswa.');
    } finally {
      setSavingForm(false);
    }
  };

  const handleTabularFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const lower = file.name.toLowerCase();
      const sheet = lower.endsWith('.xlsx')
        ? await parseXlsxFile(file)
        : parseDelimitedText(await file.text());
      const mapped = mapTabularSheetToStudents(sheet, classes, {
        fallbackClassId: importFallbackClassId,
        academicYear,
      });
      if (mapped.length === 0) {
        toast.warning('Tidak ada baris data siswa yang terbaca dari berkas tersebut.');
      } else {
        setImportPreview(mapped);
        toast.success(`${mapped.length} calon siswa siap ditinjau sebelum disimpan ke Neon.`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membaca berkas Excel/CSV.');
    }
  };

  const handleParsePastedImport = () => {
    if (!importText.trim()) {
      toast.warning('Tempel data CSV/TSV atau unggah file terlebih dahulu.');
      return;
    }
    const sheet = parseDelimitedText(importText);
    const mapped = mapTabularSheetToStudents(sheet, classes, {
      fallbackClassId: importFallbackClassId,
      academicYear,
    });
    if (mapped.length === 0) {
      toast.warning('Format teks belum menghasilkan baris siswa yang valid.');
      return;
    }
    setImportPreview(mapped);
  };

  const handleCommitTabularImport = async () => {
    if (importPreview.length === 0) return;
    setImportingBusy(true);
    try {
      const res = await bulkImportStudentsToNeon(importPreview);
      await loadStudents();
      setImportModalOpen(false);
      setImportPreview([]);
      setImportText('');
      toast.success(`${res.count} siswa berhasil diimpor ke database Neon PostgreSQL.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengimpor siswa ke Neon.');
    } finally {
      setImportingBusy(false);
    }
  };

  const handleRunAiSmartParse = async () => {
    if (!aiRawText.trim()) {
      toast.warning('Tempel teks daftar siswa (misal dari grup WhatsApp) terlebih dahulu.');
      return;
    }
    setAiParsing(true);
    try {
      const fallbackCls = classes.find((c) => c.id === aiFallbackClassId)?.name ?? '';
      const res = await aiParseRosterText(aiRawText, 'students', fallbackCls);
      const mapped = mapAiRosterToStudents(res.items, classes, aiFallbackClassId, academicYear);
      if (mapped.length === 0) {
        toast.warning('AI tidak menemukan entri nama siswa yang valid dari teks tersebut.');
      } else {
        setAiPreview(mapped);
        toast.success(
          res.cached
            ? `${mapped.length} siswa berhasil dirapikan (dari cache hemat kuota).`
            : `${mapped.length} siswa berhasil dirapikan oleh AI.`
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memproses AI Smart Impor.');
    } finally {
      setAiParsing(false);
    }
  };

  const handleCommitAiImport = async () => {
    if (aiPreview.length === 0) return;
    setAiSaving(true);
    try {
      const res = await bulkImportStudentsToNeon(aiPreview);
      await loadStudents();
      setAiModalOpen(false);
      setAiPreview([]);
      setAiRawText('');
      toast.success(`${res.count} siswa dari AI Smart Impor tersimpan ke Neon.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan hasil AI Smart Impor.');
    } finally {
      setAiSaving(false);
    }
  };

  const photoCandidates = useMemo(() => {
    if (photoClassId === 'all') return students;
    return students.filter((s) => s.classId === photoClassId || s.className === photoClassId);
  }, [students, photoClassId]);

  const handleBulkPhotoPick = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;
    const matches = matchPhotoFilesToStudents(files, photoCandidates);
    setPhotoMatches(matches);
  };

  const handleCommitBulkPhotos = async () => {
    const matched = photoMatches.filter((m) => m.matchedStudentId);
    if (matched.length === 0) {
      toast.warning('Belum ada berkas foto yang terhubung dengan nama/NISN siswa.');
      return;
    }
    setUploadingPhotos(true);
    try {
      const payload: Array<{ id: string; photoDataUrl: string }> = [];
      let lowResCount = 0;
      for (const item of matched) {
        if (!item.matchedStudentId) continue;
        const opt = await optimizeImageToWebp(item.file, { kind: 'portrait', quality: 0.85 });
        if (opt.isLowResolution) lowResCount += 1;
        payload.push({ id: item.matchedStudentId, photoDataUrl: opt.dataUrl });
      }
      const updated = await bulkUploadStudentPhotosToNeon(payload);
      await loadStudents();
      setPhotoModalOpen(false);
      setPhotoMatches([]);
      if (lowResCount > 0) {
        toast.warning(
          `${updated} foto WebP diunggah ke Neon (${lowResCount} foto beresolusi asli < 300 px).`
        );
      } else {
        toast.success(`${updated} foto siswa WebP berhasil diunggah ke Neon.`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengunggah foto massal.');
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handleBulkStatusChange = async (status: StudentStatus) => {
    if (selectedIds.length === 0) return;
    try {
      const updated = await updateStudentsStatusInNeon(selectedIds, status);
      await loadStudents();
      setSelectedIds([]);
      toast.success(`Status ${updated} siswa diperbarui menjadi ${statusMeta(status).label}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui status siswa.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmIds || deleteConfirmIds.length === 0) return;
    try {
      const deleted = await deleteStudentsFromNeon(deleteConfirmIds);
      setStudents((prev) => prev.filter((s) => !deleteConfirmIds.includes(s.id)));
      setSelectedIds((prev) => prev.filter((id) => !deleteConfirmIds.includes(id)));
      setDeleteConfirmIds(null);
      toast.success(`${deleted} data siswa dihapus permanen dari Neon PostgreSQL.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus data siswa.');
    }
  };

  return (
    <Card className="master-data-card">
      {/* Neon-Only Storage Callout */}
      <div className="s5-student-neon-banner">
        <div className="s5-student-neon-info">
          <div className="s5-student-neon-badge">
            <Database size={14} aria-hidden="true" />
            <span>Penyimpanan Eksklusif Neon PostgreSQL</span>
          </div>
          <p className="s5-student-neon-desc s5-tnum">
            {students.length} siswa tercatat ({activeCount} aktif · {withPhotoCount} berfoto 3×4).
            Data induk siswa disimpan langsung di cloud Neon dan tidak disimpan di cache lokal browser.
          </p>
        </div>

        <div className="s5-student-toolbar-actions">
          <Button
            variant="secondary"
            size="sm"
            icon={FileSpreadsheet}
            onClick={() => {
              setImportFallbackClassId(activeClasses[0]?.id ?? '');
              setImportModalOpen(true);
            }}
          >
            Impor Excel/CSV
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={Sparkles}
            onClick={() => {
              setAiFallbackClassId(activeClasses[0]?.id ?? '');
              setAiModalOpen(true);
            }}
          >
            AI Smart Impor
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={Camera}
            onClick={() => {
              setPhotoClassId(classFilter);
              setPhotoModalOpen(true);
            }}
          >
            Foto Massal
          </Button>
          <Button size="sm" icon={Plus} onClick={openCreateModal}>
            Tambah Siswa
          </Button>
        </div>
      </div>

      {!neonConfigured && (
        <div className="s5-inline-callout is-warning" role="status" style={{ marginBottom: '12px' }}>
          <AlertTriangle size={16} aria-hidden="true" />
          <span>
            <strong>Koneksi Neon Belum Aktif:</strong> Data induk siswa bersifat khusus cloud Neon
            PostgreSQL (<code>DATABASE_URL</code>). Aktifkan koneksi Neon pada environment server
            untuk menyimpan, mengimpor, dan memotret data siswa secara permanen.
          </span>
        </div>
      )}

      {loadError && (
        <div className="s5-inline-callout is-danger" role="alert" style={{ marginBottom: '12px' }}>
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{loadError}</span>
          <button type="button" className="button button-quiet button-sm" onClick={() => void loadStudents()}>
            <RefreshCw size={13} /> Muat Ulang
          </button>
        </div>
      )}

      {/* Filter & Search Row */}
      <div className="master-unified-controls" role="region" aria-label="Filter dan Pencarian Data Siswa">
        <div className="master-unified-chips" role="group" aria-label="Filter Kelas & Status Siswa">
          <span className="master-filter-label">Kelas:</span>
          <select
            className="s5-compact-select"
            aria-label="Filter siswa berdasarkan kelas"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
          >
            <option value="all">Semua Kelas ({students.length})</option>
            {activeClasses.map((cls) => (
              <option key={cls.id} value={cls.id}>
                Kelas {cls.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            aria-pressed={statusFilter === 'all'}
            className={`master-filter-chip s5-tnum ${statusFilter === 'all' ? 'active' : ''}`}
            onClick={() => setStatusFilter('all')}
          >
            Semua ({students.length})
          </button>
          <button
            type="button"
            aria-pressed={statusFilter === 'active'}
            className={`master-filter-chip s5-tnum ${statusFilter === 'active' ? 'active' : ''}`}
            onClick={() => setStatusFilter(statusFilter === 'active' ? 'all' : 'active')}
          >
            Aktif ({activeCount})
          </button>
          <button
            type="button"
            aria-pressed={statusFilter === 'graduated'}
            className={`master-filter-chip ${statusFilter === 'graduated' ? 'active' : ''}`}
            onClick={() => setStatusFilter(statusFilter === 'graduated' ? 'all' : 'graduated')}
          >
            Lulus
          </button>
          <button
            type="button"
            aria-pressed={statusFilter === 'transferred'}
            className={`master-filter-chip ${statusFilter === 'transferred' ? 'active' : ''}`}
            onClick={() => setStatusFilter(statusFilter === 'transferred' ? 'all' : 'transferred')}
          >
            Mutasi
          </button>
        </div>

        <div className="master-unified-search">
          <ExpandableSearchBar
            value={search}
            onChange={setSearch}
            inputRef={searchInputRef}
            ariaLabel="Cari nama siswa, NISN, NIS, atau wali"
            placeholder="Cari nama siswa / NISN / NIS…"
            enableSlashShortcut
            fullWidthWhenExpanded
          />
        </div>
      </div>

      {/* Bulk Selection Action Bar */}
      {selectedIds.length > 0 && (
        <div className="s5-bulk-action-bar" role="region" aria-label="Aksi massal siswa terpilih">
          <div className="s5-bulk-meta s5-tnum">
            <Check size={14} aria-hidden="true" />
            <span>
              <strong>{selectedIds.length}</strong> siswa terpilih
            </span>
          </div>
          <div className="s5-bulk-buttons">
            {onOpenCardStudio && (
              <Button
                size="sm"
                icon={CreditCard}
                onClick={() => onOpenCardStudio(selectedIds)}
              >
                Cetak Kartu ({selectedIds.length})
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              icon={UserCheck}
              onClick={() => void handleBulkStatusChange('active')}
            >
              Aktifkan
            </Button>
            <Button
              size="sm"
              variant="secondary"
              icon={GraduationCap}
              onClick={() => void handleBulkStatusChange('graduated')}
            >
              Luluskan
            </Button>
            <Button
              size="sm"
              variant="danger"
              icon={Trash2}
              onClick={() => setDeleteConfirmIds(selectedIds)}
            >
              Hapus
            </Button>
            <button
              type="button"
              className="button button-quiet button-sm"
              onClick={() => setSelectedIds([])}
            >
              Batal Pilih
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      {loading ? (
        <div
          className="data-table-wrap"
          role="status"
          aria-live="polite"
          aria-label="Memuat data induk siswa dari Neon PostgreSQL…"
        >
          <table className="data-table s5-student-skeleton-table">
            <thead>
              <tr>
                <th className="s5-checkbox-col" />
                <th scope="col">Siswa</th>
                <th scope="col">NISN / NIS</th>
                <th scope="col">Kelas</th>
                <th scope="col">TTL / Wali</th>
                <th scope="col">Status</th>
                <th scope="col" style={{ textAlign: 'right' }}>
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody>
              {[0, 1, 2, 3, 4].map((idx) => (
                <tr key={idx}>
                  <td className="s5-checkbox-col">
                    <span className="s5-skeleton-block s5-student-skel-check" />
                  </td>
                  <td>
                    <div className="s5-student-cell">
                      <span className="s5-skeleton-block s5-student-skel-avatar" />
                      <div className="s5-student-skel-stack">
                        <span className="s5-skeleton-block s5-student-skel-name" />
                        <span className="s5-skeleton-block s5-student-skel-sub" />
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="s5-skeleton-block s5-student-skel-nisn" />
                  </td>
                  <td>
                    <span className="s5-skeleton-block s5-student-skel-pill" />
                  </td>
                  <td>
                    <span className="s5-skeleton-block s5-student-skel-ttl" />
                  </td>
                  <td>
                    <span className="s5-skeleton-block s5-student-skel-pill" />
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <span className="s5-skeleton-block s5-student-skel-action" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <span className="sr-only">Memuat data induk siswa…</span>
        </div>
      ) : paginatedStudents.length > 0 ? (
        <div className="data-table-wrap" data-lenis-prevent-horizontal="true">
          <table className="data-table">
            <thead>
              <tr>
                <th className="s5-checkbox-col">
                  <label className="s5-checkbox-label" title="Pilih semua di halaman ini">
                    <input
                      type="checkbox"
                      className="s5-checkbox-input"
                      checked={isAllPageSelected}
                      onChange={toggleSelectPage}
                      aria-label="Pilih semua siswa di halaman ini"
                    />
                    <span className={`s5-checkbox-box ${isSomePageSelected ? 'indeterminate' : ''}`}>
                      {isAllPageSelected ? (
                        <Check size={12} strokeWidth={3} />
                      ) : isSomePageSelected ? (
                        <Minus size={12} strokeWidth={3} />
                      ) : null}
                    </span>
                  </label>
                </th>
                <th scope="col">Siswa</th>
                <th scope="col">NISN / NIS</th>
                <th scope="col">Kelas</th>
                <th scope="col">TTL / Wali</th>
                <th scope="col">Status</th>
                <th scope="col" style={{ textAlign: 'right' }}>
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody>
              {paginatedStudents.map((s) => {
                const isSelected = selectedSet.has(s.id);
                const meta = statusMeta(s.status);
                const birthStr = [s.birthPlace, s.birthDate].filter(Boolean).join(', ');
                return (
                  <tr key={s.id} className={isSelected ? 's5-row-selected' : undefined}>
                    <td className="s5-checkbox-col">
                      <label className="s5-checkbox-label" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          className="s5-checkbox-input"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(s.id)}
                          aria-label={`Pilih ${s.fullName}`}
                        />
                        <span className="s5-checkbox-box">
                          {isSelected && <Check size={12} strokeWidth={3} aria-hidden="true" />}
                        </span>
                      </label>
                    </td>
                    <td>
                      <div className="s5-student-cell">
                        {s.photoDataUrl ? (
                          <img
                            src={s.photoDataUrl}
                            alt={`Foto ${s.fullName}`}
                            className="s5-student-avatar-thumb"
                            width={34}
                            height={44}
                          />
                        ) : (
                          <span
                            className={`s5-student-avatar-initials ${
                              s.gender === 'P' ? 'is-female' : 'is-male'
                            }`}
                            aria-hidden="true"
                          >
                            {studentInitials(s.fullName)}
                          </span>
                        )}
                        <div>
                          <strong style={{ display: 'block', color: '#0F2922', fontSize: '13.5px' }}>
                            {s.fullName}
                          </strong>
                          <small style={{ color: '#526861', fontSize: '12px' }}>
                            {s.gender === 'P' ? 'Perempuan' : 'Laki-laki'}
                            {s.photoDataUrl ? ' · Berfoto 3×4' : ' · Avatar Inisial'}
                          </small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="s5-tnum" style={{ fontSize: '12.5px' }}>
                        <strong style={{ display: 'block', color: s.nisn ? '#0F2922' : '#647972', fontWeight: s.nisn ? 600 : 500 }}>
                          {s.nisn || 'Belum diisi'}
                        </strong>
                        {s.nis && <small style={{ color: '#526861' }}>NIS: {s.nis}</small>}
                      </div>
                    </td>
                    <td>
                      <span className="code-pill s5-tnum">{s.className || 'Belum Diatur'}</span>
                    </td>
                    <td>
                      <div style={{ fontSize: '12.5px', color: birthStr ? '#27433A' : '#647972' }}>
                        <span>{birthStr || 'Belum diisi'}</span>
                        {s.guardianName && (
                          <small style={{ display: 'block', color: '#526861' }}>
                            Wali: {s.guardianName}
                          </small>
                        )}
                      </div>
                    </td>
                    <td>
                      <StatusPill status={meta.tone}>{meta.label}</StatusPill>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <TableRowActions
                        ariaLabel={`Opsi ${s.fullName}`}
                        primary={{
                          label: 'Edit',
                          icon: <Edit2 size={13} strokeWidth={1.75} />,
                          iconOnly: true,
                          onClick: () => openEditModal(s),
                          title: 'Edit biodata & foto siswa',
                        }}
                        items={[
                          ...(onOpenCardStudio
                            ? [
                                {
                                  id: 'print-card',
                                  label: 'Cetak Kartu Pelajar',
                                  icon: <CreditCard size={13} />,
                                  onClick: () => onOpenCardStudio([s.id]),
                                },
                              ]
                            : []),
                          {
                            id: 'delete-student',
                            label: 'Hapus dari Neon',
                            icon: <Trash2 size={13} />,
                            tone: 'danger',
                            onClick: () => setDeleteConfirmIds([s.id]),
                          },
                        ]}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="master-empty-state" role="status" aria-live="polite">
          <div className="empty-icon">
            <Users size={24} />
          </div>
          <h3 className="master-empty-title">
            {search || classFilter !== 'all' || statusFilter !== 'all'
              ? 'Tidak Ada Siswa yang Cocok'
              : 'Database Induk Siswa (Neon) Masih Kosong'}
          </h3>
          <p className="master-empty-desc">
            {search || classFilter !== 'all' || statusFilter !== 'all'
              ? 'Ubah kata kunci pencarian atau filter kelas untuk melihat data siswa lainnya.'
              : 'Tambahkan siswa secara satuan, impor langsung dari file Excel/CSV, atau rapikan daftar teks WhatsApp menggunakan AI Smart Impor.'}
          </p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
            {search || classFilter !== 'all' || statusFilter !== 'all' ? (
              <Button
                variant="secondary"
                icon={RotateCcw}
                onClick={() => {
                  setSearch('');
                  setClassFilter('all');
                  setStatusFilter('all');
                }}
              >
                Reset Filter
              </Button>
            ) : (
              <>
                <Button
                  variant="secondary"
                  icon={FileSpreadsheet}
                  onClick={() => setImportModalOpen(true)}
                >
                  Impor Excel / CSV
                </Button>
                <Button
                  variant="secondary"
                  icon={Sparkles}
                  onClick={() => setAiModalOpen(true)}
                >
                  AI Smart Impor
                </Button>
                <Button icon={Plus} onClick={openCreateModal}>
                  Tambah Siswa Pertama
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      {filteredStudents.length > 0 && (
        <UnifiedPagination
          totalItems={filteredStudents.length}
          page={page}
          pageSize={pageSize}
          pageSizeOptions={[10, 20, 50]}
          allowShowAll
          itemLabel="siswa"
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      )}

      {/* Modal 1: Add / Edit Single Student */}
      {formOpen && (
        <Modal
          title={formState.id ? 'Edit Biodata Siswa' : 'Tambah Siswa Baru (Neon)'}
          subtitle="Tersimpan eksklusif di database Neon PostgreSQL"
          icon={GraduationCap}
          onClose={() => setFormOpen(false)}
        >
          <form onSubmit={handleSaveStudent} className="s5-student-modal-body">
            <div className="s5-student-photo-edit-row">
              <div className="s5-student-photo-preview-box">
                {formState.photoDataUrl ? (
                  <img src={formState.photoDataUrl} alt="Preview foto siswa" width={60} height={78} />
                ) : (
                  <span>{studentInitials(formState.fullName || 'Siswa')}</span>
                )}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <strong style={{ fontSize: '13px' }}>Pas Foto Siswa (Rasio 3×4)</strong>
                <small style={{ color: '#526861', fontSize: '12px' }}>
                  Otomatis dikompres ke ukuran ideal cetak kartu. Jika kosong, kartu memakai avatar inisial.
                </small>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <label className="button button-secondary button-sm s5-file-trigger-label">
                    <ImagePlus size={13} aria-hidden="true" />
                    <span>Pilih Foto</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="s5-sr-only"
                      aria-label="Pilih berkas pas foto siswa 3 kali 4"
                      onChange={handleSinglePhotoPick}
                    />
                  </label>
                  {formState.photoDataUrl && (
                    <button
                      type="button"
                      className="button button-quiet button-sm"
                      onClick={() => setFormState((prev) => ({ ...prev, photoDataUrl: '' }))}
                    >
                      <X size={13} aria-hidden="true" /> Hapus Foto
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="s5-student-form-grid">
              <label className="field">
                <span>
                  Nama Lengkap Siswa <span aria-hidden="true">*</span>
                </span>
                <input
                  type="text"
                  required
                  aria-required="true"
                  value={formState.fullName}
                  onChange={(e) => setFormState((p) => ({ ...p, fullName: e.target.value }))}
                  placeholder="Contoh: Ahmad Fauzan Al-Ghazali"
                />
              </label>

              <label className="field">
                <span>Kelas / Rombel</span>
                <select
                  value={formState.classId}
                  onChange={(e) => setFormState((p) => ({ ...p, classId: e.target.value }))}
                >
                  <option value="">-- Pilih Kelas --</option>
                  {activeClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      Kelas {c.name} (Tingkat {c.level})
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>NISN</span>
                <input
                  type="text"
                  value={formState.nisn}
                  onChange={(e) => setFormState((p) => ({ ...p, nisn: e.target.value }))}
                  placeholder="0123456789"
                />
              </label>

              <label className="field">
                <span>NIS Lokal Madrasah</span>
                <input
                  type="text"
                  value={formState.nis}
                  onChange={(e) => setFormState((p) => ({ ...p, nis: e.target.value }))}
                  placeholder="2026001"
                />
              </label>

              <label className="field">
                <span>Jenis Kelamin</span>
                <select
                  value={formState.gender}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, gender: e.target.value === 'P' ? 'P' : 'L' }))
                  }
                >
                  <option value="L">Laki-laki (L)</option>
                  <option value="P">Perempuan (P)</option>
                </select>
              </label>

              <label className="field">
                <span>Status Kesiswaan</span>
                <select
                  value={formState.status}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, status: e.target.value as StudentStatus }))
                  }
                >
                  <option value="active">Aktif</option>
                  <option value="graduated">Lulus</option>
                  <option value="transferred">Mutasi / Pindah</option>
                </select>
              </label>

              <label className="field">
                <span>Tempat Lahir</span>
                <input
                  type="text"
                  value={formState.birthPlace}
                  onChange={(e) => setFormState((p) => ({ ...p, birthPlace: e.target.value }))}
                  placeholder="Contoh: Bogor"
                />
              </label>

              <label className="field">
                <span>Tanggal Lahir</span>
                <input
                  type="text"
                  value={formState.birthDate}
                  onChange={(e) => setFormState((p) => ({ ...p, birthDate: e.target.value }))}
                  placeholder="Contoh: 14 Mei 2012"
                />
              </label>

              <label className="field">
                <span>Nama Orang Tua / Wali</span>
                <input
                  type="text"
                  value={formState.guardianName}
                  onChange={(e) => setFormState((p) => ({ ...p, guardianName: e.target.value }))}
                  placeholder="Contoh: Bpk. Sulaiman"
                />
              </label>

              <label className="field">
                <span>Alamat Ringkas</span>
                <input
                  type="text"
                  value={formState.addressShort}
                  onChange={(e) => setFormState((p) => ({ ...p, addressShort: e.target.value }))}
                  placeholder="Desa / Kecamatan"
                />
              </label>
            </div>

            <div className="modal-actions" style={{ justifyContent: 'flex-end', gap: '8px' }}>
              <Button variant="quiet" onClick={() => setFormOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={savingForm}>
                {savingForm ? 'Menyimpan ke Neon…' : 'Simpan ke Neon'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal 2: Excel / CSV Import */}
      {importModalOpen && (
        <Modal
          title="Impor Data Siswa dari Excel / CSV"
          subtitle="Mendukung berkas .xlsx, .csv, atau salin-tempel langsung dari Excel/Google Sheets"
          icon={FileSpreadsheet}
          onClose={() => setImportModalOpen(false)}
        >
          <div className="s5-student-modal-body">
            <div className="s5-student-form-grid">
              <label className="field">
                <span>Kelas Bawaan (jika kolom Kelas kosong)</span>
                <select
                  value={importFallbackClassId}
                  onChange={(e) => setImportFallbackClassId(e.target.value)}
                >
                  <option value="">-- Sesuai Kolom File --</option>
                  {activeClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      Kelas {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="field">
                <span>Unggah File Excel / CSV</span>
                <label className="button button-secondary s5-file-trigger-label" style={{ justifyContent: 'center' }}>
                  <Upload size={14} aria-hidden="true" />
                  <span>Pilih Berkas (.xlsx / .csv)</span>
                  <input
                    type="file"
                    accept=".xlsx,.csv,.tsv,.txt"
                    className="s5-sr-only"
                    aria-label="Pilih berkas Excel atau CSV data siswa"
                    onChange={handleTabularFileUpload}
                  />
                </label>
              </div>
            </div>

            <label className="field">
              <span>Atau Tempel Data Tabel (Header: Nama, NISN, NIS, Kelas, JK, TTL, Wali)</span>
              <textarea
                rows={4}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder={'Nama,NISN,NIS,Kelas,JK\nAhmad Fauzan,0123456781,2026001,7A,L\nSiti Aisyah,0123456782,2026002,7A,P'}
              />
            </label>

            <div style={{ display: 'flex', gap: '8px', justifyContent: 'space-between', flexWrap: 'wrap', alignItems: 'center' }}>
              <Button variant="secondary" size="sm" onClick={handleParsePastedImport}>
                Pratinjau Teks Tempel
              </Button>
              <span
                role="status"
                aria-live="polite"
                className="s5-tnum"
                style={{ fontSize: '12.5px', color: 'var(--s5-ink-tertiary, #526861)' }}
              >
                {importPreview.length} baris siap disimpan
              </span>
            </div>

            {importPreview.length > 0 && (
              <div className="s5-preview-mini-table">
                <table>
                  <thead>
                    <tr>
                      <th>Nama</th>
                      <th>NISN</th>
                      <th>Kelas</th>
                      <th>JK</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importPreview.slice(0, 8).map((row, idx) => (
                      <tr key={idx}>
                        <td>{row.fullName}</td>
                        <td className="s5-tnum">{row.nisn || row.nis || '—'}</td>
                        <td>{row.className || '—'}</td>
                        <td>{row.gender}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {importPreview.length > 8 && (
                  <div className="s5-preview-more s5-tnum">
                    + {importPreview.length - 8} siswa lainnya akan ikut diimpor
                  </div>
                )}
              </div>
            )}

            <div className="modal-actions" style={{ justifyContent: 'flex-end', gap: '8px' }}>
              <Button variant="quiet" onClick={() => setImportModalOpen(false)}>
                Batal
              </Button>
              <Button
                disabled={importPreview.length === 0 || importingBusy}
                onClick={() => void handleCommitTabularImport()}
              >
                {importingBusy
                  ? 'Mengimpor ke Neon…'
                  : `Simpan ${importPreview.length} Siswa ke Neon`}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal 3: AI Smart Impor */}
      {aiModalOpen && (
        <Modal
          title="AI Smart Impor Daftar Siswa"
          subtitle="Tempel daftar nama mentah dari WhatsApp atau PDF agar dirapikan otomatis menjadi tabel terstruktur"
          icon={Sparkles}
          onClose={() => setAiModalOpen(false)}
        >
          <div className="s5-student-modal-body">
            <label className="field">
              <span>Kelas Default (jika tidak tertulis di teks)</span>
              <select
                value={aiFallbackClassId}
                onChange={(e) => setAiFallbackClassId(e.target.value)}
              >
                <option value="">-- Deteksi dari Teks --</option>
                {activeClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    Kelas {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Teks Mentah / Daftar WhatsApp</span>
              <textarea
                rows={5}
                value={aiRawText}
                onChange={(e) => setAiRawText(e.target.value)}
                placeholder={'1. Ahmad Fauzan (L) - 0123456789 - 7A\n2. Siti Aisyah - P - 0123456790 - Wali: Ibu Aminah\n3. Muhammad Iqbal 7B'}
              />
            </label>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Button
                variant="secondary"
                icon={Sparkles}
                disabled={aiParsing}
                onClick={() => void handleRunAiSmartParse()}
              >
                {aiParsing ? 'Merapikan Teks…' : 'Rapikan dengan AI'}
              </Button>
              <span
                role="status"
                aria-live="polite"
                className="s5-tnum"
                style={{ fontSize: '12.5px', color: 'var(--s5-ink-tertiary, #526861)' }}
              >
                {aiPreview.length} siswa terdeteksi
              </span>
            </div>

            {aiPreview.length > 0 && (
              <div className="s5-preview-mini-table">
                <table>
                  <thead>
                    <tr>
                      <th>Nama</th>
                      <th>NISN/NIS</th>
                      <th>Kelas</th>
                      <th>JK</th>
                    </tr>
                  </thead>
                  <tbody>
                    {aiPreview.slice(0, 8).map((row, idx) => (
                      <tr key={idx}>
                        <td>{row.fullName}</td>
                        <td className="s5-tnum">{row.nisn || row.nis || '—'}</td>
                        <td>{row.className || '—'}</td>
                        <td>{row.gender}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="modal-actions" style={{ justifyContent: 'flex-end', gap: '8px' }}>
              <Button variant="quiet" onClick={() => setAiModalOpen(false)}>
                Batal
              </Button>
              <Button
                disabled={aiPreview.length === 0 || aiSaving}
                onClick={() => void handleCommitAiImport()}
              >
                {aiSaving ? 'Menyimpan ke Neon…' : `Simpan ${aiPreview.length} Siswa`}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal 4: Bulk Photo Upload per Class */}
      {photoModalOpen && (
        <Modal
          title="Upload Foto Siswa Massal per Kelas"
          subtitle="Beri nama file foto sesuai NISN, NIS, atau Nama Siswa untuk pencocokan otomatis"
          icon={Camera}
          onClose={() => setPhotoModalOpen(false)}
        >
          <div className="s5-student-modal-body">
            <div className="s5-student-form-grid">
              <label className="field">
                <span>Filter Kelas Target</span>
                <select
                  value={photoClassId}
                  onChange={(e) => setPhotoClassId(e.target.value)}
                >
                  <option value="all">Semua Kelas ({students.length} siswa)</option>
                  {activeClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      Kelas {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="field">
                <span>Pilih Banyak Foto (.jpg / .png / .webp)</span>
                <label className="button button-secondary s5-file-trigger-label" style={{ justifyContent: 'center' }}>
                  <ImagePlus size={14} aria-hidden="true" />
                  <span>Pilih Berkas Foto…</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="s5-sr-only"
                    aria-label="Pilih banyak berkas pas foto siswa"
                    onChange={handleBulkPhotoPick}
                  />
                </label>
              </div>
            </div>

            {photoMatches.length > 0 && (
              <div className="s5-preview-mini-table">
                <table>
                  <thead>
                    <tr>
                      <th>Berkas Foto</th>
                      <th>Pencocokan</th>
                      <th>Hubungkan ke Siswa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {photoMatches.map((m, idx) => (
                      <tr key={idx}>
                        <td>{m.fileName}</td>
                        <td>
                          <span className="code-pill">{m.matchReason.toUpperCase()}</span>
                        </td>
                        <td>
                          <select
                            className="s5-compact-select"
                            aria-label={`Hubungkan foto ${m.fileName} ke siswa`}
                            value={m.matchedStudentId ?? ''}
                            onChange={(e) => {
                              const nextId = e.target.value || null;
                              const nextStudent = photoCandidates.find((s) => s.id === nextId);
                              setPhotoMatches((prev) =>
                                prev.map((row, rIdx) =>
                                  rIdx === idx
                                    ? {
                                        ...row,
                                        matchedStudentId: nextId,
                                        matchedStudentName: nextStudent?.fullName ?? null,
                                      }
                                    : row
                                )
                              );
                            }}
                          >
                            <option value="">-- Lewati --</option>
                            {photoCandidates.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.fullName} ({s.nisn || s.className || 'Tanpa NISN'})
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="modal-actions" style={{ justifyContent: 'flex-end', gap: '8px' }}>
              <Button variant="quiet" onClick={() => setPhotoModalOpen(false)}>
                Batal
              </Button>
              <Button
                disabled={
                  uploadingPhotos || photoMatches.filter((m) => m.matchedStudentId).length === 0
                }
                onClick={() => void handleCommitBulkPhotos()}
              >
                {uploadingPhotos
                  ? 'Mengunggah…'
                  : `Unggah ${photoMatches.filter((m) => m.matchedStudentId).length} Foto ke Neon`}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmIds && (
        <Modal
          title="Hapus Data Siswa dari Neon"
          subtitle={`${deleteConfirmIds.length} data siswa akan dihapus permanen`}
          icon={AlertTriangle}
          onClose={() => setDeleteConfirmIds(null)}
        >
          <div style={{ padding: '18px 22px 22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.55, color: 'var(--s5-ink-secondary)' }}>
              Yakin menghapus {deleteConfirmIds.length} data siswa dari database Neon PostgreSQL?
              Tindakan ini tidak dapat dibatalkan.
            </p>
            <div className="modal-actions" style={{ justifyContent: 'flex-end', gap: '8px' }}>
              <Button variant="quiet" onClick={() => setDeleteConfirmIds(null)}>
                Batal
              </Button>
              <Button variant="danger" onClick={() => void handleConfirmDelete()}>
                Hapus Permanen
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </Card>
  );
}
