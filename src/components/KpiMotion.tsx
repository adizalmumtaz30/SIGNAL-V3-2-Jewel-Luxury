import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEventHandler,
  type ReactNode,
  type RefObject,
} from 'react';
import { AnimatePresence, animate, motion, useReducedMotion } from 'framer-motion';

export interface KpiMotionCardProps {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  index?: number;
  as?: 'div' | 'button';
  type?: 'button' | 'submit' | 'reset';
  onClick?: MouseEventHandler<HTMLElement>;
  title?: string;
  'aria-pressed'?: boolean;
  'aria-label'?: string;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

/**
 * Subtle Framer Motion wrapper for dashboard KPI stat cards.
 * Animates compositor-only properties (opacity + transform) + shadow elevation
 * on mount and hover, and respects OS prefers-reduced-motion settings.
 */
export function KpiMotionCard({
  children,
  className,
  style,
  index = 0,
  as = 'div',
  type = 'button',
  onClick,
  title,
  'aria-pressed': ariaPressed,
  'aria-label': ariaLabel,
}: KpiMotionCardProps) {
  const shouldReduceMotion = useReducedMotion();
  const canHover =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(hover: hover) and (pointer: fine)').matches
      : false;

  if (shouldReduceMotion) {
    if (as === 'button') {
      return (
        <button
          type={type}
          className={className}
          style={style}
          onClick={onClick}
          title={title}
          aria-pressed={ariaPressed}
          aria-label={ariaLabel}
        >
          {children}
        </button>
      );
    }
    return (
      <div
        className={className}
        style={style}
        onClick={onClick}
        title={title}
        aria-label={ariaLabel}
      >
        {children}
      </div>
    );
  }

  const motionProps = {
    className,
    style,
    onClick,
    title,
    'aria-label': ariaLabel,
    initial: { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0 },
    transition: {
      duration: 0.16,
      delay: Math.min(index, 5) * 0.02,
      ease: MICRO_EASE,
    },
    ...(canHover
      ? {
          whileHover: {
            y: -2,
            transition: { duration: 0.14, ease: MICRO_EASE },
          },
        }
      : {}),
    whileTap: {
      scale: 0.98,
      y: 0,
      transition: { duration: 0.11, ease: MICRO_EASE },
    },
  };

  if (as === 'button') {
    return (
      <motion.button type={type} aria-pressed={ariaPressed} {...motionProps}>
        {children}
      </motion.button>
    );
  }

  return <motion.div {...motionProps}>{children}</motion.div>;
}

export interface KpiAnimatedNumberProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
}

/**
 * Counts up smoothly from 0 on initial client mount and interpolates cleanly
 * when the underlying metric updates. Renders the exact target value in SSR
 * so static HTML snapshots and Vitest SSR checks always see real figures.
 */
export function KpiAnimatedNumber({
  value,
  decimals,
  prefix = '',
  suffix = '',
  duration = 0.48,
}: KpiAnimatedNumberProps) {
  const shouldReduceMotion = useReducedMotion();
  const safeValue = Number.isFinite(value) ? value : 0;
  const resolvedDecimals =
    typeof decimals === 'number'
      ? Math.max(0, decimals)
      : Number.isInteger(safeValue)
      ? 0
      : 1;

  const formatNum = useCallback(
    (num: number) =>
      resolvedDecimals > 0
        ? num.toFixed(resolvedDecimals)
        : Math.round(num).toString(),
    [resolvedDecimals]
  );

  const spanRef = useRef<HTMLSpanElement | null>(null);
  const prevTargetRef = useRef<number | null>(null);

  useEffect(() => {
    const node = spanRef.current;
    if (shouldReduceMotion) {
      prevTargetRef.current = safeValue;
      if (node) node.textContent = formatNum(safeValue);
      return;
    }

    const from = prevTargetRef.current === null ? 0 : prevTargetRef.current;
    prevTargetRef.current = safeValue;

    if (from === safeValue) {
      if (node) node.textContent = formatNum(safeValue);
      return;
    }

    if (node) node.textContent = formatNum(from);

    const controls = animate(from, safeValue, {
      duration,
      ease: EASE_OUT_EXPO,
      onUpdate: (latest) => {
        if (spanRef.current) {
          spanRef.current.textContent = formatNum(latest);
        }
      },
      onComplete: () => {
        if (spanRef.current) {
          spanRef.current.textContent = formatNum(safeValue);
        }
      },
    });

    return () => {
      controls.stop();
    };
  }, [safeValue, duration, shouldReduceMotion, formatNum]);

  return (
    <>
      {prefix}
      <span ref={spanRef}>{formatNum(safeValue)}</span>
      {suffix}
    </>
  );
}

/**
 * Non-blocking inter-screen page transition wrapper (`fade + subtle 5px y-glide`).
 * Tracks first mount so initial load & SSR snapshots render immediately at opacity: 1
 * while subsequent route transitions glide in 140ms without sequential exit locks.
 */
export function MotionPageTransition({
  screenKey,
  children,
}: {
  screenKey: string;
  children: ReactNode;
}) {
  const shouldReduceMotion = useReducedMotion();
  const hasMountedRef = useRef(false);

  useEffect(() => {
    hasMountedRef.current = true;
  }, []);

  if (shouldReduceMotion) {
    return (
      <div key={screenKey} className="s5-screen-stack">
        {children}
      </div>
    );
  }

  return (
    <motion.div
      key={screenKey}
      className="s5-screen-stack"
      initial={hasMountedRef.current ? { opacity: 0, y: 5 } : false}
      animate={{
        opacity: 1,
        y: 0,
        transition: { duration: 0.14, ease: MICRO_EASE },
      }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Staggered reveal item for conflict lists, version timelines, and action cards.
 */
export function MotionStaggerItem({
  children,
  className,
  style,
  index = 0,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  index?: number;
}) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return (
      <div className={className} style={style}>
        {children}
      </div>
    );
  }

  return (
    <motion.div
      className={className}
      style={style}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.21,
        delay: Math.min(index, 6) * 0.03,
        ease: MICRO_EASE,
      }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Spring-animated popover/dropdown menu container.
 */
export function MotionPopover({
  isOpen,
  className,
  children,
  floatingRef,
  floatingStyle,
  role,
  ariaLabel,
  id,
}: {
  isOpen: boolean;
  className?: string;
  children: ReactNode;
  floatingRef?: (node: HTMLElement | null) => void;
  floatingStyle?: CSSProperties;
  role?: string;
  ariaLabel?: string;
  id?: string;
}) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return isOpen ? (
      <div
        id={id}
        ref={floatingRef}
        className={className}
        style={floatingStyle}
        role={role}
        aria-label={ariaLabel}
        data-lenis-prevent="true"
      >
        {children}
      </div>
    ) : null;
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          id={id}
          ref={floatingRef}
          className={className}
          role={role}
          aria-label={ariaLabel}
          data-lenis-prevent="true"
          style={{ transformOrigin: 'top right', ...floatingStyle }}
          initial={{ opacity: 0, y: -6, scale: 0.96 }}
          animate={{
            opacity: 1,
            y: 0,
            scale: 1,
            transition: SPRING_CONTROL,
          }}
          exit={{
            opacity: 0,
            y: -4,
            scale: 0.97,
            transition: { duration: 0.14, ease: MICRO_EASE_OUT },
          }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export const MICRO_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const MICRO_EASE_OUT: [number, number, number, number] = [0.4, 0, 1, 1];
export const MICRO_DURATION_IN = 0.17;
export const MICRO_DURATION_OUT = 0.12;
export const SPRING_CONTROL = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 38,
  mass: 0.78,
};

/**
 * Transient 1.5s confirmation state helper (e.g. "✓ Tersalin" / "✓ Selesai")
 * with strict unmount/retrigger timer cleanup.
 */
export function useTransientConfirm(durationMs = 1500) {
  const [confirmed, setConfirmed] = useState(false);
  const timerRef = useRef<number | null>(null);

  const reset = useCallback(() => {
    if (timerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setConfirmed(false);
  }, []);

  const trigger = useCallback(
    (onExpire?: () => void) => {
      if (timerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(timerRef.current);
      }
      setConfirmed(true);
      if (typeof window !== 'undefined') {
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          setConfirmed(false);
          onExpire?.();
        }, durationMs);
      }
    },
    [durationMs]
  );

  useEffect(() => {
    return () => {
      if (timerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  return { confirmed, trigger, reset };
}

/**
 * Clipboard copy helper with silent textarea fallback for restricted contexts.
 */
export async function copyTextSafe(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function isTopmostDialog(panel: HTMLElement | null): boolean {
  if (typeof document === 'undefined') return true;
  const openDialogs = Array.from(
    document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]'),
  );
  return openDialogs.length === 0 || openDialogs[openDialogs.length - 1] === panel;
}

function trapTabFocus(panel: HTMLElement, e: KeyboardEvent) {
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

/**
 * Crisp 210ms enter / 180ms exit modal overlay + dialog surface.
 * Supports optional `isOpen` so callers can animate both mount & unmount via AnimatePresence.
 */
export function MotionModalDialog({
  isOpen,
  children,
  onBackdropMouseDown,
  onKeyDown,
  onClose,
  panelClassName = 'modal-panel',
  panelStyle,
  scrimClassName = 'modal-scrim',
  ariaLabel,
  ariaLabelledBy,
}: {
  isOpen?: boolean;
  children: ReactNode;
  onBackdropMouseDown?: MouseEventHandler<HTMLDivElement>;
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
  onClose?: () => void;
  panelClassName?: string;
  panelStyle?: CSSProperties;
  scrimClassName?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
}) {
  const shouldReduceMotion = useReducedMotion();
  const visible = isOpen === undefined ? true : isOpen;
  const panelRef = useRef<HTMLDivElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (visible) {
      prevFocusRef.current =
        typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
      const timerId = window.setTimeout(() => {
        const panel = panelRef.current;
        if (panel && typeof document !== 'undefined' && !panel.contains(document.activeElement)) {
          panel.focus();
        }
      }, 20);
      return () => window.clearTimeout(timerId);
    } else if (
      prevFocusRef.current &&
      prevFocusRef.current.isConnected &&
      typeof prevFocusRef.current.focus === 'function'
    ) {
      prevFocusRef.current.focus();
      prevFocusRef.current = null;
    }
  }, [visible]);

  useEffect(() => {
    if (!visible || typeof window === 'undefined') return;
    const handleWindowKeyDown = (e: KeyboardEvent) => {
      const panel = panelRef.current;
      const isTopmost = isTopmostDialog(panel);

      if (e.key === 'Escape') {
        if (!onClose || e.defaultPrevented || !isTopmost) return;
        e.stopPropagation();
        onClose();
        return;
      }

      if (e.key === 'Tab' && panel && isTopmost) {
        trapTabFocus(panel, e);
      }
    };
    window.addEventListener('keydown', handleWindowKeyDown);
    return () => window.removeEventListener('keydown', handleWindowKeyDown);
  }, [visible, onClose]);

  const handleKeyDown: React.KeyboardEventHandler<HTMLDivElement> = (e) => {
    if (e.key === 'Escape' && onClose && !e.defaultPrevented) {
      e.stopPropagation();
      onClose();
      return;
    }
    onKeyDown?.(e);
  };

  if (shouldReduceMotion) {
    if (!visible) return null;
    return (
      <div
        className={scrimClassName}
        data-lenis-prevent="true"
        role="presentation"
        onMouseDown={onBackdropMouseDown}
        onKeyDown={handleKeyDown}
      >
        <div
          ref={panelRef}
          tabIndex={-1}
          className={panelClassName}
          style={panelStyle}
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          data-lenis-prevent="true"
        >
          {children}
        </div>
      </div>
    );
  }

  const contentNode = (
    <motion.div
      key="s5-motion-modal"
      className={scrimClassName}
      data-lenis-prevent="true"
      role="presentation"
      onMouseDown={onBackdropMouseDown}
      onKeyDown={handleKeyDown}
      initial={{ opacity: 0 }}
      animate={{
        opacity: 1,
        transition: { duration: MICRO_DURATION_IN, ease: MICRO_EASE },
      }}
      exit={{
        opacity: 0,
        transition: { duration: MICRO_DURATION_OUT, ease: MICRO_EASE_OUT },
      }}
    >
      <motion.div
        ref={panelRef}
        tabIndex={-1}
        className={panelClassName}
        style={panelStyle}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        data-lenis-prevent="true"
        initial={{ opacity: 0, y: 10, scale: 0.97 }}
        animate={{
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { duration: MICRO_DURATION_IN, ease: MICRO_EASE },
        }}
        exit={{
          opacity: 0,
          y: 6,
          scale: 0.975,
          transition: { duration: MICRO_DURATION_OUT, ease: MICRO_EASE_OUT },
        }}
      >
        {children}
      </motion.div>
    </motion.div>
  );

  if (isOpen !== undefined) {
    return <AnimatePresence>{visible ? contentNode : null}</AnimatePresence>;
  }

  return contentNode;
}

/**
 * Crisp 220ms enter / 190ms exit slide-over drawer with GPU slide, scrim fade,
 * unified Escape close handling, and focus capture/restore.
 */
export function MotionSlideDrawer({
  isOpen,
  children,
  onBackdropMouseDown,
  onBackdropClick,
  onKeyDown,
  onClose,
  scrimClassName = 's5-drawer-overlay',
  panelClassName = 's5-drawer-panel',
  panelStyle,
  panelRef,
  ariaLabel,
  ariaLabelledBy,
}: {
  isOpen: boolean;
  children: ReactNode;
  onBackdropMouseDown?: MouseEventHandler<HTMLDivElement>;
  onBackdropClick?: MouseEventHandler<HTMLDivElement>;
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
  onClose?: () => void;
  scrimClassName?: string;
  panelClassName?: string;
  panelStyle?: CSSProperties;
  panelRef?: RefObject<HTMLDivElement | null>;
  ariaLabel?: string;
  ariaLabelledBy?: string;
}) {
  const shouldReduceMotion = useReducedMotion();
  const internalPanelRef = useRef<HTMLDivElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  const assignPanelRef = useCallback(
    (node: HTMLDivElement | null) => {
      internalPanelRef.current = node;
      if (panelRef) {
        (panelRef as { current: HTMLDivElement | null }).current = node;
      }
    },
    [panelRef]
  );

  useEffect(() => {
    if (isOpen) {
      prevFocusRef.current =
        typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
      const timerId = window.setTimeout(() => {
        const panel = internalPanelRef.current;
        if (panel && typeof document !== 'undefined' && !panel.contains(document.activeElement)) {
          panel.focus();
        }
      }, 20);
      return () => window.clearTimeout(timerId);
    } else if (
      prevFocusRef.current &&
      prevFocusRef.current.isConnected &&
      typeof prevFocusRef.current.focus === 'function'
    ) {
      prevFocusRef.current.focus();
      prevFocusRef.current = null;
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const handleDrawerKeyDown = (e: KeyboardEvent) => {
      const panel = internalPanelRef.current;
      const isTopmost = isTopmostDialog(panel);

      if (e.key === 'Escape') {
        if (!onClose || e.defaultPrevented || !isTopmost) return;
        e.stopPropagation();
        onClose();
        return;
      }

      if (e.key === 'Tab' && panel && isTopmost) {
        trapTabFocus(panel, e);
      }
    };
    window.addEventListener('keydown', handleDrawerKeyDown);
    return () => window.removeEventListener('keydown', handleDrawerKeyDown);
  }, [isOpen, onClose]);

  if (shouldReduceMotion) {
    if (!isOpen) return null;
    return (
      <div
        className={scrimClassName}
        data-lenis-prevent="true"
        role="presentation"
        onMouseDown={onBackdropMouseDown}
        onClick={onBackdropClick}
        onKeyDown={onKeyDown}
      >
        <div
          ref={assignPanelRef}
          tabIndex={-1}
          className={panelClassName}
          style={panelStyle}
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          data-lenis-prevent="true"
          onClick={(e) => e.stopPropagation()}
        >
          {children}
        </div>
      </div>
    );
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="s5-motion-drawer"
          className={scrimClassName}
          data-lenis-prevent="true"
          role="presentation"
          onMouseDown={onBackdropMouseDown}
          onClick={onBackdropClick}
          onKeyDown={onKeyDown}
          initial={{ opacity: 0 }}
          animate={{
            opacity: 1,
            transition: { duration: 0.2, ease: MICRO_EASE },
          }}
          exit={{
            opacity: 0,
            transition: { duration: 0.16, ease: MICRO_EASE_OUT },
          }}
        >
          <motion.div
            ref={assignPanelRef}
            tabIndex={-1}
            className={panelClassName}
            style={panelStyle}
            role="dialog"
            aria-modal="true"
            aria-label={ariaLabel}
            aria-labelledby={ariaLabelledBy}
            data-lenis-prevent="true"
            onClick={(e) => e.stopPropagation()}
            initial={{ x: '100%', opacity: 0.96 }}
            animate={{
              x: 0,
              opacity: 1,
              transition: SPRING_CONTROL,
            }}
            exit={{
              x: '100%',
              opacity: 0.96,
              transition: { duration: 0.17, ease: MICRO_EASE_OUT },
            }}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
