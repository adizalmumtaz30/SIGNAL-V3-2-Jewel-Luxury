import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  animate,
  motion,
  motionValue,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from 'framer-motion';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface JewelSegmentedItem<T extends string = string> {
  id: T;
  label: ReactNode;
  icon?: ReactNode;
  count?: number | string;
  title?: string;
  ariaLabel?: string;
  className?: string;
  disabled?: boolean;
}

export interface JewelSegmentedControlProps<T extends string = string> {
  items: ReadonlyArray<JewelSegmentedItem<T>>;
  activeId: T | null;
  onChange: (id: T) => void;
  ariaLabel: string;
  /** Kept optional for seamless migration from layoutId-based tabs */
  layoutId?: string;
  roleMode?: 'tablist' | 'radiogroup';
  tone?: 'emerald' | 'slate';
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  columns?: 2;
  className?: string;
  tabClassName?: string;
  countClassName?: string;
  activeClassName?: string;
  /** Restrained Jewel Luxury spring & jelly calibration */
  swell?: number;
  barge?: number;
  shrink?: number;
  jelly?: number;
  bounce?: number;
  stiffness?: number;
}

interface ChipRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function JewelSegmentedChip<T extends string>({
  item,
  index,
  isActive,
  isTabStop,
  roleMode,
  tabClassName,
  countClassName,
  activeClassName,
  mv,
  shrink,
  chipRef,
  onSelect,
  onKeyDown,
}: {
  item: JewelSegmentedItem<T>;
  index: number;
  isActive: boolean;
  isTabStop: boolean;
  roleMode: 'tablist' | 'radiogroup';
  tabClassName: string;
  countClassName: string;
  activeClassName: string;
  mv: MotionValue<number>;
  shrink: number;
  chipRef: (el: HTMLButtonElement | null) => void;
  onSelect: (id: T) => void;
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>, idx: number) => void;
}) {
  const scale = useTransform(mv, (v) => 1 - shrink * v);
  const role = roleMode === 'radiogroup' ? 'radio' : 'tab';
  const ariaStateProps =
    roleMode === 'radiogroup'
      ? { 'aria-checked': isActive }
      : { 'aria-selected': isActive };

  return (
    <motion.button
      ref={chipRef}
      type="button"
      role={role}
      {...ariaStateProps}
      disabled={item.disabled}
      title={item.title}
      aria-label={item.ariaLabel}
      tabIndex={isTabStop ? 0 : -1}
      style={{ scale }}
      className={[
        'jewel-seg-chip',
        'sakala-porcelain-tab',
        tabClassName,
        item.className,
        isActive ? activeClassName : '',
        isActive ? 'is-active is-porcelain-active' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={() => {
        if (!item.disabled) onSelect(item.id);
      }}
      onKeyDown={(e) => onKeyDown(e, index)}
    >
      <span className="jewel-seg-chip-inner sakala-porcelain-tab-inner">
        {item.icon}
        {item.label !== '' && item.label !== undefined && (
          <span className="jewel-seg-label">{item.label}</span>
        )}
        {item.count !== undefined && (
          <span
            className={[
              'jewel-seg-count',
              'sakala-porcelain-count',
              's5-tnum',
              countClassName,
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {item.count}
          </span>
        )}
      </span>
    </motion.button>
  );
}

export function JewelSegmentedControl<T extends string = string>({
  items,
  activeId,
  onChange,
  ariaLabel,
  roleMode = 'tablist',
  tone = 'emerald',
  size = 'md',
  fullWidth = false,
  columns,
  className = '',
  tabClassName = '',
  countClassName = '',
  activeClassName = 'is-active',
  swell = 0.03,
  barge = 2,
  shrink = 0.02,
  jelly = 0.2,
  bounce = 0.12,
  stiffness = 520,
}: JewelSegmentedControlProps<T>) {
  const prefersReducedMotion = useReducedMotion();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const chipRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [measured, setMeasured] = useState(false);

  const activeIndex = useMemo(() => {
    if (activeId === null) return -1;
    return items.findIndex((it) => it.id === activeId);
  }, [items, activeId]);

  const prevIndexRef = useRef<number>(activeIndex);
  const pillX = useRef(motionValue(0)).current;
  const pillY = useRef(motionValue(0)).current;
  const pillW = useRef(motionValue(0)).current;
  const pillH = useRef(motionValue(0)).current;
  const pillScaleY = useRef(motionValue(1)).current;

  const chipMvsRef = useRef<Array<MotionValue<number>>>([]);
  const mvFor = useCallback((idx: number): MotionValue<number> => {
    while (chipMvsRef.current.length <= idx) {
      chipMvsRef.current.push(motionValue(0));
    }
    return chipMvsRef.current[idx];
  }, []);

  const animRefs = useRef<{
    x?: ReturnType<typeof animate>;
    y?: ReturnType<typeof animate>;
    w?: ReturnType<typeof animate>;
    h?: ReturnType<typeof animate>;
    sy?: ReturnType<typeof animate>;
  }>({});

  const measureChip = useCallback((idx: number): ChipRect | null => {
    if (typeof window === 'undefined') return null;
    const track = trackRef.current;
    const chip = chipRefs.current[idx];
    if (!track || !chip) return null;
    const tr = track.getBoundingClientRect();
    const cr = chip.getBoundingClientRect();
    if (cr.width <= 0 || cr.height <= 0) return null;
    return {
      x: cr.left - tr.left - track.clientLeft,
      y: cr.top - tr.top - track.clientTop,
      w: cr.width,
      h: cr.height,
    };
  }, []);

  const stopAnimations = useCallback(() => {
    animRefs.current.x?.stop();
    animRefs.current.y?.stop();
    animRefs.current.w?.stop();
    animRefs.current.h?.stop();
    animRefs.current.sy?.stop();
  }, []);

  const applyImmediate = useCallback(
    (rect: ChipRect) => {
      stopAnimations();
      pillX.set(rect.x);
      pillY.set(rect.y);
      pillW.set(rect.w);
      pillH.set(rect.h);
      pillScaleY.set(1);
    },
    [pillH, pillScaleY, pillW, pillX, pillY, stopAnimations]
  );

  useIsomorphicLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    if (activeIndex < 0) {
      stopAnimations();
      pillW.set(0);
      prevIndexRef.current = -1;
      if (!measured) setMeasured(true);
      return;
    }
    const target = measureChip(activeIndex);
    if (!target) return;

    const prevIdx = prevIndexRef.current;
    prevIndexRef.current = activeIndex;

    if (!measured || prefersReducedMotion) {
      applyImmediate(target);
      if (!measured) setMeasured(true);
      return;
    }

    if (prevIdx === activeIndex) {
      applyImmediate(target);
      return;
    }

    stopAnimations();

    const curX = pillX.get();
    const curY = pillY.get();
    const curW = pillW.get();

    const sameRow = Math.abs(target.y - curY) < 4;
    const springTransition = {
      type: 'spring' as const,
      stiffness,
      bounce,
    };

    if (!sameRow || curW <= 0) {
      animRefs.current.x = animate(pillX, target.x, springTransition);
      animRefs.current.y = animate(pillY, target.y, springTransition);
      animRefs.current.w = animate(pillW, target.w, springTransition);
      animRefs.current.h = animate(pillH, target.h, springTransition);
      animRefs.current.sy = animate(pillScaleY, 1, { duration: 0.14 });
      return;
    }

    const dir = target.x >= curX ? 1 : -1;
    const stretchLeft = dir > 0 ? curX : Math.max(0, target.x - barge);
    const stretchRight =
      dir > 0 ? target.x + target.w + barge : curX + curW;
    const stretchW = Math.max(target.w, stretchRight - stretchLeft);

    const stretchDur = Math.max(0.06, 0.14 * jelly + 0.05);

    animRefs.current.x = animate(
      pillX,
      [curX, stretchLeft, target.x],
      {
        duration: stretchDur * 2,
        times: [0, 0.35, 1],
        ease: [0.22, 1, 0.36, 1],
      }
    );
    animRefs.current.w = animate(
      pillW,
      [curW, stretchW, target.w],
      {
        duration: stretchDur * 2,
        times: [0, 0.35, 1],
        ease: [0.22, 1, 0.36, 1],
      }
    );
    animRefs.current.sy = animate(
      pillScaleY,
      [1, 1 - swell, 1 + swell * 0.4, 1],
      {
        duration: stretchDur * 2,
        times: [0, 0.32, 0.7, 1],
        ease: [0.22, 1, 0.36, 1],
      }
    );
    animRefs.current.y = animate(pillY, target.y, springTransition);
    animRefs.current.h = animate(pillH, target.h, springTransition);

    const activeMv = mvFor(activeIndex);
    animate(activeMv, [0, 1, 0], {
      duration: 0.18,
      times: [0, 0.35, 1],
      ease: [0.22, 1, 0.36, 1],
    });
  }, [
    activeIndex,
    applyImmediate,
    barge,
    bounce,
    jelly,
    measured,
    measureChip,
    mvFor,
    pillH,
    pillScaleY,
    pillW,
    pillX,
    pillY,
    prefersReducedMotion,
    stiffness,
    stopAnimations,
    swell,
  ]);

  // Re-measure on resize or font load without retriggering spring overshoot
  useIsomorphicLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    const syncLayout = () => {
      const target = measureChip(activeIndex);
      if (target) {
        applyImmediate(target);
        if (!measured) setMeasured(true);
      }
    };

    let rafId = 0;
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (rafId) window.cancelAnimationFrame(rafId);
            rafId = window.requestAnimationFrame(() => {
              rafId = 0;
              syncLayout();
            });
          })
        : null;
    if (ro && trackRef.current) {
      ro.observe(trackRef.current);
      chipRefs.current.forEach((c) => {
        if (c) ro.observe(c);
      });
    }

    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) syncLayout();
      });
    }

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [activeIndex, applyImmediate, items, measured, measureChip]);

  // Ensure active chip stays visible in horizontal overflow scroll wrappers on mobile
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const chip = chipRefs.current[activeIndex];
    if (chip && typeof chip.scrollIntoView === 'function') {
      const parent = chip.closest('.s5-jewel-seg-scroll');
      if (parent && parent.scrollWidth > parent.clientWidth + 2) {
        chip.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'nearest', inline: 'nearest' });
      }
    }
  }, [activeIndex, prefersReducedMotion]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLButtonElement>, currentIdx: number) => {
      if (!items.length) return;
      const enabledIndices = items
        .map((it, idx) => (it.disabled ? -1 : idx))
        .filter((idx) => idx >= 0);
      if (!enabledIndices.length) return;

      const pos = enabledIndices.indexOf(currentIdx);
      let nextIdx: number | null = null;

      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        nextIdx = enabledIndices[(pos + 1) % enabledIndices.length];
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        nextIdx =
          enabledIndices[
            (pos - 1 + enabledIndices.length) % enabledIndices.length
          ];
      } else if (e.key === 'Home') {
        nextIdx = enabledIndices[0];
      } else if (e.key === 'End') {
        nextIdx = enabledIndices[enabledIndices.length - 1];
      }

      if (nextIdx !== null) {
        e.preventDefault();
        const targetItem = items[nextIdx];
        if (targetItem) {
          onChange(targetItem.id);
          chipRefs.current[nextIdx]?.focus();
        }
      }
    },
    [items, onChange]
  );

  const trackClasses = [
    'jewel-seg-track',
    'sakala-porcelain-tabs',
    `tone-${tone}`,
    size === 'sm' ? 'is-sm' : size === 'lg' ? 'is-lg' : 'is-md',
    columns === 2 ? 'is-grid-2' : fullWidth ? 'is-full-width' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      ref={trackRef}
      className={trackClasses}
      role={roleMode}
      aria-label={ariaLabel}
      data-measured={measured ? 'true' : 'false'}
    >
      <motion.div
        aria-hidden="true"
        className={`jewel-seg-indicator s5-sliding-tab-pill sakala-porcelain-pill tone-${tone}`}
        style={{
          x: pillX,
          y: pillY,
          width: pillW,
          height: pillH,
          scaleY: pillScaleY,
          opacity: measured && activeIndex >= 0 ? 1 : 0,
        }}
      />
      {items.map((item, idx) => (
        <JewelSegmentedChip
          key={item.id}
          item={item}
          index={idx}
          isActive={item.id === activeId}
          isTabStop={item.id === activeId || (activeIndex < 0 && idx === 0)}
          roleMode={roleMode}
          tabClassName={tabClassName}
          countClassName={countClassName}
          activeClassName={activeClassName}
          mv={mvFor(idx)}
          shrink={shrink}
          chipRef={(el) => {
            chipRefs.current[idx] = el;
          }}
          onSelect={onChange}
          onKeyDown={handleKeyDown}
        />
      ))}
    </div>
  );
}

export interface JewelSegmentedBarProps {
  children: ReactNode;
  rightSlot?: ReactNode;
  className?: string;
  role?: string;
  ariaLabel?: string;
}

/**
 * Responsive horizontal tab header pairing a horizontally scrollable
 * JewelSegmentedControl on the left with a ViewCounterCapsule / meta slot on the right.
 */
export function JewelSegmentedBar({
  children,
  rightSlot,
  className = '',
  role,
  ariaLabel,
}: JewelSegmentedBarProps) {
  return (
    <div
      className={['s5-tabs-header-row', 'jewel-seg-bar', className]
        .filter(Boolean)
        .join(' ')}
      role={role}
      aria-label={ariaLabel}
    >
      <div className="s5-jewel-seg-scroll" data-lenis-prevent-horizontal="true">{children}</div>
      {rightSlot}
    </div>
  );
}
