import { useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Building2,
  Copy,
  Eye,
  EyeOff,
  Italic,
  LayoutTemplate,
  ListChecks,
  Lock,
  Move,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Strikethrough,
  Trash2,
  Underline,
  Unlock,
  UserPen,
  WrapText,
} from 'lucide-react';
import {
  CARD_DECOR_OPTIONS,
  CARD_FONT_OPTIONS,
  CARD_ICON_OPTIONS,
  type CardBindingKey,
  type CardBorderStyle,
  type CardDecorVariant,
  type CardElementSchema,
  type CardElementStyle,
  type CardIconName,
  type CardShadowPreset,
  type CardShapeVariant,
  type CardTextEffect,
} from '../../domain/cards/types';
import { CardIconRenderer } from './CardIconRenderer';
import { resolveHexOrDefault } from './CardStyleHelpers';

export type InspectorSubTab = 'basic' | 'style' | 'position';

const INSTITUTION_BINDING_KEYS = new Set<CardBindingKey>([
  'logoUrl',
  'signatureUrl',
  'stampUrl',
  'institutionName',
  'subHeader',
  'leaderName',
  'leaderNip',
]);

const RECIPIENT_BINDING_KEYS = new Set<CardBindingKey>([
  'photoDataUrl',
  'fullName',
  'primaryIdLine',
  'primaryIdValue',
  'className',
  'birthLine',
  'guardianLine',
  'guardianPhone',
  'bloodType',
  'examRoomOrPost',
  'sessionOrShift',
  'roleOrPosition',
]);

const TEXT_COLOR_SWATCHES = [
  '#062B54',
  '#064E3B',
  '#0B8F2D',
  '#6DC41A',
  '#D4AF37',
  '#B91C1C',
  '#0F172A',
  '#FFFFFF',
];

const TEXT_EFFECT_OPTIONS: ReadonlyArray<{ value: CardTextEffect; label: string }> = [
  { value: 'none', label: 'Polos' },
  { value: 'shadow', label: 'Bayangan' },
  { value: 'lift', label: 'Lift' },
  { value: 'glow', label: 'Glow' },
  { value: 'hollow', label: 'Hollow' },
  { value: 'splice', label: 'Splice' },
  { value: 'echo', label: 'Echo' },
  { value: 'background_pill', label: 'Latar Pill' },
];

const SHAPE_SWAP_OPTIONS: ReadonlyArray<{ value: CardShapeVariant; label: string }> = [
  { value: 'rect', label: 'Kotak' },
  { value: 'pill', label: 'Pill' },
  { value: 'circle', label: 'Bulat' },
  { value: 'diamond', label: 'Ketupat' },
  { value: 'frame', label: 'Bingkai' },
  { value: 'line', label: 'Garis' },
  { value: 'dashed_line', label: 'Putus-putus' },
];

const BORDER_STYLE_OPTIONS: ReadonlyArray<{ value: CardBorderStyle; label: string }> = [
  { value: 'solid', label: 'Solid' },
  { value: 'dashed', label: 'Putus' },
  { value: 'dotted', label: 'Titik' },
];

const SHADOW_PRESET_OPTIONS: ReadonlyArray<{ value: CardShadowPreset; label: string }> = [
  { value: 'none', label: 'Polos' },
  { value: 'soft', label: 'Halus' },
  { value: 'deep', label: 'Dalam' },
  { value: 'glow', label: 'Glow' },
  { value: 'offset', label: 'Offset' },
];

const TEXT_BINDING_OPTIONS: ReadonlyArray<{ value: CardBindingKey | ''; label: string }> = [
  { value: '', label: 'Teks Bebas (Statis)' },
  { value: 'fullName', label: 'Nama Lengkap' },
  { value: 'primaryIdLine', label: 'Baris ID / NISN' },
  { value: 'primaryIdValue', label: 'Nomor ID' },
  { value: 'className', label: 'Kelas / Unit' },
  { value: 'birthLine', label: 'Tempat & Tgl Lahir' },
  { value: 'institutionName', label: 'Nama Lembaga' },
  { value: 'institutionAddress', label: 'Alamat Lembaga' },
  { value: 'subHeader', label: 'Sub Header / NPSN' },
  { value: 'cardTitle', label: 'Judul Kartu' },
  { value: 'eventSubtitle', label: 'Sub Judul / Tahun' },
  { value: 'mottoText', label: 'Motto Utama' },
  { value: 'validUntil', label: 'Masa Berlaku' },
  { value: 'backHeading', label: 'Judul Belakang' },
  { value: 'guardianLine', label: 'Wali / PJ' },
  { value: 'guardianPhone', label: 'No. HP Wali' },
  { value: 'bloodType', label: 'Golongan Darah' },
  { value: 'examRoomOrPost', label: 'Ruang / Pos' },
  { value: 'sessionOrShift', label: 'Sesi / Shift' },
  { value: 'roleOrPosition', label: 'Peran / Jabatan' },
  { value: 'leaderName', label: 'Nama Kepala' },
  { value: 'leaderNip', label: 'NIP Kepala' },
  { value: 'websiteUrl', label: 'Website' },
];

export interface CardElementInspectorProps {
  element: CardElementSchema;
  biodataVariantOptions: Array<{ value: string; label: string }>;
  onPatch: (
    patch: Partial<Omit<CardElementSchema, 'style'>> & {
      style?: Partial<CardElementStyle>;
    }
  ) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onResetStyle: () => void;
  onOpenDataPanel?: () => void;
  onOpenInstitutionTab?: () => void;
  onOpenRecipientEdit?: () => void;
  onOpenTemplateTab?: () => void;
  activeSubTab?: InspectorSubTab;
  onSubTabChange?: (tab: InspectorSubTab) => void;
  activeBiodataSummary?: string;
  onAlignCanvas?: (align: 'left' | 'centerH' | 'right' | 'top' | 'centerV' | 'bottom') => void;
  onReorderLayer?: (mode: 'front' | 'forward' | 'backward' | 'back') => void;
}

export function CardElementInspector({
  element,
  biodataVariantOptions,
  onPatch,
  onDuplicate,
  onDelete,
  onResetStyle,
  onOpenDataPanel,
  onOpenInstitutionTab,
  onOpenRecipientEdit,
  onOpenTemplateTab,
  activeSubTab,
  onSubTabChange,
  activeBiodataSummary,
  onAlignCanvas,
  onReorderLayer,
}: CardElementInspectorProps) {
  const [internalSubTab, setInternalSubTab] = useState<InspectorSubTab>('basic');
  const subTab = activeSubTab ?? internalSubTab;
  const setSubTab = (next: InspectorSubTab) => {
    setInternalSubTab(next);
    onSubTabChange?.(next);
  };
  const isInstitutionBound = Boolean(
    element.bindingKey && INSTITUTION_BINDING_KEYS.has(element.bindingKey)
  );
  const isRecipientBound = Boolean(
    element.bindingKey && RECIPIENT_BINDING_KEYS.has(element.bindingKey)
  );
  const s = element.style;
  const isTextLike = element.type === 'text' || element.type === 'badge';
  const isLineShape =
    element.type === 'shape' &&
    (s.shapeVariant === 'line' || s.shapeVariant === 'dashed_line');
  const numericRadius =
    typeof s.borderRadius === 'number'
      ? s.borderRadius
      : s.borderRadius === '999px'
      ? 999
      : parseInt(String(s.borderRadius || 0), 10) || 0;

  return (
    <div className="s5-studio-subbox s5-canva-inspector">
      {/* Compact Single-Row Header */}
      <div className="s5-insp-compact-head">
        <div className="s5-insp-el-meta">
          <strong title={element.label || element.id}>{element.label || element.id}</strong>
          <span className="s5-tnum">
            {element.type} · Z{element.zIndex}
          </span>
        </div>
        <div className="s5-insp-icon-actions">
          <button type="button" title="Duplikat" aria-label="Duplikat" onClick={onDuplicate}>
            <Copy size={13} />
          </button>
          <button
            type="button"
            title={element.locked ? 'Buka kunci' : 'Kunci'}
            aria-label={element.locked ? 'Buka kunci' : 'Kunci'}
            onClick={() => onPatch({ locked: !element.locked })}
          >
            {element.locked ? <Unlock size={13} /> : <Lock size={13} />}
          </button>
          <button
            type="button"
            title={element.hidden ? 'Tampilkan' : 'Sembunyikan'}
            aria-label={element.hidden ? 'Tampilkan' : 'Sembunyikan'}
            onClick={() => onPatch({ hidden: !element.hidden })}
          >
            {element.hidden ? <Eye size={13} /> : <EyeOff size={13} />}
          </button>
          <button type="button" title="Reset gaya & efek" aria-label="Reset gaya" onClick={onResetStyle}>
            <RotateCcw size={13} />
          </button>
          <button
            type="button"
            className="is-danger"
            title="Hapus elemen"
            aria-label="Hapus elemen"
            onClick={onDelete}
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      {element.locked && (
        <div className="s5-locked-notice">
          <Lock size={13} aria-hidden="true" />
          <span>Elemen terkunci.</span>
          <button type="button" onClick={() => onPatch({ locked: false })}>
            Buka Kunci
          </button>
        </div>
      )}

      {/* 3-Tab Progressive Disclosure Switcher (Zero Long Scroll) */}
      <div className="s5-insp-seg" role="tablist" aria-label="Kategori Pengaturan Elemen">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'basic'}
          className={subTab === 'basic' ? 'is-active' : ''}
          onClick={() => setSubTab('basic')}
        >
          <SlidersHorizontal size={12} /> Dasar
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'style'}
          className={subTab === 'style' ? 'is-active' : ''}
          onClick={() => setSubTab('style')}
        >
          <Palette size={12} /> Gaya &amp; Efek
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'position'}
          className={subTab === 'position' ? 'is-active' : ''}
          onClick={() => setSubTab('position')}
        >
          <Move size={12} /> Posisi
        </button>
      </div>

      {/* ================================================================= */}
      {/* SUB-TAB 1: DASAR (Konten, Font inti, Ganti Komponen/Ikon/Pola)     */}
      {/* ================================================================= */}
      {subTab === 'basic' && (
        <div className="s5-insp-tab-body">
          {/* 1-Click Contextual Source Bridges */}
          {isInstitutionBound && onOpenInstitutionTab && (
            <button type="button" className="s5-insp-jump-btn" onClick={onOpenInstitutionTab}>
              <Building2 size={13} /> Ubah Sumber di Profil Lembaga →
            </button>
          )}
          {isRecipientBound && onOpenRecipientEdit && (
            <button type="button" className="s5-insp-jump-btn" onClick={onOpenRecipientEdit}>
              <UserPen size={13} /> Edit Data Pemegang Kartu Ini →
            </button>
          )}
          {isTextLike && (
            <>
              <label className="field">
                <span>Teks (atau klik ganda langsung di kartu)</span>
                <textarea
                  rows={2}
                  value={element.content}
                  onChange={(e) => onPatch({ content: e.target.value })}
                />
              </label>

              <div className="s5-form-two-col">
                <label className="field">
                  <span>Font</span>
                  <select
                    value={s.fontFamily || 'Plus Jakarta Sans'}
                    onChange={(e) =>
                      onPatch({
                        style: { fontFamily: e.target.value as CardElementStyle['fontFamily'] },
                      })
                    }
                  >
                    {CARD_FONT_OPTIONS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.value}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Ukuran ({s.fontSize ?? 20}px)</span>
                  <input
                    type="number"
                    min={8}
                    max={96}
                    value={s.fontSize ?? 20}
                    onChange={(e) =>
                      onPatch({ style: { fontSize: Math.max(8, Number(e.target.value) || 18) } })
                    }
                  />
                </label>
              </div>

              <div className="s5-insp-toolbar-row">
                <div className="s5-canva-toggle-group">
                  <button
                    type="button"
                    aria-label="Tebal"
                    className={Number(s.fontWeight ?? 600) >= 700 ? 'is-active' : ''}
                    onClick={() =>
                      onPatch({
                        style: { fontWeight: Number(s.fontWeight ?? 600) >= 700 ? 500 : 800 },
                      })
                    }
                  >
                    <Bold size={13} />
                  </button>
                  <button
                    type="button"
                    aria-label="Miring"
                    className={s.fontStyle === 'italic' ? 'is-active' : ''}
                    onClick={() =>
                      onPatch({
                        style: { fontStyle: s.fontStyle === 'italic' ? 'normal' : 'italic' },
                      })
                    }
                  >
                    <Italic size={13} />
                  </button>
                  <button
                    type="button"
                    aria-label="Garis Bawah"
                    className={s.textDecoration === 'underline' ? 'is-active' : ''}
                    onClick={() =>
                      onPatch({
                        style: {
                          textDecoration: s.textDecoration === 'underline' ? 'none' : 'underline',
                        },
                      })
                    }
                  >
                    <Underline size={13} />
                  </button>
                  <button
                    type="button"
                    aria-label="Coret"
                    className={s.textDecoration === 'line-through' ? 'is-active' : ''}
                    onClick={() =>
                      onPatch({
                        style: {
                          textDecoration:
                            s.textDecoration === 'line-through' ? 'none' : 'line-through',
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
                    className={(s.textAlign ?? 'left') === 'left' ? 'is-active' : ''}
                    onClick={() => onPatch({ style: { textAlign: 'left' } })}
                  >
                    <AlignLeft size={13} />
                  </button>
                  <button
                    type="button"
                    aria-label="Rata Tengah"
                    className={s.textAlign === 'center' ? 'is-active' : ''}
                    onClick={() => onPatch({ style: { textAlign: 'center' } })}
                  >
                    <AlignCenter size={13} />
                  </button>
                  <button
                    type="button"
                    aria-label="Rata Kanan"
                    className={s.textAlign === 'right' ? 'is-active' : ''}
                    onClick={() => onPatch({ style: { textAlign: 'right' } })}
                  >
                    <AlignRight size={13} />
                  </button>
                </div>
                <button
                  type="button"
                  className={`s5-insp-chip ${s.textTransform === 'uppercase' ? 'is-active' : ''}`}
                  onClick={() =>
                    onPatch({
                      style: {
                        textTransform: s.textTransform === 'uppercase' ? 'none' : 'uppercase',
                      },
                    })
                  }
                >
                  AA
                </button>
                {element.type === 'text' && (
                  <button
                    type="button"
                    className={`s5-insp-chip ${s.wrapText === true ? 'is-active' : ''}`}
                    onClick={() => onPatch({ style: { wrapText: !(s.wrapText === true) } })}
                  >
                    <WrapText size={12} /> Wrap
                  </button>
                )}
              </div>

              <div className="s5-color-swatch-row">
                <label className="s5-swatch-picker" title="Pilih Warna Font">
                  <input
                    type="color"
                    value={resolveHexOrDefault(s.color, '#0F2922')}
                    onChange={(e) =>
                      onPatch({ style: { color: e.target.value, themeRole: undefined } })
                    }
                  />
                  <span>Warna</span>
                </label>
                <div className="s5-swatch-dots">
                  {TEXT_COLOR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      title={hex}
                      aria-label={`Warna font ${hex}`}
                      className={`s5-swatch-dot ${
                        s.color?.toLowerCase() === hex.toLowerCase() ? 'is-active' : ''
                      }`}
                      style={{ backgroundColor: hex }}
                      onClick={() => onPatch({ style: { color: hex, themeRole: undefined } })}
                    />
                  ))}
                </div>
              </div>

              <label className="field">
                <span>Sumber Data (Binding)</span>
                <select
                  value={element.bindingKey ?? ''}
                  onChange={(e) =>
                    onPatch({
                      bindingKey: (e.target.value || undefined) as CardBindingKey | undefined,
                    })
                  }
                >
                  {TEXT_BINDING_OPTIONS.map((opt) => (
                    <option key={opt.value || 'static'} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                className="s5-insp-jump-btn"
                onClick={() => setSubTab('style')}
              >
                <Sparkles size={13} /> Atur Outline, Efek Teks &amp; Bayangan →
              </button>
            </>
          )}

          {element.type === 'icon' && (
            <>
              <div className="s5-icon-picker-grid">
                {CARD_ICON_OPTIONS.map((opt) => {
                  const active = (s.iconName ?? 'star') === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      title={opt.label}
                      aria-label={`Pilih ikon ${opt.label}`}
                      aria-pressed={active}
                      className={`s5-icon-pick-btn ${active ? 'is-active' : ''}`}
                      onClick={() =>
                        onPatch({
                          label: `Ikon ${opt.label}`,
                          style: { iconName: opt.value as CardIconName },
                        })
                      }
                    >
                      <CardIconRenderer
                        name={opt.value}
                        size={16}
                        color={active ? '#FFFFFF' : '#0F2922'}
                        strokeWidth={2}
                      />
                    </button>
                  );
                })}
              </div>
              <div className="s5-form-two-col">
                <label className="field">
                  <span>Warna Ikon</span>
                  <input
                    type="color"
                    value={resolveHexOrDefault(s.color, '#062B54')}
                    onChange={(e) =>
                      onPatch({ style: { color: e.target.value, themeRole: undefined } })
                    }
                  />
                </label>
                <label className="field">
                  <span>Tebal Garis ({(s.iconStrokeWidth ?? 2.1).toFixed(1)})</span>
                  <input
                    type="range"
                    min={1}
                    max={3.5}
                    step={0.1}
                    value={s.iconStrokeWidth ?? 2.1}
                    onChange={(e) =>
                      onPatch({ style: { iconStrokeWidth: Number(e.target.value) } })
                    }
                  />
                </label>
              </div>
              <div className="s5-chip-row">
                <button
                  type="button"
                  className={`s5-insp-chip ${
                    !s.backgroundColor || s.backgroundColor === 'transparent' ? 'is-active' : ''
                  }`}
                  onClick={() =>
                    onPatch({
                      style: {
                        backgroundColor: 'transparent',
                        borderWidth: 0,
                        paddingX: 0,
                        paddingY: 0,
                      },
                    })
                  }
                >
                  Tanpa Latar
                </button>
                <button
                  type="button"
                  className={`s5-insp-chip ${s.shapeVariant === 'circle' ? 'is-active' : ''}`}
                  onClick={() =>
                    onPatch({
                      style: {
                        shapeVariant: 'circle',
                        backgroundColor:
                          s.backgroundColor && s.backgroundColor !== 'transparent'
                            ? s.backgroundColor
                            : '#062B54',
                        borderRadius: 999,
                        paddingX: Math.max(8, s.paddingX ?? 8),
                        paddingY: Math.max(8, s.paddingY ?? 8),
                        themeRole: undefined,
                      },
                    })
                  }
                >
                  Lingkaran
                </button>
                <button
                  type="button"
                  className={`s5-insp-chip ${s.shapeVariant === 'rect' ? 'is-active' : ''}`}
                  onClick={() =>
                    onPatch({
                      style: {
                        shapeVariant: 'rect',
                        backgroundColor:
                          s.backgroundColor && s.backgroundColor !== 'transparent'
                            ? s.backgroundColor
                            : '#062B54',
                        borderRadius: 12,
                        paddingX: Math.max(8, s.paddingX ?? 8),
                        paddingY: Math.max(8, s.paddingY ?? 8),
                        themeRole: undefined,
                      },
                    })
                  }
                >
                  Kotak
                </button>
                <label className="s5-toggle-check">
                  <input
                    type="checkbox"
                    checked={Boolean(s.iconFill)}
                    onChange={(e) => onPatch({ style: { iconFill: e.target.checked } })}
                  />
                  <span>Solid</span>
                </label>
              </div>
            </>
          )}

          {element.type === 'shape' && (
            <>
              <span className="s5-insp-subhead">Ganti Bentuk / Garis</span>
              <div className="s5-chip-row">
                {SHAPE_SWAP_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`s5-insp-chip ${
                      (s.shapeVariant ?? 'rect') === opt.value ? 'is-active' : ''
                    }`}
                    onClick={() =>
                      onPatch({
                        style: {
                          shapeVariant: opt.value,
                          ...(opt.value === 'circle' || opt.value === 'pill'
                            ? { borderRadius: 999 }
                            : opt.value === 'frame'
                            ? {
                                backgroundColor: 'transparent',
                                borderWidth: s.borderWidth || 4,
                                borderColor: s.borderColor || s.backgroundColor || '#062B54',
                              }
                            : opt.value === 'line' || opt.value === 'dashed_line'
                            ? {
                                borderWidth: Math.min(12, Math.max(2, s.borderWidth || 4)),
                                borderStyle: opt.value === 'dashed_line' ? 'dashed' : 'solid',
                              }
                            : {}),
                        },
                      })
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="s5-form-two-col">
                <label className="field">
                  <span>{isLineShape ? 'Warna Garis' : 'Warna Isi'}</span>
                  <input
                    type="color"
                    value={resolveHexOrDefault(
                      isLineShape ? s.borderColor || s.backgroundColor : s.backgroundColor,
                      '#064E3B'
                    )}
                    onChange={(e) =>
                      onPatch({
                        style: isLineShape
                          ? {
                              backgroundColor: e.target.value,
                              borderColor: e.target.value,
                              themeRole: undefined,
                            }
                          : { backgroundColor: e.target.value, themeRole: undefined },
                      })
                    }
                  />
                </label>
                <label className="field">
                  <span>
                    {isLineShape ? 'Tebal Garis' : 'Tebal Border'} (
                    {s.borderWidth ?? (isLineShape ? 4 : 0)}px)
                  </span>
                  <input
                    type="range"
                    min={isLineShape ? 1 : 0}
                    max={isLineShape ? 20 : 16}
                    step={1}
                    value={s.borderWidth ?? (isLineShape ? 4 : 0)}
                    onChange={(e) =>
                      onPatch({
                        style: {
                          borderWidth: Number(e.target.value),
                          borderColor: s.borderColor || s.backgroundColor || '#062B54',
                        },
                      })
                    }
                  />
                </label>
              </div>
            </>
          )}

          {element.type === 'svg_decor' && (
            <>
              <label className="field">
                <span>Pola Latar Template</span>
                <select
                  value={s.decorVariant ?? 'madrasah_portrait_navy_green_front'}
                  onChange={(e) =>
                    onPatch({
                      style: { decorVariant: e.target.value as CardDecorVariant },
                    })
                  }
                >
                  {CARD_DECOR_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="s5-form-two-col">
                <label className="field">
                  <span>Warna Utama</span>
                  <input
                    type="color"
                    value={resolveHexOrDefault(s.accentColor, '#062B54')}
                    onChange={(e) =>
                      onPatch({ style: { accentColor: e.target.value, themeRole: undefined } })
                    }
                  />
                </label>
                <label className="field">
                  <span>Warna Aksen</span>
                  <input
                    type="color"
                    value={resolveHexOrDefault(s.secondaryColor, '#6DC41A')}
                    onChange={(e) =>
                      onPatch({ style: { secondaryColor: e.target.value, themeRole: undefined } })
                    }
                  />
                </label>
                <label className="field">
                  <span>Warna Sekunder</span>
                  <input
                    type="color"
                    value={resolveHexOrDefault(s.tertiaryColor, '#0B8F2D')}
                    onChange={(e) =>
                      onPatch({ style: { tertiaryColor: e.target.value, themeRole: undefined } })
                    }
                  />
                </label>
                <label className="field">
                  <span>Warna Dasar</span>
                  <input
                    type="color"
                    value={resolveHexOrDefault(s.surfaceColor, '#F7FAFD')}
                    onChange={(e) =>
                      onPatch({ style: { surfaceColor: e.target.value, themeRole: undefined } })
                    }
                  />
                </label>
              </div>
              <label className="s5-toggle-check">
                <input
                  type="checkbox"
                  checked={!s.hideBakedIcons}
                  onChange={(e) => onPatch({ style: { hideBakedIcons: !e.target.checked } })}
                />
                <span>Tampilkan ikon bawaan latar</span>
              </label>
              {onOpenTemplateTab && (
                <button type="button" className="s5-insp-jump-btn" onClick={onOpenTemplateTab}>
                  <LayoutTemplate size={13} /> Ganti Template atau Palet Warna →
                </button>
              )}
            </>
          )}

          {(element.type === 'biodata_list' ||
            element.type === 'rules_list' ||
            element.type === 'barcode') && (
            <>
              {element.type === 'biodata_list' && onOpenDataPanel && (
                <button type="button" className="s5-insp-jump-btn is-primary" onClick={onOpenDataPanel}>
                  <ListChecks size={14} /> Pilih, Ubah Label &amp; Urutkan Baris Data
                  {activeBiodataSummary ? ` (${activeBiodataSummary})` : ''} →
                </button>
              )}
              {element.type === 'rules_list' && onOpenDataPanel && (
                <button type="button" className="s5-insp-jump-btn is-primary" onClick={onOpenDataPanel}>
                  <ListChecks size={14} /> Edit Poin Tata Tertib &amp; Website →
                </button>
              )}
              <div className="s5-form-two-col">
                {element.type === 'biodata_list' && (
                  <label className="field">
                    <span>Preset Biodata</span>
                    <select
                      value={s.biodataVariant || 'full6'}
                      onChange={(e) =>
                        onPatch({
                          style: {
                            biodataVariant: e.target.value as CardElementStyle['biodataVariant'],
                            customBiodataFields: undefined,
                          },
                        })
                      }
                    >
                      {biodataVariantOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="field">
                  <span>Ukuran Teks ({s.fontSize ?? 19}px)</span>
                  <input
                    type="number"
                    min={10}
                    max={34}
                    value={s.fontSize ?? 19}
                    onChange={(e) => onPatch({ style: { fontSize: Number(e.target.value) || 18 } })}
                  />
                </label>
                <label className="field">
                  <span>Warna Teks / Garis</span>
                  <input
                    type="color"
                    value={resolveHexOrDefault(s.color, '#0B2542')}
                    onChange={(e) =>
                      onPatch({ style: { color: e.target.value, themeRole: undefined } })
                    }
                  />
                </label>
                {element.type !== 'barcode' && (
                  <>
                    <label className="field">
                      <span>Warna Ikon / Nomor</span>
                      <input
                        type="color"
                        value={resolveHexOrDefault(s.accentColor, '#062B54')}
                        onChange={(e) =>
                          onPatch({
                            style: { accentColor: e.target.value, themeRole: undefined },
                          })
                        }
                      />
                    </label>
                    <label className="field">
                      <span>Jarak Baris ({s.rowGap ?? 12}px)</span>
                      <input
                        type="range"
                        min={2}
                        max={28}
                        step={1}
                        value={s.rowGap ?? 12}
                        onChange={(e) => onPatch({ style: { rowGap: Number(e.target.value) } })}
                      />
                    </label>
                  </>
                )}
                {element.type === 'biodata_list' && (
                  <label className="field">
                    <span>Lebar Label ({s.labelWidth ?? 155}px)</span>
                    <input
                      type="range"
                      min={90}
                      max={240}
                      step={5}
                      value={s.labelWidth ?? 155}
                      onChange={(e) => onPatch({ style: { labelWidth: Number(e.target.value) } })}
                    />
                  </label>
                )}
                {element.type === 'barcode' ? (
                  <label className="s5-toggle-check" style={{ alignSelf: 'end' }}>
                    <input
                      type="checkbox"
                      checked={s.showBarcodeText !== false}
                      onChange={(e) => onPatch({ style: { showBarcodeText: e.target.checked } })}
                    />
                    <span>Kode Bawah</span>
                  </label>
                ) : (
                  <label className="s5-toggle-check" style={{ alignSelf: 'end' }}>
                    <input
                      type="checkbox"
                      checked={s.showIcons !== false}
                      onChange={(e) => onPatch({ style: { showIcons: e.target.checked } })}
                    />
                    <span>{element.type === 'rules_list' ? 'Nomor Lingkaran' : 'Ikon Baris'}</span>
                  </label>
                )}
              </div>
            </>
          )}

          {element.type === 'qrcode' && (
            <div className="s5-form-two-col">
              <label className="field">
                <span>Warna Titik QR</span>
                <input
                  type="color"
                  value={resolveHexOrDefault(s.qrForeground, '#0B2923')}
                  onChange={(e) => onPatch({ style: { qrForeground: e.target.value } })}
                />
              </label>
              <label className="field">
                <span>Latar QR</span>
                <input
                  type="color"
                  value={resolveHexOrDefault(s.qrBackground, '#FFFFFF')}
                  onChange={(e) => onPatch({ style: { qrBackground: e.target.value } })}
                />
              </label>
            </div>
          )}

          {(element.type === 'photo' || element.type === 'signature') && (
            <div className="s5-form-two-col">
              <label className="field">
                <span>Mode Bingkai</span>
                <select
                  value={s.objectFit ?? 'cover'}
                  onChange={(e) =>
                    onPatch({ style: { objectFit: e.target.value as 'cover' | 'contain' } })
                  }
                >
                  <option value="cover">Isi Penuh (Cover)</option>
                  <option value="contain">Utuh (Contain)</option>
                </select>
              </label>
              <label className="field">
                <span>Padding ({s.paddingX ?? 0}px)</span>
                <input
                  type="range"
                  min={0}
                  max={24}
                  step={1}
                  value={s.paddingX ?? 0}
                  onChange={(e) =>
                    onPatch({
                      style: {
                        paddingX: Number(e.target.value),
                        paddingY: Number(e.target.value),
                      },
                    })
                  }
                />
              </label>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 2: GAYA & EFEK (Outline, Efek Font, Fill, Border, Radius) */}
      {/* ================================================================= */}
      {subTab === 'style' && (
        <div className="s5-insp-tab-body">
          {isTextLike && (
            <>
              <div className="s5-insp-subcard">
                <div className="s5-insp-subhead">
                  <span>Outline / Garis Tepi Huruf</span>
                  {(s.textStrokeWidth ?? 0) > 0 && (
                    <button
                      type="button"
                      className="s5-insp-mini-clear"
                      onClick={() => onPatch({ style: { textStrokeWidth: 0 } })}
                    >
                      Hapus
                    </button>
                  )}
                </div>
                <div className="s5-form-two-col">
                  <label className="field">
                    <span>Warna Outline</span>
                    <input
                      type="color"
                      value={resolveHexOrDefault(s.textStrokeColor, '#FFFFFF')}
                      onChange={(e) =>
                        onPatch({
                          style: {
                            textStrokeColor: e.target.value,
                            textStrokeWidth: Math.max(1, s.textStrokeWidth ?? 1.5),
                          },
                        })
                      }
                    />
                  </label>
                  <label className="field">
                    <span>Tebal ({(s.textStrokeWidth ?? 0).toFixed(1)}px)</span>
                    <input
                      type="range"
                      min={0}
                      max={6}
                      step={0.2}
                      value={s.textStrokeWidth ?? 0}
                      onChange={(e) =>
                        onPatch({
                          style: {
                            textStrokeWidth: Number(e.target.value),
                            textStrokeColor: s.textStrokeColor || '#FFFFFF',
                          },
                        })
                      }
                    />
                  </label>
                </div>
              </div>

              <div className="s5-insp-subcard">
                <span className="s5-insp-subhead">Efek Teks Canva</span>
                <div className="s5-chip-row">
                  {TEXT_EFFECT_OPTIONS.map((fx) => (
                    <button
                      key={fx.value}
                      type="button"
                      className={`s5-insp-chip ${
                        (s.textEffect ?? 'none') === fx.value ? 'is-active' : ''
                      }`}
                      onClick={() =>
                        onPatch({
                          style: {
                            textEffect: fx.value,
                            ...(fx.value === 'glow' && !s.textShadowColor
                              ? { textShadowColor: '#6DC41A', textShadowBlur: 12 }
                              : {}),
                            ...(fx.value === 'background_pill' && !s.textBackgroundColor
                              ? {
                                  textBackgroundColor: '#062B54',
                                  textBackgroundRadius: 999,
                                  textBackgroundPadding: 10,
                                }
                              : {}),
                          },
                        })
                      }
                    >
                      {fx.label}
                    </button>
                  ))}
                </div>

                {s.textEffect && s.textEffect !== 'none' && s.textEffect !== 'background_pill' && (
                  <div className="s5-form-two-col" style={{ marginTop: '6px' }}>
                    <label className="field">
                      <span>Warna Efek</span>
                      <input
                        type="color"
                        value={resolveHexOrDefault(s.textShadowColor, '#062B54')}
                        onChange={(e) => onPatch({ style: { textShadowColor: e.target.value } })}
                      />
                    </label>
                    <label className="field">
                      <span>Blur ({s.textShadowBlur ?? 6}px)</span>
                      <input
                        type="range"
                        min={0}
                        max={24}
                        step={1}
                        value={s.textShadowBlur ?? 6}
                        onChange={(e) =>
                          onPatch({ style: { textShadowBlur: Number(e.target.value) } })
                        }
                      />
                    </label>
                    <label className="field">
                      <span>Geser X ({s.textShadowOffsetX ?? 2}px)</span>
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={1}
                        value={s.textShadowOffsetX ?? 2}
                        onChange={(e) =>
                          onPatch({ style: { textShadowOffsetX: Number(e.target.value) } })
                        }
                      />
                    </label>
                    <label className="field">
                      <span>Geser Y ({s.textShadowOffsetY ?? 2}px)</span>
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={1}
                        value={s.textShadowOffsetY ?? 2}
                        onChange={(e) =>
                          onPatch({ style: { textShadowOffsetY: Number(e.target.value) } })
                        }
                      />
                    </label>
                  </div>
                )}

                {s.textEffect === 'background_pill' && (
                  <div className="s5-form-two-col" style={{ marginTop: '6px' }}>
                    <label className="field">
                      <span>Warna Pill</span>
                      <input
                        type="color"
                        value={resolveHexOrDefault(s.textBackgroundColor, '#062B54')}
                        onChange={(e) =>
                          onPatch({ style: { textBackgroundColor: e.target.value } })
                        }
                      />
                    </label>
                    <label className="field">
                      <span>Padding ({s.textBackgroundPadding ?? 10}px)</span>
                      <input
                        type="range"
                        min={2}
                        max={24}
                        step={1}
                        value={s.textBackgroundPadding ?? 10}
                        onChange={(e) =>
                          onPatch({ style: { textBackgroundPadding: Number(e.target.value) } })
                        }
                      />
                    </label>
                  </div>
                )}
              </div>

              <div className="s5-form-two-col">
                <label className="field">
                  <span>Jarak Baris ({(s.lineHeight ?? 1.24).toFixed(2)})</span>
                  <input
                    type="range"
                    min={0.9}
                    max={2.2}
                    step={0.04}
                    value={s.lineHeight ?? 1.24}
                    onChange={(e) => onPatch({ style: { lineHeight: Number(e.target.value) } })}
                  />
                </label>
                <label className="field">
                  <span>Jarak Huruf ({parseFloat(s.letterSpacing || '0') || 0}em)</span>
                  <input
                    type="range"
                    min={-0.06}
                    max={0.28}
                    step={0.01}
                    value={parseFloat(s.letterSpacing || '0') || 0}
                    onChange={(e) => onPatch({ style: { letterSpacing: String(e.target.value) } })}
                  />
                </label>
              </div>
            </>
          )}

          {element.type !== 'svg_decor' && (
            <>
              <div className="s5-form-two-col">
                <label className="field">
                  <span>{isLineShape ? 'Warna Garis' : 'Warna Isi / Latar'}</span>
                  <div className="s5-inline-color-clear">
                    <input
                      type="color"
                      value={resolveHexOrDefault(
                        isLineShape ? s.borderColor || s.backgroundColor : s.backgroundColor,
                        '#064E3B'
                      )}
                      onChange={(e) =>
                        onPatch({
                          style: isLineShape
                            ? {
                                backgroundColor: e.target.value,
                                borderColor: e.target.value,
                                themeRole: undefined,
                              }
                            : { backgroundColor: e.target.value, themeRole: undefined },
                        })
                      }
                    />
                    {!isLineShape && s.backgroundColor && s.backgroundColor !== 'transparent' && (
                      <button
                        type="button"
                        className="s5-insp-mini-clear"
                        onClick={() =>
                          onPatch({
                            style: { backgroundColor: 'transparent', gradientColor: undefined },
                          })
                        }
                      >
                        Transparan
                      </button>
                    )}
                  </div>
                </label>
                {!isLineShape && (
                  <label className="field">
                    <span>Gradien (Opsional)</span>
                    <div className="s5-inline-color-clear">
                      <input
                        type="color"
                        value={resolveHexOrDefault(s.gradientColor, '#0B8F2D')}
                        onChange={(e) =>
                          onPatch({
                            style: {
                              gradientColor: e.target.value,
                              backgroundColor:
                                s.backgroundColor && s.backgroundColor !== 'transparent'
                                  ? s.backgroundColor
                                  : '#062B54',
                              themeRole: undefined,
                            },
                          })
                        }
                      />
                      {s.gradientColor && (
                        <button
                          type="button"
                          className="s5-insp-mini-clear"
                          onClick={() => onPatch({ style: { gradientColor: undefined } })}
                        >
                          Solid
                        </button>
                      )}
                    </div>
                  </label>
                )}
              </div>

              {!isLineShape && s.gradientColor && (
                <label className="field">
                  <span>Sudut Gradien ({s.gradientAngle ?? 135}°)</span>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    step={5}
                    value={s.gradientAngle ?? 135}
                    onChange={(e) => onPatch({ style: { gradientAngle: Number(e.target.value) } })}
                  />
                </label>
              )}

              <div className="s5-form-two-col">
                <label className="field">
                  <span>Tebal Border ({s.borderWidth ?? (isLineShape ? 4 : 0)}px)</span>
                  <input
                    type="range"
                    min={isLineShape ? 1 : 0}
                    max={isLineShape ? 20 : 16}
                    step={1}
                    value={s.borderWidth ?? (isLineShape ? 4 : 0)}
                    onChange={(e) =>
                      onPatch({
                        style: {
                          borderWidth: Number(e.target.value),
                          borderColor: s.borderColor || s.backgroundColor || '#062B54',
                        },
                      })
                    }
                  />
                </label>
                <label className="field">
                  <span>Warna Border</span>
                  <input
                    type="color"
                    value={resolveHexOrDefault(s.borderColor, '#062B54')}
                    onChange={(e) =>
                      onPatch({
                        style: {
                          borderColor: e.target.value,
                          borderWidth: Math.max(1, s.borderWidth ?? 2),
                          themeRole: undefined,
                        },
                      })
                    }
                  />
                </label>
              </div>

              <div className="s5-chip-row">
                {BORDER_STYLE_OPTIONS.map((bs) => (
                  <button
                    key={bs.value}
                    type="button"
                    className={`s5-insp-chip ${
                      (s.borderStyle ?? 'solid') === bs.value ? 'is-active' : ''
                    }`}
                    onClick={() =>
                      onPatch({
                        style: {
                          borderStyle: bs.value,
                          ...(bs.value === 'dashed' && isLineShape
                            ? { shapeVariant: 'dashed_line' }
                            : {}),
                          ...(bs.value === 'solid' && s.shapeVariant === 'dashed_line'
                            ? { shapeVariant: 'line' }
                            : {}),
                        },
                      })
                    }
                  >
                    {bs.label}
                  </button>
                ))}
              </div>

              {!isLineShape && (
                <>
                  <label className="field">
                    <span>
                      Lengkungan ({numericRadius >= 900 ? 'Pill' : `${numericRadius}px`})
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={Math.min(100, numericRadius)}
                      onChange={(e) => onPatch({ style: { borderRadius: Number(e.target.value) } })}
                    />
                  </label>
                  <div className="s5-chip-row">
                    {[
                      { label: '0', val: 0 },
                      { label: '8', val: 8 },
                      { label: '16', val: 16 },
                      { label: '28', val: 28 },
                      { label: 'Pill', val: 999 },
                    ].map((r) => (
                      <button
                        key={r.label}
                        type="button"
                        className={`s5-insp-chip ${numericRadius === r.val ? 'is-active' : ''}`}
                        onClick={() => onPatch({ style: { borderRadius: r.val } })}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </>
              )}

              <div className="s5-insp-subcard">
                <span className="s5-insp-subhead">Bayangan &amp; Glow</span>
                <div className="s5-chip-row">
                  {SHADOW_PRESET_OPTIONS.map((sp) => (
                    <button
                      key={sp.value}
                      type="button"
                      className={`s5-insp-chip ${
                        (s.shadowPreset ?? 'none') === sp.value ? 'is-active' : ''
                      }`}
                      onClick={() => onPatch({ style: { shadowPreset: sp.value } })}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
                {s.shadowPreset && s.shadowPreset !== 'none' && (
                  <label className="field" style={{ marginTop: '4px' }}>
                    <span>Warna Bayangan</span>
                    <input
                      type="color"
                      value={resolveHexOrDefault(s.shadowColor, '#0F172A')}
                      onChange={(e) => onPatch({ style: { shadowColor: e.target.value } })}
                    />
                  </label>
                )}
              </div>

              <label className="field">
                <span>Opasitas ({Math.round((s.opacity ?? 1) * 100)}%)</span>
                <input
                  type="range"
                  min={5}
                  max={100}
                  step={5}
                  value={Math.round((s.opacity ?? 1) * 100)}
                  onChange={(e) => onPatch({ style: { opacity: Number(e.target.value) / 100 } })}
                />
              </label>

              {/* Rare controls tucked into collapsible progressive disclosure */}
              <details className="s5-insp-advanced">
                <summary>Pengaturan Lanjutan (Blur &amp; Blend Mode)</summary>
                <div className="s5-form-two-col" style={{ marginTop: '6px' }}>
                  <label className="field">
                    <span>Blur ({s.filterBlur ?? 0}px)</span>
                    <input
                      type="range"
                      min={0}
                      max={12}
                      step={0.5}
                      value={s.filterBlur ?? 0}
                      onChange={(e) => onPatch({ style: { filterBlur: Number(e.target.value) } })}
                    />
                  </label>
                  <label className="field">
                    <span>Blend Mode</span>
                    <select
                      value={s.mixBlendMode ?? 'normal'}
                      onChange={(e) =>
                        onPatch({
                          style: {
                            mixBlendMode: e.target.value as CardElementStyle['mixBlendMode'],
                          },
                        })
                      }
                    >
                      <option value="normal">Normal</option>
                      <option value="multiply">Multiply</option>
                      <option value="screen">Screen</option>
                      <option value="overlay">Overlay</option>
                    </select>
                  </label>
                </div>
              </details>
            </>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 3: POSISI (X/Y/W/H, Rotasi, Sejajar, Urutan Layer)        */}
      {/* ================================================================= */}
      {subTab === 'position' && (
        <div className="s5-insp-tab-body">
          <div className="s5-form-two-col">
            <label className="field">
              <span>X (px)</span>
              <input
                type="number"
                value={element.x}
                onChange={(e) => onPatch({ x: Number(e.target.value) || 0 })}
              />
            </label>
            <label className="field">
              <span>Y (px)</span>
              <input
                type="number"
                value={element.y}
                onChange={(e) => onPatch({ y: Number(e.target.value) || 0 })}
              />
            </label>
            <label className="field">
              <span>Lebar (px)</span>
              <input
                type="number"
                min={element.type === 'qrcode' ? 90 : 12}
                value={element.width}
                onChange={(e) => onPatch({ width: Math.max(12, Number(e.target.value) || 90) })}
              />
            </label>
            <label className="field">
              <span>Tinggi (px)</span>
              <input
                type="number"
                min={element.type === 'qrcode' ? 90 : 6}
                value={element.height}
                onChange={(e) => onPatch({ height: Math.max(6, Number(e.target.value) || 90) })}
              />
            </label>
          </div>

          <label className="field">
            <span>Rotasi ({element.rotation}°)</span>
            <input
              type="range"
              min={-180}
              max={180}
              step={1}
              value={element.rotation}
              onChange={(e) => onPatch({ rotation: Number(e.target.value) })}
            />
          </label>
          <div className="s5-chip-row">
            {[-90, -15, 0, 15, 90].map((deg) => (
              <button
                key={deg}
                type="button"
                className={`s5-insp-chip ${element.rotation === deg ? 'is-active' : ''}`}
                onClick={() => onPatch({ rotation: deg })}
              >
                {deg}°
              </button>
            ))}
          </div>

          {onAlignCanvas && (
            <div className="s5-insp-subcard">
              <span className="s5-insp-subhead">Sejajarkan ke Kanvas</span>
              <div className="s5-align-pop-grid">
                <button type="button" onClick={() => onAlignCanvas('left')}>Kiri</button>
                <button type="button" onClick={() => onAlignCanvas('centerH')}>Tengah H</button>
                <button type="button" onClick={() => onAlignCanvas('right')}>Kanan</button>
                <button type="button" onClick={() => onAlignCanvas('top')}>Atas</button>
                <button type="button" onClick={() => onAlignCanvas('centerV')}>Tengah V</button>
                <button type="button" onClick={() => onAlignCanvas('bottom')}>Bawah</button>
              </div>
            </div>
          )}

          {onReorderLayer && (
            <div className="s5-insp-subcard">
              <span className="s5-insp-subhead">Urutan Layer</span>
              <div className="s5-align-pop-grid is-two-col">
                <button type="button" onClick={() => onReorderLayer('front')}>Paling Depan</button>
                <button type="button" onClick={() => onReorderLayer('forward')}>Maju (+1)</button>
                <button type="button" onClick={() => onReorderLayer('backward')}>Mundur (-1)</button>
                <button type="button" onClick={() => onReorderLayer('back')}>Paling Belakang</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
