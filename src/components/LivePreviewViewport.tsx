import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, Minimize2, Minus, Plus, RotateCcw } from 'lucide-react';
import { useLenis } from './scroll/LenisProvider';

export const PREVIEW_MM_TO_PX = 96 / 25.4;

export interface LivePreviewViewportProps {
  title?: string;
  metaText?: string;
  paperWidthMm: number;
  paperHeightMm: number;
  compactMaxHeight?: number | string;
  topSlot?: ReactNode;
  headerActions?: ReactNode;
  children: ReactNode;
  minZoomPct?: number;
  maxZoomPct?: number;
  className?: string;
  sheetMode?: 'paper' | 'stack';
  paperStyle?: CSSProperties;
  ariaLabel?: string;
  refreshKey?: string | number;
}

export function LivePreviewViewport({
  title = 'Pratinjau Dokumen Resmi',
  metaText,
  paperWidthMm,
  paperHeightMm,
  compactMaxHeight = 460,
  topSlot,
  headerActions,
  children,
  minZoomPct = 25,
  maxZoomPct = 160,
  className = '',
  sheetMode = 'paper',
  paperStyle,
  ariaLabel,
  refreshKey,
}: LivePreviewViewportProps) {
  const [isMaximized, setIsMaximized] = useState(false);
  const [zoomMode, setZoomMode] = useState<'fit' | 'manual'>('fit');
  const [manualZoomPct, setManualZoomPct] = useState<number>(100);
  const [containerWidth, setContainerWidth] = useState<number>(480);
  const [contentSize, setContentSize] = useState<{ width: number; height: number } | null>(null);
  const [isZoomActive, setIsZoomActive] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const maxBtnRef = useRef<HTMLButtonElement | null>(null);
  const wasMaximizedRef = useRef(false);
  const prevRefreshKeyRef = useRef<string | number | undefined>(refreshKey);
  const refreshTimerRef = useRef<number | null>(null);
  const { resize: resizeLenis } = useLenis();

  useEffect(() => {
    if (refreshKey === undefined) return;
    if (prevRefreshKeyRef.current === refreshKey) return;
    prevRefreshKeyRef.current = refreshKey;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      setIsRefreshing(false);
      return;
    }
    setIsRefreshing(true);
    if (refreshTimerRef.current !== null) window.clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = window.setTimeout(() => {
      refreshTimerRef.current = null;
      setIsRefreshing(false);
    }, 240);
  }, [refreshKey]);

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current !== null) window.clearTimeout(refreshTimerRef.current);
    };
  }, []);

  const paperWidthPx = Math.max(240, Math.round(paperWidthMm * PREVIEW_MM_TO_PX));
  const paperHeightPx = Math.max(240, Math.round(paperHeightMm * PREVIEW_MM_TO_PX));

  // Observe available canvas width for accurate "Pas / Fit" calculation
  useLayoutEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const updateWidth = () => {
      const next = el.clientWidth;
      if (next > 40) {
        setContainerWidth((prev) => (prev === next ? prev : next));
      }
    };
    updateWidth();

    if (typeof ResizeObserver === 'undefined') return;
    let rafId = 0;
    const ro = new ResizeObserver(() => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateWidth();
      });
    });
    ro.observe(el);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [isMaximized, paperWidthMm, paperHeightMm]);

  // Observe natural rendered content size so CSS transform scale leaves zero dead vertical gap
  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!el) return;

    const updateContent = () => {
      const w = el.offsetWidth || paperWidthPx;
      const h = el.offsetHeight || paperHeightPx;
      setContentSize((prev) =>
        prev && prev.width === w && prev.height === h ? prev : { width: w, height: h },
      );
    };
    updateContent();

    if (typeof ResizeObserver === 'undefined') return;
    let rafId = 0;
    const ro = new ResizeObserver(() => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateContent();
      });
    });
    ro.observe(el);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [paperWidthPx, paperHeightPx, isMaximized]);

  // Focus into maximized dialog on open, trap Tab inside, and restore trigger focus on close
  useEffect(() => {
    if (isMaximized) {
      wasMaximizedRef.current = true;
      const focusTimer = window.setTimeout(() => {
        const stage = stageRef.current;
        if (stage && !stage.contains(document.activeElement)) {
          stage.focus();
        }
      }, 20);

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          e.preventDefault();
          setIsMaximized(false);
          setZoomMode('fit');
          return;
        }
        if (e.key === 'Tab' && stageRef.current) {
          const panel = stageRef.current;
          const focusables = Array.from(
            panel.querySelectorAll<HTMLElement>(
              'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
            ),
          ).filter((el) => !el.hasAttribute('hidden') && el.offsetParent !== null);

          if (focusables.length === 0) {
            e.preventDefault();
            panel.focus();
            return;
          }
          const first = focusables[0]!;
          const last = focusables[focusables.length - 1]!;
          const active = document.activeElement as HTMLElement | null;
          if (e.shiftKey) {
            if (!active || active === first || !panel.contains(active)) {
              e.preventDefault();
              last.focus();
            }
          } else if (!active || active === last || !panel.contains(active)) {
            e.preventDefault();
            first.focus();
          }
        }
      };
      window.addEventListener('keydown', handleKeyDown, true);
      return () => {
        window.clearTimeout(focusTimer);
        window.removeEventListener('keydown', handleKeyDown, true);
      };
    }

    if (wasMaximizedRef.current) {
      wasMaximizedRef.current = false;
      window.requestAnimationFrame(() => {
        if (maxBtnRef.current?.isConnected) {
          maxBtnRef.current.focus();
        }
      });
    }
  }, [isMaximized]);

  const paddingAllowance = isMaximized ? 56 : 28;
  const rawFitScale = (containerWidth - paddingAllowance) / paperWidthPx;
  const fitZoomPct = Math.round(Math.min(100, Math.max(minZoomPct, rawFitScale * 100)));
  const activeZoomPct =
    zoomMode === 'fit'
      ? fitZoomPct
      : Math.min(maxZoomPct, Math.max(minZoomPct, manualZoomPct));
  const scale = activeZoomPct / 100;

  const prevScaleRef = useRef(scale);
  useLayoutEffect(() => {
    const prevScale = prevScaleRef.current;
    if (prevScale === scale) return;
    prevScaleRef.current = scale;

    const canvas = canvasRef.current;
    if (canvas && prevScale > 0) {
      const ratio = scale / prevScale;
      const viewW = canvas.clientWidth;
      const viewH = canvas.clientHeight;
      if (canvas.scrollWidth > viewW) {
        const centerX = canvas.scrollLeft + viewW / 2;
        const maxLeft = Math.max(0, canvas.scrollWidth - viewW);
        canvas.scrollLeft = Math.max(0, Math.min(maxLeft, centerX * ratio - viewW / 2));
      }
      if (canvas.scrollHeight > viewH) {
        const centerY = canvas.scrollTop + viewH / 2;
        const maxTop = Math.max(0, canvas.scrollHeight - viewH);
        canvas.scrollTop = Math.max(0, Math.min(maxTop, centerY * ratio - viewH / 2));
      }
    }
  }, [scale]);

  useEffect(() => {
    if (isMaximized || typeof window === 'undefined') return;
    const rafId = window.requestAnimationFrame(() => resizeLenis());
    return () => window.cancelAnimationFrame(rafId);
  }, [scale, isMaximized, resizeLenis]);

  const handleToggleMaximize = useCallback(() => {
    setIsMaximized((prev) => {
      const next = !prev;
      if (next) {
        // Maximize always snaps to 100% real print size immediately
        setManualZoomPct(100);
        setZoomMode('manual');
      } else {
        // Minimize smoothly returns to auto-fit compact preview
        setZoomMode('fit');
      }
      return next;
    });
  }, []);

  const handleSliderChange = useCallback((nextPct: number) => {
    setManualZoomPct(nextPct);
    setZoomMode('manual');
  }, []);

  const handleStepZoom = useCallback(
    (delta: number) => {
      const base = zoomMode === 'fit' ? fitZoomPct : manualZoomPct;
      const clamped = Math.min(maxZoomPct, Math.max(minZoomPct, Math.round((base + delta) / 5) * 5));
      setManualZoomPct(clamped);
      setZoomMode('manual');
    },
    [zoomMode, fitZoomPct, manualZoomPct, minZoomPct, maxZoomPct],
  );

  const naturalWidth = contentSize?.width ?? paperWidthPx;
  const naturalHeight = contentSize?.height ?? paperHeightPx;
  const scaledWidth = Math.max(120, Math.round(naturalWidth * scale));
  const scaledHeight = Math.max(120, Math.round(naturalHeight * scale));

  const stageNode = (
    <div
      ref={stageRef}
      tabIndex={isMaximized ? -1 : undefined}
      className={`lpv-stage ${isMaximized ? 'is-maximized' : 'is-compact'} ${className}`.trim()}
      role={isMaximized ? 'dialog' : 'region'}
      aria-modal={isMaximized ? 'true' : undefined}
      aria-label={ariaLabel ?? title}
    >
      {/* Top Preview Bar */}
      <div className="lpv-topbar">
        <div className="lpv-topbar-left">
          <span className="s5-studio-kicker">{title}</span>
          {metaText && (
            <span className="lpv-meta-text s5-tnum">{metaText}</span>
          )}
        </div>

        <div className="lpv-topbar-actions">
          {headerActions}
          <button
            ref={maxBtnRef}
            type="button"
            className={`lpv-max-btn s5-tooltip-end s5-tooltip-bottom ${isMaximized ? 'is-active' : ''}`}
            onClick={handleToggleMaximize}
            aria-label={
              isMaximized
                ? 'Perkecil kembali ke pratinjau mini'
                : 'Maksimalkan ke ukuran cetak asli (100%)'
            }
            data-s5-tooltip={
              isMaximized
                ? 'Perkecil pratinjau (Esc)'
                : 'Maksimalkan (100%)'
            }
          >
            {isMaximized ? (
              <Minimize2 size={14} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Maximize2 size={14} strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Optional live KPI strip or warning banner */}
      {topSlot && <div className="lpv-top-slot">{topSlot}</div>}

      {/* Scrollable Real-Scale Paper Canvas */}
      <div
        ref={canvasRef}
        className="lpv-scroll-canvas"
        data-lenis-prevent={isMaximized ? 'true' : undefined}
        data-lenis-inline-scroll={!isMaximized ? 'true' : undefined}
        data-lenis-prevent-horizontal={!isMaximized ? 'true' : undefined}
        style={
          !isMaximized && compactMaxHeight
            ? {
                maxHeight:
                  typeof compactMaxHeight === 'number'
                    ? `${compactMaxHeight}px`
                    : compactMaxHeight,
              }
            : undefined
        }
      >
        <div
          className="lpv-paper-sizer"
          style={{
            width: `${scaledWidth}px`,
            height: `${scaledHeight}px`,
          }}
        >
          <div
            ref={contentRef}
            className={sheetMode === 'paper' ? 'lpv-paper-sheet' : 'lpv-paper-stack'}
            style={{
              width: `${paperWidthPx}px`,
              minHeight: sheetMode === 'paper' ? `${paperHeightPx}px` : undefined,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
              ...(sheetMode === 'paper' ? paperStyle : undefined),
            }}
          >
            {children}
          </div>
        </div>
        {isRefreshing && (
          <div className="lpv-skeleton-overlay" aria-hidden="true">
            <div className="lpv-skeleton-bar is-header" />
            <div className="lpv-skeleton-bar is-sub" />
            <div className="lpv-skeleton-bar is-block" />
            <div className="lpv-skeleton-bar is-line" />
          </div>
        )}
      </div>

      {/* Bottom Zoom Slider Bar Inside Preview */}
      <div
        className="lpv-bottom-zoom-bar"
        data-lenis-prevent={isMaximized ? 'true' : undefined}
        role="group"
        aria-label="Kontrol zoom pratinjau dokumen"
      >
        <div className="lpv-zoom-slider-group">
          <button
            type="button"
            className="lpv-zoom-step-btn"
            onClick={() => handleStepZoom(-10)}
            disabled={activeZoomPct <= minZoomPct}
            aria-label="Perkecil zoom pratinjau"
            data-s5-tooltip="Perkecil (-10%)"
          >
            <Minus size={13} aria-hidden="true" />
          </button>

          {(() => {
            const clampedZoom = Math.min(maxZoomPct, Math.max(minZoomPct, activeZoomPct));
            const ratio = maxZoomPct > minZoomPct ? (clampedZoom - minZoomPct) / (maxZoomPct - minZoomPct) : 0;
            return (
              <div className="lpv-zoom-slider-wrap">
                <span
                  className={`lpv-zoom-bubble ${isZoomActive ? 'is-visible' : ''}`}
                  style={{ left: `calc(${ratio * 100}% + ${8 - ratio * 16}px)` }}
                  aria-hidden="true"
                >
                  {activeZoomPct}%
                </span>
                <input
                  type="range"
                  className="lpv-zoom-slider"
                  min={minZoomPct}
                  max={maxZoomPct}
                  step={5}
                  value={clampedZoom}
                  aria-label="Geser skala zoom pratinjau"
                  onPointerDown={() => setIsZoomActive(true)}
                  onPointerUp={() => setIsZoomActive(false)}
                  onMouseEnter={() => setIsZoomActive(true)}
                  onMouseLeave={() => setIsZoomActive(false)}
                  onFocus={() => setIsZoomActive(true)}
                  onBlur={() => setIsZoomActive(false)}
                  onChange={(e) => {
                    setIsZoomActive(true);
                    handleSliderChange(Number(e.target.value));
                  }}
                />
              </div>
            );
          })()}

          <button
            type="button"
            className="lpv-zoom-step-btn"
            onClick={() => handleStepZoom(10)}
            disabled={activeZoomPct >= maxZoomPct}
            aria-label="Perbesar zoom pratinjau"
            data-s5-tooltip="Perbesar (+10%)"
          >
            <Plus size={13} aria-hidden="true" />
          </button>
        </div>

        <div className="lpv-zoom-presets">
          <span className="lpv-zoom-readout s5-tnum" aria-live="polite">
            {activeZoomPct}%
          </span>

          <button
            type="button"
            className={`lpv-zoom-chip ${zoomMode === 'fit' ? 'is-active' : ''}`}
            onClick={() => setZoomMode('fit')}
            data-s5-tooltip="Sesuaikan otomatis ke lebar pratinjau"
          >
            Pas
          </button>

          <button
            type="button"
            className={`lpv-zoom-chip s5-tooltip-end ${zoomMode === 'manual' && activeZoomPct === 100 ? 'is-active' : ''}`}
            onClick={() => {
              setManualZoomPct(100);
              setZoomMode('manual');
            }}
            data-s5-tooltip="Ukuran cetak asli 100%"
          >
            100%
          </button>

          {isMaximized && (
            <button
              type="button"
              className="lpv-zoom-chip s5-tooltip-end"
              onClick={handleToggleMaximize}
              data-s5-tooltip="Kembali ke pratinjau mini"
            >
              <RotateCcw size={11} aria-hidden="true" />
              <span>Mini</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  if (isMaximized && typeof document !== 'undefined') {
    return createPortal(
      <div
        className="lpv-maximized-portal"
        data-lenis-prevent
        role="presentation"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) {
            setIsMaximized(false);
            setZoomMode('fit');
          }
        }}
      >
        {stageNode}
      </div>,
      document.body,
    );
  }

  return stageNode;
}
