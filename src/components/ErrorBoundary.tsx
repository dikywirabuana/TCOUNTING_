import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Terjadi kesalahan pada aplikasi.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('D\'Vision ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="app-shell login-shell">
          <section className="auth-panel access-card">
            <span className="eyebrow">GANGGUAN SISTEM</span>
            <h2>Terjadi kendala saat memuat data</h2>
            <p className="auth-help">
              {this.state.message.startsWith('{')
                ? 'Akses database ditolak atau koneksi terputus. Pastikan akun Anda sudah login dengan benar.'
                : this.state.message}
            </p>
            <button
              type="button"
              className="primary wide"
              onClick={() => window.location.reload()}
            >
              Muat ulang halaman
            </button>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}
