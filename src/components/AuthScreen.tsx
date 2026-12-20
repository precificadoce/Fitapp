import { useState } from 'react';
import { signInWithPopup, signInWithRedirect } from 'firebase/auth';
import {
  Zap,
  ShieldCheck,
  Activity,
  MessageSquare,
  Utensils,
  ArrowRight,
  Loader2,
  WifiOff,
  Smartphone,
} from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { IMAGES } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthScreenProps {
  onContinueOffline: () => void;
}

function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

function formatAuthError(err: unknown, nativeApp: boolean): { message: string; canTryRedirect: boolean } {
  const code = (err as { code?: string })?.code || '';
  if (nativeApp || code === 'auth/operation-not-supported-in-this-environment') {
    return {
      message:
        'O login Google via janela não é suportado dentro do APK Android. Use "Continuar offline no aparelho" abaixo para usar seus treinos imediatamente.',
      canTryRedirect: false,
    };
  }
  if (code === 'auth/popup-blocked') {
    return {
      message: 'O navegador bloqueou a janela do Google. Tente o login por redirecionamento abaixo.',
      canTryRedirect: true,
    };
  }
  if (code === 'auth/unauthorized-domain') {
    return {
      message:
        'Este domínio ainda não está autorizado no Firebase Authentication. Use o modo offline no aparelho ou adicione o domínio em Firebase > Authentication > Settings > Authorized domains.',
      canTryRedirect: false,
    };
  }
  if (code === 'auth/network-request-failed') {
    return {
      message: 'Sem conexão com a internet para entrar com Google. Você pode continuar offline agora.',
      canTryRedirect: false,
    };
  }
  if (code === 'auth/web-storage-unsupported') {
    return {
      message: 'Armazenamento bloqueado neste navegador. Use o modo offline no aparelho.',
      canTryRedirect: false,
    };
  }
  return {
    message: `Não foi possível concluir o login com Google (${code || 'erro'}). Você pode continuar offline agora.`,
    canTryRedirect: !nativeApp,
  };
}

export function AuthScreen({ onContinueOffline }: AuthScreenProps) {
  const nativeApp = isCapacitorNative();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showRedirect, setShowRedirect] = useState(false);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    setShowRedirect(false);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      const formatted = formatAuthError(err, nativeApp);
      setError(formatted.message);
      setShowRedirect(formatted.canTryRedirect);
    } finally {
      setLoading(false);
    }
  };

  const handleRedirectSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err) {
      const formatted = formatAuthError(err, nativeApp);
      setError(formatted.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090C10] text-[#F4F6F9] flex flex-col lg:flex-row">
      {/* Visual Hero Side */}
      <div className="relative lg:w-1/2 min-h-[34vh] lg:min-h-screen overflow-hidden flex flex-col justify-end p-6 sm:p-10 lg:p-14 pt-safe">
        <img
          src={IMAGES.benchPress}
          alt="Atleta treinando supino reto em academia moderna"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090C10] via-[#090C10]/65 to-[#090C10]/25" />
        <div className="relative z-10 max-w-xl space-y-3">
          <div className="inline-flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#C8F135] text-[#090C10] flex items-center justify-center">
              <Zap className="w-5 h-5 fill-current" />
            </span>
            <span className="font-display font-extrabold text-xl tracking-tight">FITTRACK AI</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08] [text-wrap:balance]">
            Treine <span className="text-[#C8F135]">offline</span>. Evolua com IA quando estiver online.
          </h1>
          <p className="text-sm sm:text-base text-[#CBD3DE] max-w-md leading-relaxed">
            Consulte seus treinos e registre séries sem internet na academia, e converse com a IA assim que reconectar.
          </p>
        </div>
      </div>

      {/* Sign In & Feature Highlights */}
      <div className="lg:w-1/2 flex items-center justify-center px-6 pt-safe-screen pb-safe-screen sm:p-10 lg:p-14 bg-[#090C10]">
        <div className="w-full max-w-md space-y-6">
          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight">Acesse sua conta</h2>
            <p className="text-sm text-[#9AA4B2]">
              {nativeApp
                ? 'Você está no app Android. Entre diretamente no modo offline no aparelho ou tente sincronizar via navegador.'
                : 'Seus treinos ficam salvos offline neste aparelho e sincronizados com segurança na sua conta.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-[#13171D] rounded-2xl p-4 space-y-1.5 border border-white/5">
              <WifiOff className="w-5 h-5 text-[#C8F135]" />
              <p className="text-sm font-semibold">Treino offline</p>
              <p className="text-xs text-[#8E99A8]">Veja fichas e salve séries sem internet.</p>
            </div>
            <div className="bg-[#13171D] rounded-2xl p-4 space-y-1.5 border border-white/5">
              <Activity className="w-5 h-5 text-[#FF8F5E]" />
              <p className="text-sm font-semibold">Progressão real</p>
              <p className="text-xs text-[#8E99A8]">Séries, RPE, falha e gráficos de carga.</p>
            </div>
            <div className="bg-[#13171D] rounded-2xl p-4 space-y-1.5 border border-white/5">
              <MessageSquare className="w-5 h-5 text-[#C8F135]" />
              <p className="text-sm font-semibold">IA quando online</p>
              <p className="text-xs text-[#8E99A8]">Avalia como estão suas séries e macros.</p>
            </div>
            <div className="bg-[#13171D] rounded-2xl p-4 space-y-1.5 border border-white/5">
              <Utensils className="w-5 h-5 text-[#FF8F5E]" />
              <p className="text-sm font-semibold">Nutrição & Diabetes</p>
              <p className="text-xs text-[#8E99A8]">Diário alimentar e acompanhamento seguro.</p>
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-[#FF5C5C]/10 border border-[#FF5C5C]/25 text-xs text-[#FF8A8A] leading-relaxed">
              {error}
            </div>
          )}

          <div className="space-y-3">
            {nativeApp ? (
              <>
                <button
                  type="button"
                  onClick={onContinueOffline}
                  className="w-full h-12 rounded-2xl bg-[#C8F135] text-[#090C10] font-bold text-sm flex items-center justify-center gap-2.5 hover:brightness-105 active:scale-[0.99] transition"
                >
                  <Smartphone className="w-4 h-4" />
                  Usar app offline neste aparelho
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                  className="w-full h-11 rounded-2xl bg-[#1A1F27] border border-white/10 text-[#CBD3DE] font-semibold text-xs flex items-center justify-center gap-2 hover:bg-[#232A35] transition disabled:opacity-60"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  Tentar login Google mesmo assim
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                  className="w-full h-12 rounded-2xl bg-[#C8F135] text-[#090C10] font-bold text-sm flex items-center justify-center gap-2.5 hover:brightness-105 active:scale-[0.99] transition disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Conectando...
                    </>
                  ) : (
                    <>
                      Continuar com Google
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                {showRedirect && (
                  <button
                    type="button"
                    onClick={handleRedirectSignIn}
                    disabled={loading}
                    className="w-full h-11 rounded-2xl bg-[#1A1F27] border border-[#C8F135]/35 text-[#C8F135] font-semibold text-xs hover:bg-[#232A35] transition"
                  >
                    Entrar por redirecionamento (sem popup)
                  </button>
                )}

                <button
                  type="button"
                  onClick={onContinueOffline}
                  className="w-full h-11 rounded-2xl bg-[#1A1F27] border border-white/10 text-[#E5E9F0] font-semibold text-xs flex items-center justify-center gap-2 hover:bg-[#232A35] transition"
                >
                  <WifiOff className="w-4 h-4 text-[#C8F135]" />
                  Continuar offline neste aparelho
                </button>

                <PWAInstallButton fullWidth />
              </>
            )}
          </div>

          <p className="text-xs text-[#7D8794] leading-relaxed flex items-start gap-2 pb-4">
            <ShieldCheck className="w-4 h-4 text-[#C8F135] shrink-0 mt-0.5" />
            <span>
              Em conformidade com a LGPD, você controla seu consentimento para dados de saúde e pode exportar ou excluir tudo no perfil.
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
