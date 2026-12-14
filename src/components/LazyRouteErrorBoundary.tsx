import { Component, Fragment, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';

interface LazyRouteErrorBoundaryProps {
  children: ReactNode;
  routeKey: string;
  onNavigateHome?: () => void;
  compact?: boolean;
}

interface LazyRouteErrorBoundaryState {
  hasError: boolean;
  message: string;
  retryKey: number;
  prevRouteKey: string;
}

export class LazyRouteErrorBoundary extends Component<
  LazyRouteErrorBoundaryProps,
  LazyRouteErrorBoundaryState
> {
  state: LazyRouteErrorBoundaryState = {
    hasError: false,
    message: '',
    retryKey: 0,
    prevRouteKey: this.props.routeKey,
  };

  static getDerivedStateFromProps(
    props: LazyRouteErrorBoundaryProps,
    state: LazyRouteErrorBoundaryState,
  ): Partial<LazyRouteErrorBoundaryState> | null {
    if (props.routeKey !== state.prevRouteKey) {
      return {
        hasError: false,
        message: '',
        prevRouteKey: props.routeKey,
      };
    }
    return null;
  }

  static getDerivedStateFromError(error: Error): Partial<LazyRouteErrorBoundaryState> {
    const rawMsg = error?.message || '';
    const isChunkError = /dynamically imported module|loading chunk|failed to fetch/i.test(rawMsg);
    return {
      hasError: true,
      message: isChunkError
        ? 'Modul halaman gagal diunduh karena koneksi terputus sementara atau pembaruan aplikasi.'
        : rawMsg || 'Terjadi gangguan saat memuat modul halaman ini.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('SAKALA lazy route boundary caught:', error, info.componentStack);
  }

  private handleRetry = () => {
    this.setState((prev) => ({
      hasError: false,
      message: '',
      retryKey: prev.retryKey + 1,
    }));
  };

  render() {
    if (!this.state.hasError) {
      return (
        <Fragment key={`${this.props.routeKey}:${this.state.retryKey}`}>
          {this.props.children}
        </Fragment>
      );
    }

    if (this.props.compact) {
      return (
        <div
          role="alert"
          style={{
            margin: '12px 0',
            padding: '12px 16px',
            borderRadius: '10px',
            border: '1px solid #E5B9B3',
            background: '#FFF7F6',
            color: '#4F1D17',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem' }}>
            <AlertTriangle size={15} aria-hidden="true" />
            <span>{this.state.message}</span>
          </span>
          <button type="button" className="button button-secondary button-sm" onClick={this.handleRetry}>
            <RefreshCw size={13} aria-hidden="true" /> Muat Ulang Panel
          </button>
        </div>
      );
    }

    return (
      <section
        role="alert"
        aria-live="assertive"
        style={{
          margin: '24px auto',
          maxWidth: '520px',
          background: '#FFFFFF',
          border: '1px solid #D2DDD7',
          borderRadius: '16px',
          padding: '24px',
          boxShadow: '0 10px 26px -8px rgba(11, 41, 35, 0.08)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
          <span
            aria-hidden="true"
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              display: 'grid',
              placeItems: 'center',
              background: '#FDF1EF',
              color: '#9F2D20',
              flexShrink: 0,
            }}
          >
            <AlertTriangle size={18} />
          </span>
          <div>
            <p
              style={{
                margin: 0,
                fontSize: '0.72rem',
                fontWeight: 700,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: '#4D7368',
              }}
            >
              Pemulihan Modul
            </p>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#0F201C' }}>
              Halaman belum dapat dimuat sempurna
            </h2>
          </div>
        </div>

        <p style={{ margin: '0 0 18px', fontSize: '0.875rem', color: '#2F443E', lineHeight: 1.55 }}>
          {this.state.message} Data kerja Anda yang belum disimpan tetap aman di sesi aktif ini.
        </p>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button type="button" className="button button-primary" onClick={this.handleRetry}>
            <RefreshCw size={14} aria-hidden="true" /> Coba Muat Lagi
          </button>
          {this.props.onNavigateHome && (
            <button
              type="button"
              className="button button-secondary"
              onClick={this.props.onNavigateHome}
            >
              <Home size={14} aria-hidden="true" /> Kembali ke Beranda
            </button>
          )}
        </div>
      </section>
    );
  }
}
