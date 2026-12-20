import React, { useState, useRef, useEffect } from 'react';
import { Send, Loader2, Brain, Trash2, Plus, Sparkles, WifiOff } from 'lucide-react';
import type {
  AiMemoryItem,
  BodyLog,
  ChatMessage,
  GlucoseLog,
  MealEntry,
  MemoryCategory,
  UserProfile,
  WaterLog,
  WorkoutSession,
  WorkoutSet,
} from '../types';
import { estimateDailyWaterMl, formatWaterMl, getTodayIso, MEMORY_CATEGORY_LABELS } from '../types';
import { sendChatWithAi } from '../lib/aiApi';

interface CoachViewProps {
  profile: UserProfile;
  isOnline: boolean;
  messages: ChatMessage[];
  memories: AiMemoryItem[];
  workouts: WorkoutSession[];
  sets: WorkoutSet[];
  meals: MealEntry[];
  waterLogs: WaterLog[];
  bodyLogs: BodyLog[];
  glucoseLogs: GlucoseLog[];
  onAddChatMessage: (input: Omit<ChatMessage, 'id' | 'ownerId' | 'createdAt'>) => Promise<string>;
  onAddMemory: (input: Omit<AiMemoryItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  onDeleteMemory: (id: string) => Promise<void>;
  onAddMeal: (input: Omit<MealEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  onAddWater: (date: string, deltaMl: number) => Promise<void>;
  onAddWorkout: (input: Omit<WorkoutSession, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  onAddBodyLog: (input: Omit<BodyLog, 'id' | 'ownerId' | 'createdAt'>) => Promise<string>;
  onAddGlucoseLog: (input: Omit<GlucoseLog, 'id' | 'ownerId' | 'createdAt'>) => Promise<string>;
}

const STARTER_PROMPTS = [
  'Como estão minhas séries e cargas recentes? Posso evoluir com segurança?',
  'Hoje treinei peito, ombro e tríceps.',
  'Comi 200 g de arroz e 150 g de frango.',
  'Estou há duas semanas sem treinar. Como retorno com segurança?',
];

export function CoachView({
  profile,
  isOnline,
  messages,
  memories,
  workouts,
  sets,
  meals,
  waterLogs,
  bodyLogs,
  glucoseLogs,
  onAddChatMessage,
  onAddMemory,
  onDeleteMemory,
  onAddMeal,
  onAddWater,
  onAddWorkout,
  onAddBodyLog,
  onAddGlucoseLog,
}: CoachViewProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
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

    return [
      `Nome: ${profile.name}, objetivo: ${profile.goal}, nível: ${profile.experience}, freq: ${profile.weeklyFrequency}x/sem.`,
      `Peso atual: ${lastB?.weightKg ?? profile.currentWeightKg ?? 'não informado'} kg, meta: ${profile.targetWeightKg ?? 'não informado'} kg.`,
      `Restrições: ${profile.limitations || 'nenhuma informada'}. Preferências alimentares: ${profile.foodPreferences || 'não informadas'}.`,
      `Hoje (${today}): ${cal}/${profile.dailyCalories || 2300} kcal, ${prot}/${profile.dailyProteinG || 150}g proteínas, ${todayWaterMl}/${waterGoalMl} ml de água.`,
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
        await onAddWorkout({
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
        executedSummary = `Treino registrado: ${act.title}`;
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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Main Conversational Panel */}
      <div className="lg:col-span-8 bg-[#13171D] rounded-3xl border border-white/5 flex flex-col h-[calc(100vh-190px)] min-h-[520px] max-h-[760px] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/5 flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-lg font-bold inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#C8F135]" /> meushape Coach
            </h1>
            <p className="text-xs text-[#8E99A8]">Acompanhamento contínuo com memória das suas séries</p>
          </div>
          {isOnline && sets.length > 0 && (
            <button
              type="button"
              onClick={() => handleSend('Analise minhas séries recentes e diga como está minha progressão e se devo ajustar carga ou descanso.')}
              disabled={sending}
              className="px-3.5 py-2 rounded-xl bg-[#C8F135]/15 border border-[#C8F135]/30 text-[#C8F135] text-xs font-semibold hover:bg-[#C8F135]/25 transition whitespace-nowrap"
            >
              Avaliar minhas séries
            </button>
          )}
        </div>

        {!isOnline && (
          <div className="px-5 py-3 bg-[#FF8F5E]/15 border-b border-[#FF8F5E]/30 flex items-center gap-2 text-xs text-[#FFD2BE]">
            <WifiOff className="w-4 h-4 shrink-0 text-[#FF8F5E]" />
            <span>
              Offline agora: continue vendo e registrando suas séries em <strong>Treinos</strong>. Assim que voltar à internet, converse com a IA aqui.
            </span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {messages.length === 0 && (
            <div className="space-y-4 py-6">
              <p className="text-sm text-[#CBD3DE] text-center max-w-md mx-auto leading-relaxed">
                Converse naturalmente para avaliar suas séries, registrar treinos, refeições, peso ou glicemia. O coach consulta seus dados reais e atualiza seu histórico automaticamente.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-xl mx-auto">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={!isOnline}
                    onClick={() => handleSend(prompt)}
                    className="text-left text-xs text-[#CBD3DE] bg-[#1A1F27] hover:bg-[#232A35] border border-white/5 rounded-2xl p-3.5 transition disabled:opacity-50"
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
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'} gap-1`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-[#C8F135] text-[#090C10] font-medium'
                    : 'bg-[#1A1F27] text-[#E8EDF4] border border-white/5'
                }`}
              >
                {m.content}
              </div>
              {m.actionSummary && (
                <span className="text-[11px] text-[#C8F135] px-1">{m.actionSummary}</span>
              )}
            </div>
          ))}

          {sending && (
            <div className="flex items-center gap-2 text-xs text-[#9AA4B2]">
              <Loader2 className="w-4 h-4 animate-spin text-[#C8F135]" />
              Analisando seu histórico...
            </div>
          )}
          <div ref={endRef} />
        </div>

        {error && <p className="px-5 py-2 text-xs text-[#FF8A8A] border-t border-white/5">{error}</p>}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3 sm:p-4 border-t border-white/5 flex items-center gap-2.5 bg-[#0F1318]"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={!isOnline}
            placeholder={isOnline ? 'Digite um treino, refeição, peso ou dúvida...' : 'Volte a ficar online para conversar com a IA...'}
            maxLength={1500}
            className="flex-1 bg-[#1A1F27] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-[#F4F6F9] placeholder-[#6F7A88] focus:outline-none focus:border-[#C8F135] disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={sending || !input.trim() || !isOnline}
            className="w-11 h-11 rounded-xl bg-[#C8F135] text-[#090C10] flex items-center justify-center shrink-0 hover:brightness-105 transition disabled:opacity-50"
            aria-label="Enviar mensagem"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* Right Column: Editable Structured AI Memory */}
      <div className="lg:col-span-4 bg-[#13171D] rounded-3xl p-5 border border-white/5 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-bold inline-flex items-center gap-2">
            <Brain className="w-4 h-4 text-[#C8F135]" /> Memória da IA
          </h2>
          <p className="text-xs text-[#8E99A8]">
            Fatos salvos para manter continuidade entre conversas. Você pode corrigir ou remover qualquer item.
          </p>
        </div>

        <form onSubmit={handleAddManualMemory} className="space-y-2.5">
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
            className="w-full bg-[#1A1F27] border border-white/10 rounded-xl px-3 py-2 text-xs text-[#F4F6F9]"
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
              className="flex-1 bg-[#1A1F27] border border-white/10 rounded-xl px-3 py-2 text-xs text-[#F4F6F9] focus:outline-none focus:border-[#C8F135]"
            />
            <button
              type="submit"
              className="w-9 h-9 rounded-xl bg-[#C8F135] text-[#090C10] flex items-center justify-center shrink-0"
              aria-label="Adicionar memória"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </form>

        <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
          {memories.length === 0 ? (
            <p className="text-xs text-[#7D8794] py-4 text-center">
              Nenhuma memória salva ainda.
            </p>
          ) : (
            memories.map((mem) => (
              <div
                key={mem.id}
                className="bg-[#1A1F27] rounded-xl p-3 border border-white/5 flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold text-[#C8F135]">{MEMORY_CATEGORY_LABELS[mem.category]}</p>
                  <p className="text-xs text-[#E2E8F0] leading-relaxed mt-0.5">{mem.fact}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteMemory(mem.id)}
                  className="p-1 text-[#7D8794] hover:text-[#FF5C5C] shrink-0"
                  aria-label="Remover memória"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
