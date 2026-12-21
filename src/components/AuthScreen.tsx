import { useState } from 'react';
import { signInWithPopup, signInWithRedirect } from 'firebase/auth';
import {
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
import {
  hasNativeGoogleSignIn,
  isCapacitorNative,
  signInWithNativeGoogle,
} from '../lib/platform';
import { IMAGES } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthScreenProps {
  onContinueOffline: () => void;
}

function formatAuthError(
  err: unknown,
  nativeApp: boolean,
  nativePluginReady: boolean,
): { message: string; canTryRedirect: boolean } {
  const code = (err as { code?: string })?.code || '';
  const rawMsg = err instanceof Error ? err.message : String(err || '');

  if (code === 'native/plugin-missing' || rawMsg.toLowerCase().includes('not implemented')) {
    return {
      message:
        'Plugin Google nativo não foi registrado neste APK. Reenvie a última atualização do GitHub e gere um novo build no Actions (verifique o log "Plugins nativos registrados no APK").',
      canTryRedirect: false,
    };
  }
  if (code === 'native/missing-id-token' || rawMsg.includes('10:') || rawMsg.includes('DEVELOPER_ERROR')) {
    return {
      message:
        'Google recusou a credencial do APK (erro de configuração SHA-1 / Web Client ID). Confira se o SHA-1 e SHA-256 do keystore estão cadastrados no Firebase Console.',
      canTryRedirect: false,
    };
  }
  if (rawMsg.includes('No credentials available') || rawMsg.includes('GetCredential')) {
    return {
      message:
        'Nenhuma conta Google encontrada ou credencial não autorizada no aparelho. Verifique o cadastro do SHA-1 no Firebase e se há uma conta Google ativa neste celular.',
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
  if (code === 'auth/network-request-failed' || rawMsg.toLowerCase().includes('network')) {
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
  if (code === 'auth/operation-not-supported-in-this-environment') {
    return {
      message:
        'Login via janela não suportado neste ambiente. Use o app offline ou o plugin nativo Google no APK.',
      canTryRedirect: false,
    };
  }
  return {
    message: `Não foi possível concluir o login com Google (${code || rawMsg.slice(0, 80) || 'erro'}). Você pode continuar offline agora.`,
    canTryRedirect: !nativeApp,
  };
}

export function AuthScreen({ onContinueOffline }: AuthScreenProps) {
  const nativeApp = isCapacitorNative();
  const nativePluginReady = hasNativeGoogleSignIn();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showRedirect, setShowRedirect] = useState(false);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    setShowRedirect(false);
    try {
      if (nativeApp) {
        await signInWithNativeGoogle();
      } else {
        await signInWithPopup(auth, googleProvider);
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const rawMsg = err instanceof Error ? err.message : '';
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        rawMsg.toLowerCase().includes('cancel')
      ) {
        return;
      }
      const formatted = formatAuthError(err, nativeApp, nativePluginReady);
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
      const formatted = formatAuthError(err, nativeApp, nativePluginReady);
      setError(formatted.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col lg:flex-row">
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
            <img
              src="/meushape-icon.png"
              alt="meushape"
              className="w-11 h-11 rounded-xl object-contain shrink-0"
            />
            <span className="font-display font-extrabold text-2xl tracking-tight">
              <span className="text-white">meu</span>
              <span className="text-[#FF9E1F]">shape</span>
            </span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08] [text-wrap:balance] text-white">
            Treine <span className="text-[#C8F135] dark:text-accent">offline</span>. Evolua com IA quando estiver online.
          </h1>
          <p className="text-sm sm:text-base text-[#D5DCE6] max-w-md leading-relaxed">
            Consulte seus treinos e registre séries sem internet na academia, e converse com a IA assim que reconectar.
          </p>
        </div>
      </div>

      {/* Sign In & Feature Highlights */}
      <div className="lg:w-1/2 flex items-center justify-center px-6 pt-safe-screen pb-safe-screen sm:p-10 lg:p-14 bg-canvas">
        <div className="w-full max-w-md space-y-6">
          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight">Acesse sua conta</h2>
            <p className="text-sm text-ink-muted">
              {nativeApp && nativePluginReady
                ? 'Login Google nativo disponível neste APK para sincronizar seus treinos e usar a IA.'
                : nativeApp
                  ? 'Este APK ainda não inclui google-services.json. Use o modo offline agora ou adicione o Secret no GitHub para ativar o login Google nativo.'
                  : 'Seus treinos ficam salvos offline neste aparelho e sincronizados com segurança na sua conta.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-surface rounded-2xl p-4 space-y-1.5 border border-line">
              <WifiOff className="w-5 h-5 text-accent" />
              <p className="text-sm font-semibold">Treino offline</p>
              <p className="text-xs text-ink-muted">Veja fichas e salve séries sem internet.</p>
            </div>
            <div className="bg-surface rounded-2xl p-4 space-y-1.5 border border-line">
              <Activity className="w-5 h-5 text-accent-2" />
              <p className="text-sm font-semibold">Progressão real</p>
              <p className="text-xs text-ink-muted">Séries, RPE, falha e gráficos de carga.</p>
            </div>
            <div className="bg-surface rounded-2xl p-4 space-y-1.5 border border-line">
              <MessageSquare className="w-5 h-5 text-accent" />
              <p className="text-sm font-semibold">IA quando online</p>
              <p className="text-xs text-ink-muted">Avalia como estão suas séries e macros.</p>
            </div>
            <div className="bg-surface rounded-2xl p-4 space-y-1.5 border border-line">
              <Utensils className="w-5 h-5 text-accent-2" />
              <p className="text-sm font-semibold">Nutrição & Diabetes</p>
              <p className="text-xs text-ink-muted">Diário alimentar e acompanhamento seguro.</p>
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-[#FF5C5C]/10 border border-[#FF5C5C]/25 text-xs text-[#FF8A8A] leading-relaxed">
              {error}
            </div>
          )}

          <div className="space-y-3">
            {nativeApp && !nativePluginReady ? (
              <>
                <button
                  type="button"
                  onClick={onContinueOffline}
                  className="w-full h-12 rounded-2xl bg-accent text-accent-ink font-bold text-sm flex items-center justify-center gap-2.5 hover:brightness-105 active:scale-[0.99] transition"
                >
                  <Smartphone className="w-4 h-4" />
                  Usar app offline neste aparelho
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                  className="w-full h-11 rounded-2xl bg-elevated border border-line text-ink-soft font-semibold text-xs flex items-center justify-center gap-2 hover:bg-elevated-hover transition disabled:opacity-60"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  Entrar com Google (requer google-services.json)
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                  className="w-full h-12 rounded-2xl bg-accent text-accent-ink font-bold text-sm flex items-center justify-center gap-2.5 hover:brightness-105 active:scale-[0.99] transition disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Conectando...
                    </>
                  ) : (
                    <>
                      {nativeApp ? 'Continuar com Google (nativo)' : 'Continuar com Google'}
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                {showRedirect && (
                  <button
                    type="button"
                    onClick={handleRedirectSignIn}
                    disabled={loading}
                    className="w-full h-11 rounded-2xl bg-elevated border border-accent/35 text-accent font-semibold text-xs hover:bg-elevated-hover transition"
                  >
                    Entrar por redirecionamento (sem popup)
                  </button>
                )}

                <button
                  type="button"
                  onClick={onContinueOffline}
                  className="w-full h-11 rounded-2xl bg-elevated border border-line text-ink-body font-semibold text-xs flex items-center justify-center gap-2 hover:bg-elevated-hover transition"
                >
                  <WifiOff className="w-4 h-4 text-accent" />
                  Continuar offline neste aparelho
                </button>

                {!nativeApp && <PWAInstallButton fullWidth />}
              </>
            )}
          </div>

          <p className="text-xs text-ink-faint leading-relaxed flex items-start gap-2 pb-4">
            <ShieldCheck className="w-4 h-4 text-accent shrink-0 mt-0.5" />
            <span>
              Em conformidade com a LGPD, você controla seu consentimento para dados de saúde e pode exportar ou excluir tudo no perfil.
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
