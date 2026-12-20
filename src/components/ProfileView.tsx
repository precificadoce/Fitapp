import { useState } from 'react';
import {
  LogOut,
  Download,
  Trash2,
  ShieldCheck,
  Crown,
  Check,
  Droplets,
  AlertTriangle,
  Smartphone,
  Server,
  Loader2,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { checkAiServerHealth } from '../lib/aiApi';
import { getApiBaseUrl, isCapacitorNative, setApiBaseUrl } from '../lib/platform';
import type {
  AiMemoryItem,
  BodyLog,
  ChatMessage,
  GlucoseLog,
  MealEntry,
  UserGoal,
  UserProfile,
  WaterLog,
  WorkoutPlan,
  WorkoutSession,
  WorkoutSet,
} from '../types';
import { estimateDailyTargets, estimateDailyWaterMl, GOAL_LABELS, IMAGES } from '../types';

interface ProfileViewProps {
  profile: UserProfile;
  allData: {
    workouts: WorkoutSession[];
    sets: WorkoutSet[];
    plans: WorkoutPlan[];
    meals: MealEntry[];
    waterLogs: WaterLog[];
    bodyLogs: BodyLog[];
    glucoseLogs: GlucoseLog[];
    chatMessages: ChatMessage[];
    memories: AiMemoryItem[];
  };
  onUpdateProfile: (patch: Partial<Omit<UserProfile, 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  onDeleteAllData: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function ProfileView({
  profile,
  allData,
  onUpdateProfile,
  onDeleteAllData,
  onSignOut,
}: ProfileViewProps) {
  const [name, setName] = useState(profile.name);
  const [targetWeightKg, setTargetWeightKg] = useState(profile.targetWeightKg ?? 75);
  const [goal, setGoal] = useState<UserGoal>(profile.goal);
  const [weeklyFrequency, setWeeklyFrequency] = useState(profile.weeklyFrequency);
  const [dailyWaterMl, setDailyWaterMl] = useState(
    profile.dailyWaterMl ?? estimateDailyWaterMl(profile.currentWeightKg),
  );
  const [limitations, setLimitations] = useState(profile.limitations || '');
  const [foodPreferences, setFoodPreferences] = useState(profile.foodPreferences || '');
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const nativeApp = isCapacitorNative();
  const [apiUrlInput, setApiUrlInput] = useState(() => getApiBaseUrl());
  const [apiTestStatus, setApiTestStatus] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle');
  const [apiTestMessage, setApiTestMessage] = useState('');

  const handleSaveAndTestApiUrl = async () => {
    setApiTestStatus('testing');
    setApiTestMessage('');
    try {
      const normalized = setApiBaseUrl(apiUrlInput);
      setApiUrlInput(normalized);
      if (!normalized && nativeApp) {
        setApiTestStatus('error');
        setApiTestMessage('Informe a URL HTTPS do seu servidor online para usar a IA no APK.');
        return;
      }
      const ok = await checkAiServerHealth(normalized);
      if (ok) {
        setApiTestStatus('ok');
        setApiTestMessage('Conexão com o servidor de IA confirmada.');
      } else {
        setApiTestStatus('error');
        setApiTestMessage('O servidor respondeu, mas /api/health não retornou ok.');
      }
    } catch (err) {
      setApiTestStatus('error');
      setApiTestMessage(
        err instanceof Error ? err.message : 'Não foi possível conectar ao servidor de IA.',
      );
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedOk(false);
    try {
      const targets = estimateDailyTargets({
        weightKg: profile.currentWeightKg || 75,
        heightCm: profile.heightCm || 175,
        age: profile.age || 28,
        sex: profile.sex || 'nao_informado',
        weeklyFrequency,
        goal,
      });
      await onUpdateProfile({
        name: name.trim() || profile.name,
        targetWeightKg,
        goal,
        weeklyFrequency,
        dailyWaterMl: Math.max(500, Math.min(10000, Math.round(dailyWaterMl || 2500))),
        limitations,
        foodPreferences,
        ...targets,
      });
      setSavedOk(true);
      setTimeout(() => setSavedOk(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      profile,
      ...allData,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meushape-dados-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteAllData();
    } finally {
      setDeleting(false);
      setConfirmDeleteOpen(false);
    }
  };

  const inputCls =
    'w-full bg-[#1A1F27] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-[#F4F6F9] focus:outline-none focus:border-[#C8F135]';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src={IMAGES.avatar}
            alt={profile.name}
            referrerPolicy="no-referrer"
            className="w-14 h-14 rounded-2xl object-cover border border-white/10"
          />
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">{profile.name}</h1>
            <p className="text-xs text-[#8E99A8]">
              {profile.email || 'Conta privada'} · Plano {profile.planTier === 'premium' ? 'Premium' : 'Gratuito'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#13171D] border border-white/10 text-xs font-semibold text-[#CBD3DE] hover:text-white transition"
        >
          <LogOut className="w-4 h-4" />
          Sair da conta
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Profile Edit */}
        <div className="lg:col-span-7 bg-[#13171D] rounded-3xl p-5 sm:p-6 border border-white/5 space-y-4">
          <h2 className="text-base font-bold">Perfil e metas</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1 sm:col-span-2">
              <label className="text-xs text-[#9AA4B2]">Nome</label>
              <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#9AA4B2]">Objetivo</label>
              <select className={inputCls} value={goal} onChange={(e) => setGoal(e.target.value as UserGoal)}>
                {(Object.keys(GOAL_LABELS) as UserGoal[]).map((g) => (
                  <option key={g} value={g}>
                    {GOAL_LABELS[g]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#9AA4B2]">Meta de peso (kg)</label>
              <input
                className={`${inputCls} font-mono tabular-nums`}
                type="number"
                step="0.1"
                value={targetWeightKg}
                onChange={(e) => setTargetWeightKg(Number(e.target.value))}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#9AA4B2]">Frequência semanal</label>
              <input
                className={`${inputCls} font-mono tabular-nums`}
                type="number"
                min={1}
                max={7}
                value={weeklyFrequency}
                onChange={(e) => setWeeklyFrequency(Number(e.target.value))}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#9AA4B2]">Meta calórica atual</label>
              <div className="bg-[#1A1F27] border border-white/5 rounded-xl px-3.5 py-2.5 text-sm font-mono tabular-nums text-[#C8F135]">
                {profile.dailyCalories || 2300} kcal · {profile.dailyProteinG || 150}g P
              </div>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-xs text-[#9AA4B2]">Meta diária de água (ml)</label>
              <input
                className={`${inputCls} font-mono tabular-nums`}
                type="number"
                min={500}
                max={10000}
                step={100}
                value={dailyWaterMl}
                onChange={(e) => setDailyWaterMl(Number(e.target.value))}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-xs text-[#9AA4B2]">Restrições físicas</label>
              <input className={inputCls} value={limitations} onChange={(e) => setLimitations(e.target.value)} maxLength={400} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-xs text-[#9AA4B2]">Preferências alimentares</label>
              <input className={inputCls} value={foodPreferences} onChange={(e) => setFoodPreferences(e.target.value)} maxLength={400} />
            </div>
          </div>

          <button
            type="button"
            onClick={() => onUpdateProfile({ diabetesEnabled: !profile.diabetesEnabled })}
            className={`w-full flex items-center justify-between p-4 rounded-2xl border text-left transition ${
              profile.diabetesEnabled ? 'bg-[#FF8F5E]/10 border-[#FF8F5E]/40' : 'bg-[#1A1F27] border-white/10'
            }`}
          >
            <div className="flex items-center gap-3">
              <Droplets className={`w-5 h-5 ${profile.diabetesEnabled ? 'text-[#FF8F5E]' : 'text-[#8E99A8]'}`} />
              <div>
                <p className="text-sm font-semibold">Modo Especial para Diabetes</p>
                <p className="text-xs text-[#8E99A8]">
                  {profile.diabetesEnabled ? 'Ativo na navegação principal' : 'Desativado'}
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-[#CBD3DE]">
              {profile.diabetesEnabled ? 'Desativar' : 'Ativar'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="w-full h-11 rounded-2xl bg-[#C8F135] text-[#090C10] font-bold text-sm inline-flex items-center justify-center gap-2 hover:brightness-105 transition"
          >
            {savedOk ? <Check className="w-4 h-4" /> : null}
            {saving ? 'Salvando...' : savedOk ? 'Alterações salvas!' : 'Salvar e recalcular metas'}
          </button>
        </div>

        {/* Right Column: AI Server + Install App + Freemium Architecture + LGPD Privacy */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-[#13171D] rounded-3xl p-5 border border-[#C8F135]/20 space-y-3">
            <h3 className="text-base font-bold inline-flex items-center gap-2">
              <Server className="w-4 h-4 text-[#C8F135]" /> Servidor de IA {nativeApp ? '(APK)' : '(Opcional)'}
            </h3>
            <p className="text-xs text-[#8E99A8] leading-relaxed">
              {nativeApp
                ? 'Informe a URL HTTPS onde o backend meushape está publicado para liberar o Coach IA, análise de séries e estimativa nutricional dentro do APK.'
                : 'Na web, a IA já usa este servidor automaticamente. Configure aqui apenas se quiser apontar para outro endereço HTTPS.'}
            </p>
            <input
              type="url"
              inputMode="url"
              placeholder="https://seu-meushape.run.app"
              value={apiUrlInput}
              onChange={(e) => {
                setApiUrlInput(e.target.value);
                setApiTestStatus('idle');
              }}
              className={inputCls}
            />
            <button
              type="button"
              onClick={handleSaveAndTestApiUrl}
              disabled={apiTestStatus === 'testing'}
              className="w-full py-2.5 rounded-xl bg-[#1A1F27] border border-[#C8F135]/35 text-xs font-semibold text-[#C8F135] inline-flex items-center justify-center gap-2 hover:bg-[#232A35] transition disabled:opacity-60"
            >
              {apiTestStatus === 'testing' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Testando conexão...
                </>
              ) : (
                'Salvar e testar conexão com IA'
              )}
            </button>
            {apiTestStatus === 'ok' && (
              <p className="text-xs text-[#C8F135] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {apiTestMessage}
              </p>
            )}
            {apiTestStatus === 'error' && (
              <p className="text-xs text-[#FF8A8A] flex items-start gap-1.5 leading-relaxed">
                <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{apiTestMessage}</span>
              </p>
            )}
          </div>

          {!nativeApp && (
            <div className="bg-[#13171D] rounded-3xl p-5 border border-[#C8F135]/20 space-y-3">
              <h3 className="text-base font-bold inline-flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#C8F135]" /> App offline no celular
              </h3>
              <p className="text-xs text-[#8E99A8] leading-relaxed">
                Instale o meushape na tela inicial para abrir em tela cheia, consultar seus treinos e registrar séries mesmo sem internet na academia.
              </p>
              <PWAInstallButton fullWidth />
            </div>
          )}

          <div className="bg-[#13171D] rounded-3xl p-5 border border-white/5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold inline-flex items-center gap-2">
                <Crown className="w-4 h-4 text-[#C8F135]" /> Estrutura de planos
              </h3>
              <span className="text-xs font-semibold text-[#C8F135]">
                {profile.planTier === 'premium' ? 'Premium' : 'Gratuito'}
              </span>
            </div>
            <div className="space-y-2 text-xs text-[#CBD3DE]">
              <p className="font-semibold text-[#F4F6F9]">Gratuito</p>
              <p className="text-[#8E99A8]">Registro de peso, diário básico de alimentação, treinos e acompanhamento inicial.</p>
              <p className="font-semibold text-[#F4F6F9] pt-2">Premium (pronto para Google Play Billing)</p>
              <p className="text-[#8E99A8]">Treinador IA avançado, programas completos, análise detalhada, histórico ampliado e modo diabetes especializado.</p>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => onUpdateProfile({ planTier: 'free' })}
                className={`py-2.5 rounded-xl text-xs font-semibold border transition ${
                  profile.planTier === 'free'
                    ? 'bg-[#C8F135] text-[#090C10] border-[#C8F135]'
                    : 'bg-[#1A1F27] text-[#CBD3DE] border-white/10'
                }`}
              >
                Simular Gratuito
              </button>
              <button
                type="button"
                onClick={() => onUpdateProfile({ planTier: 'premium' })}
                className={`py-2.5 rounded-xl text-xs font-semibold border transition ${
                  profile.planTier === 'premium'
                    ? 'bg-[#C8F135] text-[#090C10] border-[#C8F135]'
                    : 'bg-[#1A1F27] text-[#CBD3DE] border-white/10'
                }`}
              >
                Simular Premium
              </button>
            </div>
          </div>

          <div className="bg-[#13171D] rounded-3xl p-5 border border-white/5 space-y-3.5">
            <h3 className="text-base font-bold inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#C8F135]" /> Privacidade e LGPD
            </h3>
            <p className="text-xs text-[#8E99A8] leading-relaxed">
              Consentimento registrado em{' '}
              <span className="text-[#CBD3DE] font-mono">
                {profile.healthConsentAt ? profile.healthConsentAt.slice(0, 10) : 'hoje'}
              </span>
              . Seus dados são isolados por conta e nunca compartilhados com terceiros.
            </p>
            <button
              type="button"
              onClick={handleExportJson}
              className="w-full py-2.5 rounded-xl bg-[#1A1F27] border border-white/10 text-xs font-semibold text-[#F4F6F9] inline-flex items-center justify-center gap-2 hover:border-[#C8F135] transition"
            >
              <Download className="w-4 h-4" />
              Exportar meus dados (JSON)
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="w-full py-2.5 rounded-xl bg-[#FF5C5C]/10 border border-[#FF5C5C]/30 text-xs font-semibold text-[#FF8A8A] inline-flex items-center justify-center gap-2 hover:bg-[#FF5C5C]/20 transition"
            >
              <Trash2 className="w-4 h-4" />
              Excluir todos os meus dados
            </button>
          </div>
        </div>
      </div>

      {/* In-app Delete Confirmation Modal */}
      {confirmDeleteOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-sm w-full bg-[#13171D] rounded-3xl p-6 border border-white/10 space-y-4">
            <div className="w-11 h-11 rounded-2xl bg-[#FF5C5C]/15 text-[#FF8A8A] flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold">Excluir todos os dados?</h3>
            <p className="text-xs text-[#9AA4B2] leading-relaxed">
              Esta ação apaga permanentemente seu perfil, treinos, refeições, água, medidas, glicemias e histórico do IA Coach na nuvem.
            </p>
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-[#1A1F27] text-xs font-semibold text-[#CBD3DE]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="flex-1 py-2.5 rounded-xl bg-[#FF5C5C] text-white text-xs font-bold disabled:opacity-60"
              >
                {deleting ? 'Excluindo...' : 'Confirmar exclusão'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
