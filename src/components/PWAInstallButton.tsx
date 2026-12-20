import { useState } from 'react';
import { Download, Smartphone, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  fullWidth?: boolean;
}

export function PWAInstallButton({ compact = false, fullWidth = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const baseWidth = fullWidth ? 'w-full justify-center' : '';

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center gap-2 rounded-xl bg-[#C8F135] text-[#090C10] font-bold transition hover:brightness-105 active:scale-[0.98] whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-xs sm:text-sm'
        } ${baseWidth}`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Instalar app</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`inline-flex items-center gap-2 rounded-xl bg-[#1A1F27] border border-[#C8F135]/30 text-[#C8F135] font-semibold transition hover:bg-[#222933] whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-xs'
        } ${baseWidth}`}
      >
        <Smartphone className="w-4 h-4 shrink-0" />
        <span>{compact ? 'App' : 'Instalar no celular'}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#13171D] rounded-3xl p-6 border border-white/10 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-lg font-bold">Usar meushape como app</h3>
                <p className="text-xs text-[#8E99A8]">
                  Acesse seus treinos offline direto da tela inicial do celular.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 text-[#7D8794] hover:text-white"
                aria-label="Fechar guia"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-2.5 text-xs text-[#CBD3DE] bg-[#1A1F27] rounded-2xl p-4 border border-white/5 leading-relaxed">
                <p className="flex items-center gap-2 font-semibold text-[#F4F6F9]">
                  <Share className="w-4 h-4 text-[#C8F135]" /> No iPhone / iPad (Safari):
                </p>
                <p>1. Toque no botão <strong>Compartilhar</strong> na barra do navegador.</p>
                <p>2. Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.</p>
                <p>3. Confirme em <strong>Adicionar</strong> para abrir sem barra do navegador.</p>
              </div>
            ) : (
              <div className="space-y-2.5 text-xs text-[#CBD3DE] bg-[#1A1F27] rounded-2xl p-4 border border-white/5 leading-relaxed">
                <p className="font-semibold text-[#F4F6F9]">No Android (Chrome / Edge):</p>
                <p>1. Toque no menu <strong>⋮</strong> (três pontos) no canto superior direito do navegador.</p>
                <p>2. Escolha <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong>.</p>
                <p>3. Abra o ícone <strong>meushape</strong> mesmo sem internet na academia.</p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-xl bg-[#C8F135] text-[#090C10] text-xs font-bold"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
}
