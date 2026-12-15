import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { LenisProvider } from './components/scroll/LenisProvider';
// Declare official cascade layer precedence first to prevent cross-layer !important collisions.
import 'lenis/dist/lenis.css';
import './styles/sakala-design-system.css';
import './styles/sakala-modern.css';
import './styles/signal-v3-atelier.css';
import './styles/signal-v3-jewel-identity.css';
import './styles/schedule-redesign.css';
import './styles/signal-v5-tokens.css';
import './styles/sakala-cards.css';

if (typeof window !== 'undefined') {
  window.addEventListener(
    'error',
    (event) => {
      if (
        event.message === 'ResizeObserver loop completed with undelivered notifications.' ||
        event.message === 'ResizeObserver loop limit exceeded'
      ) {
        event.stopImmediatePropagation();
        event.preventDefault();
      }
    },
    true,
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <LenisProvider>
        <App />
      </LenisProvider>
    </AppErrorBoundary>
  </React.StrictMode>,
);
