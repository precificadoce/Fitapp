import { WifiOff, RefreshCw, CheckCircle2 } from 'lucide-react';

interface OfflineBannerProps {
  isOnline: boolean;
  pendingCount: number;
  syncing: boolean;
  justSynced: boolean;
}

export function OfflineBanner({ isOnline, pendingCount, syncing, justSynced }: OfflineBannerProps) {
  if (isOnline && !syncing && !justSynced && pendingCount === 0) return null;

  if (!isOnline) {
    return (
      <div className="mb-4 rounded-2xl px-4 py-2.5 bg-accent-2/15 border border-accent-2/35 flex items-center justify-between gap-3 text-xs text-ink-body">
        <div className="flex items-center gap-2 min-w-0">
          <WifiOff className="w-4 h-4 shrink-0 text-accent-2" />
          <span className="leading-snug">
            <strong>Modo offline:</strong> você pode ver e registrar seus treinos normalmente. Quando voltar à internet, a IA analisa suas séries.
          </span>
        </div>
        {pendingCount > 0 && (
          <span className="font-mono tabular-nums font-bold text-accent-2 whitespace-nowrap shrink-0">
            {pendingCount} pend.
          </span>
        )}
      </div>
    );
  }

  if (syncing) {
    return (
      <div className="mb-4 rounded-2xl px-4 py-2.5 bg-accent/10 border border-accent/30 flex items-center gap-2 text-xs text-accent">
        <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
        <span>Sincronizando {pendingCount} registro(s) feitos offline...</span>
      </div>
    );
  }

  if (justSynced) {
    return (
      <div className="mb-4 rounded-2xl px-4 py-2.5 bg-accent/12 border border-accent/30 flex items-center gap-2 text-xs text-accent">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>Treinos sincronizados! Você já pode pedir para a IA avaliar suas séries.</span>
      </div>
    );
  }

  return null;
}
