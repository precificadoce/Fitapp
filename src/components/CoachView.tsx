import React, { useState, useRef, useEffect } from 'react';
import { Send, Loader2, Brain, Trash2, Plus, Sparkles, WifiOff, X } from 'lucide-react';
import type {
  AiMemoryItem,
  BodyLog,
  ChatMessage,
  GlucoseLog,
  MacroTargets,
  MealEntry,
  MemoryCategory,
  UserProfile,
  WaterLog,
  WorkoutPlan,
  WorkoutSession,
  WorkoutSet,
} from '../types';
import { estimateDailyWaterMl, formatWaterMl, getTodayIso, MEMORY_CATEGORY_LABELS } from '../types';
import { sendChatWithAi } from '../lib/aiApi';
import { buildPlanTimeline, formatMacroSummary, sanitizeMacroTargets } from '../lib/planUtils';

interface CoachViewProps {
  profile: UserProfile;
  isOnline: boolean;
  messages: ChatMessage[];
  memories: AiMemoryItem[];
  workouts: WorkoutSession[];
  sets: WorkoutSet[];
  plans: WorkoutPlan[];
  meals: MealEntry[];
  waterLogs: WaterLog[];
  bodyLogs: BodyLog[];
  glucoseLogs: GlucoseLog[];
  onAddChatMessage: (input: Omit<ChatMessage, 'id' | 'ownerId' | 'createdAt'>) => Promise<string>;
  onClearChatMessages: () => Promise<void>;
  onAddMemory: (input: Omit<AiMemoryItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  onDeleteMemory: (id: string) => Promise<void>;
  onAddMeal: (input: Omit<MealEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  onAddWater: (date: string, deltaMl: number) => Promise<void>;
  onAddWorkout: (input: Omit<WorkoutSession, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  onAddSet: (input: Omit<WorkoutSet, 'id' | 'ownerId' | 'createdAt'>) => Promise<string>;
  onAddBodyLog: (input: Omit<BodyLog, 'id' | 'ownerId' | 'createdAt'>) => Promise<string>;
  onAddGlucoseLog: (input: Omit<GlucoseLog, 'id' | 'ownerId' | 'createdAt'>) => Promise<string>;
  onUpdateMacroTargets: (targets: MacroTargets) => Promise<void>;
}

const STARTER_PROMPTS = [
  'Como estão minhas séries e cargas recentes? Posso evoluir com segurança?',
  'Hoje treinei peito, ombro e tríceps.',
  'Comi 200 g de arroz e 150 g de frango.',
  'Bebi 500 ml de água agora.',
];

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function normalizeCoachText(raw: string): string {
  let text = raw.replace(/\r\n/g, '\n').trim();

  // Break dense legacy replies before known section labels when written inline
  text = text.replace(
    /([.!?])\s+(Pontos(?:\s+objetivos)?\s+de\s+atenção:|Próximos\s+passos:|Recomendações:|Sugestões:|Resumo:|Observações:|Ajustes\s+sugeridos:)/gi,
    '$1\n\n$2\n',
  );

  // Break inline numbered points like " 1) ..." / " 2) ..." / " 3. ..." after sentence boundaries or colons
  text = text.replace(/([.!?:;—])\s+(\d{1,2}[.)]\s+)/g, '$1\n\n$2');

  // Break inline bullet markers after a colon or sentence
  text = text.replace(/([.!?:"])\s+(-\s+|\•\s+)/g, '$1\n\n$2');

  // Clean up excessive blank lines
  text = text.replace(/\n{3,}/g, '\n\n');
  return text;
}

function FormattedCoachMessage({ content }: { content: string }) {
  const normalized = normalizeCoachText(content);
  const blocks = normalized.split(/\n{2,}/).filter((b) => b.trim().length > 0);

  return (
    <div className="space-y-5 text-[18px] sm:text-[19px] leading-[1.68] font-normal text-ink-body tracking-[0.005em]">
      {blocks.map((block, bIdx) => {
        const lines = block
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);

        if (lines.length === 1) {
          const line = lines[0];
          const numMatch = line.match(/^(\d{1,2})[.)]\s+([\s\S]+)$/);
          if (numMatch) {
            return (
              <div key={bIdx} className="flex items-start gap-3">
                <span className="mt-1 min-w-[1.75rem] h-7 px-1.5 rounded-lg bg-accent/15 text-accent text-sm font-bold font-mono flex items-center justify-center shrink-0">
                  {numMatch[1]}
                </span>
                <p className="flex-1 min-w-0">{renderInlineBold(numMatch[2])}</p>
              </div>
            );
          }

          const bulletMatch = line.match(/^[-*•]\s+([\s\S]+)$/);
          if (bulletMatch) {
            return (
              <div key={bIdx} className="flex items-start gap-3">
                <span className="w-2 h-2 rounded-full bg-accent mt-3 shrink-0" />
                <p className="flex-1 min-w-0">{renderInlineBold(bulletMatch[1])}</p>
              </div>
            );
          }

          const headingMatch = line.match(/^#{1,3}\s+([\s\S]+)$/);
          if (headingMatch) {
            return (
              <p key={bIdx} className="font-bold text-ink text-[21px] sm:text-[23px] leading-[1.35] tracking-tight pt-1.5">
                {renderInlineBold(headingMatch[1])}
              </p>
            );
          }

          const isShortHeading =
            line.endsWith(':') && line.length <= 68 && !line.includes('. ');
          if (isShortHeading) {
            return (
              <p key={bIdx} className="font-bold text-ink text-[19.5px] sm:text-[21px] leading-[1.4] pt-1">
                {renderInlineBold(line)}
              </p>
            );
          }

          return <p key={bIdx}>{renderInlineBold(line)}</p>;
        }

        return (
          <div key={bIdx} className="space-y-3.5">
            {lines.map((line, lIdx) => {
              const numMatch = line.match(/^(\d{1,2})[.)]\s+([\s\S]+)$/);
              if (numMatch) {
                return (
                  <div key={lIdx} className="flex items-start gap-3">
                    <span className="mt-1 min-w-[1.75rem] h-7 px-1.5 rounded-lg bg-accent/15 text-accent text-sm font-bold font-mono flex items-center justify-center shrink-0">
                      {numMatch[1]}
                    </span>
                    <p className="flex-1 min-w-0">{renderInlineBold(numMatch[2])}</p>
                  </div>
                );
              }
              const bulletMatch = line.match(/^[-*•]\s+([\s\S]+)$/);
              if (bulletMatch) {
                return (
                  <div key={lIdx} className="flex items-start gap-3">
                    <span className="w-2 h-2 rounded-full bg-accent mt-3 shrink-0" />
                    <p className="flex-1 min-w-0">{renderInlineBold(bulletMatch[1])}</p>
                  </div>
                );
              }
              const isShortHeading =
                line.endsWith(':') && line.length <= 68 && !line.includes('. ');
              if (isShortHeading) {
                return (
                  <p key={lIdx} className="font-bold text-ink text-[19.5px] sm:text-[21px] leading-[1.4]">
                    {renderInlineBold(line)}
                  </p>
                );
              }
              return <p key={lIdx}>{renderInlineBold(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}

export function CoachView({
  profile,
  isOnline,
  messages,
  memories,
  workouts,
  sets,
  plans,
  meals,
  waterLogs,
  bodyLogs,
  glucoseLogs,
  onAddChatMessage,
  onClearChatMessages,
  onAddMemory,
  onDeleteMemory,
  onAddMeal,
  onAddWater,
  onAddWorkout,
  onAddSet,
  onAddBodyLog,
  onAddGlucoseLog,
  onUpdateMacroTargets,
}: CoachViewProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [newFact, setNewFact] = useState('');
  const [newCategory, setNewCategory] = useState<MemoryCategory>('rotina');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const buildContextSummary = () => {
    const today = getTodayIso();
    const todayMeals = meals.filter((m) => m.date === today);
    const cal = Math.round(todayMeals.reduce((s, m) => s + m.totalCalories, 0));
    const prot = Math.round(todayMeals.reduce((s, m) => s + m.totalProteinG, 0));
    const todayWaterMl = waterLogs.find((w) => w.date === today)?.amountMl ?? 0;
    const waterGoalMl = profile.dailyWaterMl ?? estimateDailyWaterMl(profile.currentWeightKg);
    const lastW = workouts[0];
    const lastB = bodyLogs[0];
    const lastG = glucoseLogs[0];

    const recentSets = sets
      .slice(0, 20)
      .map(
        (s) =>
          `${s.date}: ${s.exerciseName} (${s.muscleGroup}) — ${s.weightKg}kg x ${s.reps} reps${s.rpe ? ` RPE ${s.rpe}` : ''}${s.toFailure ? ' [falha]' : ''}`,
      )
      .join('; ');

    const timeline = buildPlanTimeline(plans, sets, workouts, today);
    const activePlanSummary = timeline.active
      ? `Plano atual: Fase ${timeline.active.phaseNumber} — ${timeline.active.plan.name} (${timeline.active.plan.splitType}), Semana ${timeline.active.currentWeek ?? 1} de ${timeline.active.durationWeeks} (Sem. ${timeline.active.startWeek}–${timeline.active.endWeek} do ciclo), ${timeline.active.setsCount} séries nesta fase.`
      : 'Plano atual: nenhum plano ativo selecionado.';
    const upcomingPlanSummary =
      timeline.upcoming.length > 0
        ? `Próximas fases planejadas: ${timeline.upcoming
            .map((u) => `Fase ${u.phaseNumber} (${u.plan.name}, Sem. ${u.startWeek}–${u.endWeek})`)
            .join('; ')}.`
        : 'Próximas fases planejadas: nenhuma.';

    return [
      `Nome: ${profile.name}, objetivo: ${profile.goal}, nível: ${profile.experience}, freq: ${profile.weeklyFrequency}x/sem.`,
      `Peso atual: ${lastB?.weightKg ?? profile.currentWeightKg ?? 'não informado'} kg, meta: ${profile.targetWeightKg ?? 'não informado'} kg.`,
      `Restrições: ${profile.limitations || 'nenhuma informada'}. Preferências alimentares: ${profile.foodPreferences || 'não informadas'}.`,
      `Hoje (${today}): ${cal}/${profile.dailyCalories || 2300} kcal, ${prot}/${profile.dailyProteinG || 150}g P, metas atuais: ${profile.dailyCarbsG || 250}g C / ${profile.dailyFatsG || 65}g G, água: ${todayWaterMl}/${waterGoalMl} ml.`,
      activePlanSummary,
      upcomingPlanSummary,
      `Último treino: ${lastW ? `${lastW.title} (${lastW.date})` : 'nenhum registrado ainda'}.`,
      `Séries recentes registradas: ${recentSets || 'nenhuma série registrada ainda'}.`,
      profile.diabetesEnabled
        ? `Modo Diabetes ATIVO (limites ${profile.glucoseLowLimit || 70}-${profile.glucoseHighLimit || 180} mg/dL). Última glicemia: ${lastG ? `${lastG.valueMgDl} mg/dL em ${lastG.date} ${lastG.time}` : 'nenhuma'}.`
        : 'Modo Diabetes inativo.',
    ].join('\n');
  };

  const handleSend = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    if (!isOnline) {
      setError('Você está offline. Registre suas séries na aba Treinos e envie para a IA assim que voltar à internet.');
      return;
    }
    setInput('');
    setError('');
    setSending(true);

    try {
      await onAddChatMessage({ role: 'user', content: text });
      const res = await sendChatWithAi({
        message: text,
        history: messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        memories: memories.filter((m) => m.active).map((m) => ({ category: m.category, fact: m.fact })),
        contextSummary: buildContextSummary(),
      });

      const today = getTodayIso();
      let executedSummary = res.actionSummary || '';
      const act = res.detectedAction;

      const logDetectedSets = async (
        detectedSets: NonNullable<typeof act.sets>,
        workoutId: string,
      ): Promise<number> => {
        const countsByExercise = new Map<string, number>();
        for (const existing of sets) {
          if (existing.date === today) {
            const key = existing.exerciseName.trim().toLowerCase();
            countsByExercise.set(key, (countsByExercise.get(key) ?? 0) + 1);
          }
        }
        let loggedCount = 0;
        for (const rawSet of detectedSets) {
          const exerciseName = (rawSet.exerciseName || '').trim().slice(0, 100);
          const weightKg = Number(rawSet.weightKg);
          const reps = Math.round(Number(rawSet.reps));
          if (!exerciseName || !Number.isFinite(weightKg) || weightKg < 0 || weightKg > 1000) continue;
          if (!Number.isFinite(reps) || reps < 1 || reps > 500) continue;
          const key = exerciseName.toLowerCase();
          const setNumber = (countsByExercise.get(key) ?? 0) + 1;
          countsByExercise.set(key, setNumber);
          const rpeRaw = typeof rawSet.rpe === 'number' && Number.isFinite(rawSet.rpe) ? rawSet.rpe : 8;
          const rpe = Math.max(1, Math.min(10, Math.round(rpeRaw * 2) / 2));
          await onAddSet({
            workoutId,
            date: today,
            exerciseName,
            muscleGroup: (rawSet.muscleGroup || 'Geral').trim().slice(0, 50) || 'Geral',
            setNumber,
            weightKg: Math.round(weightKg * 10) / 10,
            reps,
            restSec: 90,
            rpe,
            toFailure: Boolean(rawSet.toFailure),
            notes: 'Registrado via IA Coach',
          });
          loggedCount += 1;
        }
        return loggedCount;
      };

      if (act && act.type === 'weight' && act.weightKg && act.weightKg >= 25 && act.weightKg <= 300) {
        await onAddBodyLog({ date: today, weightKg: act.weightKg, notes: 'Registrado via IA Coach' });
        executedSummary = `Peso atualizado para ${act.weightKg} kg`;
      } else if (act && act.type === 'meal' && act.title) {
        await onAddMeal({
          date: today,
          mealType: act.mealType || 'almoco',
          title: act.title,
          description: text,
          totalCalories: Math.max(0, Math.round(act.calories || 0)),
          totalProteinG: Math.max(0, Math.round(act.proteinG || 0)),
          totalCarbsG: Math.max(0, Math.round(act.carbsG || 0)),
          totalFatsG: Math.max(0, Math.round(act.fatsG || 0)),
          isEstimated: true,
          estimationNote: 'Estimativa automática registrada via conversa; pode ser ajustada no Diário Alimentar.',
          itemsSummary: text,
        });
        executedSummary = `Refeição registrada (~${Math.round(act.calories || 0)} kcal)`;
      } else if (act && act.type === 'workout' && act.title) {
        const workoutId = await onAddWorkout({
          date: today,
          title: act.title,
          splitTag: profile.activeSplit || 'ABC',
          muscleGroups: act.muscleGroups || '',
          durationMin: Math.max(10, Math.round(act.durationMin || 50)),
          estimatedKcal: Math.max(50, Math.round(act.estimatedKcal || 320)),
          rpe: 8,
          notes: 'Registrado via IA Coach',
          status: 'completed',
        });
        const loggedSets =
          Array.isArray(act.sets) && act.sets.length > 0
            ? await logDetectedSets(act.sets, workoutId)
            : 0;
        executedSummary =
          loggedSets > 0
            ? `Treino registrado: ${act.title} (+${loggedSets} ${loggedSets === 1 ? 'série' : 'séries'})`
            : `Treino registrado: ${act.title}`;
      } else if (act && act.type === 'sets' && Array.isArray(act.sets) && act.sets.length > 0) {
        const linkedWorkoutId = workouts.find((w) => w.date === today)?.id || workouts[0]?.id || '';
        const loggedSets = await logDetectedSets(act.sets, linkedWorkoutId);
        if (loggedSets > 0) {
          executedSummary = `${loggedSets} ${loggedSets === 1 ? 'série registrada' : 'séries registradas'}`;
        }
      } else if (act && act.type === 'glucose' && act.glucoseMgDl && act.glucoseMgDl >= 20 && act.glucoseMgDl <= 800) {
        const low = profile.glucoseLowLimit || 70;
        const high = profile.glucoseHighLimit || 180;
        const ep = act.glucoseMgDl < low ? 'hypo' : act.glucoseMgDl > high ? 'hyper' : 'normal';
        const now = new Date();
        await onAddGlucoseLog({
          date: today,
          time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
          valueMgDl: act.glucoseMgDl,
          context: act.glucoseContext || 'outro',
          carbsG: act.carbsG,
          episodeType: ep,
          notes: 'Registrado via IA Coach',
        });
        executedSummary = `Glicemia registrada: ${act.glucoseMgDl} mg/dL`;
      } else if (act && act.type === 'water' && act.waterMl && act.waterMl >= 50 && act.waterMl <= 5000) {
        const addedMl = Math.round(act.waterMl);
        await onAddWater(today, addedMl);
        executedSummary = `Água adicionada: +${formatWaterMl(addedMl)}`;
      }

      const nextMacros = sanitizeMacroTargets(act?.macroTargets);
      if (nextMacros) {
        await onUpdateMacroTargets(nextMacros);
        const macroMsg = `Metas atualizadas: ${formatMacroSummary(nextMacros)}`;
        executedSummary = executedSummary && act?.type !== 'macro_targets'
          ? `${executedSummary} · ${macroMsg}`
          : macroMsg;
      }

      if (res.newMemory && res.newMemory.fact && res.newMemory.fact.trim().length > 3) {
        await onAddMemory({
          category: res.newMemory.category || 'rotina',
          fact: res.newMemory.fact.trim(),
          active: true,
        });
      }

      await onAddChatMessage({
        role: 'assistant',
        content: res.reply,
        actionSummary: executedSummary,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao conversar com a IA.');
    } finally {
      setSending(false);
    }
  };

  const handleAddManualMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFact.trim()) return;
    await onAddMemory({ category: newCategory, fact: newFact.trim(), active: true });
    setNewFact('');
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Focused Full-Screen Conversation Container */}
      <div className="flex-1 min-h-0 bg-surface rounded-3xl border border-line flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-line flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-ink inline-flex items-center gap-1.5 leading-tight">
              <Sparkles className="w-4 h-4 text-accent shrink-0" />
              <span className="truncate">Coach IA</span>
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isOnline && sets.length > 0 && (
              <button
                type="button"
                onClick={() => handleSend('Analise minhas séries recentes e diga como está minha progressão e se devo ajustar carga ou descanso.')}
                disabled={sending}
                className="px-3 py-1.5 rounded-xl bg-accent/15 border border-accent/30 text-accent text-xs font-semibold hover:bg-accent/25 transition whitespace-nowrap disabled:opacity-50"
              >
                Avaliar séries
              </button>
            )}
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClear((v) => !v)}
                disabled={sending || clearing}
                className="p-2 rounded-xl bg-elevated border border-line text-ink-muted hover:text-[#FF5C5C] hover:border-[#FF5C5C]/40 transition disabled:opacity-50"
                aria-label="Apagar conversa"
                title="Apagar conversa"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setMemoryOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-elevated border border-line text-ink-soft text-xs font-semibold hover:text-ink inline-flex items-center gap-1.5 transition whitespace-nowrap"
              aria-label="Abrir memória da IA"
            >
              <Brain className="w-3.5 h-3.5 text-accent" />
              <span>Memória</span>
              {memories.length > 0 && (
                <span className="text-[11px] font-mono text-accent">{memories.length}</span>
              )}
            </button>
          </div>
        </div>

        {confirmClear && (
          <div className="px-4 py-2.5 bg-elevated border-b border-line flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
            <span className="text-ink-body">
              Apagar toda a conversa? <span className="text-ink-muted">A memória salva continua intacta.</span>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                disabled={clearing}
                className="px-3 py-1.5 rounded-lg bg-surface border border-line text-ink-soft font-semibold hover:text-ink"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={clearing}
                onClick={async () => {
                  setClearing(true);
                  setError('');
                  try {
                    await onClearChatMessages();
                    setConfirmClear(false);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Erro ao apagar conversa.');
                  } finally {
                    setClearing(false);
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-[#FF5C5C] text-white font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {clearing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                Apagar
              </button>
            </div>
          </div>
        )}

        {!isOnline && (
          <div className="px-4 py-2.5 bg-accent-2/15 border-b border-accent-2/30 flex items-center gap-2 text-xs text-ink-body shrink-0">
            <WifiOff className="w-4 h-4 shrink-0 text-accent-2" />
            <span>Offline: continue registrando suas séries em <strong>Treinos</strong>.</span>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5 space-y-6">
          {messages.length === 0 && (
            <div className="space-y-4 py-6">
              <p className="text-[17px] sm:text-lg text-ink-soft text-center max-w-md mx-auto leading-relaxed">
                Converse naturalmente para avaliar suas séries, registrar treinos, refeições, água, peso ou glicemia.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-xl mx-auto">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={!isOnline}
                    onClick={() => handleSend(prompt)}
                    className="text-left text-[15.5px] sm:text-base text-ink-soft bg-elevated hover:bg-elevated-hover border border-line rounded-2xl p-4 leading-snug transition disabled:opacity-50"
                  >
                    "{prompt}"
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'} gap-1.5`}
            >
              {m.role === 'user' ? (
                <div className="max-w-[90%] sm:max-w-[78%] rounded-2xl rounded-br-md px-4 py-3 text-[17.5px] sm:text-[18px] leading-[1.55] whitespace-pre-wrap bg-accent text-accent-ink font-medium">
                  {m.content}
                </div>
              ) : (
                <div className="w-full px-0.5 py-1 sm:bg-surface-alt sm:border sm:border-line sm:rounded-2xl sm:rounded-bl-md sm:px-5 sm:py-4">
                  <FormattedCoachMessage content={m.content} />
                </div>
              )}
              {m.actionSummary && (
                <span className="text-xs font-medium text-accent px-1">{m.actionSummary}</span>
              )}
            </div>
          ))}

          {sending && (
            <div className="flex items-center gap-2.5 text-base text-ink-muted px-1">
              <Loader2 className="w-4 h-4 animate-spin text-accent" />
              Analisando seu histórico...
            </div>
          )}
          <div ref={endRef} />
        </div>

        {error && <p className="px-4 py-2 text-xs text-[#FF8A8A] border-t border-line shrink-0">{error}</p>}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3 border-t border-line flex items-center gap-2 bg-footer shrink-0"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={!isOnline}
            placeholder={isOnline ? 'Perguntar ao Coach IA...' : 'Volte a ficar online...'}
            maxLength={1500}
            className="flex-1 min-w-0 bg-elevated border border-line rounded-2xl px-4 py-3 text-[17px] sm:text-[18px] text-ink placeholder:text-ink-faint focus:outline-none focus:border-accent disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={sending || !input.trim() || !isOnline}
            className="w-12 h-12 rounded-2xl bg-accent text-accent-ink flex items-center justify-center shrink-0 hover:brightness-105 transition disabled:opacity-50"
            aria-label="Enviar mensagem"
          >
            <Send className="w-5 h-5" />
          </button>
        </form>
      </div>

      {/* Memory Drawer Modal (opened on demand via header button) */}
      {memoryOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setMemoryOpen(false)}
        >
          <div
            className="w-full sm:max-w-md bg-surface rounded-t-3xl sm:rounded-3xl p-5 border border-line-strong space-y-4 max-h-[82dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 shrink-0">
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-ink inline-flex items-center gap-2">
                  <Brain className="w-5 h-5 text-accent" /> Memória da IA
                </h2>
                <p className="text-xs text-ink-muted leading-relaxed">
                  Fatos salvos para manter continuidade entre conversas. Você pode adicionar ou remover qualquer item.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMemoryOpen(false)}
                className="p-2 rounded-xl bg-elevated text-ink-soft hover:text-ink shrink-0"
                aria-label="Fechar memória da IA"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddManualMemory} className="space-y-2.5 shrink-0">
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
                className="w-full bg-elevated border border-line rounded-xl px-3.5 py-2.5 text-sm text-ink"
              >
                {(Object.keys(MEMORY_CATEGORY_LABELS) as MemoryCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {MEMORY_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <input
                  value={newFact}
                  onChange={(e) => setNewFact(e.target.value)}
                  placeholder="Ex: Evitar desenvolvimento por trás da nuca"
                  maxLength={300}
                  className="flex-1 min-w-0 bg-elevated border border-line rounded-xl px-3.5 py-2.5 text-sm text-ink focus:outline-none focus:border-accent"
                />
                <button
                  type="submit"
                  className="w-11 h-11 rounded-xl bg-accent text-accent-ink flex items-center justify-center shrink-0"
                  aria-label="Adicionar memória"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
            </form>

            <div className="space-y-2.5 overflow-y-auto pr-1 pb-safe">
              {memories.length === 0 ? (
                <p className="text-sm text-ink-faint py-6 text-center">
                  Nenhuma memória salva ainda.
                </p>
              ) : (
                memories.map((mem) => (
                  <div
                    key={mem.id}
                    className="bg-elevated rounded-2xl p-3.5 border border-line flex items-start justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-accent">
                        {MEMORY_CATEGORY_LABELS[mem.category]}
                      </p>
                      <p className="text-sm text-ink-body leading-relaxed mt-1">{mem.fact}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteMemory(mem.id)}
                      className="p-1.5 text-ink-faint hover:text-[#FF5C5C] shrink-0"
                      aria-label="Remover memória"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
