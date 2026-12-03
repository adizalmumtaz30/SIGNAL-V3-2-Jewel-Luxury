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
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookmarkPlus,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Database,
  Download,
  Eye,
  EyeOff,
  FileDown,
  FlipHorizontal2,
  ImagePlus,
  Layers,
  Lock,
  Plus,
  Printer,
  Redo2,
  RefreshCw,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Trash2,
  Undo2,
  Unlock,
  Upload,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import type { AppState } from '../../domain/types';
import {
  CARD_COLOR_PALETTES,
  CARD_DIMENSIONS_MM,
  CARD_KIND_META,
  CARD_TEMPLATES,
  cloneElements,
  getCanvasDimensionsPx,
  getPresetElementsForTemplate,
  getTemplateById,
} from '../../domain/cards/templates';
import {
  DEFAULT_PHOTO_CROP,
  type CardCustomization,
  type CardElementSchema,
  type CardKind,
  type CardOrientation,
  type CardRecipient,
  type CardSizePreset,
  type CardTemplateRecord,
  type CustomRosterMember,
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
  updateStudentPhotoCropInNeon,
} from '../../storage/studentsApi';
import { useCardStudioHistory } from '../../hooks/useCardStudioHistory';
import { inspectImageDimensions, optimizeImageToWebp } from '../../utils/webpOptimizer';
import {
  downloadSingleCardPng,
  exportCardsA4MultiUpPDF,
  exportCardsSinglePagePDF,
  recipientFromCustomMember,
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

export interface SchoolCardsScreenProps {
  state: AppState;
  preselectedStudentIds?: string[];
  onClearPreselectedStudents?: () => void;
  onOpenStudentDatabase?: () => void;
}

type StudioTabId = 'template' | 'recipients' | 'inspector' | 'institution' | 'export';
type RecipientSource = 'students' | 'teachers' | 'custom';

const DEFAULT_SAMPLE_STUDENT: StudentRecord = {
  id: 'sample-student-1',
  nis: '2026001',
  nisn: '0123456789',
  fullName: 'Ahmad Fauzan Al-Ghazali',
  classId: 'sample-class',
  className: 'VII-A',
  gender: 'L',
  birthPlace: 'Bogor',
  birthDate: '12 Mei 2012',
  guardianName: 'H. Sulaiman',
  guardianPhone: '08123456789',
  addressShort: 'Jl. Pesantren No. 14, Bogor',
  photoDataUrl: '',
  photoCrop: { ...DEFAULT_PHOTO_CROP },
  status: 'active',
  academicYear: '2026/2027',
};

const DEFAULT_CUSTOM_MEMBERS: CustomRosterMember[] = [
  {
    id: 'pan-1',
    fullName: 'Ust. Muhammad Farhan, S.Pd.I',
    roleOrPosition: 'Ketua Panitia',
    codeOrNumber: 'PAN-001',
    unitOrClass: 'Panitia PPDB & MPLS 2026',
    roomOrDetail: 'Sekretariat Utama',
    gender: 'L',
    photoCrop: { ...DEFAULT_PHOTO_CROP },
  },
  {
    id: 'pan-2',
    fullName: 'Siti Aisyah Zahra',
    roleOrPosition: 'Peserta Terbaik',
    codeOrNumber: 'PST-042',
    unitOrClass: 'Peserta Olimpiade Madrasah',
    roomOrDetail: 'Ruang 04 · Bidang IPA',
    gender: 'P',
    photoCrop: { ...DEFAULT_PHOTO_CROP },
  },
];

const FONT_OPTIONS: Array<{
  value: NonNullable<CardElementSchema['style']['fontFamily']>;
  label: string;
}> = [
  { value: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans (Modern UI)' },
  { value: 'Space Grotesk', label: 'Space Grotesk (Editorial Bold)' },
  { value: 'Playfair Display', label: 'Playfair Display (Serif Klasik)' },
  { value: 'JetBrains Mono', label: 'JetBrains Mono (Monospace ID)' },
];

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
  const [recipientSource, setRecipientSource] = useState<RecipientSource>('students');

  // Neon data
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [neonConfigured, setNeonConfigured] = useState(true);
  const [customMembers, setCustomMembers] = useState<CustomRosterMember[]>(DEFAULT_CUSTOM_MEMBERS);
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
    customPrimaryHex: '#064E3B',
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

  // Mobile sticky viewport check + Nudge D-Pad step
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [nudgeStep, setNudgeStep] = useState<1 | 5>(1);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobileViewport(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Recipients & Switcher
  const [classFilter, setClassFilter] = useState('all');
  const [recipientSearch, setRecipientSearch] = useState('');
  const [selectedRecipientIds, setSelectedRecipientIds] = useState<string[]>([]);
  const [activeSwitcherIdx, setActiveSwitcherIdx] = useState(0);

  // Bulk Photo Upload inside Studio
  const [photoMatches, setPhotoMatches] = useState<BulkPhotoMatchPreview[]>([]);
  const [uploadingBulkPhotos, setUploadingBulkPhotos] = useState(false);

  // Custom Member + AI Smart Impor
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberRole, setNewMemberRole] = useState('Panitia');
  const [newMemberCode, setNewMemberCode] = useState('');
  const [newMemberUnit, setNewMemberUnit] = useState('');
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
      setRecipientSource('students');
      setSelectedRecipientIds(preselectedStudentIds);
      setActiveSwitcherIdx(0);
      onClearPreselectedStudents?.();
    }
  }, [preselectedStudentIds, onClearPreselectedStudents]);

  // Available recipients according to source
  const availableRecipients: CardRecipient[] = useMemo(() => {
    if (recipientSource === 'students') {
      const activePool =
        students.length > 0
          ? students.filter((s) => s.status === 'active')
          : [DEFAULT_SAMPLE_STUDENT];
      const filtered = activePool.filter((s) => {
        if (classFilter !== 'all' && s.classId !== classFilter && s.className !== classFilter) {
          return false;
        }
        if (recipientSearch.trim()) {
          const q = recipientSearch.trim().toLowerCase();
          return `${s.fullName} ${s.nis} ${s.nisn} ${s.className}`.toLowerCase().includes(q);
        }
        return true;
      });
      return filtered.map(recipientFromStudent);
    }

    if (recipientSource === 'teachers') {
      const list = state.teachers.filter((t) => {
        if (!t.isActive) return false;
        if (recipientSearch.trim()) {
          const q = recipientSearch.trim().toLowerCase();
          return `${t.name} ${t.code} ${t.nip} ${t.roleTitle}`.toLowerCase().includes(q);
        }
        return true;
      });
      return list.map(recipientFromTeacher);
    }

    const customFiltered = customMembers.filter((m) => {
      if (!recipientSearch.trim()) return true;
      const q = recipientSearch.trim().toLowerCase();
      return `${m.fullName} ${m.codeOrNumber} ${m.roleOrPosition} ${m.unitOrClass}`
        .toLowerCase()
        .includes(q);
    });
    return customFiltered.map((m) =>
      recipientFromCustomMember(m, institutionProfile.institutionName)
    );
  }, [
    recipientSource,
    students,
    classFilter,
    recipientSearch,
    state.teachers,
    customMembers,
    institutionProfile.institutionName,
  ]);

  // Keep selectedRecipientIds valid
  useEffect(() => {
    if (availableRecipients.length === 0) return;
    setSelectedRecipientIds((prev) => {
      const validSet = new Set(availableRecipients.map((r) => r.id));
      const kept = prev.filter((id) => validSet.has(id));
      if (kept.length > 0) return kept;
      return availableRecipients.slice(0, 8).map((r) => r.id);
    });
  }, [availableRecipients]);

  const exportRecipients: CardRecipient[] = useMemo(() => {
    const idSet = new Set(selectedRecipientIds);
    const chosen = availableRecipients.filter((r) => idSet.has(r.id));
    return chosen.length > 0 ? chosen : availableRecipients.slice(0, 1);
  }, [availableRecipients, selectedRecipientIds]);

  const switcherPool = exportRecipients.length > 0 ? exportRecipients : availableRecipients;
  const safeSwitcherIdx =
    switcherPool.length > 0 ? Math.min(activeSwitcherIdx, switcherPool.length - 1) : 0;
  const activeRecipient: CardRecipient = useMemo(
    () =>
      switcherPool[safeSwitcherIdx] ??
      recipientFromStudent(DEFAULT_SAMPLE_STUDENT),
    [switcherPool, safeSwitcherIdx]
  );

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
    const nextOrientation = tpl.supportedOrientations.includes(customization.orientation)
      ? customization.orientation
      : tpl.defaultOrientation;
    const preset = getPresetElementsForTemplate(tpl.id, nextOrientation);

    setCustomization((prev) => ({
      ...prev,
      templateId: tpl.id,
      orientation: nextOrientation,
      paletteId: tpl.defaultPaletteId,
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

  // Change Card Kind / Role Category
  const handleChangeCardKind = (kind: CardKind) => {
    const meta = CARD_KIND_META[kind];
    setCustomization((prev) => ({
      ...prev,
      cardKind: kind,
      roleCategory: meta.roleCategory,
      cardTitle: meta.defaultTitle,
      backHeading: meta.backHeading,
    }));
    if (kind === 'student') setRecipientSource('students');
    else if (kind === 'teacher') setRecipientSource('teachers');
    else setRecipientSource('custom');
  };

  // Update active recipient photoCrop (optimistic + debounce persist to Neon)
  const handleUpdateActivePhotoCrop = (patch: Partial<PhotoCrop>) => {
    const nextCrop: PhotoCrop = {
      ...(activeRecipient.photoCrop ?? DEFAULT_PHOTO_CROP),
      ...patch,
    };
    const recId = activeRecipient.id;

    if (recipientSource === 'students' && recId !== DEFAULT_SAMPLE_STUDENT.id) {
      setStudents((prev) =>
        prev.map((s) => (s.id === recId ? { ...s, photoCrop: nextCrop } : s))
      );
      if (cropDebounceRef.current) clearTimeout(cropDebounceRef.current);
      cropDebounceRef.current = setTimeout(() => {
        void updateStudentPhotoCropInNeon(recId, nextCrop).catch(() => {
          // silent retry notification only if persistent
        });
      }, 450);
    } else if (recipientSource === 'custom') {
      setCustomMembers((prev) =>
        prev.map((m) => (m.id === recId ? { ...m, photoCrop: nextCrop } : m))
      );
    }
  };

  // Nudge D-Pad
  const handleNudgeSelected = (dx: number, dy: number) => {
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
  };

  // Element Property Updater
  const patchSelectedElement = (
    patch: Partial<CardElementSchema>,
    recordHistory = true
  ) => {
    if (!selectedElement) return;
    // Enforce QR minimum size >= 90x90 px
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
  };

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

  const handleAddManualMember = () => {
    if (!newMemberName.trim()) {
      toast.warning('Nama anggota wajib diisi.');
      return;
    }
    const created: CustomRosterMember = {
      id: `cm_${Date.now()}`,
      fullName: newMemberName.trim(),
      roleOrPosition: newMemberRole.trim() || 'Panitia',
      codeOrNumber: newMemberCode.trim() || `ID-${customMembers.length + 1}`,
      unitOrClass: newMemberUnit.trim() || customization.cardTitle,
      roomOrDetail: '',
      gender: 'L',
      photoCrop: { ...DEFAULT_PHOTO_CROP },
    };
    setCustomMembers((prev) => [created, ...prev]);
    setSelectedRecipientIds((prev) => [created.id, ...prev]);
    setNewMemberName('');
    setNewMemberCode('');
    toast.success(`${created.fullName} ditambahkan ke daftar aktif.`);
  };

  const handleRunAiRosterImport = async () => {
    if (!aiRosterText.trim()) return;
    setAiRosterBusy(true);
    try {
      const mode = customization.cardKind === 'participant' ? 'participant' : 'committee';
      const res = await aiParseRosterText(aiRosterText, mode);
      const parsed = mapAiRosterToCustomMembers(res.items);
      if (parsed.length === 0) {
        toast.warning('AI tidak menemukan nama anggota yang valid.');
      } else {
        setCustomMembers((prev) => [...parsed, ...prev]);
        setSelectedRecipientIds((prev) => [...parsed.map((p) => p.id), ...prev]);
        setAiRosterModalOpen(false);
        setAiRosterText('');
        toast.success(`${parsed.length} anggota berhasil dirapikan & masuk ke daftar cetak.`);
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
        subtitle="Rancang kartu pelajar, guru, dan panitia dengan 8 preset desainer profesional, kanvas drag-and-drop presisi, kompresi aset WebP otomatis, dan ekspor PDF A4 dupleks terhubung penuh ke Neon PostgreSQL."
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
            Mode pratinjau lokal: tambahkan <code>DATABASE_URL</code> Neon di server untuk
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
        {/* LEFT (Desktop) / STICKY TOP 55% (Mobile < 768px): Stage Column */}
        <div className="s5-studio-stage-col">
          <Card className="s5-studio-stage-card">
            {/* Live Student Switcher */}
            <div className="s5-live-switcher" role="region" aria-label="Pengalih Data Siswa Aktif">
              <button
                type="button"
                className="s5-switcher-arrow"
                aria-label="Data sebelumnya"
                disabled={switcherPool.length <= 1}
                onClick={() =>
                  setActiveSwitcherIdx((prev) =>
                    prev <= 0 ? switcherPool.length - 1 : prev - 1
                  )
                }
              >
                <ChevronLeft size={16} />
              </button>

              <div className="s5-switcher-identity">
                <span className="s5-switcher-name">{activeRecipient.fullName}</span>
                <span className="s5-switcher-meta">
                  {activeRecipient.badgeText} · {activeRecipient.primaryIdLabel}:{' '}
                  {activeRecipient.primaryIdValue} ({safeSwitcherIdx + 1}/{Math.max(1, switcherPool.length)})
                </span>
              </div>

              <button
                type="button"
                className="s5-switcher-arrow"
                aria-label="Data berikutnya"
                disabled={switcherPool.length <= 1}
                onClick={() =>
                  setActiveSwitcherIdx((prev) =>
                    prev >= switcherPool.length - 1 ? 0 : prev + 1
                  )
                }
              >
                <ChevronRight size={16} />
              </button>
            </div>

            {/* Interactive Card Canvas */}
            <div className="s5-studio-canvas-frame">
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
              />
            </div>

            <div className="s5-stage-caption-row">
              <span className="s5-stage-spec-badge">
                {activeTemplateDef.name} · {canvasDims.width}×{canvasDims.height} px (300 DPI)
              </span>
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
                    {selectedElement.height}px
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
                { id: 'recipients', label: 'Penerima', icon: Users },
                { id: 'inspector', label: 'Elemen', icon: Sliders },
                { id: 'institution', label: 'Lembaga', icon: Building2 },
                { id: 'export', label: 'Ekspor', icon: Printer },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`s5-studio-tab-btn ${isActive ? 'is-active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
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

          <Card className="s5-studio-panel-card">
            {/* TAB 1: TEMPLATE PRESETS & CUSTOM DESIGNS */}
            {activeTab === 'template' && (
              <div className="s5-studio-panel-stack">
                <div className="s5-panel-section-head">
                  <div>
                    <h4>8 Preset Desain Profesional (CR-80 300 DPI)</h4>
                    <p>Pilih gaya grafis untuk diedit bebas elemennya di kanvas.</p>
                  </div>
                </div>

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
                              fixedScale={customization.orientation === 'landscape' ? 0.19 : 0.22}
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

                {/* Upload Desain Sendiri (Canva / CorelDRAW / Photoshop) */}
                <div className="s5-studio-subbox">
                  <div className="s5-panel-section-head">
                    <div>
                      <h4>Upload Desain Sendiri (Canva / Corel / PS)</h4>
                      <p>
                        Unggah gambar latar WebP/PNG/JPG, lalu seret elemen data siswa & QR di
                        atasnya.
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

            {/* TAB 2: RECIPIENTS & BULK PHOTO AUTO-MATCH */}
            {activeTab === 'recipients' && (
              <div className="s5-studio-panel-stack">
                <div className="s5-panel-section-head">
                  <div>
                    <h4>Sumber Data Penerima Kartu</h4>
                    <p>Pilih data siswa dari Neon, guru SAKALA, atau daftar panitia/peserta.</p>
                  </div>
                </div>

                <JewelSegmentedControl<RecipientSource>
                  ariaLabel="Sumber Penerima Kartu"
                  size="sm"
                  activeId={recipientSource}
                  onChange={setRecipientSource}
                  items={[
                    { id: 'students', label: `Siswa Neon (${students.length})` },
                    { id: 'teachers', label: `Guru (${state.teachers.length})` },
                    { id: 'custom', label: `Panitia / Acara (${customMembers.length})` },
                  ]}
                />

                <div className="s5-form-two-col">
                  <label className="field">
                    <span>Cari Nama / ID</span>
                    <input
                      placeholder="Ketik nama atau NISN…"
                      value={recipientSearch}
                      onChange={(e) => setRecipientSearch(e.target.value)}
                    />
                  </label>

                  {recipientSource === 'students' && (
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

                {recipientSource === 'custom' && (
                  <div className="s5-studio-subbox">
                    <div className="s5-panel-section-head">
                      <strong>Tambah Panitia / Peserta Cepat</strong>
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={Sparkles}
                        onClick={() => setAiRosterModalOpen(true)}
                      >
                        AI Smart Impor Daftar WA
                      </Button>
                    </div>
                    <div className="s5-form-two-col">
                      <label className="field">
                        <span>Nama Lengkap</span>
                        <input
                          value={newMemberName}
                          onChange={(e) => setNewMemberName(e.target.value)}
                          placeholder="Mis. Ust. Ahmad Ridwan"
                        />
                      </label>
                      <label className="field">
                        <span>Jabatan / Peran</span>
                        <input
                          value={newMemberRole}
                          onChange={(e) => setNewMemberRole(e.target.value)}
                          placeholder="Ketua Panitia"
                        />
                      </label>
                      <label className="field">
                        <span>Nomor Kartu</span>
                        <input
                          value={newMemberCode}
                          onChange={(e) => setNewMemberCode(e.target.value)}
                          placeholder="PAN-003"
                        />
                      </label>
                      <label className="field">
                        <span>Unit / Bidang</span>
                        <input
                          value={newMemberUnit}
                          onChange={(e) => setNewMemberUnit(e.target.value)}
                          placeholder="Sie Konsumsi"
                        />
                      </label>
                    </div>
                    <div style={{ marginTop: '8px' }}>
                      <Button size="sm" icon={Plus} onClick={handleAddManualMember}>
                        Tambahkan ke Daftar
                      </Button>
                    </div>
                  </div>
                )}

                {/* Recipient Selection Checklist */}
                <div className="s5-studio-subbox">
                  <div className="s5-panel-section-head">
                    <strong>
                      Penerima Terpilih ({selectedRecipientIds.length} / {availableRecipients.length})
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

                  <div className="s5-recipient-checklist">
                    {availableRecipients.map((rec) => {
                      const checked = selectedRecipientIds.includes(rec.id);
                      return (
                        <div key={rec.id} className={`s5-recipient-row ${checked ? 'is-checked' : ''}`}>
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
                                {!rec.photoDataUrl ? ' · Tanpa Foto' : ' · Ada Foto'}
                              </span>
                            </div>
                          </label>
                          <button
                            type="button"
                            className="s5-mini-link-btn"
                            onClick={() => {
                              if (!checked) {
                                setSelectedRecipientIds((prev) => [...prev, rec.id]);
                              }
                              const idx = exportRecipients.findIndex((item) => item.id === rec.id);
                              if (idx >= 0) setActiveSwitcherIdx(idx);
                            }}
                          >
                            Pratinjau
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Bulk Photo Auto-Match inside Studio */}
                {recipientSource === 'students' && students.length > 0 && (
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

            {/* TAB 3: ELEMENT PROPERTY INSPECTOR & LAYERS */}
            {activeTab === 'inspector' && (
              <div className="s5-studio-panel-stack">
                {selectedElement ? (
                  <div className="s5-studio-subbox">
                    <div className="s5-panel-section-head">
                      <div>
                        <h4>Properti: {selectedElement.label || selectedElement.id}</h4>
                        <p>
                          Tipe: <code>{selectedElement.type}</code> · Z-Index:{' '}
                          {selectedElement.zIndex}
                        </p>
                      </div>
                      <div className="s5-mini-btn-row">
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

                    {selectedElement.type === 'text' && (
                      <label className="field">
                        <span>Teks Statis / Cadangan</span>
                        <input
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
                          min={selectedElement.type === 'qrcode' ? 90 : 16}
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
                          <span>Jenis Font</span>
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
                            {FONT_OPTIONS.map((f) => (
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
                            min={10}
                            max={72}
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
                          <span>Perataan Teks</span>
                          <select
                            value={selectedElement.style.textAlign || 'left'}
                            onChange={(e) =>
                              patchSelectedElement({
                                style: {
                                  textAlign: e.target.value as 'left' | 'center' | 'right',
                                },
                              })
                            }
                          >
                            <option value="left">Rata Kiri</option>
                            <option value="center">Rata Tengah</option>
                            <option value="right">Rata Kanan</option>
                          </select>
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
                            max={200}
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

                    <div className="s5-form-two-col" style={{ marginTop: '8px' }}>
                      <label className="field">
                        <span>Rotasi ({selectedElement.rotation}°)</span>
                        <input
                          type="range"
                          min={-45}
                          max={45}
                          step={1}
                          value={selectedElement.rotation}
                          onChange={(e) =>
                            patchSelectedElement({ rotation: Number(e.target.value) })
                          }
                        />
                      </label>
                      <div className="field">
                        <span>Urutan Layer (Z-Index)</span>
                        <div className="s5-mini-btn-row">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              patchSelectedElement({ zIndex: selectedElement.zIndex + 1 })
                            }
                          >
                            Maju (+1)
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              patchSelectedElement({
                                zIndex: Math.max(0, selectedElement.zIndex - 1),
                              })
                            }
                          >
                            Mundur (-1)
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="s5-studio-empty-hint">
                    <Layers size={18} aria-hidden="true" />
                    <span>
                      Klik salah satu elemen di kanvas kartu atau pilih dari daftar layer di
                      bawah untuk mengedit posisi, font, warna, dan ukuran.
                    </span>
                  </div>
                )}

                <div className="s5-studio-subbox">
                  <div className="s5-panel-section-head">
                    <h4>Daftar Layer ({historyState.activeSide === 'front' ? 'Depan' : 'Belakang'})</h4>
                  </div>
                  <div className="s5-layer-list">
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
                        Data ini otomatis terpasang di semua kartu dan tersimpan permanen di tabel{' '}
                        <code>institution_profiles</code> Neon PostgreSQL.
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
                    {CARD_COLOR_PALETTES.slice(0, 4).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className={`s5-palette-chip ${
                          institutionProfile.accentColor === p.primary ? 'is-selected' : ''
                        }`}
                        onClick={() => {
                          setInstitutionProfile((prev) => ({ ...prev, accentColor: p.primary }));
                          setCustomization((prev) => ({ ...prev, customPrimaryHex: p.primary }));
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
                        Scan tanda tangan dan stempel berlatar putih otomatis menyatu transparan (
                        <code>mix-blend-mode: multiply</code>).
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
                        Simpan susunan elemen, background kustom, dan orientasi saat ini ke tabel{' '}
                        <code>card_templates</code>.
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
    </div>
  );
}
