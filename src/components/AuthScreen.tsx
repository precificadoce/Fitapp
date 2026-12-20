import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { Zap, ShieldCheck, Activity, MessageSquare, Utensils, ArrowRight, Loader2, WifiOff } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { IMAGES } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

export function AuthScreen() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao entrar com Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setError('Não foi possível concluir o login com Google. Tente novamente.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090C10] text-[#F4F6F9] flex flex-col lg:flex-row">
      {/* Visual Hero Side */}
      <div className="relative lg:w-1/2 min-h-[38vh] lg:min-h-screen overflow-hidden flex flex-col justify-end p-6 sm:p-10 lg:p-14">
        <img
          src={IMAGES.benchPress}
          alt="Atleta treinando supino reto em academia moderna"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090C10] via-[#090C10]/65 to-[#090C10]/25" />
        <div className="relative z-10 max-w-xl space-y-4">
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
            Instale no celular como app: consulte seus treinos e registre séries sem internet na academia, e converse com a IA assim que reconectar.
          </p>
        </div>
      </div>

      {/* Sign In & Feature Highlights */}
      <div className="lg:w-1/2 flex items-center justify-center p-6 sm:p-10 lg:p-14 bg-[#090C10]">
        <div className="w-full max-w-md space-y-8">
          <div className="space-y-2">
            <h2 className="text-2xl font-bold tracking-tight">Acesse sua conta</h2>
            <p className="text-sm text-[#9AA4B2]">
              Seus treinos ficam salvos offline neste aparelho e sincronizados com segurança na sua conta.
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
            <div className="p-3.5 rounded-xl bg-[#FF5C5C]/10 border border-[#FF5C5C]/25 text-xs text-[#FF8A8A]">
              {error}
            </div>
          )}

          <div className="space-y-3">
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

            <PWAInstallButton fullWidth />
          </div>

          <p className="text-xs text-[#7D8794] leading-relaxed inline-flex items-start gap-2">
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
