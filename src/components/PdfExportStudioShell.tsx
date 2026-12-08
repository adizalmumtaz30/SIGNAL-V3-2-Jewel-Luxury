import { useEffect, useId, type ReactNode } from 'react';
import { Download, RotateCcw, X } from 'lucide-react';
import type { KopRenderMode } from '../domain/kopIdentity';
import { MotionModalDialog } from './KpiMotion';
import { JewelSegmentedControl } from './ui/JewelSegmentedControl';

export interface PdfStudioTabItem<T extends string> {
  id: T;
  label: string;
  icon: ReactNode;
}

export interface PdfExportStudioShellProps<T extends string> {
  ariaLabel: string;
  title: string;
  subtitle: string;
  headerIcon: ReactNode;
  tabs: Array<PdfStudioTabItem<T>>;
  activeTab: T;
  onTabChange: (tab: T) => void;
  tabAriaLabel: string;
  leftPaneContent: ReactNode;
  rightPaneContent: ReactNode;
  footerMeta: ReactNode;
  onClose: () => void;
  onExport: () => void;
  isExporting: boolean;
  exportDone?: boolean;
  exportDisabled?: boolean;
  exportLabel: string;
  secondaryAction?: {
    label: string;
    icon?: ReactNode;
    onClick: () => void;
    title?: string;
  };
}

/**
 * Shared Figma Pro Split-Studio Shell for SchedulePdfExportModal & AttendancePdfExportModal.
 */
export function PdfExportStudioShell<T extends string>({
  ariaLabel,
  title,
  subtitle,
  headerIcon,
  tabs,
  activeTab,
  onTabChange,
  tabAriaLabel,
  leftPaneContent,
  rightPaneContent,
  footerMeta,
  onClose,
  onExport,
  isExporting,
  exportDone = false,
  exportDisabled = false,
  exportLabel,
  secondaryAction,
}: PdfExportStudioShellProps<T>) {
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  return (
    <MotionModalDialog
      panelClassName="modal-panel s5-export-studio-panel"
      ariaLabel={ariaLabel}
      onBackdropMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-head s5-pdf-modal-head">
        <div className="modal-title-icon s5-pdf-modal-head-icon">{headerIcon}</div>
        <div className="s5-pdf-modal-head-copy">
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Tutup dialog">
          <X size={17} />
        </button>
      </div>

      <div className="s5-studio-body">
        <div className="s5-pdf-studio-grid">
          <div className="s5-studio-left-pane">
            <JewelSegmentedControl<T>
              ariaLabel={tabAriaLabel}
              layoutId="pdfStudioMainTabPill"
              className="s5-studio-tabs"
              size="sm"
              fullWidth
              activeId={activeTab}
              onChange={onTabChange}
              items={tabs.map((tab) => ({
                id: tab.id,
                label: tab.label,
                icon: tab.icon,
              }))}
            />

            {leftPaneContent}
          </div>

          <div className="s5-pdf-paper-stage is-viewport-host">{rightPaneContent}</div>
        </div>
      </div>

      <div className="s5-studio-footer">
        <span className="s5-tnum s5-pdf-footer-meta">{footerMeta}</span>
        <div className="s5-pdf-footer-actions">
          <button
            type="button"
            className="button button-secondary s5-pdf-footer-btn"
            onClick={onClose}
          >
            Batal
          </button>
          {secondaryAction && (
            <button
              type="button"
              className="button button-secondary s5-pdf-footer-btn"
              onClick={secondaryAction.onClick}
              title={secondaryAction.title}
            >
              {secondaryAction.icon}
              <span>{secondaryAction.label}</span>
            </button>
          )}
          <button
            type="button"
            className={`button button-primary s5-pdf-footer-btn-primary ${exportDone ? 'is-export-done' : ''}`}
            onClick={onExport}
            disabled={isExporting || exportDisabled || exportDone}
            aria-live="polite"
          >
            {exportDone ? (
              <span>✓ Selesai</span>
            ) : (
              <>
                <Download size={15} aria-hidden="true" />
                <span>{isExporting ? 'Memproses PDF…' : exportLabel}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </MotionModalDialog>
  );
}

export type PdfContentSubTab = 'kop' | 'title' | 'signer';

export interface PdfKopSignerContentEditorProps {
  subTab: PdfContentSubTab;
  onSubTabChange: (tab: PdfContentSubTab) => void;
  onResetDefault: () => void;
  kopMode: KopRenderMode;
  onKopModeChange: (mode: KopRenderMode) => void;
  schoolName: string;
  onSchoolNameChange: (v: string) => void;
  ministry: string;
  onMinistryChange: (v: string) => void;
  regionalOffice: string;
  onRegionalOfficeChange: (v: string) => void;
  legalDecree: string;
  onLegalDecreeChange: (v: string) => void;
  nsm: string;
  onNsmChange: (v: string) => void;
  npsn: string;
  onNpsnChange: (v: string) => void;
  accreditation: string;
  onAccreditationChange: (v: string) => void;
  address: string;
  onAddressChange: (v: string) => void;
  city: string;
  onCityChange: (v: string) => void;
  phone: string;
  onPhoneChange: (v: string) => void;
  documentTitle: string;
  onDocumentTitleChange: (v: string) => void;
  academicYear: string;
  onAcademicYearChange: (v: string) => void;
  semester: 'Ganjil' | 'Genap';
  onSemesterChange: (v: 'Ganjil' | 'Genap') => void;
  extraNotes?: string;
  onExtraNotesChange?: (v: string) => void;
  showSignerDateFields?: boolean;
  signerCity?: string;
  onSignerCityChange?: (v: string) => void;
  signerDate?: string;
  onSignerDateChange?: (v: string) => void;
  leftSignerTitle: string;
  onLeftSignerTitleChange: (v: string) => void;
  leftSignerName: string;
  onLeftSignerNameChange: (v: string) => void;
  leftSignerNip: string;
  onLeftSignerNipChange: (v: string) => void;
  rightSignerTitle: string;
  onRightSignerTitleChange: (v: string) => void;
  rightSignerName: string;
  onRightSignerNameChange: (v: string) => void;
  rightSignerNip: string;
  onRightSignerNipChange: (v: string) => void;
}

/**
 * Shared Kop Surat, Judul, dan Pejabat Pengesah Editor for all PDF Studios.
 */
export function PdfKopSignerContentEditor({
  subTab,
  onSubTabChange,
  onResetDefault,
  kopMode,
  onKopModeChange,
  schoolName,
  onSchoolNameChange,
  ministry,
  onMinistryChange,
  regionalOffice,
  onRegionalOfficeChange,
  legalDecree,
  onLegalDecreeChange,
  nsm,
  onNsmChange,
  npsn,
  onNpsnChange,
  accreditation,
  onAccreditationChange,
  address,
  onAddressChange,
  city,
  onCityChange,
  phone,
  onPhoneChange,
  documentTitle,
  onDocumentTitleChange,
  academicYear,
  onAcademicYearChange,
  semester,
  onSemesterChange,
  extraNotes,
  onExtraNotesChange,
  showSignerDateFields = false,
  signerCity = '',
  onSignerCityChange,
  signerDate = '',
  onSignerDateChange,
  leftSignerTitle,
  onLeftSignerTitleChange,
  leftSignerName,
  onLeftSignerNameChange,
  leftSignerNip,
  onLeftSignerNipChange,
  rightSignerTitle,
  onRightSignerTitleChange,
  rightSignerName,
  onRightSignerNameChange,
  rightSignerNip,
  onRightSignerNipChange,
}: PdfKopSignerContentEditorProps) {
  const uid = useId();
  return (
    <div className="s5-studio-card">
      <div className="s5-pdf-subtabs-bar">
        <JewelSegmentedControl<PdfContentSubTab>
          ariaLabel="Sub-bagian konten dokumen PDF"
          layoutId="pdfStudioContentSubtabPill"
          size="sm"
          activeId={subTab}
          onChange={onSubTabChange}
          items={[
            { id: 'kop', label: 'Kop Madrasah' },
            { id: 'title', label: 'Judul & Periode' },
            { id: 'signer', label: 'Pejabat & TTD' },
          ]}
        />

        <button type="button" onClick={onResetDefault} className="s5-pdf-reset-btn">
          <RotateCcw size={12} aria-hidden="true" />
          <span>Reset Default</span>
        </button>
      </div>

      {subTab === 'kop' && (
        <div className="s5-pdf-field-grid">
          <div className="field-group is-span-2">
            <span id={`${uid}-kop-mode-label`} className="field-label-text" style={{ fontSize: '12px', fontWeight: 700, color: '#28473e', display: 'block', marginBottom: '4px' }}>
              Mode Tampilan Kop Surat
            </span>
            <JewelSegmentedControl<KopRenderMode>
              ariaLabel="Mode Tampilan Kop Surat"
              layoutId="pdfStudioKopModePill"
              roleMode="radiogroup"
              size="sm"
              fullWidth
              activeId={kopMode}
              onChange={onKopModeChange}
              items={[
                { id: 'structured', label: 'Kop Terstruktur (Editable)' },
                { id: 'image', label: 'Gambar Kop Resmi Penuh' },
              ]}
            />
          </div>
          <div className="field-group is-span-2">
            <label htmlFor={`${uid}-school-name`}>Nama Resmi Madrasah</label>
            <input
              id={`${uid}-school-name`}
              type="text"
              className="is-strong"
              value={schoolName}
              onChange={(e) => onSchoolNameChange(e.target.value)}
            />
          </div>
          <div className="field-group is-span-2">
            <label htmlFor={`${uid}-ministry`}>Yayasan / Lembaga Menaungi</label>
            <input id={`${uid}-ministry`} type="text" value={ministry} onChange={(e) => onMinistryChange(e.target.value)} />
          </div>
          <div className="field-group is-span-2">
            <label htmlFor={`${uid}-regional`}>Akte Notaris / SK Pendirian</label>
            <input
              id={`${uid}-regional`}
              type="text"
              value={regionalOffice}
              onChange={(e) => onRegionalOfficeChange(e.target.value)}
            />
          </div>
          <div className="field-group is-span-2">
            <label htmlFor={`${uid}-legal`}>Keputusan Menkumham / SK Legalitas</label>
            <input
              id={`${uid}-legal`}
              type="text"
              value={legalDecree}
              onChange={(e) => onLegalDecreeChange(e.target.value)}
            />
          </div>
          <div className="field-group">
            <label htmlFor={`${uid}-nsm`}>NSM</label>
            <input id={`${uid}-nsm`} type="text" className="s5-tnum" value={nsm} onChange={(e) => onNsmChange(e.target.value)} />
          </div>
          <div className="field-group">
            <label htmlFor={`${uid}-npsn`}>NPSN</label>
            <input id={`${uid}-npsn`} type="text" className="s5-tnum" value={npsn} onChange={(e) => onNpsnChange(e.target.value)} />
          </div>
          <div className="field-group is-span-2">
            <label htmlFor={`${uid}-accred`}>Status Akreditasi</label>
            <input
              id={`${uid}-accred`}
              type="text"
              value={accreditation}
              onChange={(e) => onAccreditationChange(e.target.value)}
            />
          </div>
          <div className="field-group is-span-2">
            <label htmlFor={`${uid}-address`}>Alamat Lengkap</label>
            <input id={`${uid}-address`} type="text" value={address} onChange={(e) => onAddressChange(e.target.value)} />
          </div>
          <div className="field-group">
            <label htmlFor={`${uid}-city`}>Kota / Kabupaten</label>
            <input id={`${uid}-city`} type="text" value={city} onChange={(e) => onCityChange(e.target.value)} />
          </div>
          <div className="field-group">
            <label htmlFor={`${uid}-phone`}>Telepon</label>
            <input id={`${uid}-phone`} type="text" className="s5-tnum" value={phone} onChange={(e) => onPhoneChange(e.target.value)} />
          </div>
        </div>
      )}

      {subTab === 'title' && (
        <div className="s5-pdf-field-grid">
          <div className="field-group is-span-2">
            <label htmlFor={`${uid}-doc-title`}>Judul Utama Dokumen</label>
            <input
              id={`${uid}-doc-title`}
              type="text"
              className="is-strong"
              value={documentTitle}
              onChange={(e) => onDocumentTitleChange(e.target.value)}
            />
          </div>
          <div className="field-group">
            <label htmlFor={`${uid}-acad-year`}>Tahun Ajaran</label>
            <input
              id={`${uid}-acad-year`}
              type="text"
              className="s5-tnum"
              value={academicYear}
              onChange={(e) => onAcademicYearChange(e.target.value)}
            />
          </div>
          <div className="field-group">
            <label htmlFor={`${uid}-semester`}>Semester</label>
            <select
              id={`${uid}-semester`}
              value={semester}
              onChange={(e) => onSemesterChange(e.target.value as 'Ganjil' | 'Genap')}
            >
              <option value="Ganjil">Semester Ganjil</option>
              <option value="Genap">Semester Genap</option>
            </select>
          </div>
          {onExtraNotesChange && (
            <div className="field-group is-span-2">
              <label htmlFor={`${uid}-extra-notes`}>Catatan Tambahan Dokumen (Opsional)</label>
              <input
                id={`${uid}-extra-notes`}
                type="text"
                value={extraNotes ?? ''}
                onChange={(e) => onExtraNotesChange(e.target.value)}
                placeholder="Contoh: Berlaku efektif mulai 20 Juli 2026"
              />
            </div>
          )}
        </div>
      )}

      {subTab === 'signer' && (
        <div className="s5-pdf-signer-stack">
          {showSignerDateFields && onSignerCityChange && onSignerDateChange && (
            <div className="s5-pdf-field-grid">
              <div className="field-group">
                <label htmlFor={`${uid}-signer-city`}>Kota Titimangsa</label>
                <input
                  id={`${uid}-signer-city`}
                  type="text"
                  value={signerCity}
                  onChange={(e) => onSignerCityChange(e.target.value)}
                />
              </div>
              <div className="field-group">
                <label htmlFor={`${uid}-signer-date`}>Tanggal Pengesahan</label>
                <input
                  id={`${uid}-signer-date`}
                  type="text"
                  value={signerDate}
                  onChange={(e) => onSignerDateChange(e.target.value)}
                />
              </div>
            </div>
          )}

          <div className="s5-pdf-signer-box tone-left">
            <div className="s5-pdf-signer-box-title">Penandatangan Kiri (Pemeriksa)</div>
            <div className="field-group">
              <label htmlFor={`${uid}-left-title`}>Jabatan</label>
              <input
                id={`${uid}-left-title`}
                type="text"
                value={leftSignerTitle}
                onChange={(e) => onLeftSignerTitleChange(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label htmlFor={`${uid}-left-name`}>Nama &amp; Gelar</label>
              <input
                id={`${uid}-left-name`}
                type="text"
                value={leftSignerName}
                onChange={(e) => onLeftSignerNameChange(e.target.value)}
              />
            </div>
            <div className="field-group is-span-2">
              <label htmlFor={`${uid}-left-nip`}>NIP / NPK</label>
              <input
                id={`${uid}-left-nip`}
                type="text"
                className="s5-tnum"
                value={leftSignerNip}
                onChange={(e) => onLeftSignerNipChange(e.target.value)}
              />
            </div>
          </div>

          <div className="s5-pdf-signer-box tone-right">
            <div className="s5-pdf-signer-box-title">Penandatangan Kanan (Pengesah Utama)</div>
            <div className="field-group">
              <label htmlFor={`${uid}-right-title`}>Jabatan</label>
              <input
                id={`${uid}-right-title`}
                type="text"
                value={rightSignerTitle}
                onChange={(e) => onRightSignerTitleChange(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label htmlFor={`${uid}-right-name`}>Nama &amp; Gelar</label>
              <input
                id={`${uid}-right-name`}
                type="text"
                value={rightSignerName}
                onChange={(e) => onRightSignerNameChange(e.target.value)}
              />
            </div>
            <div className="field-group is-span-2">
              <label htmlFor={`${uid}-right-nip`}>NIP / NPK</label>
              <input
                id={`${uid}-right-nip`}
                type="text"
                className="s5-tnum"
                value={rightSignerNip}
                onChange={(e) => onRightSignerNipChange(e.target.value)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export interface PdfPreviewKpiItem {
  label: string;
  value: string;
  tone?: 'default' | 'accent';
}

export function PdfPreviewKpiStrip({ items }: { items: PdfPreviewKpiItem[] }) {
  return (
    <div className="s5-pdf-kpi-strip">
      {items.map((item) => (
        <div key={item.label} className="s5-pdf-kpi-item">
          <span className="s5-pdf-kpi-label">{item.label}</span>
          <strong className={`s5-tnum s5-pdf-kpi-value ${item.tone === 'accent' ? 'is-accent' : ''}`}>
            {item.value}
          </strong>
        </div>
      ))}
    </div>
  );
}
