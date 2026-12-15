import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import {
  AlertTriangle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bold,
  BookmarkPlus,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Database,
  Download,
  Eye,
  EyeOff,
  FileDown,
  FlipHorizontal2,
  IdCard,
  ImagePlus,
  Italic,
  Layers,
  Lock,
  Minus,
  Plus,
  Printer,
  QrCode,
  Redo2,
  RefreshCw,
  RotateCcw,
  Save,
  Shapes,
  Sliders,
  Sparkles,
  Strikethrough,
  Trash2,
  Type,
  Underline,
  Undo2,
  Unlock,
  Upload,
  UserPen,
  Users,
  WrapText,
} from 'lucide-react';
import { toast } from 'sonner';
import type { AppState } from '../../domain/types';
import {
  CARD_COLOR_PALETTES,
  CARD_DIMENSIONS_MM,
  CARD_KIND_META,
  CARD_TEMPLATES,
  UPLOADED_MADRASAH_TEMPLATES,
  cloneElements,
  getCanvasDimensionsPx,
  getPresetElementsForTemplate,
  getTemplateById,
} from '../../domain/cards/templates';
import {
  CARD_FONT_OPTIONS,
  DEFAULT_PHOTO_CROP,
  type CardBindingKey,
  type CardCustomization,
  type CardElementSchema,
  type CardElementStyle,
  type CardKind,
  type CardOrientation,
  type CardRecipient,
  type CardSizePreset,
  type CardTemplateRecord,
  type GlobalCardIdentity,
  type InstitutionProfile,
  type PhotoCrop,
  type StudentRecord,
} from '../../domain/cards/types';
import {
  mapAiRosterToCustomMembers,
  matchPhotoFilesToStudents,
  type BulkPhotoMatchPreview,
} from '../../domain/cards/rosterParser';
import {
  aiGenerateCardRules,
  aiParseRosterText,
  bulkUploadStudentPhotosToNeon,
  deleteCardTemplateFromNeon,
  fetchCardTemplatesFromNeon,
  fetchInstitutionProfileFromNeon,
  fetchStudentsFromNeon,
  saveCardTemplateToNeon,
  saveInstitutionProfileToNeon,
  saveStudentToNeon,
  updateStudentPhotoCropInNeon,
} from '../../storage/studentsApi';
import { useCardStudioHistory } from '../../hooks/useCardStudioHistory';
import { inspectImageDimensions, optimizeImageToWebp } from '../../utils/webpOptimizer';
import {
  downloadSingleCardPng,
  exportCardsA4MultiUpPDF,
  exportCardsSinglePagePDF,
  recipientFromGlobalIdentity,
  recipientFromStudent,
  recipientFromTeacher,
  resolveInstitutionProfileFromSettings,
  runPreflightChecks,
} from '../../utils/cardPdfExport';
import { EditorialPageHeader } from '../EditorialPageHeader';
import { Button, Card, Modal } from '../ScreenPrimitives';
import { JewelSegmentedControl } from '../ui/JewelSegmentedControl';
import { CardStudioCanvas } from './CardStudioCanvas';
import { CardVisualRenderer } from './CardVisualRenderer';
import { GlobalIdentityModal } from './GlobalIdentityModal';

export interface SchoolCardsScreenProps {
  state: AppState;
  preselectedStudentIds?: string[];
  onClearPreselectedStudents?: () => void;
  onOpenStudentDatabase?: () => void;
}

type StudioTabId = 'template' | 'recipients' | 'inspector' | 'institution' | 'export';
type IdentityFilter = 'all' | 'student' | 'participant' | 'committee' | 'teacher' | 'other';
type StageZoomOption = 'fit' | 0.75 | 1 | 1.25;

const DEFAULT_SAMPLE_STUDENT: StudentRecord = {
  id: 'sample-student-1',
  nis: '2026001',
  nisn: '0123456789',
  fullName: 'Sakala Aysar Sakhi Al-Mumtaz',
  classId: 'sample-class',
  className: '7A',
  gender: 'L',
  birthPlace: 'Depok',
  birthDate: '12 Agustus 2013',
  guardianName: 'H. Sulaiman',
  guardianPhone: '08123456789',
  addressShort: 'Jl. Melati No. 25, Depok, Jawa Barat',
  photoDataUrl: '',
  photoCrop: { ...DEFAULT_PHOTO_CROP },
  status: 'active',
  academicYear: '2026/2027',
};

const DEFAULT_GLOBAL_IDENTITIES: GlobalCardIdentity[] = [
  {
    id: 'gid-peserta-1',
    cardKind: 'participant',
    fullName: 'Siti Aisyah Zahra',
    gender: 'P',
    primaryIdLabel: 'No. Peserta',
    primaryIdValue: 'UJ-2026-042',
    secondaryIdLabel: 'NISN',
    secondaryIdValue: '0139841122',
    unitOrClass: 'Kelas 8B · Olimpiade IPA',
    roleOrPosition: 'Peserta Ujian / OSN',
    birthPlace: 'Depok',
    birthDate: '04 Maret 2012',
    addressShort: 'Jl. Kamboja No. 12, Depok',
    guardianName: 'Hj. Rahmawati',
    guardianPhone: '081345678901',
    bloodType: 'O',
    examRoomOrPost: 'Ruang 04 · Lab IPA',
    sessionOrShift: 'Sesi 1 · 07.30 WIB',
    validUntilOverride: 'Selama Masa Ujian',
    photoDataUrl: '',
    photoCrop: { ...DEFAULT_PHOTO_CROP },
  },
  {
    id: 'gid-panitia-1',
    cardKind: 'committee',
    fullName: 'Ust. Muhammad Farhan, S.Pd.I',
    gender: 'L',
    primaryIdLabel: 'ID Panitia',
    primaryIdValue: 'PAN-001',
    secondaryIdLabel: 'NPK',
    secondaryIdValue: '19910412008',
    unitOrClass: 'Panitia PPDB & MPLS 2026',
    roleOrPosition: 'Ketua Panitia',
    birthPlace: 'Bogor',
    birthDate: '12 April 1991',
    addressShort: 'Depok, Jawa Barat',
    guardianName: '',
    guardianPhone: '081290001122',
    bloodType: 'A',
    examRoomOrPost: 'Sekretariat Utama',
    sessionOrShift: 'Penuh Waktu',
    validUntilOverride: 'Juni 2027',
    photoDataUrl: '',
    photoCrop: { ...DEFAULT_PHOTO_CROP },
  },
];

const BIODATA_VARIANT_OPTIONS: Array<{
  value: NonNullable<CardElementStyle['biodataVariant']>;
  label: string;
}> = [
  { value: 'auto', label: 'Otomatis Sesuai Jenis Kartu' },
  { value: 'full6', label: 'Pelajar Lengkap (6 Baris)' },
  { value: 'full7', label: 'Pelajar + Gol. Darah & Wali (7 Baris)' },
  { value: 'exam5', label: 'Peserta Ujian (No, Ruang & Sesi)' },
  { value: 'committee4', label: 'Panitia Acara (ID, Jabatan & Pos)' },
  { value: 'teacher5', label: 'Guru & Tendik (NIP, Mapel & Kontak)' },
  { value: 'combined5', label: 'Pelajar Ringkas 5 Baris' },
  { value: 'compact4', label: 'Kompak 4 Baris' },
  { value: 'compact3', label: 'Super Ringkas 3 Baris' },
];

function studentToGlobalIdentity(student: StudentRecord): GlobalCardIdentity {
  return {
    id: student.id,
    cardKind: 'student',
    fullName: student.fullName,
    gender: student.gender,
    primaryIdLabel: student.nisn ? 'NISN' : 'NIS',
    primaryIdValue: student.nisn || student.nis || 'Belum diisi',
    secondaryIdLabel: 'NIS',
    secondaryIdValue: student.nis || '',
    unitOrClass: student.className || 'VII-A',
    roleOrPosition: 'Siswa Aktif',
    birthPlace: student.birthPlace || '',
    birthDate: student.birthDate || '',
    addressShort: student.addressShort || '',
    guardianName: student.guardianName || '',
    guardianPhone: student.guardianPhone || '',
    bloodType: '',
    examRoomOrPost: '',
    sessionOrShift: student.academicYear || '2026/2027',
    validUntilOverride: '',
    photoDataUrl: student.photoDataUrl || '',
    photoCrop: student.photoCrop ?? { ...DEFAULT_PHOTO_CROP },
  };
}

function recipientToGlobalIdentity(rec: CardRecipient): GlobalCardIdentity {
  return {
    id: rec.id,
    cardKind: rec.cardKind ?? 'custom',
    fullName: rec.fullName,
    gender: rec.gender ?? 'L',
    primaryIdLabel: rec.primaryIdLabel || 'ID',
    primaryIdValue: rec.primaryIdValue || '',
    secondaryIdLabel: rec.secondaryLabel || 'Unit',
    secondaryIdValue: rec.secondaryValue || '',
    unitOrClass: rec.className || rec.secondaryValue || rec.badgeText || '',
    roleOrPosition: rec.roleOrPosition || rec.badgeText || '',
    birthPlace: rec.birthPlace || '',
    birthDate: rec.birthDate || '',
    addressShort: rec.addressShort || rec.metaLine || '',
    guardianName: rec.guardianLine || '',
    guardianPhone: rec.guardianPhone || '',
    bloodType: rec.bloodType || '',
    examRoomOrPost: rec.examRoomOrPost || '',
    sessionOrShift: rec.sessionOrShift || '',
    validUntilOverride: rec.validUntilOverride || '',
    photoDataUrl: rec.photoDataUrl || '',
    photoCrop: rec.photoCrop ?? { ...DEFAULT_PHOTO_CROP },
  };
}

export function SchoolCardsScreen({
  state,
  preselectedStudentIds,
  onClearPreselectedStudents,
  onOpenStudentDatabase,
}: SchoolCardsScreenProps) {
  const defaultTemplate = getTemplateById('guilloche-security');
  const initialPreset = getPresetElementsForTemplate(
    defaultTemplate.id,
    defaultTemplate.defaultOrientation
  );

  const [activeTab, setActiveTab] = useState<StudioTabId>('template');
  const [identityFilter, setIdentityFilter] = useState<IdentityFilter>('all');

  // Neon data + Global Identities
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [neonConfigured, setNeonConfigured] = useState(true);
  const [globalIdentities, setGlobalIdentities] = useState<GlobalCardIdentity[]>(
    DEFAULT_GLOBAL_IDENTITIES
  );
  const [teacherIdentityOverrides, setTeacherIdentityOverrides] = useState<
    Record<string, GlobalCardIdentity>
  >({});
  const [savedTemplates, setSavedTemplates] = useState<CardTemplateRecord[]>([]);

  // Institution profile (Neon `institution_profiles` seeded from SAKALA settings)
  const [institutionProfile, setInstitutionProfile] = useState<InstitutionProfile>(() =>
    resolveInstitutionProfileFromSettings(state.settings, null, defaultTemplate.defaultSubtitle)
  );
  const [savingInstitution, setSavingInstitution] = useState(false);

  // Studio Customization
  const [customization, setCustomization] = useState<CardCustomization>(() => ({
    cardKind: 'student',
    roleCategory: 'pelajar',
    templateId: defaultTemplate.id,
    orientation: defaultTemplate.defaultOrientation,
    sizePreset: defaultTemplate.defaultSize,
    paletteId: defaultTemplate.defaultPaletteId,
    customPrimaryHex: undefined,
    cardTitle: CARD_KIND_META.student.defaultTitle,
    eventSubtitle:
      [state.settings.address, state.settings.city].filter(Boolean).join(', ') ||
      defaultTemplate.defaultSubtitle,
    validUntil: 'Juni 2027',
    issuePlaceDate: `${state.settings.city || 'Bogor'}, ${state.settings.academicYear || '2026/2027'}`,
    showSignature: true,
    showQrCode: true,
    showBackSide: true,
    backHeading: CARD_KIND_META.student.backHeading,
    backRules: [...defaultTemplate.defaultBackRules],
    returnNote: `Jika menemukan kartu ini harap kembalikan ke TU ${
      state.settings.schoolName || 'Madrasah'
    }.`,
    mottoText: 'Berilmu\nBerakhlak\nBerprestasi',
    secondaryMotto: 'Menuntut Ilmu\nMeraih Masa Depan',
    websiteUrl: (state.settings.website ?? '').trim(),
    showLanyardSlot: true,
    frontBackgroundUrl: '',
    backBackgroundUrl: '',
  }));

  // 30-step Undo/Redo Element Layout History
  const {
    state: historyState,
    dispatch: dispatchHistory,
    canUndo,
    canRedo,
  } = useCardStudioHistory({
    frontElements: initialPreset.frontElements,
    backElements: initialPreset.backElements,
  });

  const activeElements =
    historyState.activeSide === 'back'
      ? historyState.present.backElements
      : historyState.present.frontElements;
  const selectedElement = useMemo(
    () => activeElements.find((el) => el.id === historyState.selectedElementId) ?? null,
    [activeElements, historyState.selectedElementId]
  );

  // Mobile sticky viewport check, Nudge D-Pad step, Canva zoom & popovers
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [mobileStagePinned, setMobileStagePinned] = useState(false);
  const [nudgeStep, setNudgeStep] = useState<1 | 5>(1);
  const [stageZoom, setStageZoom] = useState<StageZoomOption>('fit');
  const [alignPopoverOpen, setAlignPopoverOpen] = useState(false);
  const [showExtraPresets, setShowExtraPresets] = useState(false);
  const [newWordText, setNewWordText] = useState('');
  const alignPopoverAnchorRef = useRef<HTMLDivElement | null>(null);
  const alignPopoverTriggerRef = useRef<HTMLButtonElement | null>(null);
  const studioTabRefs = useRef<Partial<Record<StudioTabId, HTMLButtonElement | null>>>({});

  useEffect(() => {
    if (!selectedElement) setAlignPopoverOpen(false);
  }, [selectedElement]);

  useEffect(() => {
    if (!alignPopoverOpen || typeof document === 'undefined') return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        alignPopoverAnchorRef.current &&
        !alignPopoverAnchorRef.current.contains(e.target as Node)
      ) {
        setAlignPopoverOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setAlignPopoverOpen(false);
        alignPopoverTriggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [alignPopoverOpen]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobileViewport(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Global Identity Modal state
  const [globalModalState, setGlobalModalState] = useState<{
    mode: 'create' | 'edit';
    initial: GlobalCardIdentity | null;
    neonStudent?: StudentRecord;
    teacherId?: string;
  } | null>(null);

  // Recipients & Unified Dropdown Switcher
  const [classFilter, setClassFilter] = useState('all');
  const [recipientSearch, setRecipientSearch] = useState('');
  const [selectedRecipientIds, setSelectedRecipientIds] = useState<string[]>([]);
  const [activeIdentityId, setActiveIdentityId] = useState<string>('');

  // Bulk Photo Upload inside Studio
  const [photoMatches, setPhotoMatches] = useState<BulkPhotoMatchPreview[]>([]);
  const [uploadingBulkPhotos, setUploadingBulkPhotos] = useState(false);

  // AI Smart Impor
  const [aiRosterModalOpen, setAiRosterModalOpen] = useState(false);
  const [aiRosterText, setAiRosterText] = useState('');
  const [aiRosterBusy, setAiRosterBusy] = useState(false);
  const [aiRulesBusy, setAiRulesBusy] = useState(false);

  // Image Dimensions Cache for Pre-Flight Check
  const [imageDimsMap, setImageDimsMap] = useState<
    Record<string, { width: number; height: number }>
  >({});

  // Export & Save Template States
  const [duplexOffsetX, setDuplexOffsetX] = useState<number>(0);
  const [duplexOffsetY, setDuplexOffsetY] = useState<number>(0);
  const [exportingState, setExportingState] = useState<
    null | 'png' | 'single-pdf' | 'a4-sample' | 'a4-all'
  >(null);
  const [exportProgress, setExportProgress] = useState<{
    done: number;
    total: number;
    label: string;
  } | null>(null);
  const [customTemplateName, setCustomTemplateName] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [showPreflightDetails, setShowPreflightDetails] = useState(true);

  const cropDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (cropDebounceRef.current) clearTimeout(cropDebounceRef.current);
    };
  }, []);

  // Load Neon Data on Mount
  const loadNeonStudioData = useCallback(async () => {
    setLoadingStudents(true);
    try {
      const [stuRes, profRes, tplRes] = await Promise.all([
        fetchStudentsFromNeon(),
        fetchInstitutionProfileFromNeon().catch(() => ({ configured: true, profile: null })),
        fetchCardTemplatesFromNeon().catch(() => ({ configured: true, templates: [] })),
      ]);

      setNeonConfigured(stuRes.configured);
      setStudents(stuRes.students);
      if (profRes.profile) {
        setInstitutionProfile((prev) => ({
          ...prev,
          ...profRes.profile!,
          logoUrl: profRes.profile!.logoUrl || prev.logoUrl,
        }));
      }
      setSavedTemplates(tplRes.templates);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memuat Studio Kartu dari Neon.');
    } finally {
      setLoadingStudents(false);
    }
  }, []);

  useEffect(() => {
    void loadNeonStudioData();
  }, [loadNeonStudioData]);

  // Apply preselected students when arriving from Student Master
  useEffect(() => {
    if (preselectedStudentIds && preselectedStudentIds.length > 0) {
      setIdentityFilter('student');
      setSelectedRecipientIds(preselectedStudentIds);
      setActiveIdentityId(preselectedStudentIds[0]!);
      onClearPreselectedStudents?.();
    }
  }, [preselectedStudentIds, onClearPreselectedStudents]);

  // Unified Global Identity Pool (Students + Participants + Committee + Teachers + Library/Custom)
  const unifiedEntries = useMemo(() => {
    const schoolName = institutionProfile.institutionName;
    const activeStudents =
      students.length > 0
        ? students.filter((s) => s.status === 'active')
        : [DEFAULT_SAMPLE_STUDENT];

    const studentEntries = activeStudents.map((s) => ({
      id: s.id,
      kind: 'student' as CardKind,
      source: 'student' as const,
      groupLabel: 'Kartu Pelajar (Neon)',
      studentRecord: s,
      recipient: recipientFromStudent(s),
    }));

    const teacherEntries = state.teachers
      .filter((t) => t.isActive)
      .map((t) => {
        const override = teacherIdentityOverrides[t.id];
        return {
          id: t.id,
          kind: 'teacher' as CardKind,
          source: 'teacher' as const,
          groupLabel: 'Guru & Tendik',
          teacherRecord: t,
          recipient: override
            ? recipientFromGlobalIdentity(override, schoolName)
            : recipientFromTeacher(t),
        };
      });

    const customGlobalEntries = globalIdentities.map((g) => ({
      id: g.id,
      kind: g.cardKind,
      source: 'global' as const,
      groupLabel:
        g.cardKind === 'participant'
          ? 'Peserta Ujian & Lomba'
          : g.cardKind === 'committee'
          ? 'Panitia / Acara'
          : g.cardKind === 'teacher'
          ? 'Guru & Tendik'
          : g.cardKind === 'student'
          ? 'Kartu Pelajar (Manual)'
          : g.cardKind === 'library'
          ? 'Perpustakaan'
          : 'Identitas Lainnya',
      globalRecord: g,
      recipient: recipientFromGlobalIdentity(g, schoolName),
    }));

    return [...studentEntries, ...customGlobalEntries, ...teacherEntries];
  }, [
    students,
    state.teachers,
    teacherIdentityOverrides,
    globalIdentities,
    institutionProfile.institutionName,
  ]);

  // Grouped entries for the 1-click Dropdown directly above canvas
  const groupedDropdownEntries = useMemo(() => {
    const groups = new Map<string, typeof unifiedEntries>();
    for (const entry of unifiedEntries) {
      const list = groups.get(entry.groupLabel) ?? [];
      list.push(entry);
      groups.set(entry.groupLabel, list);
    }
    return Array.from(groups.entries());
  }, [unifiedEntries]);

  // Filtered entries for Tab Identitas Global & Batch Export
  const filteredIdentityEntries = useMemo(() => {
    return unifiedEntries.filter((entry) => {
      if (identityFilter !== 'all') {
        if (identityFilter === 'other') {
          if (entry.kind !== 'library' && entry.kind !== 'custom') return false;
        } else if (entry.kind !== identityFilter) {
          return false;
        }
      }
      if (
        classFilter !== 'all' &&
        entry.source === 'student' &&
        entry.studentRecord.classId !== classFilter &&
        entry.studentRecord.className !== classFilter
      ) {
        return false;
      }
      if (recipientSearch.trim()) {
        const q = recipientSearch.trim().toLowerCase();
        const r = entry.recipient;
        return `${r.fullName} ${r.primaryIdValue} ${r.badgeText} ${r.examRoomOrPost ?? ''}`
          .toLowerCase()
          .includes(q);
      }
      return true;
    });
  }, [unifiedEntries, identityFilter, classFilter, recipientSearch]);

  const availableRecipients: CardRecipient[] = useMemo(
    () => filteredIdentityEntries.map((e) => e.recipient),
    [filteredIdentityEntries]
  );

  // Keep selectedRecipientIds valid
  useEffect(() => {
    if (availableRecipients.length === 0) return;
    setSelectedRecipientIds((prev) => {
      const validSet = new Set(unifiedEntries.map((r) => r.id));
      const kept = prev.filter((id) => validSet.has(id));
      if (kept.length > 0) return kept;
      return availableRecipients.slice(0, 8).map((r) => r.id);
    });
  }, [availableRecipients, unifiedEntries]);

  const exportRecipients: CardRecipient[] = useMemo(() => {
    const idSet = new Set(selectedRecipientIds);
    const chosen = availableRecipients.filter((r) => idSet.has(r.id));
    return chosen.length > 0 ? chosen : availableRecipients.slice(0, 1);
  }, [availableRecipients, selectedRecipientIds]);

  const activeEntry = useMemo(
    () =>
      unifiedEntries.find((e) => e.id === activeIdentityId) ??
      filteredIdentityEntries[0] ??
      unifiedEntries[0],
    [unifiedEntries, activeIdentityId, filteredIdentityEntries]
  );

  const activeRecipient: CardRecipient = useMemo(
    () => activeEntry?.recipient ?? recipientFromStudent(DEFAULT_SAMPLE_STUDENT),
    [activeEntry]
  );

  const activeDropdownIdx = useMemo(() => {
    const idx = unifiedEntries.findIndex((e) => e.id === activeRecipient.id);
    return idx >= 0 ? idx : 0;
  }, [unifiedEntries, activeRecipient.id]);

  // Inspect photo natural dimensions for Pre-Flight Quality Checker
  useEffect(() => {
    const urlsToInspect: string[] = [];
    if (activeRecipient.photoDataUrl && !imageDimsMap[activeRecipient.photoDataUrl]) {
      urlsToInspect.push(activeRecipient.photoDataUrl);
    }
    if (customization.frontBackgroundUrl && !imageDimsMap[customization.frontBackgroundUrl]) {
      urlsToInspect.push(customization.frontBackgroundUrl);
    }
    if (urlsToInspect.length === 0) return;

    let cancelled = false;
    void Promise.all(
      urlsToInspect.map(async (url) => {
        const dims = await inspectImageDimensions(url);
        return { url, dims };
      })
    ).then((results) => {
      if (cancelled) return;
      const patch: Record<string, { width: number; height: number }> = {};
      for (const item of results) {
        if (item.dims) patch[item.url] = item.dims;
      }
      if (Object.keys(patch).length > 0) {
        setImageDimsMap((prev) => ({ ...prev, ...patch }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [activeRecipient.photoDataUrl, customization.frontBackgroundUrl, imageDimsMap]);

  // Pre-Flight Issues
  const preflightIssues = useMemo(
    () =>
      runPreflightChecks({
        recipients: exportRecipients,
        frontElements: historyState.present.frontElements,
        backElements: historyState.present.backElements,
        customization,
        institutionProfile,
        imageDimsMap,
      }),
    [
      exportRecipients,
      historyState.present.frontElements,
      historyState.present.backElements,
      customization,
      institutionProfile,
      imageDimsMap,
    ]
  );

  const preflightErrors = preflightIssues.filter((i) => i.severity === 'error');
  const preflightWarnings = preflightIssues.filter((i) => i.severity === 'warning');

  // Switch Template Preset
  const handleSelectPresetTemplate = (templateId: string) => {
    const tpl = getTemplateById(templateId);
    const isUploaded = templateId.startsWith('uploaded-');
    const nextOrientation = isUploaded
      ? tpl.defaultOrientation
      : tpl.supportedOrientations.includes(customization.orientation)
      ? customization.orientation
      : tpl.defaultOrientation;
    const preset = getPresetElementsForTemplate(tpl.id, nextOrientation);

    setCustomization((prev) => ({
      ...prev,
      templateId: tpl.id,
      orientation: nextOrientation,
      paletteId: tpl.defaultPaletteId,
      customPrimaryHex: undefined,
      cardTitle: isUploaded ? tpl.defaultTitle : prev.cardTitle,
      backRules: [...tpl.defaultBackRules],
      frontBackgroundUrl: '',
      backBackgroundUrl: '',
    }));
    dispatchHistory({
      type: 'RESET_LAYOUT',
      snapshot: {
        frontElements: preset.frontElements,
        backElements: preset.backElements,
      },
    });
  };

  // Switch Custom Neon Template
  const handleLoadSavedTemplate = (tpl: CardTemplateRecord) => {
    setCustomization((prev) => ({
      ...prev,
      roleCategory: tpl.roleCategory,
      orientation: tpl.orientation,
      frontBackgroundUrl: tpl.frontBackgroundUrl,
      backBackgroundUrl: tpl.backBackgroundUrl,
    }));
    dispatchHistory({
      type: 'RESET_LAYOUT',
      snapshot: {
        frontElements: cloneElements(tpl.frontElements),
        backElements: cloneElements(tpl.backElements),
      },
    });
    toast.success(`Template kustom "${tpl.name}" dimuat ke kanvas.`);
  };

  // Change Orientation
  const handleChangeOrientation = (nextOrientation: CardOrientation) => {
    if (nextOrientation === customization.orientation) return;
    const preset = getPresetElementsForTemplate(customization.templateId, nextOrientation);
    setCustomization((prev) => ({
      ...prev,
      orientation: nextOrientation,
    }));
    dispatchHistory({
      type: 'RESET_LAYOUT',
      snapshot: {
        frontElements: preset.frontElements,
        backElements: preset.backElements,
      },
    });
  };

  // Reset Layout to current template preset
  const handleResetLayout = () => {
    const preset = getPresetElementsForTemplate(
      customization.templateId,
      customization.orientation
    );
    dispatchHistory({
      type: 'RESET_LAYOUT',
      snapshot: {
        frontElements: preset.frontElements,
        backElements: preset.backElements,
      },
    });
    toast.info('Posisi elemen kanvas dikembalikan ke tata letak preset awal.');
  };

  // Change Card Kind / Role Category (also adjusts card title & optional filter)
  const handleChangeCardKind = (kind: CardKind) => {
    const meta = CARD_KIND_META[kind];
    setCustomization((prev) => ({
      ...prev,
      cardKind: kind,
      roleCategory: meta.roleCategory,
      cardTitle: meta.defaultTitle,
      backHeading: meta.backHeading,
    }));
    const firstMatch = unifiedEntries.find((e) => e.kind === kind);
    if (firstMatch) {
      setActiveIdentityId(firstMatch.id);
    }
  };

  // Select any identity from the dropdown and optionally sync Card Title when role switches
  const handleSelectDropdownIdentity = (nextId: string) => {
    setActiveIdentityId(nextId);
    const found = unifiedEntries.find((e) => e.id === nextId);
    if (!found) return;
    if (found.kind !== customization.cardKind) {
      const meta = CARD_KIND_META[found.kind];
      setCustomization((prev) => ({
        ...prev,
        cardKind: found.kind,
        roleCategory: meta.roleCategory,
        cardTitle: meta.defaultTitle,
        backHeading: meta.backHeading,
      }));
    }
  };

  // Open Global Identity Modal to Edit or Create
  const handleOpenEditIdentity = (targetId?: string) => {
    const idToEdit = targetId ?? activeRecipient.id;
    const entry = unifiedEntries.find((e) => e.id === idToEdit);
    if (!entry) {
      setGlobalModalState({
        mode: 'create',
        initial: null,
      });
      return;
    }
    if (entry.source === 'student') {
      setGlobalModalState({
        mode: 'edit',
        initial: studentToGlobalIdentity(entry.studentRecord),
        neonStudent: entry.studentRecord,
      });
      return;
    }
    if (entry.source === 'teacher') {
      const override = teacherIdentityOverrides[entry.id];
      setGlobalModalState({
        mode: 'edit',
        initial: override ?? recipientToGlobalIdentity(entry.recipient),
        teacherId: entry.id,
      });
      return;
    }
    setGlobalModalState({
      mode: 'edit',
      initial: entry.globalRecord,
    });
  };

  const handleSaveGlobalIdentity = async (savedIdentity: GlobalCardIdentity) => {
    if (globalModalState?.neonStudent) {
      const orig = globalModalState.neonStudent;
      const updatedStudent: StudentRecord = {
        ...orig,
        fullName: savedIdentity.fullName,
        gender: savedIdentity.gender,
        nisn: savedIdentity.primaryIdValue || orig.nisn,
        nis: savedIdentity.secondaryIdValue || orig.nis,
        className: savedIdentity.unitOrClass || orig.className,
        birthPlace: savedIdentity.birthPlace,
        birthDate: savedIdentity.birthDate,
        guardianName: savedIdentity.guardianName,
        guardianPhone: savedIdentity.guardianPhone,
        addressShort: savedIdentity.addressShort,
        photoDataUrl: savedIdentity.photoDataUrl || orig.photoDataUrl,
        academicYear: savedIdentity.sessionOrShift || orig.academicYear,
      };
      if (orig.id === DEFAULT_SAMPLE_STUDENT.id) {
        setStudents((prev) => (prev.length === 0 ? [updatedStudent] : prev));
        setActiveIdentityId(updatedStudent.id);
        toast.success(`Identitas "${updatedStudent.fullName}" diperbarui di pratinjau.`);
      } else {
        try {
          const persisted = await saveStudentToNeon(updatedStudent);
          setStudents((prev) => prev.map((s) => (s.id === persisted.id ? persisted : s)));
          setActiveIdentityId(persisted.id);
          toast.success(`Identitas "${persisted.fullName}" tersimpan ke Neon PostgreSQL.`);
        } catch (err) {
          setStudents((prev) => prev.map((s) => (s.id === updatedStudent.id ? updatedStudent : s)));
          setActiveIdentityId(updatedStudent.id);
          toast.warning(
            err instanceof Error
              ? `${err.message} (Perubahan diterapkan lokal di Studio).`
              : 'Data diperbarui di Studio.'
          );
        }
      }
      return;
    }

    if (globalModalState?.teacherId) {
      const tId = globalModalState.teacherId;
      setTeacherIdentityOverrides((prev) => ({ ...prev, [tId]: savedIdentity }));
      setActiveIdentityId(tId);
      toast.success(`Identitas guru "${savedIdentity.fullName}" diperbarui di kartu.`);
      return;
    }

    setGlobalIdentities((prev) => {
      const exists = prev.some((item) => item.id === savedIdentity.id);
      if (exists) {
        return prev.map((item) => (item.id === savedIdentity.id ? savedIdentity : item));
      }
      return [savedIdentity, ...prev];
    });
    setSelectedRecipientIds((prev) =>
      prev.includes(savedIdentity.id) ? prev : [savedIdentity.id, ...prev]
    );
    setActiveIdentityId(savedIdentity.id);
    const meta = CARD_KIND_META[savedIdentity.cardKind];
    setCustomization((prev) => ({
      ...prev,
      cardKind: savedIdentity.cardKind,
      roleCategory: meta.roleCategory,
      cardTitle: meta.defaultTitle,
      backHeading: meta.backHeading,
    }));
    toast.success(`Identitas global "${savedIdentity.fullName}" siap ditampilkan di kartu.`);
  };

  // Update active recipient photoCrop (optimistic + debounce persist to Neon)
  const handleUpdateActivePhotoCrop = (patch: Partial<PhotoCrop>) => {
    const nextCrop: PhotoCrop = {
      ...(activeRecipient.photoCrop ?? DEFAULT_PHOTO_CROP),
      ...patch,
    };
    const recId = activeRecipient.id;

    if (activeEntry?.source === 'student' && recId !== DEFAULT_SAMPLE_STUDENT.id) {
      setStudents((prev) =>
        prev.map((s) => (s.id === recId ? { ...s, photoCrop: nextCrop } : s))
      );
      if (cropDebounceRef.current) clearTimeout(cropDebounceRef.current);
      cropDebounceRef.current = setTimeout(() => {
        void updateStudentPhotoCropInNeon(recId, nextCrop).catch(() => {
          // silent retry notification only if persistent
        });
      }, 450);
    } else if (activeEntry?.source === 'global') {
      setGlobalIdentities((prev) =>
        prev.map((g) => (g.id === recId ? { ...g, photoCrop: nextCrop } : g))
      );
    } else if (activeEntry?.source === 'teacher') {
      setTeacherIdentityOverrides((prev) => {
        const base = prev[recId] ?? recipientToGlobalIdentity(activeRecipient);
        return { ...prev, [recId]: { ...base, photoCrop: nextCrop } };
      });
    }
  };

  // Nudge D-Pad
  const handleNudgeSelected = useCallback(
    (dx: number, dy: number) => {
      if (!selectedElement || selectedElement.locked) return;
      const dims = getCanvasDimensionsPx(customization.orientation);
      const nextX = Math.max(
        -selectedElement.width + 20,
        Math.min(dims.width - 20, selectedElement.x + dx)
      );
      const nextY = Math.max(
        -selectedElement.height + 20,
        Math.min(dims.height - 20, selectedElement.y + dy)
      );
      dispatchHistory({
        type: 'UPDATE_ELEMENT',
        side: historyState.activeSide,
        elementId: selectedElement.id,
        patch: { x: nextX, y: nextY },
        recordHistory: true,
      });
    },
    [selectedElement, customization.orientation, dispatchHistory, historyState.activeSide]
  );

  // Element Property Updater
  const patchSelectedElement = useCallback(
    (patch: Partial<CardElementSchema>, recordHistory = true) => {
      if (!selectedElement) return;
      const safePatch = { ...patch };
      if (selectedElement.type === 'qrcode') {
        if (typeof safePatch.width === 'number') {
          const size = Math.max(90, safePatch.width);
          safePatch.width = size;
          safePatch.height = size;
        }
        if (typeof safePatch.height === 'number') {
          const size = Math.max(90, safePatch.height);
          safePatch.width = size;
          safePatch.height = size;
        }
      }
      dispatchHistory({
        type: 'UPDATE_ELEMENT',
        side: historyState.activeSide,
        elementId: selectedElement.id,
        patch: safePatch,
        recordHistory,
      });
    },
    [selectedElement, dispatchHistory, historyState.activeSide]
  );

  // Duplicate, Delete, Align & Layer Order (Canva Engine Actions)
  const handleDuplicateSelected = useCallback(() => {
    if (!selectedElement) return;
    const copy: CardElementSchema = {
      ...selectedElement,
      id: `el_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: `${selectedElement.label || 'Elemen'} (Salinan)`,
      x: selectedElement.x + 18,
      y: selectedElement.y + 18,
      locked: false,
      zIndex: Math.max(...activeElements.map((e) => e.zIndex), 10) + 1,
      style: { ...selectedElement.style },
    };
    dispatchHistory({
      type: 'COMMIT_SIDE_ELEMENTS',
      side: historyState.activeSide,
      elements: [...activeElements, copy],
    });
    dispatchHistory({ type: 'SELECT_ELEMENT', elementId: copy.id });
    toast.success('Elemen diduplikasi.');
  }, [selectedElement, activeElements, dispatchHistory, historyState.activeSide]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedElement) return;
    if (selectedElement.locked) {
      toast.info('Buka kunci elemen terlebih dahulu untuk menghapusnya.');
      return;
    }
    const remaining = activeElements.filter((el) => el.id !== selectedElement.id);
    dispatchHistory({
      type: 'COMMIT_SIDE_ELEMENTS',
      side: historyState.activeSide,
      elements: remaining,
    });
    dispatchHistory({ type: 'SELECT_ELEMENT', elementId: null });
  }, [selectedElement, activeElements, dispatchHistory, historyState.activeSide]);

  const handleAlignElementOnCanvas = (
    align: 'left' | 'centerH' | 'right' | 'top' | 'centerV' | 'bottom'
  ) => {
    if (!selectedElement || selectedElement.locked) return;
    const dims = getCanvasDimensionsPx(customization.orientation);
    const margin = 28;
    const patch: Partial<CardElementSchema> = {};
    if (align === 'left') patch.x = margin;
    if (align === 'centerH') patch.x = Math.round((dims.width - selectedElement.width) / 2);
    if (align === 'right') patch.x = Math.round(dims.width - margin - selectedElement.width);
    if (align === 'top') patch.y = margin;
    if (align === 'centerV') patch.y = Math.round((dims.height - selectedElement.height) / 2);
    if (align === 'bottom') patch.y = Math.round(dims.height - margin - selectedElement.height);
    patchSelectedElement(patch);
  };

  const handleReorderLayer = (mode: 'front' | 'forward' | 'backward' | 'back') => {
    if (!selectedElement) return;
    const zVals = activeElements.map((e) => e.zIndex);
    const maxZ = zVals.length ? Math.max(...zVals) : 10;
    const minZ = zVals.length ? Math.min(...zVals) : 1;
    let nextZ = selectedElement.zIndex;
    if (mode === 'front') nextZ = maxZ + 1;
    if (mode === 'forward') nextZ = selectedElement.zIndex + 1;
    if (mode === 'backward') nextZ = Math.max(0, selectedElement.zIndex - 1);
    if (mode === 'back') nextZ = Math.max(0, minZ - 1);
    patchSelectedElement({ zIndex: nextZ });
  };

  // Canva-style Add Elements (+ Kata Baru, Shapes, Lines, Identity Fields, QR, Barcode, Image)
  const addCanvasElement = (newEl: Omit<CardElementSchema, 'id' | 'zIndex'>) => {
    const topZ = activeElements.reduce((acc, el) => Math.max(acc, el.zIndex), 10) + 1;
    const created: CardElementSchema = {
      ...newEl,
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      zIndex: topZ,
    };
    dispatchHistory({
      type: 'COMMIT_SIDE_ELEMENTS',
      side: historyState.activeSide,
      elements: [...activeElements, created],
    });
    dispatchHistory({ type: 'SELECT_ELEMENT', elementId: created.id });
    return created;
  };

  const handleAddNewWordText = (customText?: string) => {
    const dims = getCanvasDimensionsPx(customization.orientation);
    const text = (customText ?? newWordText).trim() || 'Teks / Kata Baru';
    const w = Math.min(dims.width - 80, 320);
    const h = 68;
    addCanvasElement({
      label: text.slice(0, 22),
      type: 'text',
      content: text,
      x: Math.round((dims.width - w) / 2),
      y: Math.round((dims.height - h) / 2),
      width: w,
      height: h,
      rotation: 0,
      style: {
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 24,
        fontWeight: 700,
        color: activeTemplateDefIsDark() ? '#FFFFFF' : '#0F2922',
        textAlign: 'center',
        wrapText: true,
        verticalAlign: 'middle',
        lineHeight: 1.24,
      },
    });
    if (!customText) setNewWordText('');
    toast.success('Kata baru ditambahkan. Klik ganda teks di kartu untuk edit cepat.');
  };

  const activeTemplateDefIsDark = () =>
    historyState.activeSide === 'front' && Boolean(getTemplateById(customization.templateId).isDark);

  const handleAddIdentityFieldSnippet = (
    bindingKey: CardBindingKey,
    label: string,
    defaultContent: string
  ) => {
    const dims = getCanvasDimensionsPx(customization.orientation);
    const w = Math.min(dims.width - 80, 290);
    addCanvasElement({
      label,
      type: 'text',
      bindingKey,
      content: defaultContent,
      x: Math.round((dims.width - w) / 2),
      y: Math.round(dims.height * 0.52),
      width: w,
      height: 44,
      rotation: 0,
      style: {
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 19,
        fontWeight: 600,
        color: activeTemplateDefIsDark() ? '#F8FAFC' : '#0F2922',
        textAlign: 'left',
        wrapText: true,
        verticalAlign: 'middle',
      },
    });
    toast.success(`Field "${label}" ditambahkan ke kartu.`);
  };

  const handleAddShapeElement = (variant: 'rect' | 'pill' | 'circle' | 'line' | 'badge') => {
    const dims = getCanvasDimensionsPx(customization.orientation);
    const pal = getTemplateById(customization.templateId).defaultPaletteId;
    const primary = customization.customPrimaryHex || (pal.includes('crimson') ? '#7B0E20' : '#064E3B');
    if (variant === 'badge') {
      addCanvasElement({
        label: 'Label Badge',
        type: 'badge',
        content: 'PESERTA AKTIF',
        x: Math.round((dims.width - 230) / 2),
        y: Math.round(dims.height * 0.65),
        width: 230,
        height: 42,
        rotation: 0,
        style: {
          fontFamily: 'Space Grotesk',
          fontSize: 17,
          fontWeight: 800,
          color: '#FFFFFF',
          backgroundColor: primary,
          borderRadius: 999,
          textAlign: 'center',
        },
      });
      return;
    }
    if (variant === 'line') {
      addCanvasElement({
        label: 'Garis Pemisah',
        type: 'shape',
        content: '',
        x: Math.round((dims.width - 320) / 2),
        y: Math.round(dims.height * 0.5),
        width: 320,
        height: 12,
        rotation: 0,
        style: {
          shapeVariant: 'line',
          backgroundColor: primary,
          borderWidth: 3,
        },
      });
      return;
    }
    const isCircle = variant === 'circle';
    const w = isCircle ? 110 : 220;
    const h = isCircle ? 110 : variant === 'pill' ? 48 : 110;
    addCanvasElement({
      label: isCircle ? 'Lingkaran' : variant === 'pill' ? 'Kapsul Bentuk' : 'Kotak Bentuk',
      type: 'shape',
      content: '',
      x: Math.round((dims.width - w) / 2),
      y: Math.round((dims.height - h) / 2),
      width: w,
      height: h,
      rotation: 0,
      style: {
        shapeVariant: variant,
        backgroundColor: primary,
        borderRadius: isCircle || variant === 'pill' ? 999 : 14,
        opacity: 0.9,
      },
    });
  };

  const handleAddUtilityElement = (kind: 'photo' | 'qrcode' | 'barcode' | 'biodata') => {
    const dims = getCanvasDimensionsPx(customization.orientation);
    if (kind === 'photo') {
      addCanvasElement({
        label: 'Bingkai Pas Foto',
        type: 'photo',
        bindingKey: 'photoDataUrl',
        content: '',
        x: Math.round((dims.width - 170) / 2),
        y: Math.round(dims.height * 0.28),
        width: 170,
        height: 220,
        rotation: 0,
        style: {
          borderRadius: 14,
          borderWidth: 3,
          borderColor: '#D4AF37',
          objectFit: 'cover',
        },
      });
      return;
    }
    if (kind === 'qrcode') {
      addCanvasElement({
        label: 'QR Code Verifikasi',
        type: 'qrcode',
        bindingKey: 'qrPayload',
        content: '',
        x: Math.round((dims.width - 128) / 2),
        y: Math.round(dims.height * 0.62),
        width: 128,
        height: 128,
        rotation: 0,
        style: {
          backgroundColor: '#FFFFFF',
          borderRadius: 12,
          paddingX: 8,
          lockedAspect: true,
        },
      });
      return;
    }
    if (kind === 'barcode') {
      addCanvasElement({
        label: 'Barcode ID',
        type: 'barcode',
        bindingKey: 'barcodeCode',
        content: '',
        x: Math.round((dims.width - 260) / 2),
        y: Math.round(dims.height * 0.72),
        width: 260,
        height: 76,
        rotation: 0,
        style: {
          color: '#0F172A',
          fontSize: 15,
          showBarcodeText: true,
        },
      });
      return;
    }
    addCanvasElement({
      label: 'Blok Biodata Otomatis',
      type: 'biodata_list',
      content: '',
      x: 42,
      y: Math.round(dims.height * 0.48),
      width: Math.min(dims.width - 84, 520),
      height: 210,
      rotation: 0,
      style: {
        biodataVariant: 'auto',
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 18,
        showIcons: true,
        labelWidth: 140,
        rowGap: 8,
      },
    });
  };

  const handleUploadStickerImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const opt = await optimizeImageToWebp(file, {
        kind: 'logo',
        quality: 0.85,
        transparentBackground: true,
      });
      const dims = getCanvasDimensionsPx(customization.orientation);
      addCanvasElement({
        label: file.name.slice(0, 20) || 'Gambar Stiker',
        type: 'photo',
        content: opt.dataUrl,
        x: Math.round((dims.width - 140) / 2),
        y: Math.round((dims.height - 140) / 2),
        width: 140,
        height: 140,
        rotation: 0,
        style: {
          borderRadius: 10,
          objectFit: 'contain',
          backgroundColor: 'transparent',
        },
      });
      toast.success(`Gambar "${file.name}" masuk kanvas (${Math.round(opt.byteSize / 1024)} KB).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memuat gambar.');
    }
  };

  // Inline Double-Click Text Edit Commit from CardStudioCanvas
  const handleInlineTextCommit = (el: CardElementSchema, nextText: string) => {
    const trimmed = nextText.replace(/\r/g, '');
    if (el.bindingKey === 'cardTitle') {
      setCustomization((prev) => ({ ...prev, cardTitle: trimmed }));
      return;
    }
    if (el.bindingKey === 'mottoText') {
      setCustomization((prev) => ({ ...prev, mottoText: trimmed }));
      return;
    }
    if (el.bindingKey === 'secondaryMotto') {
      setCustomization((prev) => ({ ...prev, secondaryMotto: trimmed }));
      return;
    }
    if (el.bindingKey === 'websiteUrl') {
      setCustomization((prev) => ({ ...prev, websiteUrl: trimmed }));
      return;
    }
    if (el.bindingKey === 'validUntil') {
      setCustomization((prev) => ({ ...prev, validUntil: trimmed }));
      return;
    }
    if (el.bindingKey === 'eventSubtitle') {
      setCustomization((prev) => ({ ...prev, eventSubtitle: trimmed }));
      return;
    }
    if (el.bindingKey === 'backHeading') {
      setCustomization((prev) => ({ ...prev, backHeading: trimmed }));
      return;
    }
    if (el.bindingKey === 'institutionName') {
      setInstitutionProfile((prev) => ({ ...prev, institutionName: trimmed }));
      return;
    }
    if (el.bindingKey === 'subHeader') {
      setInstitutionProfile((prev) => ({ ...prev, subHeader: trimmed }));
      return;
    }
    // Custom/unbound text -> update element.content directly
    dispatchHistory({
      type: 'UPDATE_ELEMENT',
      side: historyState.activeSide,
      elementId: el.id,
      patch: { content: trimmed, bindingKey: undefined },
      recordHistory: true,
    });
  };

  // Global Canva Keyboard Shortcuts (Ctrl+Z, Ctrl+Y, Ctrl+D, Delete, Arrows)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (globalModalState || aiRosterModalOpen) return;

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (canUndo) {
          e.preventDefault();
          dispatchHistory({ type: 'UNDO' });
        }
        return;
      }
      if ((mod && e.key.toLowerCase() === 'y') || (mod && e.shiftKey && e.key.toLowerCase() === 'z')) {
        if (canRedo) {
          e.preventDefault();
          dispatchHistory({ type: 'REDO' });
        }
        return;
      }
      if (mod && e.key.toLowerCase() === 'd' && selectedElement) {
        e.preventDefault();
        handleDuplicateSelected();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedElement && !selectedElement.locked) {
        e.preventDefault();
        handleDeleteSelected();
        return;
      }
      if (selectedElement && !selectedElement.locked) {
        const step = e.shiftKey ? 10 : 1;
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handleNudgeSelected(-step, 0);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          handleNudgeSelected(step, 0);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          handleNudgeSelected(0, -step);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          handleNudgeSelected(0, step);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    canUndo,
    canRedo,
    selectedElement,
    globalModalState,
    aiRosterModalOpen,
    dispatchHistory,
    handleDuplicateSelected,
    handleDeleteSelected,
    handleNudgeSelected,
  ]);

  // WebP Uploader for Custom Background (Canva / Corel / PS)
  const handleCustomBgUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    side: 'front' | 'back'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dims = getCanvasDimensionsPx(customization.orientation);
      const opt = await optimizeImageToWebp(file, {
        kind: 'background',
        maxWidth: dims.width,
        maxHeight: dims.height,
        quality: 0.85,
        aspectCrop: true,
        focalPosX: 50,
        focalPosY: 50,
      });
      setImageDimsMap((prev) => ({
        ...prev,
        [opt.dataUrl]: { width: opt.originalWidth, height: opt.originalHeight },
      }));
      setCustomization((prev) => ({
        ...prev,
        [side === 'front' ? 'frontBackgroundUrl' : 'backBackgroundUrl']: opt.dataUrl,
      }));
      toast.success(
        `Desain background ${side === 'front' ? 'depan' : 'belakang'} dikompres WebP (${Math.round(
          opt.byteSize / 1024
        )} KB).`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memproses background desain.');
    }
  };

  // WebP Uploader for Institution Logo / Signature / Stamp
  const handleInstitutionAssetUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    field: 'logoUrl' | 'signatureUrl' | 'stampUrl'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const kind = field === 'logoUrl' ? 'logo' : 'signature';
      const opt = await optimizeImageToWebp(file, {
        kind,
        quality: 0.85,
        transparentBackground: true,
      });
      setInstitutionProfile((prev) => ({
        ...prev,
        [field]: opt.dataUrl,
      }));
      toast.success(
        `${
          field === 'logoUrl'
            ? 'Logo institusi'
            : field === 'signatureUrl'
            ? 'Tanda tangan kepala'
            : 'Stempel resmi'
        } siap digunakan (${Math.round(opt.byteSize / 1024)} KB WebP).`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengompres aset institusi.');
    }
  };

  const handleSaveInstitutionProfile = async () => {
    setSavingInstitution(true);
    try {
      const saved = await saveInstitutionProfileToNeon({
        id: institutionProfile.id || 'default',
        institutionName: institutionProfile.institutionName,
        subHeader: institutionProfile.subHeader,
        accentColor: institutionProfile.accentColor,
        leaderName: institutionProfile.leaderName,
        leaderNip: institutionProfile.leaderNip,
        logoUrl: institutionProfile.logoUrl,
        signatureUrl: institutionProfile.signatureUrl,
        stampUrl: institutionProfile.stampUrl,
      });
      setInstitutionProfile(saved);
      toast.success('Profil lembaga, logo, tanda tangan & stempel tersimpan ke Neon PostgreSQL.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan profil lembaga.');
    } finally {
      setSavingInstitution(false);
    }
  };

  // Studio Bulk Photo Auto-Match
  const handleStudioBulkPhotoPick = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;
    const pool =
      classFilter === 'all'
        ? students
        : students.filter((s) => s.classId === classFilter || s.className === classFilter);
    const matches = matchPhotoFilesToStudents(files, pool);
    setPhotoMatches(matches);
  };

  const handleCommitStudioBulkPhotos = async () => {
    const matched = photoMatches.filter((m) => m.matchedStudentId);
    if (matched.length === 0) return;
    setUploadingBulkPhotos(true);
    try {
      const updates: Array<{ id: string; photoDataUrl: string }> = [];
      let lowRes = 0;
      for (const item of matched) {
        if (!item.matchedStudentId) continue;
        const opt = await optimizeImageToWebp(item.file, { kind: 'portrait', quality: 0.85 });
        if (opt.isLowResolution) lowRes += 1;
        updates.push({ id: item.matchedStudentId, photoDataUrl: opt.dataUrl });
      }
      const updatedCount = await bulkUploadStudentPhotosToNeon(updates);
      await loadNeonStudioData();
      setPhotoMatches([]);
      toast.success(
        lowRes > 0
          ? `${updatedCount} foto WebP diunggah (${lowRes} foto resolusi < 300px).`
          : `${updatedCount} foto WebP otomatis cocok & tersimpan di Neon.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengunggah foto massal.');
    } finally {
      setUploadingBulkPhotos(false);
    }
  };

  // AI Helpers
  const handleAiGenerateRules = async () => {
    setAiRulesBusy(true);
    try {
      const res = await aiGenerateCardRules(
        customization.cardKind,
        customization.cardTitle,
        institutionProfile.institutionName
      );
      if (res.rules.length > 0) {
        setCustomization((prev) => ({
          ...prev,
          backRules: res.rules,
        }));
        toast.success('Tata tertib belakang kartu diperbarui oleh AI.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyusun tata tertib AI.');
    } finally {
      setAiRulesBusy(false);
    }
  };

  const handleRunAiRosterImport = async () => {
    if (!aiRosterText.trim()) return;
    setAiRosterBusy(true);
    try {
      const mode = customization.cardKind === 'participant' ? 'participant' : 'committee';
      const targetKind: CardKind = customization.cardKind === 'participant' ? 'participant' : 'committee';
      const res = await aiParseRosterText(aiRosterText, mode);
      const parsed = mapAiRosterToCustomMembers(res.items);
      if (parsed.length === 0) {
        toast.warning('AI tidak menemukan nama anggota yang valid.');
      } else {
        const importedGlobals: GlobalCardIdentity[] = parsed.map((m) => ({
          id: m.id,
          cardKind: targetKind,
          fullName: m.fullName,
          gender: m.gender,
          primaryIdLabel: targetKind === 'participant' ? 'No. Peserta' : 'ID Panitia',
          primaryIdValue: m.codeOrNumber,
          secondaryIdLabel: 'Unit',
          secondaryIdValue: m.unitOrClass,
          unitOrClass: m.unitOrClass,
          roleOrPosition: m.roleOrPosition,
          birthPlace: '',
          birthDate: '',
          addressShort: '',
          guardianName: '',
          guardianPhone: '',
          bloodType: '',
          examRoomOrPost: m.roomOrDetail || '',
          sessionOrShift: '',
          validUntilOverride: '',
          photoDataUrl: m.photoDataUrl || '',
          photoCrop: m.photoCrop ?? { ...DEFAULT_PHOTO_CROP },
        }));
        setGlobalIdentities((prev) => [...importedGlobals, ...prev]);
        setSelectedRecipientIds((prev) => [...importedGlobals.map((p) => p.id), ...prev]);
        setActiveIdentityId(importedGlobals[0]!.id);
        setAiRosterModalOpen(false);
        setAiRosterText('');
        toast.success(`${importedGlobals.length} identitas global berhasil ditambahkan.`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memproses AI Smart Impor.');
    } finally {
      setAiRosterBusy(false);
    }
  };

  // Export Handlers
  const handleDownloadSinglePng = async () => {
    setExportingState('png');
    try {
      const domId =
        historyState.activeSide === 'back'
          ? 'sakala-studio-export-back'
          : 'sakala-studio-export-front';
      const domNode =
        typeof document !== 'undefined' ? document.getElementById(domId) : null;
      const ok = await downloadSingleCardPng(
        activeRecipient,
        customization,
        state.settings,
        historyState.activeSide,
        {
          elements: activeElements,
          institutionProfile,
          exportDomElement: domNode,
        }
      );
      if (ok) {
        toast.success(
          `PNG 300 DPI (${historyState.activeSide === 'back' ? 'Belakang' : 'Depan'}) berhasil diunduh.`
        );
      } else {
        toast.error('Gagal merender berkas PNG kartu.');
      }
    } finally {
      setExportingState(null);
    }
  };

  const handleExportSinglePdf = async () => {
    setExportingState('single-pdf');
    try {
      const frontDom =
        historyState.activeSide === 'front' && typeof document !== 'undefined'
          ? document.getElementById('sakala-studio-export-front')
          : null;
      const backDom =
        historyState.activeSide === 'back' && typeof document !== 'undefined'
          ? document.getElementById('sakala-studio-export-back')
          : null;
      await exportCardsSinglePagePDF([activeRecipient], customization, state.settings, {
        frontElements: historyState.present.frontElements,
        backElements: historyState.present.backElements,
        institutionProfile,
        frontDomElement: frontDom,
        backDomElement: backDom,
      });
      toast.success(`PDF CR80 satuan untuk ${activeRecipient.fullName} berhasil diunduh.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengekspor PDF satuan.');
    } finally {
      setExportingState(null);
    }
  };

  const handleExportA4Bulk = async (sampleOnly: boolean) => {
    setExportingState(sampleOnly ? 'a4-sample' : 'a4-all');
    setExportProgress({ done: 0, total: exportRecipients.length, label: 'Menyiapkan lembaran A4…' });
    try {
      await exportCardsA4MultiUpPDF(exportRecipients, customization, state.settings, {
        frontElements: historyState.present.frontElements,
        backElements: historyState.present.backElements,
        institutionProfile,
        sampleOnly,
        offsetXMm: duplexOffsetX,
        offsetYMm: duplexOffsetY,
        onProgress: (done, total, label) => {
          setExportProgress({ done, total, label });
        },
      });
      toast.success(
        sampleOnly
          ? '1 halaman sampel PDF A4 berhasil diunduh untuk cek kalibrasi cetak.'
          : `PDF A4 massal (${exportRecipients.length} kartu) berhasil diunduh.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengekspor PDF massal A4.');
    } finally {
      setExportingState(null);
      setExportProgress(null);
    }
  };

  const handleSaveTemplateToNeon = async () => {
    const cleanName = customTemplateName.trim();
    if (!cleanName) {
      toast.warning('Beri nama template kustom terlebih dahulu.');
      return;
    }
    setSavingTemplate(true);
    try {
      const tpl = getTemplateById(customization.templateId);
      const saved = await saveCardTemplateToNeon({
        id: `tpl_${Date.now()}`,
        name: cleanName,
        styleTag: tpl.styleTag,
        roleCategory: customization.roleCategory,
        orientation: customization.orientation,
        frontBackgroundUrl: customization.frontBackgroundUrl || '',
        backBackgroundUrl: customization.backBackgroundUrl || '',
        frontElements: historyState.present.frontElements,
        backElements: historyState.present.backElements,
      });
      setSavedTemplates((prev) => [saved, ...prev.filter((item) => item.id !== saved.id)]);
      setCustomTemplateName('');
      toast.success(`Template "${saved.name}" tersimpan ke Neon PostgreSQL.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan template ke Neon.');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleDeleteSavedTemplate = async (id: string) => {
    try {
      await deleteCardTemplateFromNeon(id);
      setSavedTemplates((prev) => prev.filter((item) => item.id !== id));
      toast.success('Template kustom dihapus dari Neon.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus template.');
    }
  };

  const activeTemplateDef = getTemplateById(customization.templateId);
  const canvasDims = getCanvasDimensionsPx(customization.orientation);
  const cardsPerA4Label =
    customization.sizePreset === 'cr80' && customization.orientation === 'portrait'
      ? '8 kartu Portrait / hal A4 Landscape'
      : customization.sizePreset === 'cr80'
      ? '10 kartu Landscape / hal A4 Portrait'
      : 'Multi-Up A4 Otomatis';

  const isSelectedRecipientPhoto =
    selectedElement?.type === 'photo' && selectedElement.bindingKey === 'photoDataUrl';

  return (
    <div className="s5-cards-screen">
      <EditorialPageHeader
        kicker="Card Studio · Standar Cetak CR-80 300 DPI"
        title="Card Studio — Desain & Cetak Kartu Sekolah"
        subtitle="Desain kartu identitas CR-80 300 DPI dan ekspor PDF A4 dupleks."
        rightSlot={
          <div className="s5-studio-header-actions">
            {onOpenStudentDatabase && (
              <Button variant="secondary" icon={Database} onClick={onOpenStudentDatabase}>
                Master Siswa Neon
              </Button>
            )}
            <Button
              variant="quiet"
              icon={RefreshCw}
              onClick={() => void loadNeonStudioData()}
              disabled={loadingStudents}
            >
              Segarkan Neon
            </Button>
          </div>
        }
      />

      {!neonConfigured && (
        <div className="s5-warning-banner" role="status">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>
            Mode pratinjau lokal: aktifkan koneksi database Neon di server untuk
            menyimpan data siswa, profil lembaga, dan template kustom secara permanen.
          </span>
        </div>
      )}

      {/* Top Studio Command Bar */}
      <Card className="s5-studio-topbar-card">
        <div className="s5-studio-topbar">
          <div className="s5-studio-topbar-group">
            <label className="s5-topbar-select-wrap">
              <span>Kategori Kartu</span>
              <select
                className="s5-compact-select"
                aria-label="Kategori Kartu"
                value={customization.cardKind}
                onChange={(e) => handleChangeCardKind(e.target.value as CardKind)}
              >
                {(Object.keys(CARD_KIND_META) as CardKind[]).map((k) => (
                  <option key={k} value={k}>
                    {CARD_KIND_META[k].label}
                  </option>
                ))}
              </select>
            </label>

            <JewelSegmentedControl<CardOrientation>
              ariaLabel="Orientasi Kartu"
              size="sm"
              activeId={customization.orientation}
              onChange={handleChangeOrientation}
              items={[
                { id: 'portrait', label: 'Portrait 638×1011' },
                { id: 'landscape', label: 'Landscape 1011×638' },
              ]}
            />

            <JewelSegmentedControl<'front' | 'back'>
              ariaLabel="Sisi Kartu Aktif"
              size="sm"
              activeId={historyState.activeSide}
              onChange={(side) => dispatchHistory({ type: 'SET_SIDE', side })}
              items={[
                { id: 'front', label: 'Sisi Depan' },
                { id: 'back', label: 'Sisi Belakang' },
              ]}
            />
          </div>

          <div className="s5-studio-topbar-group">
            <Button
              size="sm"
              variant="quiet"
              icon={Undo2}
              disabled={!canUndo}
              onClick={() => dispatchHistory({ type: 'UNDO' })}
              title="Undo perubahan tata letak (Ctrl+Z)"
            >
              Undo
            </Button>
            <Button
              size="sm"
              variant="quiet"
              icon={Redo2}
              disabled={!canRedo}
              onClick={() => dispatchHistory({ type: 'REDO' })}
              title="Redo perubahan tata letak"
            >
              Redo
            </Button>
            <Button
              size="sm"
              variant="secondary"
              icon={RotateCcw}
              onClick={handleResetLayout}
              title="Kembalikan posisi elemen ke tata letak awal preset"
            >
              Reset Layout
            </Button>
          </div>
        </div>
      </Card>

      {/* Main Responsive Split-Screen Workspace */}
      <div className="s5-studio-split">
        {/* LEFT (Desktop) / OPTIONAL PINNED TOP (Mobile < 768px): Stage Column */}
        <div className={`s5-studio-stage-col ${mobileStagePinned ? 'is-pinned-mobile' : ''}`}>
          <Card className="s5-studio-stage-card">
            {/* Unified Global Identity Dropdown Switcher */}
            <div className="s5-live-switcher" role="region" aria-label="Pilih Pemegang Kartu Global">
              <button
                type="button"
                className="s5-switcher-arrow"
                aria-label="Data sebelumnya"
                disabled={unifiedEntries.length <= 1}
                onClick={() => {
                  const prevIdx =
                    activeDropdownIdx <= 0 ? unifiedEntries.length - 1 : activeDropdownIdx - 1;
                  const target = unifiedEntries[prevIdx];
                  if (target) handleSelectDropdownIdentity(target.id);
                }}
              >
                <ChevronLeft size={16} />
              </button>

              <div className="s5-switcher-select-box">
                <select
                  className="s5-switcher-dropdown"
                  data-lenis-prevent="true"
                  aria-label="Dropdown Identitas Pemegang Kartu"
                  value={activeRecipient.id}
                  onChange={(e) => handleSelectDropdownIdentity(e.target.value)}
                >
                  {groupedDropdownEntries.map(([groupName, entries]) => (
                    <optgroup key={groupName} label={groupName}>
                      {entries.map((entry) => (
                        <option key={entry.id} value={entry.id}>
                          {entry.recipient.fullName} — {entry.recipient.primaryIdLabel}:{' '}
                          {entry.recipient.primaryIdValue}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <span className="s5-switcher-meta">
                  {activeRecipient.badgeText} · {activeDropdownIdx + 1}/
                  {Math.max(1, unifiedEntries.length)}
                </span>
              </div>

              <button
                type="button"
                className="s5-switcher-arrow"
                aria-label="Data berikutnya"
                disabled={unifiedEntries.length <= 1}
                onClick={() => {
                  const nextIdx =
                    activeDropdownIdx >= unifiedEntries.length - 1 ? 0 : activeDropdownIdx + 1;
                  const target = unifiedEntries[nextIdx];
                  if (target) handleSelectDropdownIdentity(target.id);
                }}
              >
                <ChevronRight size={16} />
              </button>

              <div className="s5-switcher-quick-btns">
                <button
                  type="button"
                  className="s5-canva-chip-btn"
                  onClick={() => handleOpenEditIdentity(activeRecipient.id)}
                  title="Lengkapi atau ubah data pemegang kartu aktif"
                >
                  <UserPen size={14} aria-hidden="true" />
                  <span>Edit Data</span>
                </button>
                <button
                  type="button"
                  className="s5-canva-chip-btn is-primary"
                  onClick={() =>
                    setGlobalModalState({
                      mode: 'create',
                      initial: null,
                    })
                  }
                  title="Tambah identitas baru (Pelajar, Peserta Ujian, Panitia, Guru, Lainnya)"
                >
                  <Plus size={14} aria-hidden="true" />
                  <span>Identitas Baru</span>
                </button>
              </div>
            </div>

            {/* Contextual Canva Studio Action Bar (Progressive Disclosure) */}
            <div className="s5-canva-bar" role="toolbar" aria-label="Toolbar Editor Canva">
              {selectedElement ? (
                <>
                  {(selectedElement.type === 'text' || selectedElement.type === 'badge') && (
                    <div className="s5-canva-bar-group">
                      <select
                        className="s5-canva-font-select"
                        aria-label="Pilih Font Elemen"
                        value={selectedElement.style.fontFamily || 'Plus Jakarta Sans'}
                        onChange={(e) =>
                          patchSelectedElement({
                            style: {
                              fontFamily: e.target
                                .value as CardElementSchema['style']['fontFamily'],
                            },
                          })
                        }
                      >
                        {CARD_FONT_OPTIONS.map((f) => (
                          <option key={f.value} value={f.value}>
                            {f.label}
                          </option>
                        ))}
                      </select>

                      <div className="s5-canva-stepper" aria-label="Ukuran Font">
                        <button
                          type="button"
                          aria-label="Perkecil font"
                          onClick={() =>
                            patchSelectedElement({
                              style: {
                                fontSize: Math.max(8, (selectedElement.style.fontSize ?? 20) - 2),
                              },
                            })
                          }
                        >
                          <Minus size={13} />
                        </button>
                        <input
                          type="number"
                          className="s5-tnum"
                          aria-label="Ukuran font (px)"
                          min={8}
                          max={96}
                          value={selectedElement.style.fontSize ?? 20}
                          onChange={(e) =>
                            patchSelectedElement({
                              style: { fontSize: Math.max(8, Number(e.target.value) || 18) },
                            })
                          }
                        />
                        <button
                          type="button"
                          aria-label="Perbesar font"
                          onClick={() =>
                            patchSelectedElement({
                              style: {
                                fontSize: Math.min(96, (selectedElement.style.fontSize ?? 20) + 2),
                              },
                            })
                          }
                        >
                          <Plus size={13} />
                        </button>
                      </div>

                      <label className="s5-canva-color-btn" title="Warna Teks">
                        <span
                          className="s5-canva-color-swatch"
                          style={{
                            backgroundColor: selectedElement.style.color || '#0F2922',
                          }}
                        />
                        <input
                          type="color"
                          aria-label="Warna Teks Elemen"
                          value={
                            selectedElement.style.color?.startsWith('#')
                              ? selectedElement.style.color
                              : '#0F2922'
                          }
                          onChange={(e) =>
                            patchSelectedElement({ style: { color: e.target.value } })
                          }
                        />
                      </label>

                      <div className="s5-canva-toggle-group">
                        <button
                          type="button"
                          aria-label="Tebal (Bold)"
                          aria-pressed={Number(selectedElement.style.fontWeight ?? 600) >= 700}
                          className={
                            Number(selectedElement.style.fontWeight ?? 600) >= 700 ? 'is-active' : ''
                          }
                          onClick={() =>
                            patchSelectedElement({
                              style: {
                                fontWeight:
                                  Number(selectedElement.style.fontWeight ?? 600) >= 700 ? 500 : 800,
                              },
                            })
                          }
                        >
                          <Bold size={13} />
                        </button>
                        <button
                          type="button"
                          aria-label="Miring (Italic)"
                          aria-pressed={selectedElement.style.fontStyle === 'italic'}
                          className={selectedElement.style.fontStyle === 'italic' ? 'is-active' : ''}
                          onClick={() =>
                            patchSelectedElement({
                              style: {
                                fontStyle:
                                  selectedElement.style.fontStyle === 'italic' ? 'normal' : 'italic',
                              },
                            })
                          }
                        >
                          <Italic size={13} />
                        </button>
                        <button
                          type="button"
                          aria-label="Garis Bawah (Underline)"
                          aria-pressed={selectedElement.style.textDecoration === 'underline'}
                          className={
                            selectedElement.style.textDecoration === 'underline' ? 'is-active' : ''
                          }
                          onClick={() =>
                            patchSelectedElement({
                              style: {
                                textDecoration:
                                  selectedElement.style.textDecoration === 'underline'
                                    ? 'none'
                                    : 'underline',
                              },
                            })
                          }
                        >
                          <Underline size={13} />
                        </button>
                        <button
                          type="button"
                          aria-label="Coret (Strikethrough)"
                          aria-pressed={selectedElement.style.textDecoration === 'line-through'}
                          className={
                            selectedElement.style.textDecoration === 'line-through'
                              ? 'is-active'
                              : ''
                          }
                          onClick={() =>
                            patchSelectedElement({
                              style: {
                                textDecoration:
                                  selectedElement.style.textDecoration === 'line-through'
                                    ? 'none'
                                    : 'line-through',
                              },
                            })
                          }
                        >
                          <Strikethrough size={13} />
                        </button>
                      </div>

                      <div className="s5-canva-toggle-group">
                        <button
                          type="button"
                          aria-label="Rata Kiri"
                          aria-pressed={(selectedElement.style.textAlign ?? 'left') === 'left'}
                          className={
                            (selectedElement.style.textAlign ?? 'left') === 'left' ? 'is-active' : ''
                          }
                          onClick={() => patchSelectedElement({ style: { textAlign: 'left' } })}
                        >
                          <AlignLeft size={13} />
                        </button>
                        <button
                          type="button"
                          aria-label="Rata Tengah"
                          aria-pressed={selectedElement.style.textAlign === 'center'}
                          className={selectedElement.style.textAlign === 'center' ? 'is-active' : ''}
                          onClick={() => patchSelectedElement({ style: { textAlign: 'center' } })}
                        >
                          <AlignCenter size={13} />
                        </button>
                        <button
                          type="button"
                          aria-label="Rata Kanan"
                          aria-pressed={selectedElement.style.textAlign === 'right'}
                          className={selectedElement.style.textAlign === 'right' ? 'is-active' : ''}
                          onClick={() => patchSelectedElement({ style: { textAlign: 'right' } })}
                        >
                          <AlignRight size={13} />
                        </button>
                      </div>

                      {selectedElement.type === 'text' && (
                        <button
                          type="button"
                          className={`s5-canva-chip-btn ${
                            selectedElement.style.wrapText === true ? 'is-active' : ''
                          }`}
                          aria-pressed={selectedElement.style.wrapText === true}
                          title="Wrap Teks otomatis turun baris saat kotak dipersempit"
                          onClick={() =>
                            patchSelectedElement({
                              style: { wrapText: !(selectedElement.style.wrapText === true) },
                            })
                          }
                        >
                          <WrapText size={13} aria-hidden="true" />
                          <span>Wrap Teks</span>
                        </button>
                      )}
                    </div>
                  )}

                  {selectedElement.type !== 'text' && selectedElement.type !== 'badge' && (
                    <div className="s5-canva-bar-group">
                      <span className="s5-canva-el-name">{selectedElement.label || selectedElement.type}</span>
                      {(selectedElement.type === 'shape' ||
                        selectedElement.type === 'biodata_list' ||
                        selectedElement.type === 'rules_list' ||
                        selectedElement.type === 'barcode') && (
                        <label className="s5-canva-color-btn" title="Ubah Warna Elemen">
                          <span
                            className="s5-canva-color-swatch"
                            style={{
                              backgroundColor:
                                (selectedElement.type === 'shape'
                                  ? selectedElement.style.backgroundColor
                                  : selectedElement.style.color || selectedElement.style.accentColor) ||
                                '#064E3B',
                            }}
                          />
                          <input
                            type="color"
                            aria-label="Warna Elemen"
                            value={
                              selectedElement.type === 'shape'
                                ? selectedElement.style.backgroundColor?.startsWith('#')
                                  ? selectedElement.style.backgroundColor
                                  : '#064E3B'
                                : selectedElement.style.color?.startsWith('#')
                                ? selectedElement.style.color
                                : '#0F2922'
                            }
                            onChange={(e) =>
                              patchSelectedElement({
                                style:
                                  selectedElement.type === 'shape'
                                    ? { backgroundColor: e.target.value }
                                    : { color: e.target.value, accentColor: e.target.value },
                              })
                            }
                          />
                        </label>
                      )}
                      <label className="s5-canva-opacity-pill" title="Transparansi / Opasitas">
                        <span>Opasitas</span>
                        <input
                          type="range"
                          min={15}
                          max={100}
                          step={5}
                          value={Math.round((selectedElement.style.opacity ?? 1) * 100)}
                          onChange={(e) =>
                            patchSelectedElement({
                              style: { opacity: Number(e.target.value) / 100 },
                            })
                          }
                        />
                        <span className="s5-tnum">
                          {Math.round((selectedElement.style.opacity ?? 1) * 100)}%
                        </span>
                      </label>
                    </div>
                  )}

                  {/* Shared Canva Quick Actions (Posisi & Layer, Duplikat, Kunci, Hapus) */}
                  <div className="s5-canva-bar-group s5-canva-actions-right">
                    <div className="s5-popover-anchor" ref={alignPopoverAnchorRef}>
                      <button
                        ref={alignPopoverTriggerRef}
                        type="button"
                        className={`s5-canva-chip-btn ${alignPopoverOpen ? 'is-active' : ''}`}
                        aria-expanded={alignPopoverOpen}
                        aria-haspopup="dialog"
                        onClick={() => setAlignPopoverOpen((v) => !v)}
                        title="Pensejajaran ke Kanvas & Urutan Layer"
                      >
                        <Layers size={13} aria-hidden="true" />
                        <span>Posisi</span>
                      </button>
                      {alignPopoverOpen && (
                        <div className="s5-align-popover" data-lenis-prevent="true" role="dialog" aria-label="Posisi dan Sejajar Kanvas">
                          <div className="s5-align-pop-title">Sejajarkan ke Kanvas</div>
                          <div className="s5-align-pop-grid">
                            <button type="button" onClick={() => handleAlignElementOnCanvas('left')}>
                              Rata Kiri
                            </button>
                            <button type="button" onClick={() => handleAlignElementOnCanvas('centerH')}>
                              Tengah H
                            </button>
                            <button type="button" onClick={() => handleAlignElementOnCanvas('right')}>
                              Rata Kanan
                            </button>
                            <button type="button" onClick={() => handleAlignElementOnCanvas('top')}>
                              Rata Atas
                            </button>
                            <button type="button" onClick={() => handleAlignElementOnCanvas('centerV')}>
                              Tengah V
                            </button>
                            <button type="button" onClick={() => handleAlignElementOnCanvas('bottom')}>
                              Rata Bawah
                            </button>
                          </div>
                          <div className="s5-align-pop-title" style={{ marginTop: '8px' }}>
                            Urutan Layer
                          </div>
                          <div className="s5-align-pop-grid is-two-col">
                            <button type="button" onClick={() => handleReorderLayer('front')}>
                              Paling Depan
                            </button>
                            <button type="button" onClick={() => handleReorderLayer('forward')}>
                              Maju (+1)
                            </button>
                            <button type="button" onClick={() => handleReorderLayer('backward')}>
                              Mundur (-1)
                            </button>
                            <button type="button" onClick={() => handleReorderLayer('back')}>
                              Paling Belakang
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      className="s5-canva-icon-btn"
                      title="Duplikat elemen (Ctrl+D)"
                      aria-label="Duplikat elemen"
                      onClick={handleDuplicateSelected}
                    >
                      <Copy size={14} />
                    </button>
                    <button
                      type="button"
                      className="s5-canva-icon-btn"
                      title={selectedElement.locked ? 'Buka kunci elemen' : 'Kunci elemen'}
                      aria-label={selectedElement.locked ? 'Buka kunci elemen' : 'Kunci elemen'}
                      onClick={() => patchSelectedElement({ locked: !selectedElement.locked })}
                    >
                      {selectedElement.locked ? <Unlock size={14} /> : <Lock size={14} />}
                    </button>
                    <button
                      type="button"
                      className="s5-canva-icon-btn is-danger"
                      title="Hapus elemen (Del)"
                      aria-label="Hapus elemen"
                      onClick={handleDeleteSelected}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </>
              ) : (
                <div className="s5-canva-quick-insert">
                  <button
                    type="button"
                    className="s5-canva-chip-btn"
                    onClick={() => handleAddNewWordText('Teks Baru')}
                  >
                    <Type size={13} aria-hidden="true" />
                    <span>+ Kata Baru</span>
                  </button>
                  <button
                    type="button"
                    className="s5-canva-chip-btn"
                    onClick={() => handleAddShapeElement('rect')}
                  >
                    <Shapes size={13} aria-hidden="true" />
                    <span>+ Bentuk</span>
                  </button>
                  <button
                    type="button"
                    className="s5-canva-chip-btn"
                    onClick={() => handleAddShapeElement('line')}
                  >
                    <Minus size={13} aria-hidden="true" />
                    <span>+ Garis</span>
                  </button>
                  <button
                    type="button"
                    className="s5-canva-chip-btn"
                    onClick={() => handleAddUtilityElement('qrcode')}
                  >
                    <QrCode size={13} aria-hidden="true" />
                    <span>+ QR / Barcode</span>
                  </button>
                  <label className="s5-canva-chip-btn s5-file-trigger-label">
                    <ImagePlus size={13} aria-hidden="true" />
                    <span>+ Gambar</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="s5-sr-only"
                      onChange={(e) => void handleUploadStickerImage(e)}
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Interactive Card Canvas */}
            <div className="s5-studio-canvas-frame" data-lenis-prevent="true">
              <CardStudioCanvas
                elements={activeElements}
                side={historyState.activeSide}
                context={{
                  recipient: activeRecipient,
                  customization,
                  institutionProfile,
                  academicYear: state.settings.academicYear || '2026/2027',
                }}
                backgroundUrl={
                  historyState.activeSide === 'back'
                    ? customization.backBackgroundUrl
                    : customization.frontBackgroundUrl
                }
                interactive
                selectedElementId={historyState.selectedElementId}
                zoomScaleMultiplier={stageZoom === 'fit' ? 1 : stageZoom / 0.55}
                maxStageHeightPx={isMobileViewport ? 310 : 540}
                exportDomId={
                  historyState.activeSide === 'back'
                    ? 'sakala-studio-export-back'
                    : 'sakala-studio-export-front'
                }
                onSelectElement={(elementId) =>
                  dispatchHistory({ type: 'SELECT_ELEMENT', elementId })
                }
                onLiveElementsChange={(elements) =>
                  dispatchHistory({
                    type: 'LIVE_UPDATE_ELEMENTS',
                    side: historyState.activeSide,
                    elements,
                  })
                }
                onCommitElementsBeforeChange={(previousElements) =>
                  dispatchHistory({
                    type: 'PUSH_SNAPSHOT',
                    snapshot: {
                      frontElements:
                        historyState.activeSide === 'front'
                          ? previousElements
                          : historyState.present.frontElements,
                      backElements:
                        historyState.activeSide === 'back'
                          ? previousElements
                          : historyState.present.backElements,
                    },
                  })
                }
                onInlineTextCommit={handleInlineTextCommit}
              />
            </div>

            <div className="s5-stage-caption-row">
              <span className="s5-stage-spec-badge">
                {activeTemplateDef.name} · {canvasDims.width}×{canvasDims.height} px (300 DPI)
              </span>

              <div className="s5-stage-right-tools">
                <div className="s5-nudge-step-toggle" role="group" aria-label="Zoom Kanvas">
                  {(['fit', 0.75, 1, 1.25] as const).map((z) => (
                    <button
                      key={String(z)}
                      type="button"
                      className={stageZoom === z ? 'is-active' : ''}
                      onClick={() => setStageZoom(z)}
                    >
                      {z === 'fit' ? 'Fit' : `${Math.round(z * 100)}%`}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="s5-stage-flip-btn"
                  onClick={() =>
                    dispatchHistory({
                      type: 'SET_SIDE',
                      side: historyState.activeSide === 'front' ? 'back' : 'front',
                    })
                  }
                >
                  <FlipHorizontal2 size={14} aria-hidden="true" />
                  <span>
                    {historyState.activeSide === 'front' ? 'Balik ke Belakang' : 'Lihat Depan'}
                  </span>
                </button>
                {isMobileViewport && (
                  <button
                    type="button"
                    className={`s5-stage-flip-btn s5-mobile-pin-btn ${mobileStagePinned ? 'is-active' : ''}`}
                    aria-pressed={mobileStagePinned}
                    onClick={() => setMobileStagePinned((v) => !v)}
                  >
                    <span>{mobileStagePinned ? 'Lepas Pratinjau' : 'Sematkan Pratinjau'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* SmartPhotoFrame Crop & Face Focus Sliders (appears when portrait element clicked) */}
            {isSelectedRecipientPhoto && (
              <div className="s5-photo-crop-drawer">
                <div className="s5-photo-crop-head">
                  <strong>
                    <Camera size={14} aria-hidden="true" /> Fokus Wajah & Zoom ({activeRecipient.fullName})
                  </strong>
                  <button
                    type="button"
                    className="s5-mini-link-btn"
                    onClick={() => handleUpdateActivePhotoCrop({ ...DEFAULT_PHOTO_CROP })}
                  >
                    Reset Fokus
                  </button>
                </div>
                <div className="s5-photo-crop-sliders">
                  <label>
                    <span>Zoom ({(activeRecipient.photoCrop?.zoom ?? 1).toFixed(2)}x)</span>
                    <input
                      type="range"
                      min={1}
                      max={2.6}
                      step={0.05}
                      value={activeRecipient.photoCrop?.zoom ?? 1}
                      onChange={(e) =>
                        handleUpdateActivePhotoCrop({ zoom: Number(e.target.value) })
                      }
                    />
                  </label>
                  <label>
                    <span>Geser Horizontal ({activeRecipient.photoCrop?.posX ?? 50}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={activeRecipient.photoCrop?.posX ?? 50}
                      onChange={(e) =>
                        handleUpdateActivePhotoCrop({ posX: Number(e.target.value) })
                      }
                    />
                  </label>
                  <label>
                    <span>Geser Vertikal ({activeRecipient.photoCrop?.posY ?? 20}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={activeRecipient.photoCrop?.posY ?? 20}
                      onChange={(e) =>
                        handleUpdateActivePhotoCrop({ posY: Number(e.target.value) })
                      }
                    />
                  </label>
                </div>
              </div>
            )}

            {/* Precision Nudge D-Pad (Ergonomic on Mobile & Desktop when an element is selected) */}
            {selectedElement && !selectedElement.locked && (
              <div className="s5-nudge-dpad-bar">
                <div className="s5-nudge-info">
                  <strong>{selectedElement.label || selectedElement.id}</strong>
                  <span className="s5-tnum">
                    X:{selectedElement.x} Y:{selectedElement.y} · {selectedElement.width}×
                    {selectedElement.height}px · {selectedElement.rotation}°
                  </span>
                </div>
                <div className="s5-nudge-controls">
                  <div className="s5-nudge-step-toggle" role="group" aria-label="Langkah geser">
                    <button
                      type="button"
                      className={nudgeStep === 1 ? 'is-active' : ''}
                      onClick={() => setNudgeStep(1)}
                    >
                      1px
                    </button>
                    <button
                      type="button"
                      className={nudgeStep === 5 ? 'is-active' : ''}
                      onClick={() => setNudgeStep(5)}
                    >
                      5px
                    </button>
                  </div>
                  <div className="s5-nudge-arrows">
                    <button
                      type="button"
                      aria-label="Geser kiri"
                      onClick={() => handleNudgeSelected(-nudgeStep, 0)}
                    >
                      <ArrowLeft size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label="Geser atas"
                      onClick={() => handleNudgeSelected(0, -nudgeStep)}
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label="Geser bawah"
                      onClick={() => handleNudgeSelected(0, nudgeStep)}
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label="Geser kanan"
                      onClick={() => handleNudgeSelected(nudgeStep, 0)}
                    >
                      <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </Card>
        </div>

        {/* RIGHT (Desktop) / BOTTOM-SHEET (Mobile): 5-Tab Studio Inspector */}
        <div className="s5-studio-bottom-sheet">
          <div className="s5-studio-tabs" role="tablist" aria-label="Panel Kontrol Card Studio">
            {(
              [
                { id: 'template', label: 'Template', icon: CreditCard },
                { id: 'recipients', label: 'Identitas Global', icon: Users },
                { id: 'inspector', label: 'Elemen & Tambah', icon: Sliders },
                { id: 'institution', label: 'Lembaga', icon: Building2 },
                { id: 'export', label: 'Ekspor', icon: Printer },
              ] as const
            ).map((tab, idx, arr) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(node) => {
                    studioTabRefs.current[tab.id] = node;
                  }}
                  id={`s5-studio-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  tabIndex={isActive ? 0 : -1}
                  aria-selected={isActive}
                  aria-controls="s5-studio-tabpanel"
                  className={`s5-studio-tab-btn ${isActive ? 'is-active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => {
                    let targetIdx: number | null = null;
                    if (e.key === 'ArrowRight') targetIdx = (idx + 1) % arr.length;
                    else if (e.key === 'ArrowLeft') targetIdx = (idx - 1 + arr.length) % arr.length;
                    else if (e.key === 'Home') targetIdx = 0;
                    else if (e.key === 'End') targetIdx = arr.length - 1;
                    if (targetIdx !== null) {
                      e.preventDefault();
                      const nextTab = arr[targetIdx]!;
                      setActiveTab(nextTab.id);
                      studioTabRefs.current[nextTab.id]?.focus();
                    }
                  }}
                >
                  <Icon size={14} aria-hidden="true" />
                  <span>{tab.label}</span>
                  {tab.id === 'export' && preflightErrors.length > 0 && (
                    <span className="s5-tab-alert-dot" aria-label="Ada catatan pre-flight" />
                  )}
                </button>
              );
            })}
          </div>

          <Card className="s5-studio-panel-card" data-lenis-inline-scroll="true">
            <div
              role="tabpanel"
              id="s5-studio-tabpanel"
              aria-labelledby={`s5-studio-tab-${activeTab}`}
            >
            {/* TAB 1: TEMPLATE PRESETS & CUSTOM DESIGNS */}
            {activeTab === 'template' && (
              <div className="s5-studio-panel-stack">
                {/* Curated 6 Uploaded Madrasah Templates */}
                <div className="s5-studio-subbox">
                  <div className="s5-panel-section-head">
                    <div>
                      <h4>Koleksi Template Unggahan Madrasah (6 Desain Resmi)</h4>
                      <p>
                        Portrait &amp; Landscape siap cetak dengan QR, barcode, dan tata tertib.
                      </p>
                    </div>
                  </div>

                  <div className="s5-template-gallery-grid">
                    {UPLOADED_MADRASAH_TEMPLATES.map((tpl) => {
                      const isSelected = customization.templateId === tpl.id;
                      const previewOrientation = tpl.defaultOrientation;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          aria-pressed={isSelected}
                          className={`s5-template-card-btn ${isSelected ? 'is-selected' : ''}`}
                          onClick={() => handleSelectPresetTemplate(tpl.id)}
                        >
                          <div className="s5-template-thumb-stage">
                            <div className="s5-template-thumb-center">
                              <CardVisualRenderer
                                recipient={activeRecipient}
                                customization={{
                                  ...customization,
                                  templateId: tpl.id,
                                  orientation: previewOrientation,
                                  paletteId: isSelected
                                    ? customization.paletteId
                                    : tpl.defaultPaletteId,
                                  customPrimaryHex: isSelected
                                    ? customization.customPrimaryHex
                                    : undefined,
                                  frontBackgroundUrl: '',
                                }}
                                settings={state.settings}
                                institutionProfile={institutionProfile}
                                side="front"
                                fixedScale={previewOrientation === 'landscape' ? 0.19 : 0.145}
                              />
                            </div>
                          </div>
                          <div className="s5-template-card-meta">
                            <div className="s5-template-card-title-row">
                              <strong>{tpl.name}</strong>
                              {isSelected && <Check size={14} aria-hidden="true" />}
                            </div>
                            <span className="s5-template-style-tag">{tpl.styleTag}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Dynamic Palette Switcher (Crimson & Gold vs SAKALA Deep Emerald, etc.) */}
                  <div className="s5-palette-row" style={{ marginTop: '6px' }}>
                    <span className="s5-field-inline-label">Palet Warna:</span>
                    {CARD_COLOR_PALETTES.map((p) => {
                      const isPalSelected =
                        customization.paletteId === p.id && !customization.customPrimaryHex;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          aria-pressed={isPalSelected}
                          className={`s5-palette-chip ${isPalSelected ? 'is-selected' : ''}`}
                          onClick={() =>
                            setCustomization((prev) => ({
                              ...prev,
                              paletteId: p.id,
                              customPrimaryHex: undefined,
                            }))
                          }
                        >
                          <span
                            className="s5-palette-dot"
                            style={{ backgroundColor: p.primary }}
                          />
                          <span>{p.name}</span>
                        </button>
                      );
                    })}
                    <label className="s5-palette-custom-input" title="Pilih warna aksen kustom">
                      <span>Kustom</span>
                      <input
                        type="color"
                        aria-label="Warna aksen kustom kartu"
                        value={
                          customization.customPrimaryHex?.startsWith('#')
                            ? customization.customPrimaryHex
                            : '#7B0E20'
                        }
                        onChange={(e) =>
                          setCustomization((prev) => ({
                            ...prev,
                            customPrimaryHex: e.target.value,
                          }))
                        }
                      />
                    </label>
                  </div>
                </div>

                <details
                  className="s5-studio-subbox s5-studio-subbox-details"
                  open={showExtraPresets}
                  onToggle={(e) => setShowExtraPresets(e.currentTarget.open)}
                >
                  <summary className="s5-panel-section-head s5-details-summary">
                    <div>
                      <h4>8 Preset Desain Tambahan (CR-80 300 DPI)</h4>
                      <p>Gaya grafis alternatif yang siap disesuaikan di kanvas.</p>
                    </div>
                    <span className="s5-canva-chip-btn">
                      <span>{showExtraPresets ? 'Sembunyikan' : 'Tampilkan 8 Preset'}</span>
                      <ChevronDown
                        size={14}
                        aria-hidden="true"
                        className={`s5-chevron-toggle ${showExtraPresets ? 'is-open' : ''}`}
                      />
                    </span>
                  </summary>

                  <div className="s5-template-gallery-grid">
                    {CARD_TEMPLATES.map((tpl) => {
                      const isSelected = customization.templateId === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          aria-pressed={isSelected}
                          className={`s5-template-card-btn ${isSelected ? 'is-selected' : ''}`}
                          onClick={() => handleSelectPresetTemplate(tpl.id)}
                        >
                          <div className="s5-template-thumb-stage">
                            <div className="s5-template-thumb-center">
                              <CardVisualRenderer
                                recipient={activeRecipient}
                                customization={{
                                  ...customization,
                                  templateId: tpl.id,
                                  orientation: customization.orientation,
                                  frontBackgroundUrl: '',
                                }}
                                settings={state.settings}
                                institutionProfile={institutionProfile}
                                side="front"
                                fixedScale={customization.orientation === 'landscape' ? 0.19 : 0.145}
                              />
                            </div>
                          </div>
                          <div className="s5-template-card-meta">
                            <div className="s5-template-card-title-row">
                              <strong>{tpl.name}</strong>
                              {isSelected && <Check size={14} aria-hidden="true" />}
                            </div>
                            <span className="s5-template-style-tag">{tpl.styleTag}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </details>

                {/* Upload Desain Sendiri (Canva / CorelDRAW / Photoshop) */}
                <div className="s5-studio-subbox">
                  <div className="s5-panel-section-head">
                    <div>
                      <h4>Upload Desain Sendiri (Canva / Corel / PS)</h4>
                      <p>
                        Unggah gambar latar WebP/PNG/JPG lalu atur elemen data di atasnya.
                      </p>
                    </div>
                  </div>
                  <div className="s5-dual-upload-row">
                    <label className="button button-secondary s5-file-trigger-label">
                      <Upload size={14} aria-hidden="true" />
                      <span>Background Depan</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="s5-sr-only"
                        onChange={(e) => void handleCustomBgUpload(e, 'front')}
                      />
                    </label>
                    {customization.frontBackgroundUrl && (
                      <Button
                        size="sm"
                        variant="quiet"
                        icon={Trash2}
                        onClick={() =>
                          setCustomization((prev) => ({ ...prev, frontBackgroundUrl: '' }))
                        }
                      >
                        Hapus Depan
                      </Button>
                    )}

                    <label className="button button-secondary s5-file-trigger-label">
                      <Upload size={14} aria-hidden="true" />
                      <span>Background Belakang</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="s5-sr-only"
                        onChange={(e) => void handleCustomBgUpload(e, 'back')}
                      />
                    </label>
                    {customization.backBackgroundUrl && (
                      <Button
                        size="sm"
                        variant="quiet"
                        icon={Trash2}
                        onClick={() =>
                          setCustomization((prev) => ({ ...prev, backBackgroundUrl: '' }))
                        }
                      >
                        Hapus Belakang
                      </Button>
                    )}
                  </div>
                </div>

                {/* Saved Custom Templates from Neon */}
                {savedTemplates.length > 0 && (
                  <div className="s5-studio-subbox">
                    <div className="s5-panel-section-head">
                      <div>
                        <h4>Template Kustom Tersimpan di Neon ({savedTemplates.length})</h4>
                      </div>
                    </div>
                    <div className="s5-saved-template-list">
                      {savedTemplates.map((tpl) => (
                        <div key={tpl.id} className="s5-saved-template-row">
                          <button
                            type="button"
                            className="s5-saved-tpl-load-btn"
                            onClick={() => handleLoadSavedTemplate(tpl)}
                          >
                            <strong>{tpl.name}</strong>
                            <span>
                              {tpl.orientation} · {tpl.roleCategory} · {tpl.styleTag}
                            </span>
                          </button>
                          <button
                            type="button"
                            className="s5-icon-danger-btn"
                            aria-label={`Hapus template ${tpl.name}`}
                            onClick={() => void handleDeleteSavedTemplate(tpl.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Card Texts & Rules */}
                <div className="s5-studio-subbox">
                  <div className="s5-panel-section-head">
                    <div>
                      <h4>Teks Utama & Tata Tertib Belakang</h4>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={Sparkles}
                      disabled={aiRulesBusy}
                      onClick={() => void handleAiGenerateRules()}
                    >
                      {aiRulesBusy ? 'Menyusun…' : 'Susun Tata Tertib AI'}
                    </Button>
                  </div>
                  <div className="s5-form-two-col">
                    <label className="field">
                      <span>Judul Kartu</span>
                      <input
                        value={customization.cardTitle}
                        onChange={(e) =>
                          setCustomization((prev) => ({ ...prev, cardTitle: e.target.value }))
                        }
                      />
                    </label>
                    <label className="field">
                      <span>Subjudul / Nama Program</span>
                      <input
                        value={customization.eventSubtitle}
                        onChange={(e) =>
                          setCustomization((prev) => ({ ...prev, eventSubtitle: e.target.value }))
                        }
                      />
                    </label>
                    <label className="field">
                      <span>Masa Berlaku</span>
                      <input
                        value={customization.validUntil}
                        onChange={(e) =>
                          setCustomization((prev) => ({ ...prev, validUntil: e.target.value }))
                        }
                      />
                    </label>
                    <label className="field">
                      <span>Tempat & Tanggal Terbit</span>
                      <input
                        value={customization.issuePlaceDate}
                        onChange={(e) =>
                          setCustomization((prev) => ({ ...prev, issuePlaceDate: e.target.value }))
                        }
                      />
                    </label>
                    <label className="field">
                      <span>Motto / Slogan Kartu</span>
                      <input
                        value={customization.mottoText ?? ''}
                        placeholder="Berilmu · Berakhlak · Berprestasi"
                        onChange={(e) =>
                          setCustomization((prev) => ({ ...prev, mottoText: e.target.value }))
                        }
                      />
                    </label>
                    <label className="field">
                      <span>Website Sekolah (Footer Belakang)</span>
                      <input
                        value={customization.websiteUrl ?? ''}
                        placeholder="www.madrasah.sch.id"
                        onChange={(e) =>
                          setCustomization((prev) => ({ ...prev, websiteUrl: e.target.value }))
                        }
                      />
                    </label>
                  </div>

                  <div className="s5-toggle-row">
                    <label className="s5-toggle-check">
                      <input
                        type="checkbox"
                        checked={customization.showQrCode}
                        onChange={(e) =>
                          setCustomization((prev) => ({ ...prev, showQrCode: e.target.checked }))
                        }
                      />
                      <span>Tampilkan QR Verifikasi</span>
                    </label>
                    <label className="s5-toggle-check">
                      <input
                        type="checkbox"
                        checked={customization.showSignature}
                        onChange={(e) =>
                          setCustomization((prev) => ({ ...prev, showSignature: e.target.checked }))
                        }
                      />
                      <span>Tampilkan TTD & Stempel</span>
                    </label>
                    <label className="s5-toggle-check">
                      <input
                        type="checkbox"
                        checked={customization.showBackSide}
                        onChange={(e) =>
                          setCustomization((prev) => ({ ...prev, showBackSide: e.target.checked }))
                        }
                      />
                      <span>Cetak Sisi Belakang (Dupleks)</span>
                    </label>
                    <label className="s5-toggle-check">
                      <input
                        type="checkbox"
                        checked={customization.showLanyardSlot !== false}
                        onChange={(e) =>
                          setCustomization((prev) => ({
                            ...prev,
                            showLanyardSlot: e.target.checked,
                          }))
                        }
                      />
                      <span>Lubang Lanyard Atas</span>
                    </label>
                  </div>

                  <label className="field" style={{ marginTop: '8px' }}>
                    <span>Butir Tata Tertib Belakang (1 baris = 1 poin)</span>
                    <textarea
                      rows={3}
                      value={customization.backRules.join('\n')}
                      onChange={(e) =>
                        setCustomization((prev) => ({
                          ...prev,
                          backRules: e.target.value.split('\n'),
                        }))
                      }
                    />
                  </label>
                </div>
              </div>
            )}

            {/* TAB 2: GLOBAL IDENTITY CENTER & BULK PHOTO AUTO-MATCH */}
            {activeTab === 'recipients' && (
              <div className="s5-studio-panel-stack">
                <div className="s5-studio-subbox">
                  <div className="s5-panel-section-head">
                    <div>
                      <h4>Pusat Identitas Kartu Global</h4>
                      <p>
                        Pilih pemegang kartu dari data Neon, guru, panitia, atau tambah manual.
                      </p>
                    </div>
                    <div className="s5-mini-btn-row">
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={Sparkles}
                        onClick={() => setAiRosterModalOpen(true)}
                      >
                        Impor WA
                      </Button>
                      <Button
                        size="sm"
                        icon={Plus}
                        onClick={() =>
                          setGlobalModalState({
                            mode: 'create',
                            initial: null,
                          })
                        }
                      >
                        Tambah Identitas
                      </Button>
                    </div>
                  </div>

                  <div className="s5-palette-row">
                    {(
                      [
                        { id: 'all', label: `Semua (${unifiedEntries.length})` },
                        { id: 'student', label: 'Pelajar' },
                        { id: 'participant', label: 'Peserta Ujian' },
                        { id: 'committee', label: 'Panitia' },
                        { id: 'teacher', label: 'Guru' },
                        { id: 'other', label: 'Lainnya' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={identityFilter === item.id}
                        className={`s5-palette-chip ${
                          identityFilter === item.id ? 'is-selected' : ''
                        }`}
                        onClick={() => setIdentityFilter(item.id)}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  <div className="s5-form-two-col">
                    <label className="field">
                      <span>Cari Nama / NISN / No. Peserta</span>
                      <input
                        placeholder="Ketik nama, nomor kartu, atau ruang…"
                        value={recipientSearch}
                        onChange={(e) => setRecipientSearch(e.target.value)}
                      />
                    </label>

                    {(identityFilter === 'all' || identityFilter === 'student') && (
                      <label className="field">
                        <span>Filter Kelas</span>
                        <select
                          value={classFilter}
                          onChange={(e) => setClassFilter(e.target.value)}
                        >
                          <option value="all">Semua Kelas</option>
                          {state.classes
                            .filter((c) => c.isActive)
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                Kelas {c.name}
                              </option>
                            ))}
                        </select>
                      </label>
                    )}
                  </div>
                </div>

                {/* Recipient Selection Checklist */}
                <div className="s5-studio-subbox">
                  <div className="s5-panel-section-head">
                    <strong>
                      Daftar Cetak Terpilih ({selectedRecipientIds.length} / {availableRecipients.length})
                    </strong>
                    <div className="s5-mini-btn-row">
                      <button
                        type="button"
                        className="s5-mini-link-btn"
                        onClick={() =>
                          setSelectedRecipientIds(availableRecipients.map((r) => r.id))
                        }
                      >
                        Pilih Semua
                      </button>
                      <button
                        type="button"
                        className="s5-mini-link-btn"
                        onClick={() => setSelectedRecipientIds([])}
                      >
                        Kosongkan
                      </button>
                    </div>
                  </div>

                  <div className="s5-recipient-checklist" data-lenis-prevent="true">
                    {availableRecipients.map((rec) => {
                      const checked = selectedRecipientIds.includes(rec.id);
                      const isActive = activeRecipient.id === rec.id;
                      return (
                        <div
                          key={rec.id}
                          className={`s5-recipient-row ${checked ? 'is-checked' : ''} ${
                            isActive ? 'is-active-preview' : ''
                          }`}
                        >
                          <label className="s5-recipient-row-check">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedRecipientIds((prev) =>
                                  prev.includes(rec.id)
                                    ? prev.filter((id) => id !== rec.id)
                                    : [...prev, rec.id]
                                )
                              }
                            />
                            <div className="s5-recipient-row-text">
                              <strong>{rec.fullName}</strong>
                              <span>
                                {rec.badgeText} · {rec.primaryIdLabel}: {rec.primaryIdValue}
                                {rec.examRoomOrPost ? ` · ${rec.examRoomOrPost}` : ''}
                                {!rec.photoDataUrl ? ' · Tanpa Foto' : ' · Ada Foto'}
                              </span>
                            </div>
                          </label>
                          <div className="s5-mini-btn-row">
                            <button
                              type="button"
                              className="s5-mini-link-btn"
                              onClick={() => handleOpenEditIdentity(rec.id)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="s5-mini-link-btn"
                              onClick={() => {
                                if (!checked) {
                                  setSelectedRecipientIds((prev) => [...prev, rec.id]);
                                }
                                handleSelectDropdownIdentity(rec.id);
                              }}
                            >
                              {isActive ? 'Aktif' : 'Pratinjau'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Bulk Photo Auto-Match inside Studio */}
                {students.length > 0 && (
                  <div className="s5-studio-subbox">
                    <div className="s5-panel-section-head">
                      <div>
                        <h4>Auto-Match Upload Foto Massal (WebP)</h4>
                        <p>
                          Pilih banyak file foto (nama file berisi NISN/NIS/Nama) untuk dicocokkan
                          & disimpan ke Neon.
                        </p>
                      </div>
                      <label className="button button-secondary s5-file-trigger-label">
                        <ImagePlus size={14} aria-hidden="true" />
                        <span>Pilih Foto…</span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          className="s5-sr-only"
                          onChange={handleStudioBulkPhotoPick}
                        />
                      </label>
                    </div>

                    {photoMatches.length > 0 && (
                      <div className="s5-bulk-match-summary">
                        <p>
                          {photoMatches.filter((m) => m.matchedStudentId).length} dari{' '}
                          {photoMatches.length} foto otomatis cocok dengan siswa.
                        </p>
                        <Button
                          size="sm"
                          icon={Save}
                          disabled={uploadingBulkPhotos}
                          onClick={() => void handleCommitStudioBulkPhotos()}
                        >
                          {uploadingBulkPhotos
                            ? 'Mengompres & Mengunggah…'
                            : 'Kompres WebP & Simpan ke Neon'}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: CANVA ELEMENT STUDIO BUILDER, PROPERTIES & LAYERS */}
            {activeTab === 'inspector' && (
              <div className="s5-studio-panel-stack">
                {/* Tambah Kata Baru, Elemen & Sisipkan Field Identitas */}
                <div className="s5-studio-subbox">
                  <div className="s5-panel-section-head">
                    <div>
                      <h4>Tambah Kata, Elemen & Field Identitas</h4>
                      <p>
                        Tambahkan kata bebas, bentuk, garis, foto, atau field identitas ke sisi{' '}
                        <strong>{historyState.activeSide === 'front' ? 'Depan' : 'Belakang'}</strong>.
                      </p>
                    </div>
                  </div>

                  <div className="s5-add-word-row">
                    <input
                      placeholder="Ketik kata / kalimat baru…"
                      value={newWordText}
                      onChange={(e) => setNewWordText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddNewWordText();
                        }
                      }}
                    />
                    <Button size="sm" icon={Type} onClick={() => handleAddNewWordText()}>
                      + Kata Baru
                    </Button>
                  </div>

                  <div className="s5-canva-gallery-grid">
                    <button
                      type="button"
                      className="s5-canva-gallery-btn"
                      onClick={() => handleAddShapeElement('badge')}
                    >
                      <IdCard size={14} /> Label / Badge
                    </button>
                    <button
                      type="button"
                      className="s5-canva-gallery-btn"
                      onClick={() => handleAddShapeElement('rect')}
                    >
                      <Shapes size={14} /> Kotak Bentuk
                    </button>
                    <button
                      type="button"
                      className="s5-canva-gallery-btn"
                      onClick={() => handleAddShapeElement('circle')}
                    >
                      <Shapes size={14} /> Lingkaran
                    </button>
                    <button
                      type="button"
                      className="s5-canva-gallery-btn"
                      onClick={() => handleAddShapeElement('line')}
                    >
                      <Minus size={14} /> Garis Pemisah
                    </button>
                    <button
                      type="button"
                      className="s5-canva-gallery-btn"
                      onClick={() => handleAddUtilityElement('photo')}
                    >
                      <Camera size={14} /> Bingkai Foto
                    </button>
                    <button
                      type="button"
                      className="s5-canva-gallery-btn"
                      onClick={() => handleAddUtilityElement('qrcode')}
                    >
                      <QrCode size={14} /> QR Code
                    </button>
                    <button
                      type="button"
                      className="s5-canva-gallery-btn"
                      onClick={() => handleAddUtilityElement('barcode')}
                    >
                      <CreditCard size={14} /> Barcode ID
                    </button>
                    <button
                      type="button"
                      className="s5-canva-gallery-btn"
                      onClick={() => handleAddUtilityElement('biodata')}
                    >
                      <Users size={14} /> Blok Biodata
                    </button>
                  </div>

                  <div>
                    <span className="s5-field-inline-label" style={{ display: 'block', marginBottom: '6px' }}>
                      Sisipkan Field Identitas Global ke Kartu:
                    </span>
                    <div className="s5-palette-row">
                      {(
                        [
                          { key: 'fullName', label: 'Nama Lengkap', sample: 'Nama Lengkap' },
                          { key: 'primaryIdLine', label: 'Nomor ID/NISN', sample: 'NISN · 012345' },
                          { key: 'className', label: 'Kelas / Unit', sample: '7A' },
                          { key: 'birthLine', label: 'Tempat/Tgl Lahir', sample: 'Depok, 12 Agt 2013' },
                          { key: 'bloodType', label: 'Gol. Darah', sample: 'O' },
                          { key: 'examRoomOrPost', label: 'Ruang / Pos', sample: 'Ruang 04' },
                          { key: 'sessionOrShift', label: 'Sesi / Shift', sample: 'Sesi 1' },
                          { key: 'guardianLine', label: 'Wali / PJ', sample: 'H. Sulaiman' },
                          { key: 'guardianPhone', label: 'No. HP Wali', sample: '0812xxxx' },
                          { key: 'validUntil', label: 'Masa Berlaku', sample: 'Juni 2027' },
                        ] as const
                      ).map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          className="s5-palette-chip"
                          onClick={() =>
                            handleAddIdentityFieldSnippet(item.key, item.label, item.sample)
                          }
                        >
                          + {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {selectedElement ? (
                  <div className="s5-studio-subbox">
                    <div className="s5-panel-section-head">
                      <div>
                        <h4>Properti Detail: {selectedElement.label || selectedElement.id}</h4>
                        <p className="s5-tnum">
                          Jenis elemen: {selectedElement.type} · Urutan lapisan: {selectedElement.zIndex}
                        </p>
                      </div>
                      <div className="s5-mini-btn-row">
                        <Button
                          size="sm"
                          variant="quiet"
                          icon={Copy}
                          onClick={handleDuplicateSelected}
                        >
                          Duplikat
                        </Button>
                        <Button
                          size="sm"
                          variant="quiet"
                          icon={selectedElement.locked ? Unlock : Lock}
                          onClick={() =>
                            patchSelectedElement({ locked: !selectedElement.locked })
                          }
                        >
                          {selectedElement.locked ? 'Buka Kunci' : 'Kunci'}
                        </Button>
                        <Button
                          size="sm"
                          variant="quiet"
                          icon={selectedElement.hidden ? Eye : EyeOff}
                          onClick={() =>
                            patchSelectedElement({ hidden: !selectedElement.hidden })
                          }
                        >
                          {selectedElement.hidden ? 'Tampilkan' : 'Sembunyikan'}
                        </Button>
                      </div>
                    </div>

                    {(selectedElement.type === 'text' || selectedElement.type === 'badge') && (
                      <label className="field">
                        <span>Teks / Konten (Atau klik ganda langsung di kanvas)</span>
                        <textarea
                          rows={2}
                          value={selectedElement.content}
                          onChange={(e) =>
                            patchSelectedElement({ content: e.target.value })
                          }
                        />
                      </label>
                    )}

                    <div className="s5-form-two-col">
                      <label className="field">
                        <span>Posisi X (px)</span>
                        <input
                          type="number"
                          value={selectedElement.x}
                          onChange={(e) =>
                            patchSelectedElement({ x: Number(e.target.value) || 0 })
                          }
                        />
                      </label>
                      <label className="field">
                        <span>Posisi Y (px)</span>
                        <input
                          type="number"
                          value={selectedElement.y}
                          onChange={(e) =>
                            patchSelectedElement({ y: Number(e.target.value) || 0 })
                          }
                        />
                      </label>
                      <label className="field">
                        <span>Lebar (px{selectedElement.type === 'qrcode' ? ', min 90' : ''})</span>
                        <input
                          type="number"
                          min={selectedElement.type === 'qrcode' ? 90 : 20}
                          value={selectedElement.width}
                          onChange={(e) =>
                            patchSelectedElement({ width: Number(e.target.value) || 90 })
                          }
                        />
                      </label>
                      <label className="field">
                        <span>Tinggi (px{selectedElement.type === 'qrcode' ? ', min 90' : ''})</span>
                        <input
                          type="number"
                          min={selectedElement.type === 'qrcode' ? 90 : 8}
                          value={selectedElement.height}
                          onChange={(e) =>
                            patchSelectedElement({ height: Number(e.target.value) || 90 })
                          }
                        />
                      </label>
                    </div>

                    {(selectedElement.type === 'text' || selectedElement.type === 'badge') && (
                      <div className="s5-form-two-col" style={{ marginTop: '8px' }}>
                        <label className="field">
                          <span>Jenis Font (16 Pilihan)</span>
                          <select
                            value={selectedElement.style.fontFamily || 'Plus Jakarta Sans'}
                            onChange={(e) =>
                              patchSelectedElement({
                                style: {
                                  fontFamily: e.target
                                    .value as CardElementSchema['style']['fontFamily'],
                                },
                              })
                            }
                          >
                            {CARD_FONT_OPTIONS.map((f) => (
                              <option key={f.value} value={f.value}>
                                {f.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="field">
                          <span>Ukuran Font (px)</span>
                          <input
                            type="number"
                            min={8}
                            max={96}
                            value={selectedElement.style.fontSize ?? 20}
                            onChange={(e) =>
                              patchSelectedElement({
                                style: { fontSize: Number(e.target.value) || 18 },
                              })
                            }
                          />
                        </label>
                        <label className="field">
                          <span>Warna Teks</span>
                          <input
                            type="color"
                            value={
                              selectedElement.style.color?.startsWith('#')
                                ? selectedElement.style.color
                                : '#0F2922'
                            }
                            onChange={(e) =>
                              patchSelectedElement({ style: { color: e.target.value } })
                            }
                          />
                        </label>
                        <label className="field">
                          <span>Jarak Baris (Line Height)</span>
                          <input
                            type="number"
                            min={0.9}
                            max={2.4}
                            step={0.05}
                            value={selectedElement.style.lineHeight ?? 1.24}
                            onChange={(e) =>
                              patchSelectedElement({
                                style: { lineHeight: Number(e.target.value) || 1.24 },
                              })
                            }
                          />
                        </label>
                        <label className="field">
                          <span>Perataan Vertikal</span>
                          <select
                            value={selectedElement.style.verticalAlign || 'middle'}
                            onChange={(e) =>
                              patchSelectedElement({
                                style: {
                                  verticalAlign: e.target.value as 'top' | 'middle' | 'bottom',
                                },
                              })
                            }
                          >
                            <option value="top">Atas</option>
                            <option value="middle">Tengah</option>
                            <option value="bottom">Bawah</option>
                          </select>
                        </label>
                        <label className="s5-toggle-check" style={{ alignSelf: 'end' }}>
                          <input
                            type="checkbox"
                            checked={selectedElement.style.wrapText === true}
                            onChange={(e) =>
                              patchSelectedElement({
                                style: { wrapText: e.target.checked },
                              })
                            }
                          />
                          <span>Wrap Teks (Turun Baris Otomatis)</span>
                        </label>
                      </div>
                    )}

                    {(selectedElement.type === 'shape' ||
                      selectedElement.type === 'badge' ||
                      selectedElement.type === 'photo') && (
                      <div className="s5-form-two-col" style={{ marginTop: '8px' }}>
                        <label className="field">
                          <span>Radius Sudut (px)</span>
                          <input
                            type="number"
                            min={0}
                            max={999}
                            value={
                              typeof selectedElement.style.borderRadius === 'number'
                                ? selectedElement.style.borderRadius
                                : 12
                            }
                            onChange={(e) =>
                              patchSelectedElement({
                                style: { borderRadius: Number(e.target.value) || 0 },
                              })
                            }
                          />
                        </label>
                        <label className="field">
                          <span>Warna Latar / Fill</span>
                          <input
                            type="color"
                            value={
                              selectedElement.style.backgroundColor?.startsWith('#')
                                ? selectedElement.style.backgroundColor
                                : '#064E3B'
                            }
                            onChange={(e) =>
                              patchSelectedElement({
                                style: { backgroundColor: e.target.value },
                              })
                            }
                          />
                        </label>
                      </div>
                    )}

                    {(selectedElement.type === 'biodata_list' ||
                      selectedElement.type === 'rules_list' ||
                      selectedElement.type === 'barcode') && (
                      <div className="s5-form-two-col" style={{ marginTop: '8px' }}>
                        {selectedElement.type === 'biodata_list' && (
                          <label className="field">
                            <span>Format Data Biodata</span>
                            <select
                              value={selectedElement.style.biodataVariant || 'full6'}
                              onChange={(e) =>
                                patchSelectedElement({
                                  style: {
                                    biodataVariant: e.target.value as NonNullable<
                                      CardElementStyle['biodataVariant']
                                    >,
                                  },
                                })
                              }
                            >
                              {BIODATA_VARIANT_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                        <label className="field">
                          <span>Ukuran Teks (px)</span>
                          <input
                            type="number"
                            min={11}
                            max={32}
                            value={selectedElement.style.fontSize ?? 19}
                            onChange={(e) =>
                              patchSelectedElement({
                                style: { fontSize: Number(e.target.value) || 18 },
                              })
                            }
                          />
                        </label>
                        {selectedElement.type === 'barcode' ? (
                          <label className="s5-toggle-check" style={{ alignSelf: 'end' }}>
                            <input
                              type="checkbox"
                              checked={selectedElement.style.showBarcodeText !== false}
                              onChange={(e) =>
                                patchSelectedElement({
                                  style: { showBarcodeText: e.target.checked },
                                })
                              }
                            />
                            <span>Tampilkan Kode Bawah Barcode</span>
                          </label>
                        ) : (
                          <label className="s5-toggle-check" style={{ alignSelf: 'end' }}>
                            <input
                              type="checkbox"
                              checked={selectedElement.style.showIcons !== false}
                              onChange={(e) =>
                                patchSelectedElement({
                                  style: { showIcons: e.target.checked },
                                })
                              }
                            />
                            <span>
                              {selectedElement.type === 'rules_list'
                                ? 'Nomor Lingkaran Aksentuasi'
                                : 'Ikon Baris Biodata'}
                            </span>
                          </label>
                        )}
                      </div>
                    )}

                    <div className="s5-form-two-col" style={{ marginTop: '8px' }}>
                      <label className="field">
                        <span>Rotasi ({selectedElement.rotation}°)</span>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          step={1}
                          value={selectedElement.rotation}
                          onChange={(e) =>
                            patchSelectedElement({ rotation: Number(e.target.value) })
                          }
                        />
                      </label>
                      <label className="field">
                        <span>Opasitas ({Math.round((selectedElement.style.opacity ?? 1) * 100)}%)</span>
                        <input
                          type="range"
                          min={10}
                          max={100}
                          step={5}
                          value={Math.round((selectedElement.style.opacity ?? 1) * 100)}
                          onChange={(e) =>
                            patchSelectedElement({
                              style: { opacity: Number(e.target.value) / 100 },
                            })
                          }
                        />
                      </label>
                    </div>
                  </div>
                ) : (
                  <div className="s5-studio-empty-hint">
                    <Layers size={18} aria-hidden="true" />
                    <span>
                      Klik elemen di kanvas (atau klik ganda teks untuk mengetik langsung), tarik
                      pegangan sudut/sisi, atau tambahkan kata & elemen baru di atas.
                    </span>
                  </div>
                )}

                <div className="s5-studio-subbox">
                  <div className="s5-panel-section-head">
                    <h4>Daftar Layer ({historyState.activeSide === 'front' ? 'Depan' : 'Belakang'})</h4>
                  </div>
                  <div className="s5-layer-list" data-lenis-prevent="true">
                    {[...activeElements]
                      .sort((a, b) => b.zIndex - a.zIndex)
                      .map((el) => {
                        const isSel = el.id === historyState.selectedElementId;
                        return (
                          <div
                            key={el.id}
                            className={`s5-layer-item ${isSel ? 'is-selected' : ''}`}
                          >
                            <button
                              type="button"
                              className="s5-layer-select-btn"
                              onClick={() =>
                                dispatchHistory({ type: 'SELECT_ELEMENT', elementId: el.id })
                              }
                            >
                              <span className="s5-layer-type-badge">{el.type}</span>
                              <strong>{el.label || el.id}</strong>
                            </button>
                            <div className="s5-layer-item-actions">
                              <button
                                type="button"
                                aria-label={`Toggle kunci ${el.label || el.id}`}
                                onClick={() =>
                                  dispatchHistory({
                                    type: 'UPDATE_ELEMENT',
                                    side: historyState.activeSide,
                                    elementId: el.id,
                                    patch: { locked: !el.locked },
                                  })
                                }
                              >
                                {el.locked ? <Lock size={13} /> : <Unlock size={13} />}
                              </button>
                              <button
                                type="button"
                                aria-label={`Toggle tampil ${el.label || el.id}`}
                                onClick={() =>
                                  dispatchHistory({
                                    type: 'UPDATE_ELEMENT',
                                    side: historyState.activeSide,
                                    elementId: el.id,
                                    patch: { hidden: !el.hidden },
                                  })
                                }
                              >
                                {el.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: INSTITUTION PROFILE & SIGNATURE/STAMP ASSETS */}
            {activeTab === 'institution' && (
              <div className="s5-studio-panel-stack">
                <div className="s5-studio-subbox">
                  <div className="s5-panel-section-head">
                    <div>
                      <h4>Profil Institusi & Pejabat Penandatangan</h4>
                      <p>
                        Data ini otomatis terpasang di semua kartu dan tersimpan permanen di basis data Neon PostgreSQL.
                      </p>
                    </div>
                  </div>

                  <div className="s5-form-two-col">
                    <label className="field">
                      <span>Nama Sekolah / Lembaga</span>
                      <input
                        value={institutionProfile.institutionName}
                        onChange={(e) =>
                          setInstitutionProfile((prev) => ({
                            ...prev,
                            institutionName: e.target.value,
                          }))
                        }
                      />
                    </label>
                    <label className="field">
                      <span>Sub-Header / Alamat Singkat</span>
                      <input
                        value={institutionProfile.subHeader}
                        onChange={(e) =>
                          setInstitutionProfile((prev) => ({
                            ...prev,
                            subHeader: e.target.value,
                          }))
                        }
                      />
                    </label>
                    <label className="field">
                      <span>Nama Kepala Sekolah / Ketua</span>
                      <input
                        value={institutionProfile.leaderName}
                        onChange={(e) =>
                          setInstitutionProfile((prev) => ({
                            ...prev,
                            leaderName: e.target.value,
                          }))
                        }
                      />
                    </label>
                    <label className="field">
                      <span>NIP / NPK Penandatangan</span>
                      <input
                        value={institutionProfile.leaderNip}
                        onChange={(e) =>
                          setInstitutionProfile((prev) => ({
                            ...prev,
                            leaderNip: e.target.value,
                          }))
                        }
                      />
                    </label>
                  </div>

                  <div className="s5-palette-row" style={{ marginTop: '10px' }}>
                    <span className="s5-field-inline-label">Aksen Tema Utama:</span>
                    {CARD_COLOR_PALETTES.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className={`s5-palette-chip ${
                          institutionProfile.accentColor === p.primary ? 'is-selected' : ''
                        }`}
                        onClick={() => {
                          setInstitutionProfile((prev) => ({ ...prev, accentColor: p.primary }));
                          setCustomization((prev) => ({
                            ...prev,
                            paletteId: p.id,
                            customPrimaryHex: undefined,
                          }));
                        }}
                      >
                        <span
                          className="s5-palette-dot"
                          style={{ backgroundColor: p.primary }}
                        />
                        <span>{p.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="s5-studio-subbox">
                  <div className="s5-panel-section-head">
                    <div>
                      <h4>Logo, Tanda Tangan & Stempel (WebP + Auto Multiply)</h4>
                      <p>
                        Scan tanda tangan dan stempel berlatar putih otomatis menyatu transparan di atas desain kartu.
                      </p>
                    </div>
                  </div>

                  <div className="s5-asset-upload-grid">
                    <div className="s5-asset-slot">
                      <div className="s5-asset-preview-box">
                        {institutionProfile.logoUrl ? (
                          <img src={institutionProfile.logoUrl} alt="Logo Institusi" />
                        ) : (
                          <span>Belum ada logo</span>
                        )}
                      </div>
                      <label className="button button-secondary button-sm s5-file-trigger-label">
                        <Upload size={13} />
                        <span>Unggah Logo</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="s5-sr-only"
                          onChange={(e) => void handleInstitutionAssetUpload(e, 'logoUrl')}
                        />
                      </label>
                    </div>

                    <div className="s5-asset-slot">
                      <div className="s5-asset-preview-box is-multiply">
                        {institutionProfile.signatureUrl ? (
                          <img src={institutionProfile.signatureUrl} alt="Tanda Tangan" />
                        ) : (
                          <span>Belum ada TTD</span>
                        )}
                      </div>
                      <label className="button button-secondary button-sm s5-file-trigger-label">
                        <Upload size={13} />
                        <span>Unggah TTD</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="s5-sr-only"
                          onChange={(e) => void handleInstitutionAssetUpload(e, 'signatureUrl')}
                        />
                      </label>
                    </div>

                    <div className="s5-asset-slot">
                      <div className="s5-asset-preview-box is-multiply">
                        {institutionProfile.stampUrl ? (
                          <img src={institutionProfile.stampUrl} alt="Stempel" />
                        ) : (
                          <span>Belum ada Stempel</span>
                        )}
                      </div>
                      <label className="button button-secondary button-sm s5-file-trigger-label">
                        <Upload size={13} />
                        <span>Unggah Stempel</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="s5-sr-only"
                          onChange={(e) => void handleInstitutionAssetUpload(e, 'stampUrl')}
                        />
                      </label>
                    </div>
                  </div>

                  <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'flex-end' }}>
                    <Button
                      icon={Save}
                      disabled={savingInstitution}
                      onClick={() => void handleSaveInstitutionProfile()}
                    >
                      {savingInstitution
                        ? 'Menyimpan ke Neon…'
                        : 'Simpan Profil Lembaga ke Neon'}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: PRE-FLIGHT QUALITY CHECK & 4 EXPORT OUTPUTS */}
            {activeTab === 'export' && (
              <div className="s5-studio-panel-stack">
                {/* Pre-Flight Quality Checker */}
                <div className="s5-preflight-card">
                  <div className="s5-preflight-head">
                    <div className="s5-preflight-status">
                      {preflightErrors.length === 0 && preflightWarnings.length === 0 ? (
                        <>
                          <CheckCircle2 size={18} color="#064E3B" aria-hidden="true" />
                          <div>
                            <strong>Pre-Flight Lulus Sempurna</strong>
                            <span>
                              Semua {exportRecipients.length} penerima & QR Code siap cetak 300 DPI.
                            </span>
                          </div>
                        </>
                      ) : (
                        <>
                          <AlertTriangle
                            size={18}
                            color={preflightErrors.length > 0 ? '#B91C1C' : '#B45309'}
                            aria-hidden="true"
                          />
                          <div>
                            <strong>
                              Pre-Flight: {preflightErrors.length} Kritis ·{' '}
                              {preflightWarnings.length} Peringatan
                            </strong>
                            <span>
                              Periksa kelengkapan foto/data atau ukuran QR sebelum mencetak massal.
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                    {preflightIssues.length > 0 && (
                      <button
                        type="button"
                        className="s5-mini-link-btn"
                        onClick={() => setShowPreflightDetails((v) => !v)}
                      >
                        {showPreflightDetails ? 'Tutup Detail' : 'Lihat Detail'}
                      </button>
                    )}
                  </div>

                  {showPreflightDetails && preflightIssues.length > 0 && (
                    <ul className="s5-preflight-list">
                      {preflightIssues.slice(0, 8).map((issue) => (
                        <li
                          key={issue.id}
                          className={issue.severity === 'error' ? 'is-error' : 'is-warning'}
                        >
                          <span>{issue.message}</span>
                          {issue.elementId && (
                            <button
                              type="button"
                              className="s5-mini-link-btn"
                              onClick={() => {
                                dispatchHistory({
                                  type: 'SELECT_ELEMENT',
                                  elementId: issue.elementId!,
                                });
                                setActiveTab('inspector');
                              }}
                            >
                              Pilih Elemen
                            </button>
                          )}
                        </li>
                      ))}
                      {preflightIssues.length > 8 && (
                        <li className="is-more">
                          +{preflightIssues.length - 8} catatan lainnya untuk daftar penerima aktif.
                        </li>
                      )}
                    </ul>
                  )}
                </div>

                {/* Output Options & Duplex Calibration */}
                <div className="s5-studio-subbox">
                  <div className="s5-panel-section-head">
                    <div>
                      <h4>Kalibrasi Cetak Bolak-Balik & Ukuran Fisik</h4>
                      <p>
                        Format aktif: <strong>{cardsPerA4Label}</strong> lengkap dengan{' '}
                        <em>crop marks</em> sudut.
                      </p>
                    </div>
                  </div>

                  <div className="s5-form-two-col">
                    <label className="field">
                      <span>Ukuran Fisik Kartu</span>
                      <select
                        value={customization.sizePreset}
                        onChange={(e) =>
                          setCustomization((prev) => ({
                            ...prev,
                            sizePreset: e.target.value as CardSizePreset,
                          }))
                        }
                      >
                        {(Object.keys(CARD_DIMENSIONS_MM) as CardSizePreset[]).map((key) => (
                          <option key={key} value={key}>
                            {CARD_DIMENSIONS_MM[key].label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="s5-form-two-col">
                      <label className="field">
                        <span>Geser Belakang X (mm)</span>
                        <input
                          type="number"
                          step={0.5}
                          min={-15}
                          max={15}
                          value={duplexOffsetX}
                          onChange={(e) => setDuplexOffsetX(Number(e.target.value) || 0)}
                        />
                      </label>
                      <label className="field">
                        <span>Geser Belakang Y (mm)</span>
                        <input
                          type="number"
                          step={0.5}
                          min={-15}
                          max={15}
                          value={duplexOffsetY}
                          onChange={(e) => setDuplexOffsetY(Number(e.target.value) || 0)}
                        />
                      </label>
                    </div>
                  </div>

                  {exportProgress && (
                    <div className="s5-export-progress-box">
                      <div className="s5-export-progress-text">
                        <span>{exportProgress.label}</span>
                        <span className="s5-tnum">
                          {exportProgress.done}/{exportProgress.total}
                        </span>
                      </div>
                      <div className="s5-export-progress-track">
                        <div
                          className="s5-export-progress-fill"
                          style={{
                            width: `${Math.round(
                              (exportProgress.done / Math.max(1, exportProgress.total)) * 100
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {/* 4 Export Actions */}
                  <div className="s5-export-actions-grid">
                    <Button
                      variant="secondary"
                      icon={Download}
                      disabled={exportingState !== null}
                      onClick={() => void handleDownloadSinglePng()}
                    >
                      {exportingState === 'png'
                        ? 'Merender PNG…'
                        : '1. Simpan PNG Satuan (300 DPI)'}
                    </Button>

                    <Button
                      variant="secondary"
                      icon={FileDown}
                      disabled={exportingState !== null}
                      onClick={() => void handleExportSinglePdf()}
                    >
                      {exportingState === 'single-pdf'
                        ? 'Menyusun PDF…'
                        : '2. Simpan PDF Satuan (CR80)'}
                    </Button>

                    <Button
                      variant="primary"
                      icon={Printer}
                      disabled={exportingState !== null || exportRecipients.length === 0}
                      onClick={() => void handleExportA4Bulk(false)}
                    >
                      {exportingState === 'a4-all'
                        ? 'Memproses A4…'
                        : `3. Cetak Massal A4 PDF (${exportRecipients.length} Kartu)`}
                    </Button>

                    <Button
                      variant="quiet"
                      icon={FileDown}
                      disabled={exportingState !== null || exportRecipients.length === 0}
                      onClick={() => void handleExportA4Bulk(true)}
                    >
                      {exportingState === 'a4-sample'
                        ? 'Menyiapkan Sampel…'
                        : 'Unduh 1 Halaman Sampel A4'}
                    </Button>
                  </div>
                </div>

                {/* Output 4: Save Custom Template to Neon */}
                <div className="s5-studio-subbox">
                  <div className="s5-panel-section-head">
                    <div>
                      <h4>4. Simpan Template Kustom ke Neon</h4>
                      <p>
                        Simpan susunan elemen, latar belakang kustom, dan orientasi saat ini ke pustaka template Neon.
                      </p>
                    </div>
                  </div>
                  <div className="s5-save-template-row">
                    <label className="field" style={{ flex: 1 }}>
                      <span className="s5-sr-only">Nama Template Kustom</span>
                      <input
                        placeholder="Mis. Kartu Pelajar MTs 2026 Edisi Emas"
                        value={customTemplateName}
                        onChange={(e) => setCustomTemplateName(e.target.value)}
                      />
                    </label>
                    <Button
                      icon={BookmarkPlus}
                      disabled={savingTemplate}
                      onClick={() => void handleSaveTemplateToNeon()}
                    >
                      {savingTemplate ? 'Menyimpan…' : 'Simpan Template ke Neon'}
                    </Button>
                  </div>
                </div>
              </div>
            )}
            </div>
          </Card>
        </div>
      </div>

      {/* Modal: AI Smart Roster Parse for Panitia / Peserta */}
      {aiRosterModalOpen && (
        <Modal
          title="AI Smart Impor Daftar Panitia / Peserta"
          subtitle="Tempel daftar nama mentah dari WhatsApp atau catatan, AI akan merapikannya ke tabel cetak"
          icon={Sparkles}
          onClose={() => setAiRosterModalOpen(false)}
        >
          <div className="s5-student-modal-body">
            <label className="field">
              <span>Tempel Teks Daftar Nama</span>
              <textarea
                rows={7}
                placeholder={'1. Ust. Hasan Basri - Ketua Panitia\n2. Siti Aminah - Sekretaris (PAN-02)'}
                value={aiRosterText}
                onChange={(e) => setAiRosterText(e.target.value)}
              />
            </label>
            <div className="modal-actions" style={{ justifyContent: 'flex-end', gap: '8px' }}>
              <Button variant="quiet" onClick={() => setAiRosterModalOpen(false)}>
                Batal
              </Button>
              <Button
                icon={Sparkles}
                disabled={aiRosterBusy || !aiRosterText.trim()}
                onClick={() => void handleRunAiRosterImport()}
              >
                {aiRosterBusy ? 'Memproses AI…' : 'Rapikan & Tambahkan'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal: Unified Global Card Identity Editor / Creator */}
      {globalModalState && (
        <GlobalIdentityModal
          initialIdentity={globalModalState.initial}
          defaultCardKind={customization.cardKind}
          isNeonStudentEdit={Boolean(globalModalState.neonStudent)}
          onSave={handleSaveGlobalIdentity}
          onClose={() => setGlobalModalState(null)}
        />
      )}
    </div>
  );
}
