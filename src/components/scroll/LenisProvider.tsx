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

/**
 * Menentukan apakah node target berada di dalam kontainer khusus (matriks jadwal,
 * kanvas zoom, pratinjau dokumen, modal, drawer, popover, atau kontrol editor)
 * sehingga scroll wheel / touch tetap terisolasi di kontainer internal tersebut.
 */
export function shouldPreventLenisScroll(node: EventTarget | null): boolean {
  if (typeof Element === 'undefined' || !(node instanceof Element)) {
    return false;
  }

  if (
    node.closest(
      '[data-lenis-prevent], [data-lenis-prevent-wheel], [data-lenis-prevent-touch]',
    )
  ) {
    return true;
  }

  if (
    node.closest(
      '[role="dialog"][aria-modal="true"], .modal-scrim, .s5-drawer-overlay, .s01-modal-scrim, .bim-scrim, .nfm-scrim, .s5-palette-overlay, .lpv-maximized-portal, [data-doc-editor="true"], .jewel-rte-shell, select, textarea, input[type="range"]',
    )
  ) {
    return true;
  }

  return false;
}

export function LenisProvider({ children }: { children: ReactNode }) {
  const [lenisInstance, setLenisInstance] = useState<Lenis | null>(null);
  const [isReducedMotion, setIsReducedMotion] = useState<boolean>(readReducedMotionPreference);
  const lenisRef = useRef<Lenis | null>(null);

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

  // Siklus hidup Lenis client-side dengan pencegahan duplikasi instance (HMR / StrictMode)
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
      lerp: 0.16,
      wheelMultiplier: 1,
      autoResize: true,
      autoRaf: false,
      respectReducedMotion: true,
      prevent: (node) => shouldPreventLenisScroll(node),
    });

    lenisRef.current = instance;
    rootEl.dataset.lenisMotion = 'smooth';
    setLenisInstance(instance);

    let rafId = 0;
    const runFrame = (time: number) => {
      instance.raf(time);
      rafId = window.requestAnimationFrame(runFrame);
    };
    rafId = window.requestAnimationFrame(runFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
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

  const resize = useCallback(() => {
    lenisRef.current?.resize();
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
