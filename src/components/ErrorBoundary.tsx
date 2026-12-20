import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMsg: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMsg: error.message || 'Erro inesperado.' };
  }

  componentDidCatch(error: Error): void {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#090C10] text-[#F4F6F9] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#13171D] rounded-3xl p-6 border border-white/10 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#FF8F5E]/15 text-[#FF8F5E] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold">Algo deu errado</h2>
            <p className="text-sm text-[#9AA4B2] break-words">
              {this.state.errorMsg.slice(0, 260)}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C8F135] text-[#090C10] font-semibold text-sm hover:brightness-105 transition"
            >
              <RotateCcw className="w-4 h-4" />
              Recarregar aplicativo
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
