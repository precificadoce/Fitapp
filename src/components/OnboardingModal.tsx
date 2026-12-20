import React, { useState } from 'react';
import { ShieldCheck, ArrowRight, Check, Loader2 } from 'lucide-react';
import type { ExperienceLevel, UserGoal, UserProfile, UserSex } from '../types';
import { estimateDailyTargets, EXPERIENCE_LABELS, GOAL_LABELS } from '../types';

interface OnboardingModalProps {
  defaultName: string;
  defaultEmail: string;
  onSave: (profile: Omit<UserProfile, 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
}

export function OnboardingModal({ defaultName, defaultEmail, onSave }: OnboardingModalProps) {
  const [name, setName] = useState(defaultName || 'Atleta');
  const [age, setAge] = useState(28);
  const [sex, setSex] = useState<UserSex>('masculino');
  const [heightCm, setHeightCm] = useState(175);
  const [currentWeightKg, setCurrentWeightKg] = useState(75);
  const [targetWeightKg, setTargetWeightKg] = useState(78);
  const [goal, setGoal] = useState<UserGoal>('hipertrofia');
  const [experience, setExperience] = useState<ExperienceLevel>('intermediario');
  const [weeklyFrequency, setWeeklyFrequency] = useState(4);
  const [equipment, setEquipment] = useState('Academia completa (barras, halteres, máquinas e cabos)');
  const [limitations, setLimitations] = useState('');
  const [foodPreferences, setFoodPreferences] = useState('Arroz, feijão, ovos, frango, tapioca, frutas');
  const [diabetesEnabled, setDiabetesEnabled] = useState(false);
  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consent) {
      setError('Confirme o consentimento para armazenamento privado dos dados de saúde (LGPD).');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const targets = estimateDailyTargets({
        weightKg: currentWeightKg,
        heightCm,
        age,
        sex,
        weeklyFrequency,
        goal,
      });
      await onSave({
        name: name.trim() || 'Atleta',
        email: defaultEmail,
        age,
        sex,
        heightCm,
        currentWeightKg,
        targetWeightKg,
        goal,
        experience,
        weeklyFrequency,
        equipment,
        limitations,
        foodPreferences,
        activeSplit: weeklyFrequency >= 5 ? 'ABCDE' : weeklyFrequency === 4 ? 'ABCD' : 'ABC',
        planTier: 'free',
        ...targets,
        diabetesEnabled,
        glucoseLowLimit: 70,
        glucoseHighLimit: 180,
        streakDays: 0,
        onboardingCompleted: true,
        healthConsentAccepted: true,
        healthConsentAt: new Date().toISOString(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar perfil.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full bg-[#1A1F27] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-[#F4F6F9] placeholder-[#6F7A88] focus:outline-none focus:border-[#C8F135]';

  return (
    <div className="min-h-screen bg-[#090C10] text-[#F4F6F9] pt-safe-screen pb-safe-screen px-4 sm:px-6 flex justify-center">
      <form onSubmit={handleSubmit} className="w-full max-w-2xl bg-[#13171D] rounded-3xl p-6 sm:p-8 border border-white/5 space-y-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#C8F135]">Avaliação inicial</p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Personalize o FITTRACK AI</h1>
          <p className="text-sm text-[#9AA4B2]">
            Essas informações ajustam suas metas de calorias, macronutrientes, divisão de treino e alertas de segurança.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs text-[#9AA4B2]">Nome completo</label>
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#9AA4B2]">Idade</label>
            <input className={`${inputCls} font-mono tabular-nums`} type="number" min={12} max={110} value={age} onChange={(e) => setAge(Number(e.target.value))} />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#9AA4B2]">Sexo (para estimativa calórica)</label>
            <select className={inputCls} value={sex} onChange={(e) => setSex(e.target.value as UserSex)}>
              <option value="masculino">Masculino</option>
              <option value="feminino">Feminino</option>
              <option value="outro">Outro</option>
              <option value="nao_informado">Prefiro não informar</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#9AA4B2]">Altura (cm)</label>
            <input className={`${inputCls} font-mono tabular-nums`} type="number" min={100} max={240} value={heightCm} onChange={(e) => setHeightCm(Number(e.target.value))} />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#9AA4B2]">Frequência semanal (dias)</label>
            <input className={`${inputCls} font-mono tabular-nums`} type="number" min={1} max={7} value={weeklyFrequency} onChange={(e) => setWeeklyFrequency(Number(e.target.value))} />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#9AA4B2]">Peso atual (kg)</label>
            <input className={`${inputCls} font-mono tabular-nums`} type="number" step="0.1" min={25} max={300} value={currentWeightKg} onChange={(e) => setCurrentWeightKg(Number(e.target.value))} />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#9AA4B2]">Peso desejado (kg)</label>
            <input className={`${inputCls} font-mono tabular-nums`} type="number" step="0.1" min={25} max={300} value={targetWeightKg} onChange={(e) => setTargetWeightKg(Number(e.target.value))} />
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-xs text-[#9AA4B2]">Objetivo principal</label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(Object.keys(GOAL_LABELS) as UserGoal[]).map((g) => (
              <button
                type="button"
                key={g}
                onClick={() => setGoal(g)}
                className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition whitespace-nowrap ${
                  goal === g
                    ? 'bg-[#C8F135] text-[#090C10] border-[#C8F135]'
                    : 'bg-[#1A1F27] text-[#CBD3DE] border-white/10 hover:border-white/25'
                }`}
              >
                {GOAL_LABELS[g]}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-xs text-[#9AA4B2]">Experiência de treinamento</label>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(EXPERIENCE_LABELS) as ExperienceLevel[]).map((exp) => (
              <button
                type="button"
                key={exp}
                onClick={() => setExperience(exp)}
                className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition whitespace-nowrap ${
                  experience === exp
                    ? 'bg-[#C8F135] text-[#090C10] border-[#C8F135]'
                    : 'bg-[#1A1F27] text-[#CBD3DE] border-white/10 hover:border-white/25'
                }`}
              >
                {EXPERIENCE_LABELS[exp]}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs text-[#9AA4B2]">Equipamentos disponíveis</label>
            <input className={inputCls} value={equipment} onChange={(e) => setEquipment(e.target.value)} maxLength={240} />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs text-[#9AA4B2]">Restrições físicas ou lesões (opcional)</label>
            <input
              className={inputCls}
              placeholder="Ex: desconforto no ombro esquerdo, lombar sensível"
              value={limitations}
              onChange={(e) => setLimitations(e.target.value)}
              maxLength={400}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs text-[#9AA4B2]">Preferências alimentares</label>
            <input className={inputCls} value={foodPreferences} onChange={(e) => setFoodPreferences(e.target.value)} maxLength={400} />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDiabetesEnabled(!diabetesEnabled)}
          className={`w-full flex items-center justify-between p-4 rounded-2xl border text-left transition ${
            diabetesEnabled ? 'bg-[#FF8F5E]/10 border-[#FF8F5E]/40' : 'bg-[#1A1F27] border-white/10'
          }`}
        >
          <div>
            <p className="text-sm font-semibold">Ativar Modo Especial para Diabetes</p>
            <p className="text-xs text-[#9AA4B2]">Diário de glicemia, alertas educativos e acompanhamento para consultas.</p>
          </div>
          <div
            className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border ${
              diabetesEnabled ? 'bg-[#FF8F5E] border-[#FF8F5E] text-[#090C10]' : 'border-white/25'
            }`}
          >
            {diabetesEnabled && <Check className="w-4 h-4 stroke-[3]" />}
          </div>
        </button>

        <label className="flex items-start gap-3 p-4 rounded-2xl bg-[#0D1116] border border-white/10 cursor-pointer">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-1 accent-[#C8F135] w-4 h-4 shrink-0"
          />
          <span className="text-xs text-[#CBD3DE] leading-relaxed">
            <strong className="text-[#F4F6F9] inline-flex items-center gap-1 mr-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#C8F135]" /> Consentimento LGPD:
            </strong>
            Autorizo o armazenamento privado dos meus dados físicos, nutricionais e de saúde para personalização do meu acompanhamento. Posso exportar ou excluir tudo a qualquer momento.
          </span>
        </label>

        {error && <p className="text-xs text-[#FF8A8A]">{error}</p>}

        <button
          type="submit"
          disabled={saving}
          className="w-full h-12 rounded-2xl bg-[#C8F135] text-[#090C10] font-bold text-sm flex items-center justify-center gap-2 hover:brightness-105 transition disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
          Concluir avaliação e iniciar
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
