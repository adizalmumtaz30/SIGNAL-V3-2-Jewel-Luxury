import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Eye, EyeOff, RotateCcw, Sparkles } from 'lucide-react';
import type {
  BiodataFieldConfig,
  CardCustomization,
  CardElementSchema,
  CardElementStyle,
  CardRecipient,
} from '../../domain/cards/types';
import {
  BIODATA_FIELD_CATALOG,
  getDefaultBiodataFieldsForVariant,
  resolveBiodataVariant,
} from '../../utils/cardBarcode';

export interface CardDataFieldsPanelProps {
  activeSide: 'front' | 'back';
  elements: CardElementSchema[];
  customization: CardCustomization;
  recipient: CardRecipient;
  onUpdateElement: (
    elementId: string,
    patch: Partial<Omit<CardElementSchema, 'style'>> & {
      style?: Partial<CardElementStyle>;
    },
    recordHistory?: boolean
  ) => void;
  onSelectElement: (elementId: string) => void;
  onPatchCustomization: (patch: Partial<CardCustomization>) => void;
  onAiGenerateRules?: () => void;
  aiRulesBusy?: boolean;
}

const BIODATA_QUICK_PRESETS: ReadonlyArray<{
  label: string;
  variant: Exclude<NonNullable<CardElementStyle['biodataVariant']>, 'auto'>;
}> = [
  { label: 'Pelajar 5', variant: 'portrait5' },
  { label: 'Pelajar 6', variant: 'full6' },
  { label: 'Lengkap + Wali', variant: 'full7' },
  { label: 'Ujian', variant: 'exam5' },
  { label: 'Panitia', variant: 'committee4' },
  { label: 'Guru', variant: 'teacher5' },
  { label: 'Ringkas 3', variant: 'compact3' },
];

function getEnabledSignature(fields: BiodataFieldConfig[]): string {
  return fields
    .filter((f) => f.enabled)
    .map((f) => f.key)
    .join(',');
}

export function CardDataFieldsPanel({
  activeSide,
  elements,
  customization,
  recipient,
  onUpdateElement,
  onSelectElement,
  onPatchCustomization,
  onAiGenerateRules,
  aiRulesBusy,
}: CardDataFieldsPanelProps) {
  const biodataElements = useMemo(
    () => elements.filter((e) => e.type === 'biodata_list'),
    [elements]
  );
  const [selectedBiodataId, setSelectedBiodataId] = useState<string>('');

  useEffect(() => {
    if (biodataElements.length === 0) {
      setSelectedBiodataId('');
      return;
    }
    if (!biodataElements.some((el) => el.id === selectedBiodataId)) {
      setSelectedBiodataId(biodataElements[0]!.id);
    }
  }, [biodataElements, selectedBiodataId]);

  const biodataEl =
    biodataElements.find((e) => e.id === selectedBiodataId) ?? biodataElements[0] ?? null;

  const toggleableElements = useMemo(
    () =>
      elements
        .filter((e) => e.type !== 'svg_decor')
        .sort((a, b) => b.zIndex - a.zIndex),
    [elements]
  );

  const activeKind = recipient.cardKind ?? customization.cardKind;

  const currentFields: BiodataFieldConfig[] = useMemo(() => {
    if (!biodataEl) return [];
    if (biodataEl.style.customBiodataFields && biodataEl.style.customBiodataFields.length > 0) {
      return biodataEl.style.customBiodataFields;
    }
    return getDefaultBiodataFieldsForVariant(
      biodataEl.style.biodataVariant ?? 'full6',
      activeKind,
      recipient
    );
  }, [biodataEl, activeKind, recipient]);

  const enabledCount = currentFields.filter((f) => f.enabled).length;
  const activeEnabledSig = getEnabledSignature(currentFields);

  const presetSignatures = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of BIODATA_QUICK_PRESETS) {
      map.set(
        p.variant,
        getEnabledSignature(getDefaultBiodataFieldsForVariant(p.variant, activeKind, recipient))
      );
    }
    return map;
  }, [activeKind, recipient]);

  const resolvedCurrentVariant = biodataEl
    ? resolveBiodataVariant(biodataEl.style.biodataVariant ?? 'full6', activeKind, recipient)
    : null;

  const commitFields = (next: BiodataFieldConfig[], recordHistory = true) => {
    if (!biodataEl) return;
    onUpdateElement(
      biodataEl.id,
      {
        style: { customBiodataFields: next },
      },
      recordHistory
    );
  };

  const toggleField = (idx: number) => {
    const next = currentFields.map((f, i) => (i === idx ? { ...f, enabled: !f.enabled } : f));
    commitFields(next, true);
  };

  const renameField = (idx: number, label: string) => {
    const next = currentFields.map((f, i) => (i === idx ? { ...f, label } : f));
    commitFields(next, true);
  };

  const moveField = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= currentFields.length) return;
    const next = [...currentFields];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item!);
    commitFields(next, true);
  };

  const applyPreset = (variant: Exclude<NonNullable<CardElementStyle['biodataVariant']>, 'auto'>) => {
    if (!biodataEl) return;
    onUpdateElement(
      biodataEl.id,
      {
        style: {
          biodataVariant: variant,
          customBiodataFields: undefined,
        },
      },
      true
    );
  };

  const resetToPreset = () => {
    if (!biodataEl) return;
    onUpdateElement(
      biodataEl.id,
      {
        style: { customBiodataFields: undefined },
      },
      true
    );
  };

  const hasRulesElement = elements.some((e) => e.type === 'rules_list');
  const showRulesEditor = activeSide === 'back' || hasRulesElement;
  const showBiodataSection = activeSide === 'front' || Boolean(biodataEl);

  return (
    <div className="s5-data-panel">
      {/* Context-aware Back Side Rules Editor (shown first on Back side) */}
      {showRulesEditor && (
        <div className="s5-studio-subbox s5-compact-subbox">
          <div className="s5-panel-section-head">
            <div>
              <h4>Tata Tertib &amp; Isi Sisi Belakang</h4>
              <p>1 baris = 1 poin. Langsung sinkron dengan kanvas dan PDF.</p>
            </div>
            {onAiGenerateRules && (
              <button
                type="button"
                className="s5-insp-chip is-active"
                disabled={aiRulesBusy}
                onClick={onAiGenerateRules}
              >
                <Sparkles size={11} /> {aiRulesBusy ? 'Menyusun…' : 'Susun AI'}
              </button>
            )}
          </div>
          <label className="field">
            <span>Judul Belakang</span>
            <input
              value={customization.backHeading}
              onChange={(e) => onPatchCustomization({ backHeading: e.target.value })}
            />
          </label>
          <label className="field">
            <span>Butir Tata Tertib</span>
            <textarea
              rows={4}
              value={customization.backRules.join('\n')}
              onChange={(e) =>
                onPatchCustomization({ backRules: e.target.value.split('\n') })
              }
            />
          </label>
          <label className="field">
            <span>Website Sekolah (Footer)</span>
            <input
              value={customization.websiteUrl ?? ''}
              placeholder="www.madrasah.sch.id"
              onChange={(e) => onPatchCustomization({ websiteUrl: e.target.value })}
            />
          </label>
        </div>
      )}

      {/* 1. Custom Selectable Biodata Fields */}
      {showBiodataSection && (
      <div className="s5-studio-subbox s5-compact-subbox">
        <div className="s5-panel-section-head">
          <div>
            <h4>Baris Biodata di Kartu ({enabledCount}/{currentFields.length})</h4>
            <p>Centang data yang tampil, ubah label, atur urutan, dan lebar kolom label.</p>
          </div>
          {biodataEl && biodataEl.style.customBiodataFields && (
            <button
              type="button"
              className="s5-insp-mini-clear"
              onClick={resetToPreset}
              title="Kembalikan ke susunan bawaan preset"
            >
              <RotateCcw size={11} /> Reset
            </button>
          )}
        </div>

        {biodataElements.length > 1 && (
          <div className="s5-chip-row" aria-label="Pilih Blok Biodata">
            {biodataElements.map((el, idx) => (
              <button
                key={el.id}
                type="button"
                className={`s5-insp-chip ${biodataEl?.id === el.id ? 'is-active' : ''}`}
                onClick={() => setSelectedBiodataId(el.id)}
              >
                {el.label || `Blok Biodata ${idx + 1}`}
              </button>
            ))}
          </div>
        )}

        {biodataEl ? (
          <>
            <div className="s5-chip-row">
              {BIODATA_QUICK_PRESETS.map((p) => {
                const isActive =
                  (!biodataEl.style.customBiodataFields && resolvedCurrentVariant === p.variant) ||
                  activeEnabledSig === presetSignatures.get(p.variant);
                return (
                  <button
                    key={p.variant}
                    type="button"
                    aria-pressed={isActive}
                    className={`s5-insp-chip ${isActive ? 'is-active' : ''}`}
                    onClick={() => applyPreset(p.variant)}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            <div className="s5-data-field-list" data-lenis-prevent="true">
              {currentFields.map((cfg, idx) => {
                const meta = BIODATA_FIELD_CATALOG.find((c) => c.key === cfg.key);
                const fallbackLabel = meta?.defaultLabel ?? cfg.key;
                return (
                  <div
                    key={cfg.key}
                    className={`s5-data-field-row ${cfg.enabled ? 'is-enabled' : ''}`}
                  >
                    <button
                      type="button"
                      className="s5-data-check-btn"
                      aria-label={`${cfg.enabled ? 'Sembunyikan' : 'Tampilkan'} ${fallbackLabel}`}
                      aria-pressed={cfg.enabled}
                      onClick={() => toggleField(idx)}
                    >
                      {cfg.enabled && <Check size={12} strokeWidth={3} />}
                    </button>

                    <input
                      type="text"
                      className="s5-data-label-input"
                      aria-label={`Label untuk ${fallbackLabel}`}
                      value={cfg.label ?? ''}
                      placeholder={`Bawaan: ${fallbackLabel}`}
                      onChange={(e) => renameField(idx, e.target.value)}
                    />

                    <div className="s5-data-row-move">
                      <button
                        type="button"
                        disabled={idx === 0}
                        aria-label={`Naikkan ${cfg.label || fallbackLabel}`}
                        onClick={() => moveField(idx, -1)}
                      >
                        <ArrowUp size={11} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === currentFields.length - 1}
                        aria-label={`Turunkan ${cfg.label || fallbackLabel}`}
                        onClick={() => moveField(idx, 1)}
                      >
                        <ArrowDown size={11} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <label className="field">
              <span>Lebar Kolom Label ({biodataEl.style.labelWidth ?? 155}px)</span>
              <input
                type="range"
                min={90}
                max={240}
                step={5}
                value={biodataEl.style.labelWidth ?? 155}
                onChange={(e) =>
                  onUpdateElement(
                    biodataEl.id,
                    { style: { labelWidth: Number(e.target.value) } },
                    true
                  )
                }
              />
            </label>
          </>
        ) : (
          <p className="s5-data-empty-note">
            Sisi {activeSide === 'front' ? 'Depan' : 'Belakang'} belum memiliki blok Biodata.
            Tambahkan lewat tab <strong>Tambah → Biodata</strong> untuk memilih baris data.
          </p>
        )}
      </div>
      )}

      {/* 2. Quick Show/Hide Card Components */}
      <div className="s5-studio-subbox s5-compact-subbox">
        <div className="s5-panel-section-head">
          <h4>Tampilkan / Sembunyikan Komponen ({activeSide === 'front' ? 'Depan' : 'Belakang'})</h4>
        </div>
        <div className="s5-data-comp-grid">
          {toggleableElements.map((el) => {
            const visible = !el.hidden;
            return (
              <div
                key={el.id}
                className={`s5-data-comp-chip ${visible ? 'is-on' : 'is-off'}`}
              >
                <button
                  type="button"
                  className="s5-data-comp-toggle"
                  onClick={() => onUpdateElement(el.id, { hidden: !el.hidden }, true)}
                  aria-label={`${visible ? 'Sembunyikan' : 'Tampilkan'} ${el.label || el.type}`}
                >
                  {visible ? <Eye size={13} /> : <EyeOff size={13} />}
                </button>
                <button
                  type="button"
                  className="s5-data-comp-name"
                  onClick={() => onSelectElement(el.id)}
                  title="Klik untuk mengedit elemen ini"
                >
                  {el.label || el.type}
                </button>
              </div>
            );
          })}
        </div>

        <div className="s5-toggle-row">
          <label className="s5-toggle-check">
            <input
              type="checkbox"
              checked={customization.showQrCode}
              onChange={(e) => onPatchCustomization({ showQrCode: e.target.checked })}
            />
            <span>QR Verifikasi</span>
          </label>
          <label className="s5-toggle-check">
            <input
              type="checkbox"
              checked={customization.showSignature}
              onChange={(e) => onPatchCustomization({ showSignature: e.target.checked })}
            />
            <span>TTD &amp; Stempel</span>
          </label>
          <label className="s5-toggle-check">
            <input
              type="checkbox"
              checked={customization.showLanyardSlot !== false}
              onChange={(e) => onPatchCustomization({ showLanyardSlot: e.target.checked })}
            />
            <span>Lubang Lanyard</span>
          </label>
        </div>
      </div>

      {/* 3. Quick Card Global Texts */}
      <div className="s5-studio-subbox s5-compact-subbox">
        <div className="s5-panel-section-head">
          <h4>Teks Cepat Kartu</h4>
        </div>
        <div className="s5-form-two-col">
          <label className="field">
            <span>Judul Kartu</span>
            <input
              value={customization.cardTitle}
              onChange={(e) => onPatchCustomization({ cardTitle: e.target.value })}
            />
          </label>
          <label className="field">
            <span>Masa Berlaku</span>
            <input
              value={customization.validUntil}
              onChange={(e) => onPatchCustomization({ validUntil: e.target.value })}
            />
          </label>
          <label className="field">
            <span>Motto</span>
            <input
              value={customization.mottoText || ''}
              onChange={(e) => onPatchCustomization({ mottoText: e.target.value })}
            />
          </label>
          {!showRulesEditor && (
            <label className="field">
              <span>Judul Belakang</span>
              <input
                value={customization.backHeading}
                onChange={(e) => onPatchCustomization({ backHeading: e.target.value })}
              />
            </label>
          )}
        </div>
      </div>
    </div>
  );
}
