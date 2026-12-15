import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import Lenis from 'lenis';

export interface LenisContextValue {
  lenis: Lenis | null;
  isReducedMotion: boolean;
  scrollToTop: (immediate?: boolean) => void;
  resize: () => void;
}

const DEFAULT_CONTEXT: LenisContextValue = {
  lenis: null,
  isReducedMotion: false,
  scrollToTop: () => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  },
  resize: () => {},
};

export const LenisContext = createContext<LenisContextValue>(DEFAULT_CONTEXT);

const PREFERS_REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function readReducedMotionPreference(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(PREFERS_REDUCED_MOTION_QUERY).matches;
}

const LENIS_PREVENT_SELECTORS =
  '[data-lenis-prevent], [data-lenis-prevent-wheel], [data-lenis-prevent-touch], [role="dialog"][aria-modal="true"], .modal-scrim, .modal-panel, .s5-drawer-overlay, .s5-drawer-body, .s01-modal-scrim, .bim-scrim, .nfm-scrim, .s5-palette-overlay, .s5-palette-results, .lpv-maximized-portal, .sidebar, [data-doc-editor="true"], .jewel-rte-shell, select, textarea, input[type="range"]';

/**
 * Fast O(1) direct element check used inside Lenis's composedPath loop so each
 * wheel/touch event avoids repeated DOM ancestor traversals.
 */
export function isDirectLenisPreventElement(node: EventTarget | null): boolean {
  if (typeof Element === 'undefined' || !(node instanceof Element)) {
    return false;
  }
  return node.matches(LENIS_PREVENT_SELECTORS);
}

/**
 * Menentukan apakah node target berada di dalam kontainer khusus (matriks jadwal,
 * kanvas zoom, pratinjau dokumen, modal, drawer, popover, atau kontrol editor)
 * sehingga scroll wheel / touch tetap terisolasi di kontainer internal tersebut.
 */
export function shouldPreventLenisScroll(node: EventTarget | null): boolean {
  if (typeof Element === 'undefined' || !(node instanceof Element)) {
    return false;
  }
  return Boolean(node.closest(LENIS_PREVENT_SELECTORS));
}

function hasOpenOverlayLock(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(
    document.querySelector('[role="dialog"][aria-modal="true"], .sidebar.is-open'),
  );
}

function resetInlineScrollCache(): void {
  if (typeof document === 'undefined') return;
  const inlineScrollers = document.querySelectorAll<HTMLElement & { _lenis?: unknown }>(
    '[data-lenis-inline-scroll], [data-lenis-prevent-horizontal], .scv-scroll-canvas, .lpv-scroll-canvas, .s5-daily-table-wrap, .master-matrix-horizontal-track, .data-table-wrap',
  );
  inlineScrollers.forEach((el) => {
    if ('_lenis' in el) {
      delete el._lenis;
    }
  });
}

export function LenisProvider({ children }: { children: ReactNode }) {
  const [lenisInstance, setLenisInstance] = useState<Lenis | null>(null);
  const [isReducedMotion, setIsReducedMotion] = useState<boolean>(readReducedMotionPreference);
  const lenisRef = useRef<Lenis | null>(null);
  const lastLockedRef = useRef<boolean | null>(null);

  // Deteksi perubahan prefers-reduced-motion secara reaktif
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const mediaQuery = window.matchMedia(PREFERS_REDUCED_MOTION_QUERY);
    const syncPreference = () => {
      setIsReducedMotion(mediaQuery.matches);
    };
    syncPreference();

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', syncPreference);
      return () => mediaQuery.removeEventListener('change', syncPreference);
    }

    // Fallback untuk implementasi matchMedia lama
    if (typeof mediaQuery.addListener === 'function') {
      mediaQuery.addListener(syncPreference);
      return () => mediaQuery.removeListener(syncPreference);
    }
    return undefined;
  }, []);

  // Kunci scroll halaman utama saat modal, drawer, atau sidebar mobile terbuka (anti scroll-chaining)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const rootEl = document.documentElement;
    let pendingFrameId = 0;

    const applyOverlayLock = () => {
      pendingFrameId = 0;
      const locked = hasOpenOverlayLock();
      if (locked === lastLockedRef.current) {
        if (locked && lenisRef.current && !lenisRef.current.isStopped) {
          lenisRef.current.stop();
        }
        return;
      }
      lastLockedRef.current = locked;
      if (locked) {
        rootEl.dataset.lenisLocked = 'true';
        lenisRef.current?.stop();
      } else {
        delete rootEl.dataset.lenisLocked;
        lenisRef.current?.start();
      }
    };

    const scheduleOverlaySync = (mutations?: MutationRecord[]) => {
      if (mutations && mutations.length > 0) {
        const hasRelevantChange = mutations.some((mutation) => {
          if (mutation.type === 'childList') {
            return mutation.addedNodes.length > 0 || mutation.removedNodes.length > 0;
          }
          if (mutation.attributeName === 'aria-modal' || mutation.attributeName === 'role') {
            return true;
          }
          return (
            mutation.target instanceof Element &&
            (mutation.target.classList.contains('sidebar') ||
              mutation.target.getAttribute('role') === 'dialog')
          );
        });
        if (!hasRelevantChange) return;
      }
      if (!pendingFrameId && typeof window !== 'undefined') {
        pendingFrameId = window.requestAnimationFrame(applyOverlayLock);
      }
    };

    applyOverlayLock();

    const observer = new MutationObserver(scheduleOverlaySync);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'aria-modal', 'role'],
    });

    return () => {
      observer.disconnect();
      if (pendingFrameId && typeof window !== 'undefined') {
        window.cancelAnimationFrame(pendingFrameId);
      }
      lastLockedRef.current = null;
      delete rootEl.dataset.lenisLocked;
    };
  }, [lenisInstance]);

  // Siklus hidup Lenis client-side dengan autoRaf (0 idle wakeups) dan pencegahan duplikasi instance
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    const rootEl = document.documentElement;
    const staleRegistryInstance = Lenis.get(rootEl);
    if (staleRegistryInstance && staleRegistryInstance !== lenisRef.current) {
      staleRegistryInstance.destroy();
    }
    if (lenisRef.current) {
      lenisRef.current.destroy();
      lenisRef.current = null;
    }

    if (isReducedMotion) {
      rootEl.dataset.lenisMotion = 'reduced';
      setLenisInstance(null);
      return () => {
        delete rootEl.dataset.lenisMotion;
      };
    }

    const instance = new Lenis({
      wrapper: window,
      content: rootEl,
      eventsTarget: window,
      smoothWheel: true,
      syncTouch: false,
      allowNestedScroll: true,
      lerp: 0.14,
      wheelMultiplier: 1,
      autoResize: true,
      autoRaf: true,
      respectReducedMotion: true,
      prevent: isDirectLenisPreventElement,
    });

    lenisRef.current = instance;
    rootEl.dataset.lenisMotion = 'smooth';
    if (hasOpenOverlayLock()) {
      lastLockedRef.current = true;
      rootEl.dataset.lenisLocked = 'true';
      instance.stop();
    }
    setLenisInstance(instance);

    const handleVisibilityChange = () => {
      if (document.hidden && instance.isScrolling === 'smooth') {
        instance.reset();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (lenisRef.current === instance) {
        lenisRef.current = null;
      }
      setLenisInstance(null);
      instance.destroy();
      delete rootEl.dataset.lenisMotion;
    };
  }, [isReducedMotion]);

  const scrollToTop = useCallback((immediate = true) => {
    if (typeof window === 'undefined') return;
    const current = lenisRef.current;
    if (current) {
      current.scrollTo(0, { immediate, force: true });
    } else {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, []);

  const pendingResizeFrameRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (pendingResizeFrameRef.current && typeof window !== 'undefined') {
        window.cancelAnimationFrame(pendingResizeFrameRef.current);
        pendingResizeFrameRef.current = 0;
      }
    };
  }, []);

  const resize = useCallback(() => {
    if (typeof window === 'undefined') {
      resetInlineScrollCache();
      lenisRef.current?.resize();
      return;
    }
    if (pendingResizeFrameRef.current) return;
    pendingResizeFrameRef.current = window.requestAnimationFrame(() => {
      pendingResizeFrameRef.current = 0;
      resetInlineScrollCache();
      lenisRef.current?.resize();
    });
  }, []);

  const value = useMemo<LenisContextValue>(
    () => ({
      lenis: lenisInstance,
      isReducedMotion,
      scrollToTop,
      resize,
    }),
    [lenisInstance, isReducedMotion, scrollToTop, resize],
  );

  return <LenisContext.Provider value={value}>{children}</LenisContext.Provider>;
}

export function useLenis(): LenisContextValue {
  return useContext(LenisContext);
}
