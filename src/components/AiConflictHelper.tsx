import { useEffect, useId, useRef, useState } from 'react';
import { autoUpdate, flip, offset, shift, useFloating } from '@floating-ui/react';
import {
  Sparkles,
  RefreshCw,
  AlertTriangle,
  Send,
  CheckCircle2,
  Clock,
  WifiOff,
  HelpCircle,
  X,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react';
import type { ValidationIssue } from '../domain/types';
import { formatValidationCategoryLabel } from '../domain/validationLabels';
import { MotionPopover } from './KpiMotion';

interface AiConflictHelperProps {
  issues: ValidationIssue[];
  geminiEnabledInSettings?: boolean;
  initialHealthAvailable?: boolean;
  onNavigateToScreen?: (screen: 'schedule' | 'master' | 'requirements' | 'settings') => void;
  compact?: boolean;
}

export function AiConflictHelper({
  issues,
  geminiEnabledInSettings = true,
  initialHealthAvailable,
  onNavigateToScreen,
  compact = false,
}: AiConflictHelperProps) {
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [customQuestion, setCustomQuestion] = useState('');
  const [lastAskedQuestion, setLastAskedQuestion] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const guideTriggerWrapRef = useRef<HTMLDivElement | null>(null);
  const guidePopoverId = useId();
  const guideFloating = useFloating({
    open: guideOpen,
    onOpenChange: setGuideOpen,
    placement: 'bottom-end',
    whileElementsMounted: autoUpdate,
    middleware: [offset(8), flip({ padding: 10 }), shift({ padding: 10 })],
  });
  const [healthAvailable, setHealthAvailable] = useState<boolean | null>(
    initialHealthAvailable !== undefined ? initialHealthAvailable : null
  );
  const askAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      askAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!guideOpen) return;
    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        guideTriggerWrapRef.current &&
        !guideTriggerWrapRef.current.contains(target) &&
        !guideFloating.refs.floating.current?.contains(target)
      ) {
        setGuideOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setGuideOpen(false);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [guideOpen, guideFloating.refs.floating]);

  useEffect(() => {
    if (initialHealthAvailable !== undefined) {
      setHealthAvailable(initialHealthAvailable);
      return;
    }
    if (!geminiEnabledInSettings) {
      setHealthAvailable(false);
      return;
    }
    let cancelled = false;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timerId = controller ? window.setTimeout(() => controller.abort(), 5000) : null;
    fetch('/api/health', { signal: controller?.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { aiAvailable?: boolean } | null) => {
        if (!cancelled) {
          setHealthAvailable(Boolean(data?.aiAvailable));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setHealthAvailable(false);
        }
      })
      .finally(() => {
        if (timerId !== null) window.clearTimeout(timerId);
      });
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      controller?.abort();
    };
  }, [geminiEnabledInSettings, initialHealthAvailable]);

  const hardErrors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  const aiReady = geminiEnabledInSettings && healthAvailable === true;

  const handleAskAI = async (overrideQuestion?: string) => {
    setLoading(true);
    setErrorMessage(null);

    const trimmedCustom = customQuestion.trim();
    const questionToSend =
      overrideQuestion ||
      trimmedCustom ||
      'Jelaskan akar penyebab bentrok di atas dan berikan 1-3 langkah perbaikan paling aman bagi operator.';

    const topIssues = (hardErrors.length ? hardErrors : warnings).slice(0, 6);
    const issueSummary =
      topIssues.length > 0
        ? topIssues
            .map(
              (i, idx) =>
                `${idx + 1}. (${formatValidationCategoryLabel(i.code)}) ${i.title}: ${i.message}. Konteks: ${i.context || 'Jadwal'} (Tindakan awal: ${
                  i.action || 'Periksa alokasi'
                })`
            )
            .join('\n')
        : 'Tidak ada bentrok keras terdeteksi pada jadwal.';

    askAbortRef.current?.abort();
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    askAbortRef.current = controller;
    const timerId = controller ? window.setTimeout(() => controller.abort(), 25_000) : null;

    try {
      const res = await fetch('/api/ai/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issue: issueSummary,
          question: questionToSend,
        }),
        signal: controller?.signal,
      });

      const data = (await res.json()) as { answer?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Permintaan ke asisten AI gagal (${res.status}).`);
      }
      setAnswer(data.answer || 'Asisten tidak mengembalikan tanggapan.');
      setLastAskedQuestion(questionToSend);
      setCustomQuestion('');
    } catch (err) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      setErrorMessage(
        isAbort
          ? 'Permintaan ke asisten AI melebihi batas waktu. Sistem deterministik SAKALA tetap berjalan normal.'
          : err instanceof Error
            ? err.message
            : 'Asisten AI sementara tidak dapat merespons. Sistem deterministik SAKALA tetap berjalan normal.'
      );
    } finally {
      if (timerId !== null) window.clearTimeout(timerId);
      if (askAbortRef.current === controller) {
        askAbortRef.current = null;
      }
      setLoading(false);
    }
  };

  return (
    <div className={`s5-ai-helper ${compact ? 'is-compact' : ''}`}>
      {/* Header with status badge */}
      <div className="s5-ai-helper-head">
        <div className="s5-ai-helper-brand">
          <div className="s5-ai-helper-icon">
            <Sparkles size={16} aria-hidden="true" />
          </div>
          <div>
            <h4 className="s5-ai-helper-title">
              Asisten Analisis Konflik (Gemini)
            </h4>
            <span className="s5-ai-helper-sub">
              Konsultasi pemecahan bentrok jadwal & saran alternatif
            </span>
          </div>
        </div>

        <div className="s5-drawer-actions-row">
          {!geminiEnabledInSettings ? (
            <span className="s5-ai-status-pill is-off">
              AI Standby (OFF)
            </span>
          ) : healthAvailable === null ? (
            <span className="s5-ai-status-pill is-checking">
              <Clock size={12} aria-hidden="true" /> Memeriksa Server AI
            </span>
          ) : healthAvailable ? (
            <span className="s5-ai-status-pill is-active">
              <CheckCircle2 size={12} aria-hidden="true" /> AI Aktif
            </span>
          ) : (
            <span className="s5-ai-status-pill is-unavailable">
              <WifiOff size={12} aria-hidden="true" /> Server AI Belum Terhubung
            </span>
          )}

          <div ref={guideTriggerWrapRef} style={{ position: 'relative' }}>
            <button
              ref={guideFloating.refs.setReference}
              type="button"
              className={`s5-rule-info-btn ${guideOpen ? 'is-active' : ''}`}
              aria-haspopup="dialog"
              aria-expanded={guideOpen}
              aria-controls={guidePopoverId}
              aria-label="Panduan cara kerja Asisten Analisis Konflik"
              title="Panduan & batasan analisis AI"
              onClick={() => setGuideOpen((prev) => !prev)}
            >
              <HelpCircle size={15} strokeWidth={1.6} aria-hidden="true" />
            </button>
            <MotionPopover
              id={guidePopoverId}
              isOpen={guideOpen}
              floatingRef={guideFloating.refs.setFloating}
              floatingStyle={{
                ...guideFloating.floatingStyles,
                zIndex: 450,
                width: 'min(320px, calc(100vw - 24px))',
                padding: '14px 16px',
                borderRadius: '12px',
                background: '#ffffff',
                border: '1px solid #d0dcd5',
                boxShadow: '0 14px 34px rgba(11, 41, 35, 0.16)',
                transformOrigin: 'top right',
              }}
              role="dialog"
              ariaLabel="Panduan Asisten Analisis Konflik"
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  marginBottom: '8px',
                }}
              >
                <strong style={{ fontSize: '0.78125rem', color: '#0b2923' }}>
                  Cara Kerja Asisten AI
                </strong>
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  aria-label="Tutup panduan AI"
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: '#526861',
                    cursor: 'pointer',
                    padding: '2px',
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
              <ul
                style={{
                  margin: 0,
                  paddingLeft: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  fontSize: '0.75rem',
                  lineHeight: 1.48,
                  color: '#425952',
                }}
              >
                <li>Ringkasan dikirim aman melalui server internal (tanpa kunci API di browser).</li>
                <li>AI hanya memberi rekomendasi pemecahan bentrok dan tidak mengubah jadwal otomatis.</li>
                <li>Setiap perubahan tetap diverifikasi penuh oleh validator deterministik SAKALA.</li>
              </ul>
            </MotionPopover>
          </div>
        </div>
      </div>

      {/* Description / Info */}
      <p className="s5-ai-helper-desc">
        {geminiEnabledInSettings && healthAvailable === false
          ? 'Layanan AI pada server belum terhubung atau kunci API server belum diaktifkan. Seluruh fungsi inti penjadwalan dan validasi SAKALA tetap berjalan normal.'
          : (
            <>
              AI membantu menerjemahkan bentrok yang rumit menjadi langkah aksi konkret.
              <strong style={{ color: '#0b2923' }}>
                {' '}
                Keputusan akhir tetap diverifikasi oleh validator aturan SAKALA.
              </strong>
            </>
          )}
      </p>

      {/* Trigger Buttons */}
      <div className="s5-ai-helper-actions">
        <button
          type="button"
          className="button button-primary"
          onClick={() => handleAskAI()}
          disabled={loading || !aiReady}
        >
          {loading ? (
            <>
              <RefreshCw size={14} className="spin-animation" aria-hidden="true" /> Menganalisis dengan Gemini…
            </>
          ) : (
            <>
              <Sparkles size={14} aria-hidden="true" /> Minta Saran Penyelesaian Bentrok
            </>
          )}
        </button>

        {hardErrors.length > 0 && (
          <button
            type="button"
            className="button button-secondary"
            onClick={() =>
              handleAskAI(
                'Fokus pada bentrok guru dan bentrok jam KBM: guru mana yang paling mendesak dipindahkan jamnya?'
              )
            }
            disabled={loading || !aiReady}
          >
            Prioritaskan Bentrok Guru
          </button>
        )}
      </div>

      {/* Operator Custom Question Box */}
      <div className="s5-ai-query-row">
        <input
          type="text"
          className="s5-ai-query-input"
          aria-label="Pertanyaan spesifik untuk asisten analisis konflik"
          placeholder="Tanyakan hal spesifik ke AI (misal: 'Bagaimana menukar jam di kelas VIIA?')"
          value={customQuestion}
          onChange={(e) => setCustomQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && customQuestion.trim() && !loading) {
              e.preventDefault();
              handleAskAI();
            }
          }}
          disabled={loading}
        />
        <button
          type="button"
          className="button button-secondary"
          disabled={loading || !customQuestion.trim()}
          onClick={() => handleAskAI()}
        >
          <Send size={14} aria-hidden="true" /> Tanya
        </button>
      </div>

      {/* Error state */}
      {errorMessage && (
        <div className="s5-ai-error-box" role="alert">
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}>
            <AlertTriangle size={15} aria-hidden="true" /> Bantuan AI Tidak Tersedia
          </div>
          <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#68251c' }}>
            {errorMessage}
          </p>
        </div>
      )}

      {/* AI Answer Box */}
      {answer && (
        <div className="s5-ai-answer-box">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '8px',
              borderBottom: '1px solid #eef2ed',
              paddingBottom: '6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Sparkles size={14} color="#24635e" />
              <strong style={{ fontSize: '12px', color: '#173637' }}>
                Rekomendasi Penyelesaian
              </strong>
            </div>
            {lastAskedQuestion && (
              <span style={{ fontSize: '12px', color: '#526861' }}>
                Topik: "{lastAskedQuestion.slice(0, 45)}…"
              </span>
            )}
          </div>

          <div
            style={{
              fontSize: '12.5px',
              color: '#28473e',
              lineHeight: 1.6,
              whiteSpace: 'pre-wrap',
            }}
          >
            {answer}
          </div>

          <div
            style={{
              marginTop: '10px',
              paddingTop: '8px',
              borderTop: '1px dashed #e2e8df',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '12px',
              color: '#526861',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <ShieldCheck size={14} color="#1b5e43" aria-hidden="true" />
              <span>
                Verifikasi perubahan dengan menekan tombol <strong>Uji Ulang Jadwal</strong>.
              </span>
            </span>
            {onNavigateToScreen && (
              <button
                type="button"
                className="button button-sm button-secondary"
                onClick={() => onNavigateToScreen('schedule')}
              >
                Buka Meja Jadwal <ArrowRight size={13} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
