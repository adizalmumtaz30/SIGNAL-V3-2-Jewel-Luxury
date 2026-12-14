import { useEffect, useRef, useState } from 'react';

export interface SakalaSplashScreenProps {
  /** 'loading' stays visible until data resolves; 'intro' performs a brief luxury entrance & dissolves. */
  mode?: 'loading' | 'intro';
  /** Called after exit transition finishes in 'intro' mode. */
  onDone?: () => void;
}

export function SakalaSplashScreen({
  mode = 'loading',
  onDone,
}: SakalaSplashScreenProps) {
  const [exiting, setExiting] = useState(false);
  const onDoneRef = useRef(onDone);
  const completedRef = useRef(false);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (mode !== 'intro') return;
    completedRef.current = false;

    const completeOnce = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      onDoneRef.current?.();
    };

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      completeOnce();
      return;
    }

    const holdTimer = window.setTimeout(() => {
      setExiting(true);
    }, 450);

    const finishTimer = window.setTimeout(() => {
      completeOnce();
    }, 760);

    let dismissTimer: number | null = null;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        setExiting(true);
        if (dismissTimer === null) {
          dismissTimer = window.setTimeout(completeOnce, 220);
        }
      }
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      window.clearTimeout(holdTimer);
      window.clearTimeout(finishTimer);
      if (dismissTimer !== null) {
        window.clearTimeout(dismissTimer);
      }
      window.removeEventListener('keydown', handleKey);
    };
  }, [mode]);

  const handleDismiss = () => {
    if (mode !== 'intro' || exiting) return;
    setExiting(true);
    window.setTimeout(() => {
      if (!completedRef.current) {
        completedRef.current = true;
        onDoneRef.current?.();
      }
    }, 220);
  };

  return (
    <div
      className={`sakala-splash ${exiting ? 'is-exiting' : ''} ${
        mode === 'intro' ? 'is-intro-overlay' : ''
      }`}
      role={mode === 'loading' ? 'status' : 'presentation'}
      aria-live="polite"
      aria-label="Memuat SAKALA"
      onClick={handleDismiss}
    >
      <div className="sakala-splash-atmosphere" aria-hidden="true" />
      <div className="sakala-splash-grid" aria-hidden="true" />

      <div className="sakala-splash-stage">
        <div className="sakala-splash-crest-wrap" aria-hidden="true">
          <div className="sakala-splash-aperture" />
          <div className="sakala-splash-tile">
            <img src="/sakala-mark.png" alt="" width={72} height={72} />
            <div className="sakala-splash-sheen" />
          </div>
        </div>

        <div className="sakala-splash-wordmark-group">
          <div className="sakala-splash-title">SAKALA</div>
          <span className="sakala-splash-rule" aria-hidden="true" />
          <p className="sakala-splash-subtitle">
            {mode === 'loading'
              ? 'Menyiapkan ruang kerja madrasah'
              : 'Manajemen Akademik & Tata Naskah'}
          </p>
        </div>

        <div className="sakala-splash-rail" aria-hidden="true">
          <div
            className={`sakala-splash-rail-fill ${
              mode === 'intro' ? 'is-determinate' : 'is-indeterminate'
            }`}
          />
        </div>
      </div>
    </div>
  );
}
