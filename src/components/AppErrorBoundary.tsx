import { Component, type ErrorInfo, type ReactNode } from 'react';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Terjadi gangguan saat memuat antarmuka aplikasi.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('SAKALA UI error boundary caught:', error, info.componentStack);
  }

  private handleReload = () => {
    try {
      window.sessionStorage.removeItem('sakala_intro_seen');
    } catch {
      // ignore storage restriction inside sandboxed iframe
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        style={{
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
          padding: '24px',
          background: '#F8FAF7',
          color: '#0F201C',
          fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
        }}
      >
        <div
          style={{
            maxWidth: '460px',
            width: '100%',
            background: '#FFFFFF',
            border: '1px solid #D2DDD7',
            borderRadius: '16px',
            padding: '24px',
            boxShadow: '0 12px 28px -6px rgba(11, 41, 35, 0.08)',
          }}
        >
          <p
            style={{
              margin: '0 0 6px',
              fontSize: '0.75rem',
              fontWeight: 700,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              color: '#4D7368',
            }}
          >
            SAKALA — Pemulihan Tampilan
          </p>
          <h1 style={{ margin: '0 0 8px', fontSize: '1.25rem', fontWeight: 700 }}>
            Tampilan mengalami kendala sementara
          </h1>
          <p style={{ margin: '0 0 18px', fontSize: '0.875rem', color: '#2F443E', lineHeight: 1.5 }}>
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            style={{
              height: '38px',
              padding: '0 16px',
              borderRadius: '8px',
              border: 'none',
              background: '#124037',
              color: '#FFFFFF',
              fontWeight: 600,
              fontSize: '0.875rem',
              cursor: 'pointer',
            }}
          >
            Muat Ulang Ruang Kerja
          </button>
        </div>
      </div>
    );
  }
}
