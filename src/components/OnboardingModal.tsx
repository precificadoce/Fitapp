import React, { useState } from 'react';
import { ShieldCheck, ArrowRight, Check, Loader2, Sparkles, WifiOff } from 'lucide-react';
import type { ExperienceLevel, UserGoal, UserProfile, UserSex, WorkoutPlan } from '../types';
import { estimateDailyTargets, EXPERIENCE_LABELS, getTodayIso, GOAL_LABELS } from '../types';
import { generateAnnualTrainerPlan, generateTrainerProgram } from '../lib/aiApi';
import { sanitizeMacroTargets } from '../lib/planUtils';

interface OnboardingModalProps {
  defaultName: string;
  defaultEmail: string;
  isOnline: boolean;
  onSave: (
    profile: Omit<UserProfile, 'ownerId' | 'createdAt' | 'updatedAt'>,
    generatedPlans: Array<Omit<WorkoutPlan, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>,
  ) => Promise<void>;
}

const SPLIT_CHOICES: Array<{ value: string; label: string }> = [
  { value: 'AUTO', label: 'IA escolhe' },
  { value: 'ABC', label: 'ABC' },
  { value: 'ABCD', label: 'ABCD' },
  { value: 'ABCDE', label: 'ABCDE' },
  { value: 'Upper / Lower', label: 'Upper / Lower' },
  { value: 'Full Body', label: 'Full Body' },
];

const SESSION_DURATION_OPTIONS = ['30–40 min', '45–60 min', '60–75 min', '75–90+ min'];

export function OnboardingModal({ defaultName, defaultEmail, isOnline, onSave }: OnboardingModalProps) {
  const [name, setName] = useState(defaultName || 'Atleta');
  const [age, setAge] = useState(28);
  const [sex, setSex] = useState<UserSex>('masculino');
  const [heightCm, setHeightCm] = useState(175);
  const [currentWeightKg, setCurrentWeightKg] = useState(75);
  const [targetWeightKg, setTargetWeightKg] = useState(78);
  const [goal, setGoal] = useState<UserGoal>('hipertrofia');
  const [experience, setExperience] = useState<ExperienceLevel>('intermediario');
  const [weeklyFrequency, setWeeklyFrequency] = useState(4);
  const [preferredSplit, setPreferredSplit] = useState('AUTO');
  const [planMode, setPlanMode] = useState<'annual' | 'single'>('annual');
  const [durationWeeks, setDurationWeeks] = useState(12);
  const [sessionDuration, setSessionDuration] = useState('45–60 min');
  const [equipment, setEquipment] = useState('Academia completa (barras, halteres, máquinas e cabos)');
  const [limitations, setLimitations] = useState('');
  const [trainingNotes, setTrainingNotes] = useState('');
  const [foodPreferences, setFoodPreferences] = useState('Arroz, feijão, ovos, frango, tapioca, frutas');
  const [diabetesEnabled, setDiabetesEnabled] = useState(false);
  const [generateWithAi, setGenerateWithAi] = useState(true);
  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [error, setError] = useState('');

  const resolvedSplit =
    preferredSplit === 'AUTO'
      ? weeklyFrequency >= 5
        ? 'ABCDE'
        : weeklyFrequency === 4
          ? 'ABCD'
          : weeklyFrequency <= 2
            ? 'Full Body'
            : 'ABC'
      : preferredSplit;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consent) {
      setError('Confirme o consentimento para armazenamento privado dos dados de saúde (LGPD).');
      return;
    }
    setSaving(true);
    setError('');
    setStatusText('');

    try {
      const today = getTodayIso();
      const baseTargets = estimateDailyTargets({
        weightKg: currentWeightKg,
        heightCm,
        age,
        sex,
        weeklyFrequency,
        goal,
      });

      const baseProfile: Omit<UserProfile, 'ownerId' | 'createdAt' | 'updatedAt'> = {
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
        equipment: equipment.trim(),
        limitations: limitations.trim(),
        foodPreferences: foodPreferences.trim(),
        activeSplit: resolvedSplit,
        planTier: 'free',
        ...baseTargets,
        diabetesEnabled,
        glucoseLowLimit: 70,
        glucoseHighLimit: 180,
        streakDays: 0,
        onboardingCompleted: true,
        healthConsentAccepted: true,
        healthConsentAt: new Date().toISOString(),
      };

      const generatedPlans: Array<Omit<WorkoutPlan, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>> = [];
      let finalProfile = baseProfile;

      if (generateWithAi && isOnline) {
        setStatusText(
          planMode === 'annual'
            ? 'A IA está montando seu plano anual (4 fases) e calculando suas macros...'
            : 'A IA está montando seu treino personalizado e calculando suas macros...',
        );
        const detailNote = [
          `Tempo por sessão: ${sessionDuration}.`,
          preferredSplit === 'AUTO'
            ? 'Pode recomendar a melhor divisão para a frequência semanal.'
            : `Divisão preferida: ${preferredSplit}.`,
          trainingNotes.trim() ? `Observações e foco: ${trainingNotes.trim()}.` : '',
          diabetesEnabled ? 'Modo Diabetes ativo: incluir cuidados gerais de glicemia e hidratação (sem prescrever insulina).' : '',
        ]
          .filter(Boolean)
          .join(' ');

        try {
          const fakeProfileForAi: UserProfile = { ownerId: 'onboarding', ...baseProfile };
          if (planMode === 'annual') {
            const res = await generateAnnualTrainerPlan(fakeProfileForAi, resolvedSplit, detailNote);
            const phases = Array.isArray(res.phases) ? res.phases : [];
            phases.forEach((ph, i) => {
              const makeActive = i === 0;
              const phaseMacros = sanitizeMacroTargets(ph.macroTargets);
              if (makeActive && phaseMacros) {
                finalProfile = {
                  ...finalProfile,
                  dailyCalories: phaseMacros.dailyCalories,
                  dailyProteinG: phaseMacros.dailyProteinG,
                  dailyCarbsG: phaseMacros.dailyCarbsG,
                  dailyFatsG: phaseMacros.dailyFatsG,
                  ...(phaseMacros.dailyWaterMl ? { dailyWaterMl: phaseMacros.dailyWaterMl } : {}),
                };
              }
              generatedPlans.push({
                name: ph.name || `Fase ${i + 1} — ${resolvedSplit}`,
                splitType: ph.splitType || resolvedSplit,
                goal,
                summary: ph.summary,
                scheduleText: ph.scheduleText,
                deloadNote: ph.deloadNote,
                durationWeeks: Math.max(2, Math.min(52, Math.round(ph.durationWeeks || 12))),
                phaseOrder: ph.phaseOrder || i + 1,
                startDate: makeActive ? today : undefined,
                planStatus: makeActive ? 'active' : 'upcoming',
                isActive: makeActive,
                ...(phaseMacros
                  ? {
                      targetCalories: phaseMacros.dailyCalories,
                      targetProteinG: phaseMacros.dailyProteinG,
                      targetCarbsG: phaseMacros.dailyCarbsG,
                      targetFatsG: phaseMacros.dailyFatsG,
                      ...(phaseMacros.dailyWaterMl ? { targetWaterMl: phaseMacros.dailyWaterMl } : {}),
                    }
                  : {}),
              });
            });
          } else {
            const res = await generateTrainerProgram(fakeProfileForAi, resolvedSplit, detailNote, durationWeeks);
            const phaseMacros = sanitizeMacroTargets(res.macroTargets);
            if (phaseMacros) {
              finalProfile = {
                ...finalProfile,
                dailyCalories: phaseMacros.dailyCalories,
                dailyProteinG: phaseMacros.dailyProteinG,
                dailyCarbsG: phaseMacros.dailyCarbsG,
                dailyFatsG: phaseMacros.dailyFatsG,
                ...(phaseMacros.dailyWaterMl ? { dailyWaterMl: phaseMacros.dailyWaterMl } : {}),
              };
            }
            generatedPlans.push({
              name: res.name || `Programa ${resolvedSplit}`,
              splitType: res.splitType || resolvedSplit,
              goal,
              summary: res.summary,
              scheduleText: res.scheduleText,
              deloadNote: res.deloadNote,
              durationWeeks: Math.max(1, Math.min(104, Math.round(res.durationWeeks || durationWeeks))),
              phaseOrder: 1,
              startDate: today,
              planStatus: 'active',
              isActive: true,
              ...(phaseMacros
                ? {
                    targetCalories: phaseMacros.dailyCalories,
                    targetProteinG: phaseMacros.dailyProteinG,
                    targetCarbsG: phaseMacros.dailyCarbsG,
                    targetFatsG: phaseMacros.dailyFatsG,
                    ...(phaseMacros.dailyWaterMl ? { targetWaterMl: phaseMacros.dailyWaterMl } : {}),
                  }
                : {}),
            });
          }
        } catch (aiErr) {
          // If AI generation fails (e.g., network/server issue), keep onboarding unblocked
          setError(
            aiErr instanceof Error
              ? `Não foi possível gerar o plano com IA agora (${aiErr.message}). Desmarque a opção de IA abaixo para entrar e gerar depois em Treinos.`
              : 'Não foi possível gerar o plano com IA agora. Tente novamente ou desmarque a opção para gerar depois.',
          );
          setSaving(false);
          setStatusText('');
          return;
        }
      }

      setStatusText('Salvando seu perfil e plano...');
      await onSave(finalProfile, generatedPlans);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar perfil.');
    } finally {
      setSaving(false);
      setStatusText('');
    }
  };

  const inputCls =
    'w-full bg-[#1A1F27] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-[#F4F6F9] placeholder-[#6F7A88] focus:outline-none focus:border-[#C8F135]';

  return (
    <div className="min-h-screen bg-[#090C10] text-[#F4F6F9] pt-safe-screen pb-safe-screen px-4 sm:px-6 flex justify-center">
      <form onSubmit={handleSubmit} className="w-full max-w-2xl bg-[#13171D] rounded-3xl p-6 sm:p-8 border border-white/5 space-y-6">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-[#C8F135] inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" /> Avaliação inicial com IA
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Monte seu treino e macros</h1>
          <p className="text-sm text-[#9AA4B2] leading-relaxed">
            Responda os dados abaixo para a IA criar seu plano completo de treinamento e já definir as calorias e macros ideais para você seguir.
          </p>
        </div>

        {/* Section 1: Dados pessoais e corporais */}
        <div className="space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#C8F135]">1. Seus dados e objetivo</h2>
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
        </div>

        {/* Section 2: Preferências do treino para a IA elaborar */}
        <div className="space-y-4 pt-4 border-t border-white/5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#C8F135]">2. Que treino você quer?</h2>

          <div className="space-y-2">
            <label className="text-xs text-[#9AA4B2]">Divisão de treino preferida</label>
            <div className="grid grid-cols-3 gap-2">
              {SPLIT_CHOICES.map((opt) => (
                <button
                  type="button"
                  key={opt.value}
                  onClick={() => setPreferredSplit(opt.value)}
                  className={`py-2.5 px-2.5 rounded-xl text-xs font-semibold border transition whitespace-nowrap ${
                    preferredSplit === opt.value
                      ? 'bg-[#C8F135] text-[#090C10] border-[#C8F135]'
                      : 'bg-[#1A1F27] text-[#CBD3DE] border-white/10 hover:border-white/25'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs text-[#9AA4B2]">Formato do planejamento</label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-[#1A1F27] rounded-xl border border-white/10">
              <button
                type="button"
                onClick={() => setPlanMode('annual')}
                className={`py-2.5 px-3 rounded-lg text-xs font-bold transition ${
                  planMode === 'annual' ? 'bg-[#C8F135] text-[#090C10]' : 'text-[#9AA4B2] hover:text-white'
                }`}
              >
                Plano anual (4 fases)
              </button>
              <button
                type="button"
                onClick={() => setPlanMode('single')}
                className={`py-2.5 px-3 rounded-lg text-xs font-bold transition ${
                  planMode === 'single' ? 'bg-[#C8F135] text-[#090C10]' : 'text-[#9AA4B2] hover:text-white'
                }`}
              >
                Fase única
              </button>
            </div>
          </div>

          {planMode === 'single' && (
            <div className="space-y-1.5">
              <label className="text-xs text-[#9AA4B2]">Duração desta fase (semanas)</label>
              <input
                className={`${inputCls} font-mono tabular-nums`}
                type="number"
                min={2}
                max={52}
                value={durationWeeks}
                onChange={(e) => setDurationWeeks(Math.max(2, Math.min(52, Number(e.target.value) || 12)))}
              />
            </div>
          )}

          <div className="space-y-2">
            <label className="text-xs text-[#9AA4B2]">Tempo disponível por treino</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {SESSION_DURATION_OPTIONS.map((opt) => (
                <button
                  type="button"
                  key={opt}
                  onClick={() => setSessionDuration(opt)}
                  className={`py-2.5 px-2.5 rounded-xl text-xs font-semibold border transition whitespace-nowrap ${
                    sessionDuration === opt
                      ? 'bg-[#C8F135] text-[#090C10] border-[#C8F135]'
                      : 'bg-[#1A1F27] text-[#CBD3DE] border-white/10 hover:border-white/25'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#9AA4B2]">Equipamentos disponíveis</label>
            <input className={inputCls} value={equipment} onChange={(e) => setEquipment(e.target.value)} maxLength={240} />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#9AA4B2]">Foco muscular, pausas ou detalhes extras (opcional)</label>
            <textarea
              rows={2}
              className={inputCls}
              placeholder="Ex: Quero dar ênfase em peito e costas, voltei após 2 semanas parado, prefiro treinar à noite..."
              value={trainingNotes}
              onChange={(e) => setTrainingNotes(e.target.value)}
              maxLength={400}
            />
          </div>
        </div>

        {/* Section 3: Saúde, restrições e alimentação */}
        <div className="space-y-4 pt-4 border-t border-white/5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#FF8F5E]">3. Restrições e alimentação</h2>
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
        </div>

        {/* Toggle: Auto-generate AI Workout + Macros Package */}
        {isOnline ? (
          <button
            type="button"
            onClick={() => setGenerateWithAi(!generateWithAi)}
            className={`w-full flex items-center justify-between p-4 rounded-2xl border text-left transition ${
              generateWithAi ? 'bg-[#C8F135]/10 border-[#C8F135]/40' : 'bg-[#1A1F27] border-white/10'
            }`}
          >
            <div className="pr-3">
              <p className="text-sm font-semibold inline-flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#C8F135] shrink-0" />
                Gerar meu treino e macros com IA agora
              </p>
              <p className="text-xs text-[#9AA4B2] mt-0.5 leading-relaxed">
                A IA já monta seu {planMode === 'annual' ? 'plano anual em 4 fases' : `treino de ${durationWeeks} semanas`} e define calorias, proteínas, carboidratos, gorduras e água automaticamente.
              </p>
            </div>
            <div
              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border ${
                generateWithAi ? 'bg-[#C8F135] border-[#C8F135] text-[#090C10]' : 'border-white/25'
              }`}
            >
              {generateWithAi && <Check className="w-4 h-4 stroke-[3]" />}
            </div>
          </button>
        ) : (
          <div className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-[#FF8F5E]/10 border border-[#FF8F5E]/30 text-xs text-[#FFD2BE]">
            <WifiOff className="w-4 h-4 shrink-0 text-[#FF8F5E]" />
            <span>Você está offline: vamos iniciar com metas estimadas e você pode gerar seu plano com IA em Treinos quando voltar à internet.</span>
          </div>
        )}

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

        {statusText && (
          <div className="flex items-center gap-2.5 text-xs text-[#C8F135] bg-[#C8F135]/10 border border-[#C8F135]/30 rounded-2xl p-3.5">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>{statusText}</span>
          </div>
        )}

        {error && <p className="text-xs text-[#FF8A8A] leading-relaxed">{error}</p>}

        <button
          type="submit"
          disabled={saving}
          className="w-full h-12 rounded-2xl bg-[#C8F135] text-[#090C10] font-bold text-sm flex items-center justify-center gap-2 hover:brightness-105 transition disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : generateWithAi && isOnline ? <Sparkles className="w-4 h-4" /> : null}
          {generateWithAi && isOnline ? 'Gerar plano + macros e iniciar' : 'Concluir avaliação e iniciar'}
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
