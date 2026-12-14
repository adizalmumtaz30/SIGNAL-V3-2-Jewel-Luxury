import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Briefcase,
  Calendar,
  CheckCircle2,
  Copy,
  Eye,
  FilePenLine,
  FilePlus2,
  FileText,
  Info,
  LayoutGrid,
  List,
  Lock,
  RotateCcw,
  SlidersHorizontal,
  Star,
  X,
  Zap,
} from 'lucide-react';
import { JewelSegmentedControl } from '../ui/JewelSegmentedControl';
import { ExpandableSearchBar } from '../ExpandableSearchBar';
import { ViewCounterCapsule } from '../ScreenPrimitives';
import type { AppState } from '../../domain/types';
import { computeNextSequentialNumber } from '../../domain/persuratan/finalization/numberingEngine';
import { getOfficialScheduleBasisStatus } from '../../domain/persuratan/assignments/teacherIntegration';
import { TEMPLATE_CATEGORIES, getCategoryLabel } from '../../domain/persuratan/templates/registry';
import {
  DEFAULT_TEMPLATE_FILTERS,
  DEFAULT_TEMPLATE_PREFERENCES,
  TEMPLATE_COLLECTION_TABS,
  cloneTemplateToMadrasah,
  collectAllTemplates,
  computeCategoryCounts,
  computeCollectionCounts,
  filterTemplates,
  recordRecentTemplateUsage,
  sanitizeTemplatePreferences,
  toggleFavoriteTemplate,
} from '../../domain/persuratan/templates/selectors';
import type {
  DocumentTemplate,
  TemplateCategory,
  TemplateCollection,
  TemplateFilterCriteria,
  TemplatePreferences,
  TemplatePreviewBlock,
} from '../../domain/persuratan/templates/types';
import { getEffectivePaperDimensionsMm } from '../../domain/persuratan/studio/contentValidation';
import { LivePreviewViewport } from '../LivePreviewViewport';
import { OfficialKopSuratPreview } from '../OfficialKopSuratPreview';
import {
  formatHumanTokenName,
  splitTextWithHumanTokens,
  type SmartVariableResolveOptions,
} from './persuratanStudioTools';
import './TemplateGallery.css';

export interface TemplateGalleryProps {
  state: AppState;
  onUpdateState?: (updater: (prev: AppState) => AppState) => void;
  onBackToCenter?: () => void;
  onUseTemplate?: (template: DocumentTemplate) => void;
  onOpenTemplateManager?: () => void;
  onNotify?: (message: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

function getPopularCategoryIcon(category: TemplateCategory) {
  switch (category) {
    case 'KETERANGAN':
      return <Award size={15} aria-hidden="true" />;
    case 'PENUGASAN':
      return <Briefcase size={15} aria-hidden="true" />;
    case 'NOTULA_LAPORAN':
      return <Calendar size={15} aria-hidden="true" />;
    case 'BERITA_ACARA':
      return <CheckCircle2 size={15} aria-hidden="true" />;
    case 'KORESPONDENSI':
      return <FileText size={15} aria-hidden="true" />;
    case 'ADMINISTRASI':
    default:
      return <FilePenLine size={15} aria-hidden="true" />;
  }
}

export function formatTokenSlotLabel(rawToken: string): string {
  return formatHumanTokenName(rawToken);
}

export function renderTextWithTokens(
  text: string,
  state?: AppState,
  suggestedDocumentNumber?: string | SmartVariableResolveOptions,
) {
  const resolveOpts: SmartVariableResolveOptions | undefined =
    typeof suggestedDocumentNumber === 'string'
      ? { suggestedDocumentNumber }
      : suggestedDocumentNumber;
  const segments = splitTextWithHumanTokens(text, {
    state,
    documentDate: resolveOpts?.documentDate,
    fieldValues: resolveOpts?.fieldValues,
    templateKind: resolveOpts?.templateKind,
    suggestedDocumentNumber: resolveOpts?.suggestedDocumentNumber,
    includePreviewSamples: resolveOpts?.includePreviewSamples,
    title: resolveOpts?.title,
    counterpartName: resolveOpts?.counterpartName,
  });
  return segments.map((seg, idx) =>
    seg.kind === 'slot' ||
    seg.kind === 'number' ||
    (seg.kind === 'resolved' && Boolean(seg.key) && /^(NOMOR|NO)_/i.test(seg.key!)) ? (
      <span
        key={idx}
        className={
          seg.kind === 'number' || (seg.key && /^(NOMOR|NO)_/i.test(seg.key))
            ? 's02-paper-slot is-auto-number'
            : 's02-paper-slot'
        }
      >
        {seg.text}
      </span>
    ) : (
      <span key={idx}>{seg.text}</span>
    ),
  );
}

export function renderPaperDocumentHeader(
  documentHeader: DocumentTemplate['documentHeader'],
  state?: AppState,
  resolveOpts?: SmartVariableResolveOptions,
) {
  const rawNum = documentHeader.numberPlaceholder ?? '';
  const hasCorrespondenceMeta = /\b(Sifat|Lampiran|Hal|Perihal)\s*:/i.test(rawNum);
  if (hasCorrespondenceMeta) {
    const lines = rawNum
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    return (
      <>
        {documentHeader.title.trim() && !/^(SURAT|UNDANGAN|EDARAN|PEMBERITAHUAN)/i.test(documentHeader.title.trim()) && (
          <div className="s02-paper-doc-title">{renderTextWithTokens(documentHeader.title, state, resolveOpts)}</div>
        )}
        <div className="s02-paper-letter-head">
          {lines.map((line, idx) => {
            const colonIdx = line.indexOf(':');
            if (colonIdx > 0) {
              const label = line.slice(0, colonIdx).trim();
              const value = line.slice(colonIdx + 1).trim();
              return (
                <div key={idx} style={{ display: 'contents' }}>
                  <span style={{ fontWeight: 600 }}>{label}</span>
                  <span>:</span>
                  <span>{renderTextWithTokens(value, state, resolveOpts)}</span>
                </div>
              );
            }
            return (
              <div key={idx} style={{ gridColumn: '1 / -1' }}>
                {renderTextWithTokens(line, state, resolveOpts)}
              </div>
            );
          })}
        </div>
      </>
    );
  }
  return (
    <>
      <div className="s02-paper-doc-title">{renderTextWithTokens(documentHeader.title, state, resolveOpts)}</div>
      <div className="s02-paper-doc-num">{renderTextWithTokens(documentHeader.numberPlaceholder, state, resolveOpts)}</div>
    </>
  );
}

export function renderPreviewBlock(
  block: TemplatePreviewBlock,
  idx: number,
  state?: AppState,
  resolveOpts?: SmartVariableResolveOptions,
) {
  if (block.type === 'heading') {
    return (
      <div
        key={idx}
        style={{
          fontWeight: 700,
          fontSize: '10.5pt',
          textAlign: block.align ?? 'left',
          marginTop: '4px',
        }}
      >
        {renderTextWithTokens(block.text, state, resolveOpts)}
      </div>
    );
  }
  if (block.type === 'paragraph') {
    return (
      <p key={idx} style={{ margin: 0 }}>
        {renderTextWithTokens(block.text, state, resolveOpts)}
      </p>
    );
  }
  if (block.type === 'meta_grid') {
    return (
      <div key={idx} className="s02-paper-meta-grid">
        {block.rows.map((row, rIdx) => (
          <div key={rIdx} style={{ display: 'contents' }}>
            <span style={{ color: '#4c625c', fontWeight: 600 }}>{row.label}</span>
            <span>: {renderTextWithTokens(row.value, state, resolveOpts)}</span>
          </div>
        ))}
      </div>
    );
  }
  if (block.type === 'list') {
    const ListTag = block.ordered ? 'ol' : 'ul';
    return (
      <ListTag key={idx} style={{ margin: '0 0 0 16px', padding: 0 }}>
        {block.items.map((item, iIdx) => (
          <li key={iIdx} style={{ marginBottom: '2px' }}>
            {renderTextWithTokens(item, state, resolveOpts)}
          </li>
        ))}
      </ListTag>
    );
  }
  if (block.type === 'table') {
    return (
      <table key={idx} className="s02-paper-table">
        <thead>
          <tr>
            {block.columns.map((col, cIdx) => (
              <th key={cIdx}>{col}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.sampleRows.map((row, rIdx) => (
            <tr key={rIdx}>
              {row.map((cell, cIdx) => (
                <td key={cIdx}>{renderTextWithTokens(cell, state, resolveOpts)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  return (
    <div key={idx} className="s02-paper-sig-row">
      {block.leftTitle && (
        <div className="s02-paper-sig-box">
          <div>{renderTextWithTokens(block.leftTitle, state, resolveOpts)}</div>
          <div style={{ height: '24px' }} />
          <div style={{ fontWeight: 700 }}>{renderTextWithTokens(block.leftName ?? '', state, resolveOpts)}</div>
        </div>
      )}
      <div className={`s02-paper-sig-box ${!block.leftTitle ? 'is-right' : ''}`}>
        <div>{renderTextWithTokens(block.rightTitle, state, resolveOpts)}</div>
        <div style={{ height: '24px' }} />
        <div style={{ fontWeight: 700 }}>{renderTextWithTokens(block.rightName, state, resolveOpts)}</div>
        {block.rightIdLabel && <div>{renderTextWithTokens(block.rightIdLabel, state, resolveOpts)}</div>}
      </div>
    </div>
  );
}

export function TemplateGallery({
  state,
  onUpdateState,
  onBackToCenter,
  onUseTemplate,
  onOpenTemplateManager,
  onNotify,
}: TemplateGalleryProps) {
  const allTemplates = useMemo(
    () =>
      collectAllTemplates(state.customTemplates ?? []).filter(
        (tpl) => tpl.status !== 'ARCHIVED'
      ),
    [state.customTemplates]
  );

  const skBasis = useMemo(() => getOfficialScheduleBasisStatus(state), [state]);

  const popularTemplates = useMemo(() => {
    const quickIds: Array<{ id: string; shortLabel: string; hint: string }> = [
      {
        id: 'SYS-TPL-03',
        shortLabel: 'SK Tugas Mengajar',
        hint: skBasis.allowed ? 'Jadwal resmi siap' : 'Perlu jadwal resmi terbit',
      },
      { id: 'SYS-TPL-01', shortLabel: 'Surat Tugas Guru', hint: 'Bimtek / pelatihan / dinas' },
      { id: 'SYS-TPL-07', shortLabel: 'Undangan Rapat', hint: 'Dewan guru / komite' },
      { id: 'SYS-TPL-14', shortLabel: 'Surat Keterangan Siswa', hint: 'Aktif belajar / administrasi' },
      { id: 'SYS-TPL-30', shortLabel: 'Surat Kosong Berkop', hint: 'Naskah bebas berkop madrasah' },
    ];
    return quickIds
      .map((item) => {
        const tpl = allTemplates.find((t) => t.id === item.id);
        return tpl ? { ...item, tpl } : null;
      })
      .filter((x): x is { id: string; shortLabel: string; hint: string; tpl: DocumentTemplate } =>
        Boolean(x)
      );
  }, [allTemplates, skBasis.allowed]);

  const prefs: TemplatePreferences = useMemo(
    () => sanitizeTemplatePreferences(state.templatePreferences ?? DEFAULT_TEMPLATE_PREFERENCES, allTemplates),
    [state.templatePreferences, allTemplates]
  );

  const [filters, setFilters] = useState<TemplateFilterCriteria>(DEFAULT_TEMPLATE_FILTERS);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [activePreviewId, setActivePreviewId] = useState<string>(
    () => prefs.selectedTemplateId ?? allTemplates[0]?.id ?? 'SYS-TPL-01'
  );
  const [selectedNotice, setSelectedNotice] = useState<DocumentTemplate | null>(null);

  // Clone modal state
  const [cloneSource, setCloneSource] = useState<DocumentTemplate | null>(null);
  const [cloneName, setCloneName] = useState<string>('');
  const [cloneError, setCloneError] = useState<string | null>(null);
  const cloneTriggerRef = useRef<HTMLElement | null>(null);
  const cloneInputRef = useRef<HTMLInputElement | null>(null);

  const categoryCounts = useMemo(() => computeCategoryCounts(allTemplates), [allTemplates]);
  const collectionCounts = useMemo(
    () => computeCollectionCounts(allTemplates, prefs),
    [allTemplates, prefs]
  );

  const filteredTemplates = useMemo(
    () => filterTemplates(allTemplates, filters, prefs),
    [allTemplates, filters, prefs]
  );

  const previewTemplate = useMemo(() => {
    return (
      allTemplates.find((t) => t.id === activePreviewId) ??
      filteredTemplates[0] ??
      allTemplates[0] ??
      null
    );
  }, [allTemplates, activePreviewId, filteredTemplates]);

  const hasActiveFilters =
    filters.category !== 'ALL' ||
    filters.collection !== 'ALL' ||
    filters.searchQuery.trim() !== '';

  const resetFilters = () => {
    setFilters(DEFAULT_TEMPLATE_FILTERS);
  };

  const commitPreferences = (nextPrefs: TemplatePreferences) => {
    onUpdateState?.((prev) => ({
      ...prev,
      templatePreferences: nextPrefs,
    }));
  };

  const handleSelectPreview = (tpl: DocumentTemplate) => {
    setActivePreviewId(tpl.id);
    if (onUpdateState) {
      const nextPrefs = recordRecentTemplateUsage(prefs, tpl.id, allTemplates);
      commitPreferences(nextPrefs);
    }
  };

  const handleToggleFavorite = (tplId: string) => {
    const nextPrefs = toggleFavoriteTemplate(prefs, tplId, allTemplates);
    commitPreferences(nextPrefs);
    const added = nextPrefs.favoriteTemplateIds.includes(tplId);
    onNotify?.(
      added ? 'Template ditambahkan ke koleksi Favorit.' : 'Template dihapus dari Favorit.',
      'info'
    );
  };

  const handleUseTemplate = (tpl: DocumentTemplate) => {
    const withRecent = recordRecentTemplateUsage(prefs, tpl.id, allTemplates);
    const nextPrefs: TemplatePreferences = {
      ...withRecent,
      selectedTemplateId: tpl.id,
    };
    commitPreferences(nextPrefs);
    if (onUseTemplate) {
      onUseTemplate(tpl);
      return;
    }
    setSelectedNotice(tpl);
    onNotify?.(
      `Template "${tpl.name}" dipilih. Form Data Awal siap dibuka.`,
      'info'
    );
  };

  const openCloneModal = (tpl: DocumentTemplate, triggerEl: HTMLElement | null) => {
    cloneTriggerRef.current = triggerEl;
    setCloneSource(tpl);
    setCloneName(`${tpl.name} (Salinan Madrasah)`);
    setCloneError(null);
  };

  const closeCloneModal = () => {
    setCloneSource(null);
    setCloneError(null);
    setTimeout(() => cloneTriggerRef.current?.focus(), 0);
  };

  useEffect(() => {
    if (cloneSource) {
      setTimeout(() => cloneInputRef.current?.focus(), 0);
    }
  }, [cloneSource]);

  const handleConfirmClone = (event: FormEvent) => {
    event.preventDefault();
    if (!cloneSource) return;
    const trimmed = cloneName.trim();
    if (!trimmed) {
      setCloneError('Nama salinan template wajib diisi dan tidak boleh kosong.');
      return;
    }

    const cloned = cloneTemplateToMadrasah(
      cloneSource,
      trimmed,
      state.customTemplates ?? []
    );

    onUpdateState?.((prev) => {
      const nextCustom = [cloned, ...(prev.customTemplates ?? [])];
      const available = collectAllTemplates(nextCustom);
      const nextPrefs = recordRecentTemplateUsage(
        prev.templatePreferences ?? DEFAULT_TEMPLATE_PREFERENCES,
        cloned.id,
        available
      );
      return {
        ...prev,
        customTemplates: nextCustom,
        templatePreferences: nextPrefs,
      };
    });

    setActivePreviewId(cloned.id);
    setFilters((prev) => ({ ...prev, collection: 'MADRASAH', category: 'ALL', searchQuery: '' }));
    setCloneSource(null);
    setCloneError(null);
    onNotify?.(
      `Salinan "${cloned.name}" berhasil dibuat di Template Madrasah. Template bawaan tetap utuh.`,
      'success'
    );
  };

  const favSet = useMemo(() => new Set(prefs.favoriteTemplateIds), [prefs.favoriteTemplateIds]);

  const emptyCollectionMessages: Record<TemplateCollection, { title: string; desc: string }> = {
    ALL: {
      title: 'Tidak ada template yang cocok',
      desc: 'Coba ubah kata kunci pencarian atau pilih kategori lain.',
    },
    FAVORITES: {
      title: 'Belum ada template favorit',
      desc: 'Tandai template yang paling sering Anda gunakan dengan ikon bintang agar mudah ditemukan di sini.',
    },
    RECENT: {
      title: 'Belum ada riwayat pemakaian template',
      desc: 'Template yang Anda pratinjau atau pilih akan tercatat otomatis di sini (maksimal 10 terakhir).',
    },
    MADRASAH: {
      title: 'Belum ada Template Madrasah',
      desc: 'Template bawaan bersifat baca-saja. Klik "Kloning" pada template mana saja untuk membuat salinan khusus madrasah.',
    },
    SYSTEM: {
      title: 'Tidak ada template bawaan yang cocok',
      desc: 'Coba bersihkan filter pencarian untuk melihat 30 template bawaan sistem.',
    },
  };

  return (
    <section className="s02-page" aria-label="Galeri Template Persuratan">
      {/* Header — Clean Quiet Authority */}
      <header className="s02-header">
        <div className="s5-editorial-header-copy">
          <div className="s5-page-kicker">KATALOG NASKAH DINAS</div>
          <h1 className="s5-page-title">Galeri Template Persuratan</h1>
          <p className="s5-page-subtitle s5-tnum">
            {allTemplates.length} Katalog Resmi ({collectionCounts.SYSTEM} Bawaan · {collectionCounts.MADRASAH} Madrasah) ·{' '}
            <span style={{ color: skBasis.allowed ? '#1b5e43' : '#855318', fontWeight: 600 }}>
              {skBasis.allowed ? 'Basis SK Tugas Siap' : 'Basis SK Tugas Belum Siap'}
            </span>
          </p>
        </div>
        {(onOpenTemplateManager || onBackToCenter) && (
          <div className="s02-header-actions">
            {onOpenTemplateManager && (
              <button type="button" className="s02-btn-secondary" onClick={onOpenTemplateManager}>
                <SlidersHorizontal size={15} strokeWidth={1.5} aria-hidden="true" />
                <span>Kelola Template</span>
              </button>
            )}
            {onBackToCenter && (
              <button type="button" className="s02-back-btn" onClick={onBackToCenter}>
                <ArrowLeft size={15} strokeWidth={1.5} aria-hidden="true" />
                <span>Arsip &amp; Surat</span>
              </button>
            )}
          </div>
        )}
      </header>

      {/* Honest Selected Template Handoff Notice (No Fake Draft Created) */}
      {selectedNotice && (
        <div className="s02-handoff-banner" role="status" style={{ alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <CheckCircle2 size={17} style={{ color: '#124037', flexShrink: 0 }} aria-hidden="true" />
            <strong>
              Template terpilih: {selectedNotice.name} ({selectedNotice.code})
            </strong>
            <span
              className="p5-info-icon-trigger"
              tabIndex={0}
              role="img"
              aria-label="Informasi pemilihan template"
              data-tooltip="Preferensi template telah disimpan. Lanjutkan pengisian data surat untuk mulai menyusun naskah resmi madrasah."
              data-tooltip-pos="bottom"
            >
              <Info size={13} aria-hidden="true" />
            </span>
          </div>
          <button
            type="button"
            className="s02-icon-btn is-icon-only is-compact"
            onClick={() => setSelectedNotice(null)}
            aria-label="Tutup informasi pemilihan template"
            data-tooltip="Tutup pemberitahuan"
            data-tooltip-pos="left"
          >
            <X size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Gelombang 1: 5 Template Paling Sering Dibutuhkan Madrasah (1-Klik Langsung Mulai) */}
      {popularTemplates.length > 0 && !hasActiveFilters && (
        <section className="s02-popular-strip" aria-label="Template paling sering dibutuhkan madrasah">
          <div className="s02-popular-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h2 className="s02-popular-title">Paling Sering Dibutuhkan Madrasah</h2>
              <span
                className="s02-popular-sub"
                tabIndex={0}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                data-tooltip="Klik langsung untuk mulai membuat surat dalam satu langkah"
                data-tooltip-pos="bottom"
              >
                <Zap size={12} aria-hidden="true" />
                <span>1-Klik Buat Surat</span>
              </span>
            </div>
          </div>
          <div className="s02-popular-grid">
            {popularTemplates.map(({ id, shortLabel, hint, tpl }) => (
              <button
                key={id}
                type="button"
                className="s02-popular-card"
                title={hint}
                onClick={() => handleUseTemplate(tpl)}
              >
                <div className="s02-popular-card-top">
                  <span className="s02-popular-icon" aria-hidden="true">
                    {getPopularCategoryIcon(tpl.category)}
                  </span>
                  <ArrowRight size={14} className="s02-popular-arrow" aria-hidden="true" />
                </div>
                <div className="s02-popular-body">
                  <span className="s02-popular-name">{shortLabel}</span>
                  <span className="s02-popular-hint">{hint}</span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Search & Collection Tabs */}
      <div className="s02-controls-card">
        <div className="s02-search-row">
          <ExpandableSearchBar
            placeholder="Cari nama template, tujuan dokumen, kode, atau data yang dibutuhkan..."
            ariaLabel="Cari template surat"
            value={filters.searchQuery}
            onChange={(val) => setFilters((prev) => ({ ...prev, searchQuery: val }))}
            fullWidthWhenExpanded
          />
          {hasActiveFilters && (
            <button
              type="button"
              className="s02-icon-btn is-icon-only"
              aria-label="Reset seluruh filter template"
              data-tooltip="Reset filter"
              data-tooltip-pos="left"
              onClick={resetFilters}
            >
              <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="s02-collections-row">
          <div className="s5-jewel-seg-scroll">
            <JewelSegmentedControl<TemplateCollection>
              ariaLabel="Koleksi Template"
              layoutId="templateGalleryCollectionPill"
              className="s02-collection-tabs"
              tabClassName="s02-collection-tab"
              countClassName="s02-count-num"
              activeClassName="is-active"
              activeId={filters.collection}
              onChange={(col) => setFilters((prev) => ({ ...prev, collection: col }))}
              items={TEMPLATE_COLLECTION_TABS.map((tab) => ({
                id: tab.id,
                label: tab.label,
                count: collectionCounts[tab.id],
              }))}
            />
          </div>
          <span
            className="p5-info-icon-trigger"
            tabIndex={0}
            role="img"
            aria-label="Informasi hak ubah template bawaan dan salinan madrasah"
            data-tooltip="Template bawaan bersifat baca-saja · Salinan Madrasah dapat diubah bebas"
            data-tooltip-pos="left"
          >
            <Info size={13} aria-hidden="true" />
          </span>
        </div>
      </div>

      {/* Main 3-Column Desktop Grid (184px / 536px / 372px) */}
      <div className="s02-layout-grid">
        {/* LEFT COLUMN (184px): Kategori & Aksi Lanjutan */}
        <aside className="s02-sidebar-col" aria-label="Kategori Template">
          <div className="s02-cat-panel">
            <h2 className="s02-cat-heading">Kategori Pekerjaan</h2>
            <div className="s02-cat-list">
              <button
                type="button"
                className={`s02-cat-btn ${filters.category === 'ALL' ? 'is-active' : ''}`}
                aria-pressed={filters.category === 'ALL'}
                onClick={() => setFilters((prev) => ({ ...prev, category: 'ALL' }))}
              >
                <span>Semua Kategori</span>
                <span className="s02-count-num">{categoryCounts.ALL}</span>
              </button>
              {TEMPLATE_CATEGORIES.map((cat) => {
                const isSelected = filters.category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className={`s02-cat-btn ${isSelected ? 'is-active' : ''}`}
                    aria-pressed={isSelected}
                    onClick={() =>
                      setFilters((prev) => ({ ...prev, category: cat.id as TemplateCategory }))
                    }
                  >
                    <span>{cat.label}</span>
                    <span className="s02-count-num">{categoryCounts[cat.id]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* MIDDLE COLUMN (536px): Template List */}
        <div className="s02-list-col" aria-label="Daftar Template">
          <div className="s02-list-meta">
            <ViewCounterCapsule>
              <span>
                Menampilkan <strong className="s5-tnum">{filteredTemplates.length}</strong> template
                {filters.category !== 'ALL' ? ` · Kategori ${getCategoryLabel(filters.category)}` : ''}
              </span>
            </ViewCounterCapsule>
            <div className="s02-list-meta-right">
              {prefs.selectedTemplateId && (
                <span style={{ color: '#124037', fontWeight: 600 }}>
                  Terakhir dipilih: {allTemplates.find((t) => t.id === prefs.selectedTemplateId)?.code ?? prefs.selectedTemplateId}
                </span>
              )}
              <JewelSegmentedControl<'list' | 'grid'>
                ariaLabel="Mode tampilan daftar template"
                roleMode="radiogroup"
                size="sm"
                tone="slate"
                activeId={viewMode}
                onChange={setViewMode}
                items={[
                  {
                    id: 'list',
                    label: '',
                    icon: <List size={13} strokeWidth={1.5} aria-hidden="true" />,
                    title: 'Tampilan Daftar',
                    ariaLabel: 'Tampilan Daftar',
                  },
                  {
                    id: 'grid',
                    label: '',
                    icon: <LayoutGrid size={13} strokeWidth={1.5} aria-hidden="true" />,
                    title: 'Tampilan Grid',
                    ariaLabel: 'Tampilan Grid',
                  },
                ]}
              />
            </div>
          </div>

          {filteredTemplates.length === 0 ? (
            <div className="s02-empty-box">
              <FileText size={26} style={{ color: '#6a8079' }} aria-hidden="true" />
              <h3>{emptyCollectionMessages[filters.collection].title}</h3>
              <p>{emptyCollectionMessages[filters.collection].desc}</p>
              {hasActiveFilters && (
                <button type="button" className="s02-icon-btn" onClick={resetFilters}>
                  <RotateCcw size={13} />
                  <span>Reset Filter</span>
                </button>
              )}
            </div>
          ) : (
            <div className={`s02-card-list ${viewMode === 'grid' ? 'is-grid' : ''}`} data-lenis-inline-scroll="true">
              {filteredTemplates.map((tpl) => {
                const isSelected = previewTemplate?.id === tpl.id;
                const isFavorite = favSet.has(tpl.id);
                const isMadrasah = tpl.source === 'MADRASAH' || tpl.source === 'USER';

                return (
                  <article
                    key={tpl.id}
                    className={`s02-template-card ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => handleSelectPreview(tpl)}
                    onDoubleClick={() => handleUseTemplate(tpl)}
                  >
                    <div className="s02-card-top">
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="s02-card-kicker">
                          <span className="s02-code-tag">{tpl.code}</span>
                          <span>{getCategoryLabel(tpl.category)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="s5-tnum">v{tpl.version}</span>
                          <span aria-hidden="true">·</span>
                          <span className={`s02-source-label ${isMadrasah ? 'is-madrasah' : ''}`}>
                            {isMadrasah ? 'Salinan Madrasah' : 'Template Bawaan'}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="s02-card-title-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectPreview(tpl);
                          }}
                        >
                          {tpl.name}
                        </button>
                      </div>

                      <button
                        type="button"
                        className={`s02-icon-btn is-icon-only is-compact ${isFavorite ? 'is-fav' : ''}`}
                        aria-pressed={isFavorite}
                        data-tooltip={isFavorite ? 'Hapus dari favorit' : 'Tandai favorit'}
                        data-tooltip-pos="left"
                        aria-label={
                          isFavorite
                            ? `Hapus ${tpl.name} dari favorit`
                            : `Tandai ${tpl.name} sebagai favorit`
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleFavorite(tpl.id);
                        }}
                      >
                        <Star
                          size={14}
                          strokeWidth={1.75}
                          fill={isFavorite ? '#C68B2C' : 'none'}
                          aria-hidden="true"
                        />
                      </button>
                    </div>

                    <p className="s02-card-desc is-clamped">{tpl.description}</p>

                    <div className="s02-card-actions">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="s02-card-use-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleUseTemplate(tpl);
                          }}
                        >
                          <span>Pakai</span>
                          <ArrowRight size={13} aria-hidden="true" />
                        </button>
                        {isSelected && (
                          <span
                            className="s02-previewing-hint"
                            tabIndex={0}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            data-tooltip="Dipratinjau di kanan"
                          >
                            <Eye size={13} strokeWidth={1.75} aria-hidden="true" />
                            <span className="sr-only">Dipratinjau di kanan</span>
                          </span>
                        )}
                      </div>
                      <span className="s02-paper-spec-tag s5-tnum">
                        {tpl.initialPageSettings.paperSize.toUpperCase()} ·{' '}
                        {tpl.initialPageSettings.orientation === 'portrait' ? 'Portrait' : 'Landscape'}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN (392px): Live Authentic Document Preview Panel */}
        <aside className="s02-preview-col" data-lenis-inline-scroll="true" aria-label="Panel Pratinjau Template">
          {previewTemplate ? (
            <>
              <div className="s02-preview-header">
                <div className="s02-preview-meta-strip">
                  <span className="s02-code-tag">{previewTemplate.code}</span>
                  <span>
                    {previewTemplate.source === 'SYSTEM' ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Lock size={11} aria-hidden="true" /> Baca-Saja Sistem · v{previewTemplate.version}
                      </span>
                    ) : (
                      `Salinan Madrasah · v${previewTemplate.version}`
                    )}
                  </span>
                </div>
                <h2 style={{ margin: '4px 0 0', fontSize: '0.96875rem', color: '#0B2923', lineHeight: 1.35 }}>
                  {previewTemplate.name}
                </h2>
                <p style={{ margin: '2px 0 0', fontSize: '0.75rem', color: '#4B635D', lineHeight: 1.45 }}>
                  {previewTemplate.purpose}
                </p>
                {previewTemplate.sourceTemplateId && (
                  <div style={{ fontSize: '0.75rem', color: '#145343', marginTop: '4px', fontWeight: 600 }}>
                    Disalin dari{' '}
                    {allTemplates.find((t) => t.id === previewTemplate.sourceTemplateId)?.name ??
                      'Template Bawaan'}{' '}
                    (v{previewTemplate.sourceTemplateVersion ?? '1.0.0'})
                  </div>
                )}
              </div>

              {/* Primary CTA elevated above the fold */}
              <div className="s02-preview-cta-row">
                <button
                  type="button"
                  className="s02-btn-primary"
                  style={{ flex: 1 }}
                  onClick={() => handleUseTemplate(previewTemplate)}
                >
                  <FilePlus2 size={15} aria-hidden="true" />
                  <span>Gunakan Template</span>
                </button>
                <button
                  type="button"
                  className="s02-btn-secondary"
                  title={
                    previewTemplate.source === 'SYSTEM'
                      ? 'Kloning ke Template Madrasah'
                      : 'Buat Salinan Lanjutan'
                  }
                  onClick={(e) => openCloneModal(previewTemplate, e.currentTarget)}
                >
                  <Copy size={14} aria-hidden="true" />
                  <span>{previewTemplate.source === 'SYSTEM' ? 'Kloning' : 'Salin'}</span>
                </button>
              </div>

              {/* Real-Scale Paper Layout Preview */}
              {(() => {
                const paperDims = getEffectivePaperDimensionsMm(
                  previewTemplate.initialPageSettings.paperSize,
                  previewTemplate.initialPageSettings.orientation
                );
                const margins = previewTemplate.initialPageSettings.marginsMm;
                const todayIso = new Date().toISOString().slice(0, 10);
                const sampleNumber = computeNextSequentialNumber({
                  state,
                  kind: previewTemplate.documentKind,
                  documentDate: todayIso,
                }).suggestedNumber;
                const previewResolveOpts: SmartVariableResolveOptions = {
                  templateKind: previewTemplate.documentKind,
                  documentDate: todayIso,
                  suggestedDocumentNumber: sampleNumber,
                  includePreviewSamples: true,
                  title: previewTemplate.name,
                };
                return (
                  <LivePreviewViewport
                    title="Pratinjau Tata Letak Template"
                    metaText={`${previewTemplate.initialPageSettings.paperSize.toUpperCase()} · ${
                      previewTemplate.initialPageSettings.orientation === 'portrait'
                        ? 'Portrait'
                        : 'Landscape'
                    }`}
                    paperWidthMm={paperDims.widthMm}
                    paperHeightMm={paperDims.heightMm}
                    compactMaxHeight={380}
                    paperStyle={{
                      padding: `${margins.top}mm ${margins.right}mm ${margins.bottom}mm ${margins.left}mm`,
                    }}
                    ariaLabel="Simulasi tata letak halaman dokumen ukuran cetak"
                  >
                    <div className="s02-paper-sheet">
                      {previewTemplate.documentHeader.includeKopSurat && (
                        <div className="s02-paper-kop">
                          <OfficialKopSuratPreview settings={state.settings} variant="full" />
                        </div>
                      )}
                      {renderPaperDocumentHeader(previewTemplate.documentHeader, state, previewResolveOpts)}
                      {previewTemplate.previewBlocks.map((block, idx) =>
                        renderPreviewBlock(block, idx, state, previewResolveOpts)
                      )}
                    </div>
                  </LivePreviewViewport>
                );
              })()}

              {previewTemplate.legalNotice && (
                <details className="s02-specs-disclosure">
                  <summary style={{ color: '#7a5216', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Info size={13} aria-hidden="true" />
                    <span>Catatan Tata Naskah &amp; Kewenangan</span>
                  </summary>
                  <div className="s02-specs-disclosure-body">{previewTemplate.legalNotice}</div>
                </details>
              )}

              {/* Progressive Disclosure for Auto Sources & Required S03 Inputs */}
              <details className="s02-specs-disclosure">
                <summary className="s5-tnum">
                  Rincian Data &amp; Format Kertas (
                  {previewTemplate.initialPageSettings.paperSize === 'f4' ? 'F4' : 'A4'} ·{' '}
                  {previewTemplate.initialPageSettings.orientation === 'portrait'
                    ? 'Portrait'
                    : 'Landscape'}
                  )
                </summary>
                <div className="s02-specs-disclosure-body">
                  <div>
                    <strong style={{ color: '#0B2923' }}>Ukuran Kertas:</strong>{' '}
                    {previewTemplate.initialPageSettings.paperSize === 'f4'
                      ? 'F4 / Folio (215 × 330 mm)'
                      : 'A4 (210 × 297 mm)'}{' '}
                    · {previewTemplate.initialPageSettings.orientation}
                  </div>
                  <div>
                    <strong style={{ color: '#0B2923' }}>Sumber Data Otomatis:</strong>{' '}
                    {previewTemplate.autoDataSources.join('; ')}.
                  </div>
                  <div>
                    <strong style={{ color: '#0B2923' }}>Data yang Diisi Operator:</strong>{' '}
                    {previewTemplate.requiredInputs.join('; ')}.
                  </div>
                </div>
              </details>

              {previewTemplate.source !== 'SYSTEM' && onOpenTemplateManager && (
                <button
                  type="button"
                  className="s02-btn-secondary"
                  style={{ width: '100%', justifyContent: 'center' }}
                  onClick={onOpenTemplateManager}
                >
                  <SlidersHorizontal size={13} aria-hidden="true" />
                  <span>Sunting Struktur Template</span>
                </button>
              )}
            </>
          ) : (
            <div className="s02-empty-box">
              <FileText size={24} style={{ color: '#6a8079' }} />
              <h3>Pilih Template</h3>
              <p>Klik salah satu template pada daftar di sebelah kiri untuk melihat struktur halaman dokumennya.</p>
            </div>
          )}
        </aside>
      </div>

      {/* Accessible Modal: Clone Template to Madrasah Copy */}
      {cloneSource && (
        <div
          className="s01-modal-scrim"
          data-lenis-prevent="true"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeCloneModal();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              closeCloneModal();
            }
          }}
        >
          <div
            className="s01-modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="s02-clone-modal-title"
          >
            <div className="s01-modal-head">
              <div className="s01-modal-title-wrap">
                <div className="s01-modal-icon" aria-hidden="true">
                  <Copy size={20} />
                </div>
                <div>
                  <h2 id="s02-clone-modal-title">Kloning Template ke Koleksi Madrasah</h2>
                  <p>Template bawaan tetap baca-saja; salinan baru berdiri independen untuk madrasah.</p>
                </div>
              </div>
              <button
                type="button"
                className="s01-modal-close"
                onClick={closeCloneModal}
                aria-label="Tutup dialog kloning template"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleConfirmClone}>
              <div className="s01-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div className="s01-notice-box">
                  <strong>Sumber Template:</strong> {cloneSource.name} ({cloneSource.code} · v{cloneSource.version})
                </div>

                <div>
                  <label
                    htmlFor="s02-clone-name-input"
                    style={{ display: 'block', fontSize: '0.78125rem', fontWeight: 700, color: '#0B2923', marginBottom: '6px' }}
                  >
                    Nama Salinan Template Madrasah
                  </label>
                  <input
                    ref={cloneInputRef}
                    id="s02-clone-name-input"
                    type="text"
                    className="s02-search-input"
                    style={{ paddingLeft: '12px' }}
                    value={cloneName}
                    onChange={(e) => {
                      setCloneName(e.target.value);
                      if (cloneError) setCloneError(null);
                    }}
                    placeholder="Misal: SK Pembagian Tugas MTs (Format Internal)"
                  />
                </div>
                {cloneError && (
                  <p role="alert" style={{ margin: 0, fontSize: '0.75rem', color: '#8F2D24', fontWeight: 600 }}>
                    {cloneError}
                  </p>
                )}
              </div>

              <div className="s01-modal-foot" style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button type="button" className="s02-btn-secondary" onClick={closeCloneModal}>
                  Batal
                </button>
                <button type="submit" className="s02-btn-primary">
                  <Copy size={14} aria-hidden="true" />
                  <span>Simpan Salinan Madrasah</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
