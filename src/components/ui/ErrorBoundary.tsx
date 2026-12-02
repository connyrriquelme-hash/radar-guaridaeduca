import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  vistaNombre?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: null,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Ocurrió un error inesperado al renderizar esta vista.',
    };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error contenido a nivel de vista para mantener operativa la navegación y la sesión
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, errorMessage: null });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="radar-card mx-auto my-8 max-w-lg rounded-xl border p-6 text-center transition-colors duration-200"
          style={{ borderColor: 'var(--status-critical-border)' }}
        >
          <div
            className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border"
            style={{
              backgroundColor: 'var(--status-critical-bg)',
              borderColor: 'var(--status-critical-border)',
              color: 'var(--status-critical)',
            }}
          >
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h2 className="radar-h2 mt-3.5">
            No se pudo mostrar {this.props.vistaNombre ? `"${this.props.vistaNombre}"` : 'esta vista'}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            Se produjo un error inesperado al cargar el módulo. Tu sesión institucional y el menú lateral siguen activos.
          </p>
          {this.state.errorMessage && (
            <p className="radar-surface-2 mt-3 rounded-lg border px-3 py-2 font-mono text-[11px] text-[var(--text-secondary)]">
              {this.state.errorMessage}
            </p>
          )}
          <div className="mt-5 flex justify-center print:hidden">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-[var(--accent-on)] transition duration-150 hover:bg-[var(--accent-primary-hover)] active:scale-[0.99]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reintentar vista
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
