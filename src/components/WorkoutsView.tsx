import React, { useState, useMemo } from 'react';
import {
  Plus,
  Check,
  Trash2,
  Sparkles,
  Loader2,
  Clock,
  Dumbbell,
  Flame,
  Calendar,
  WifiOff,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  Play,
  CheckCircle2,
  Layers,
} from 'lucide-react';
import type { UserProfile, WorkoutPlan, WorkoutSession, WorkoutSet } from '../types';
import { getTodayIso, IMAGES } from '../types';
import { analyzeWorkoutsWithAi, generateAnnualTrainerPlan, generateTrainerProgram } from '../lib/aiApi';
import { buildPlanTimeline, formatShortDate, parseScheduleSections, type PlanTimelineItem } from '../lib/planUtils';
import { AreaLineChart, MuscleAnatomySvg } from './Charts';

interface WorkoutsViewProps {
  profile: UserProfile;
  isOnline: boolean;
  onOpenCoach: () => void;
  workouts: WorkoutSession[];
  sets: WorkoutSet[];
  plans: WorkoutPlan[];
  onAddWorkout: (input: Omit<WorkoutSession, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  onToggleWorkoutStatus: (id: string, status: 'planned' | 'completed') => Promise<void>;
  onDeleteWorkout: (id: string) => Promise<void>;
  onAddSet: (input: Omit<WorkoutSet, 'id' | 'ownerId' | 'createdAt'>) => Promise<string>;
  onDeleteSet: (id: string) => Promise<void>;
  onAddPlan: (input: Omit<WorkoutPlan, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  onUpdatePlan: (
    id: string,
    patch: Partial<Pick<WorkoutPlan, 'durationWeeks' | 'phaseOrder' | 'startDate' | 'planStatus' | 'isActive'>>,
  ) => Promise<void>;
  onActivatePlan: (id: string) => Promise<void>;
  onDeletePlan: (id: string) => Promise<void>;
}

const MUSCLE_GROUPS = ['Peito', 'Costas', 'Ombros', 'Bíceps', 'Tríceps', 'Pernas', 'Glúteos', 'Abdômen'];
const SPLIT_OPTIONS = ['ABC', 'ABCD', 'ABCDE', 'Full Body', 'Upper / Lower'];

export function WorkoutsView({
  profile,
  isOnline,
  onOpenCoach,
  workouts,
  sets,
  plans,
  onAddWorkout,
  onToggleWorkoutStatus,
  onDeleteWorkout,
  onAddSet,
  onDeleteSet,
  onAddPlan,
  onUpdatePlan,
  onActivatePlan,
  onDeletePlan,
}: WorkoutsViewProps) {
  const [subTab, setSubTab] = useState<'logger' | 'history' | 'programs'>('programs');

  // Exercise Set Logger state (matches Screenshot 2 "Barbell Bench Press" view!)
  const [exerciseName, setExerciseName] = useState('Supino reto');
  const [muscleGroup, setMuscleGroup] = useState('Peito');
  const [weightKg, setWeightKg] = useState(80);
  const [reps, setReps] = useState(6);
  const [restSec, setRestSec] = useState(120);
  const [rpe, setRpe] = useState(8);
  const [toFailure, setToFailure] = useState(false);
  const [notes, setNotes] = useState('');
  const [savingSet, setSavingSet] = useState(false);

  // Workout Session modal/form
  const [newTitle, setNewTitle] = useState('');
  const [newMuscles, setNewMuscles] = useState('Peito, Ombros, Tríceps');
  const [newDuration, setNewDuration] = useState(55);
  const [newKcal, setNewKcal] = useState(340);
  const [savingSession, setSavingSession] = useState(false);

  // AI Analysis & Program Generator
  const [analysis, setAnalysis] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState('');

  const [splitType, setSplitType] = useState(profile.activeSplit || 'ABC');
  const [planMode, setPlanMode] = useState<'single' | 'annual'>('annual');
  const [durationWeeks, setDurationWeeks] = useState(12);
  const [breakNote, setBreakNote] = useState('');
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [planError, setPlanError] = useState('');
  const [expandedPlans, setExpandedPlans] = useState<Record<string, boolean>>({});
  const [editingPlanWeeksId, setEditingPlanWeeksId] = useState<string | null>(null);
  const [planWeeksDraft, setPlanWeeksDraft] = useState(12);

  const today = getTodayIso();
  const timeline = useMemo(() => buildPlanTimeline(plans, sets, workouts, today), [plans, sets, workouts, today]);
  const setsForExercise = useMemo(
    () =>
      sets
        .filter((s) => s.exerciseName.toLowerCase() === exerciseName.trim().toLowerCase())
        .sort((a, b) => a.date.localeCompare(b.date) || a.setNumber - b.setNumber),
    [sets, exerciseName],
  );

  const uniqueExercises = useMemo(() => {
    const map = new Map<string, string>();
    sets.forEach((s) => {
      if (!map.has(s.exerciseName)) map.set(s.exerciseName, s.muscleGroup);
    });
    if (!map.has('Supino reto')) map.set('Supino reto', 'Peito');
    return Array.from(map.entries());
  }, [sets]);

  const strengthSeries = useMemo(() => {
    const byDate = new Map<string, number>();
    setsForExercise.forEach((s) => {
      // Epley estimated 1RM for comparison
      const e1rm = Math.round(s.weightKg * (1 + s.reps / 30));
      byDate.set(s.date, Math.max(byDate.get(s.date) ?? 0, e1rm));
    });
    return Array.from(byDate.entries()).map(([date, value]) => ({
      label: `${date.slice(8, 10)}/${date.slice(5, 7)}`,
      value,
    }));
  }, [setsForExercise]);

  const handleAddSet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exerciseName.trim()) return;
    setSavingSet(true);
    try {
      const todaySetsCount = sets.filter(
        (s) => s.date === today && s.exerciseName.toLowerCase() === exerciseName.trim().toLowerCase(),
      ).length;
      await onAddSet({
        workoutId: workouts[0]?.id || '',
        date: today,
        exerciseName: exerciseName.trim(),
        muscleGroup,
        setNumber: todaySetsCount + 1,
        weightKg,
        reps,
        restSec,
        rpe,
        toFailure,
        notes,
      });
      setNotes('');
      setToFailure(false);
    } finally {
      setSavingSet(false);
    }
  };

  const handleAddSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setSavingSession(true);
    try {
      await onAddWorkout({
        date: today,
        title: newTitle.trim(),
        splitTag: splitType,
        muscleGroups: newMuscles,
        durationMin: newDuration,
        estimatedKcal: newKcal,
        rpe: 8,
        notes: '',
        status: 'completed',
      });
      setNewTitle('');
    } finally {
      setSavingSession(false);
    }
  };

  const handleAnalyze = async () => {
    setAnalyzing(true);
    setAnalysisError('');
    try {
      const res = await analyzeWorkoutsWithAi(sets, profile);
      setAnalysis(res.analysis);
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Erro ao analisar treinos.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleGeneratePlan = async () => {
    setGeneratingPlan(true);
    setPlanError('');
    try {
      if (planMode === 'annual') {
        const res = await generateAnnualTrainerPlan(profile, splitType, breakNote);
        const phases = Array.isArray(res.phases) ? res.phases : [];
        if (phases.length === 0) {
          throw new Error('A IA não retornou as fases do plano anual. Tente novamente.');
        }
        const baseOrder = plans.reduce((max, p) => Math.max(max, p.phaseOrder || 0), 0);
        const hasActive = Boolean(timeline.active);
        for (let i = 0; i < phases.length; i++) {
          const ph = phases[i];
          const makeActive = !hasActive && i === 0;
          await onAddPlan({
            name: ph.name || `Fase ${i + 1} — ${splitType}`,
            splitType: ph.splitType || splitType,
            goal: profile.goal,
            summary: ph.summary,
            scheduleText: ph.scheduleText,
            deloadNote: ph.deloadNote,
            durationWeeks: Math.max(2, Math.min(52, Math.round(ph.durationWeeks || 12))),
            phaseOrder: baseOrder + (ph.phaseOrder || i + 1),
            startDate: makeActive ? today : undefined,
            planStatus: makeActive ? 'active' : 'upcoming',
            isActive: makeActive,
          });
        }
      } else {
        const res = await generateTrainerProgram(profile, splitType, breakNote, durationWeeks);
        const nextOrder = plans.reduce((max, p) => Math.max(max, p.phaseOrder || 0), 0) + 1;
        const makeActive = !timeline.active;
        await onAddPlan({
          name: res.name || `Programa ${splitType}`,
          splitType: res.splitType || splitType,
          goal: profile.goal,
          summary: res.summary,
          scheduleText: res.scheduleText,
          deloadNote: res.deloadNote,
          durationWeeks: Math.max(1, Math.min(104, Math.round(res.durationWeeks || durationWeeks))),
          phaseOrder: nextOrder,
          startDate: makeActive ? today : undefined,
          planStatus: makeActive ? 'active' : 'upcoming',
          isActive: makeActive,
        });
      }
      setBreakNote('');
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Erro ao gerar programa.');
    } finally {
      setGeneratingPlan(false);
    }
  };

  const toggleExpandPlan = (id: string, defaultOpen: boolean) => {
    setExpandedPlans((prev) => {
      const current = prev[id] !== undefined ? prev[id] : defaultOpen;
      return { ...prev, [id]: !current };
    });
  };

  const renderPlanCard = (item: PlanTimelineItem, defaultExpanded: boolean) => {
    const { plan: p, status, phaseNumber, durationWeeks: wks, startWeek, endWeek, currentWeek, progressPct, setsCount, workoutsCount } = item;
    const isExpanded = expandedPlans[p.id] !== undefined ? expandedPlans[p.id] : defaultExpanded;
    const sections = parseScheduleSections(p.scheduleText);
    const isActive = status === 'active';
    const isCompleted = status === 'completed';

    return (
      <div
        key={p.id}
        className={`bg-[#13171D] rounded-3xl p-5 border space-y-4 ${
          isActive ? 'border-[#C8F135]/40' : 'border-white/5'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`text-xs font-bold ${
                  isActive ? 'text-[#C8F135]' : isCompleted ? 'text-[#8E99A8]' : 'text-[#FF8F5E]'
                }`}
              >
                {isActive ? 'EM ANDAMENTO' : isCompleted ? 'CONCLUÍDO' : 'PRÓXIMA FASE'}
              </span>
              <span className="text-xs text-[#8E99A8] font-mono">
                · Fase {phaseNumber} · Sem. {startWeek}–{endWeek} ({wks} sem.)
              </span>
            </div>
            <h4 className="text-lg font-bold leading-snug">{p.name}</h4>
            <p className="text-xs text-[#9AA4B2]">
              Divisão {p.splitType}
              {isActive && p.startDate ? ` · Início ${formatShortDate(p.startDate)}` : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onDeletePlan(p.id)}
            className="p-2 text-[#7D8794] hover:text-[#FF5C5C] transition shrink-0"
            aria-label="Excluir programa"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        {/* Active Week Progress Bar */}
        {isActive && currentWeek !== null && (
          <div className="bg-[#1A1F27] rounded-2xl p-3.5 border border-white/5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#F4F6F9]">
                Semana {currentWeek} de {wks}
              </span>
              <span className="font-mono text-[#C8F135]">
                {workoutsCount} treinos · {setsCount} séries
              </span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#C8F135] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {p.summary && <p className="text-sm text-[#CBD3DE] leading-relaxed">{p.summary}</p>}

        {/* Plan Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {!isActive && (
            <button
              type="button"
              onClick={() => void onActivatePlan(p.id)}
              className="px-3.5 py-2 rounded-xl bg-[#C8F135] text-[#090C10] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-105 transition"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Ativar agora
            </button>
          )}
          {isActive && (
            <button
              type="button"
              onClick={() => void onUpdatePlan(p.id, { planStatus: 'completed', isActive: false })}
              className="px-3.5 py-2 rounded-xl bg-[#1A1F27] border border-white/10 text-[#C8F135] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#232A35] transition"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Concluir fase
            </button>
          )}

          {editingPlanWeeksId === p.id ? (
            <div className="inline-flex items-center gap-1.5">
              <input
                type="number"
                min={1}
                max={104}
                value={planWeeksDraft}
                onChange={(e) => setPlanWeeksDraft(Number(e.target.value))}
                className="w-16 bg-[#1A1F27] border border-[#C8F135]/40 rounded-lg px-2 py-1.5 text-xs font-mono text-white"
              />
              <span className="text-xs text-[#8E99A8]">sem.</span>
              <button
                type="button"
                onClick={async () => {
                  await onUpdatePlan(p.id, { durationWeeks: Math.max(1, Math.min(104, planWeeksDraft || 8)) });
                  setEditingPlanWeeksId(null);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-[#C8F135] text-[#090C10] text-xs font-bold"
              >
                OK
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setPlanWeeksDraft(wks);
                setEditingPlanWeeksId(p.id);
              }}
              className="px-3 py-2 rounded-xl bg-[#1A1F27] border border-white/10 text-xs text-[#CBD3DE] hover:text-white transition"
            >
              Duração: {wks} sem.
            </button>
          )}

          <button
            type="button"
            onClick={() => toggleExpandPlan(p.id, defaultExpanded)}
            className="ml-auto px-3 py-2 rounded-xl bg-[#1A1F27] border border-white/10 text-xs font-semibold text-[#CBD3DE] hover:text-white inline-flex items-center gap-1.5 transition"
          >
            {isExpanded ? (
              <>
                <ChevronUp className="w-4 h-4" /> Ocultar treinos
              </>
            ) : (
              <>
                <ChevronDown className="w-4 h-4" /> Ver treinos
              </>
            )}
          </button>
        </div>

        {/* Organized Day-by-Day Structured Breakdown */}
        {isExpanded && (
          <div className="space-y-3 pt-1">
            {sections.map((sec, sIdx) => (
              <div
                key={`${p.id}-sec-${sIdx}`}
                className={`rounded-2xl p-4 border space-y-2.5 ${
                  sec.isWorkoutDay
                    ? 'bg-[#181E26] border-white/10'
                    : 'bg-[#141920] border-white/5'
                }`}
              >
                <div className="flex items-center gap-2">
                  {sec.isWorkoutDay && <Dumbbell className="w-4 h-4 text-[#C8F135] shrink-0" />}
                  <h5 className="text-sm font-bold text-[#F4F6F9] leading-snug">{sec.title}</h5>
                </div>
                {sec.intro && (
                  <p className="text-sm text-[#AEB8C5] leading-relaxed">{sec.intro}</p>
                )}
                {sec.items.length > 0 && (
                  <div className="space-y-2 pt-0.5">
                    {sec.items.map((ex, eIdx) => (
                      <div key={eIdx} className="flex items-start gap-2.5 text-sm leading-relaxed">
                        {ex.num ? (
                          <span className="mt-0.5 min-w-[1.5rem] h-6 px-1.5 rounded-lg bg-[#C8F135]/15 text-[#C8F135] text-xs font-bold font-mono flex items-center justify-center shrink-0">
                            {ex.num}
                          </span>
                        ) : (
                          <span className="w-2 h-2 rounded-full bg-[#C8F135] mt-2 shrink-0" />
                        )}
                        <span className="text-[#E2E8F0] flex-1 min-w-0">{ex.text}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {p.deloadNote && (
              <p className="text-xs sm:text-sm text-[#FF8F5E] bg-[#FF8F5E]/10 rounded-2xl p-3.5 border border-[#FF8F5E]/20 leading-relaxed">
                <strong>Deload & segurança:</strong> {p.deloadNote}
              </p>
            )}
          </div>
        )}
      </div>
    );
  };

  const inputCls =
    'w-full bg-[#1A1F27] border border-white/10 rounded-xl px-3 py-2 text-sm text-[#F4F6F9] focus:outline-none focus:border-[#C8F135]';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Diário de Treinamento</h1>
          <p className="text-xs text-[#8E99A8] mt-1">
            Registre cargas, repetições, descanso, RPE e acompanhe progressão segura com IA.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#13171D] rounded-xl border border-white/5">
          {[
            { id: 'logger' as const, label: 'Séries' },
            { id: 'history' as const, label: 'Sessões' },
            { id: 'programs' as const, label: 'Programas IA' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition whitespace-nowrap ${
                subTab === t.id ? 'bg-[#C8F135] text-[#090C10]' : 'text-[#9AA4B2] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* --- SUBTAB 1: EXERCISE LOGGER (Screenshot 2 inspired) --- */}
      {subTab === 'logger' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-5">
            {/* Hero Exercise Photo Card */}
            <div className="relative rounded-3xl overflow-hidden h-48 sm:h-56 border border-white/5 flex items-end p-5">
              <img
                src={IMAGES.benchPress}
                alt={exerciseName}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#090C10] via-[#090C10]/55 to-transparent" />
              <div className="relative z-10 w-full flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs text-[#C8F135] font-medium">Exercício em foco</p>
                  <h2 className="text-2xl font-extrabold tracking-tight">{exerciseName || 'Selecione'}</h2>
                </div>
                <div className="flex items-center gap-4 text-xs text-[#CBD3DE]">
                  <span className="inline-flex items-center gap-1">
                    <Dumbbell className="w-3.5 h-3.5 text-[#C8F135]" /> {muscleGroup}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-[#FF8F5E]" /> {restSec}s
                  </span>
                </div>
              </div>
            </div>

            {/* Working Sets Table */}
            <div className="bg-[#13171D] rounded-3xl p-5 border border-white/5 space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <h3 className="text-base font-bold">Séries registradas</h3>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {uniqueExercises.slice(0, 5).map(([ex, grp]) => (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => {
                        setExerciseName(ex);
                        setMuscleGroup(grp);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition ${
                        exerciseName.toLowerCase() === ex.toLowerCase()
                          ? 'bg-[#C8F135]/15 text-[#C8F135] border border-[#C8F135]/30'
                          : 'bg-[#1A1F27] text-[#8E99A8] hover:text-white'
                      }`}
                    >
                      {ex}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="text-[11px] text-[#7D8794] border-b border-white/5">
                      <th className="py-2 pr-3 font-medium">Data</th>
                      <th className="py-2 pr-3 font-medium">Série</th>
                      <th className="py-2 pr-3 font-medium">Carga</th>
                      <th className="py-2 pr-3 font-medium">Reps</th>
                      <th className="py-2 pr-3 font-medium">RPE</th>
                      <th className="py-2 pr-3 font-medium">Falha</th>
                      <th className="py-2 text-right font-medium">Ação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {setsForExercise.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-sm text-[#7D8794]">
                          Nenhuma série registrada para {exerciseName}. Adicione a primeira ao lado.
                        </td>
                      </tr>
                    ) : (
                      setsForExercise.map((s) => (
                        <tr key={s.id} className="border-b border-white/5 text-sm">
                          <td className="py-3 pr-3 font-mono tabular-nums text-xs text-[#8E99A8]">
                            {s.date.slice(8, 10)}/{s.date.slice(5, 7)}
                          </td>
                          <td className="py-3 pr-3 font-mono tabular-nums text-[#CBD3DE]">#{s.setNumber}</td>
                          <td className="py-3 pr-3 font-mono tabular-nums font-semibold text-[#F4F6F9]">
                            {s.weightKg} kg
                          </td>
                          <td className="py-3 pr-3 font-mono tabular-nums text-[#F4F6F9]">{s.reps}</td>
                          <td className="py-3 pr-3 font-mono tabular-nums text-[#9AA4B2]">{s.rpe ?? '-'}</td>
                          <td className="py-3 pr-3">
                            {s.toFailure ? (
                              <span className="inline-flex items-center gap-1 text-xs text-[#FF8F5E]">
                                <Flame className="w-3.5 h-3.5" /> Sim
                              </span>
                            ) : (
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#C8F135]/20 text-[#C8F135]">
                                <Check className="w-3 h-3" />
                              </span>
                            )}
                          </td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() => onDeleteSet(s.id)}
                              className="p-1.5 text-[#7D8794] hover:text-[#FF5C5C] transition"
                              aria-label="Excluir série"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Strength Progression Chart */}
            <div className="bg-[#13171D] rounded-3xl p-5 border border-white/5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs text-[#8E99A8]">Evolução estimada (1RM Epley)</p>
                  <h3 className="text-base font-bold">{exerciseName}</h3>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleAnalyze}
                    disabled={!isOnline || analyzing || sets.length === 0}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1A1F27] border border-[#C8F135]/30 text-[#C8F135] text-xs font-semibold hover:bg-[#232A35] transition disabled:opacity-50"
                  >
                    {!isOnline ? (
                      <WifiOff className="w-3.5 h-3.5" />
                    ) : analyzing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    {isOnline ? 'Comparar com IA' : 'IA requer internet'}
                  </button>
                  <button
                    type="button"
                    onClick={onOpenCoach}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#C8F135]/10 text-[#C8F135] text-xs font-semibold hover:bg-[#C8F135]/20 transition"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Conversar
                  </button>
                </div>
              </div>
              <AreaLineChart data={strengthSeries} unit="kg" color="#C8F135" height={175} />
              {analysisError && <p className="text-xs text-[#FF8A8A]">{analysisError}</p>}
              {analysis && (
                <div className="p-4 rounded-2xl bg-[#1A1F27] border border-white/5 text-sm text-[#DCE2EA] whitespace-pre-wrap leading-relaxed">
                  {analysis}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Add Set Form + Muscle Map */}
          <div className="lg:col-span-5 space-y-5">
            <form onSubmit={handleAddSet} className="bg-[#13171D] rounded-3xl p-5 border border-white/5 space-y-4">
              <h3 className="text-base font-bold">Registrar nova série</h3>
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs text-[#9AA4B2]">Exercício</label>
                  <input
                    className={inputCls}
                    value={exerciseName}
                    onChange={(e) => setExerciseName(e.target.value)}
                    placeholder="Ex: Supino reto"
                    maxLength={100}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-[#9AA4B2]">Grupo muscular</label>
                  <select className={inputCls} value={muscleGroup} onChange={(e) => setMuscleGroup(e.target.value)}>
                    {MUSCLE_GROUPS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs text-[#9AA4B2]">Peso (kg)</label>
                    <input
                      className={`${inputCls} font-mono tabular-nums`}
                      type="number"
                      step="0.5"
                      min={0}
                      max={1000}
                      value={weightKg}
                      onChange={(e) => setWeightKg(Number(e.target.value))}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-[#9AA4B2]">Repetições</label>
                    <input
                      className={`${inputCls} font-mono tabular-nums`}
                      type="number"
                      min={0}
                      max={500}
                      value={reps}
                      onChange={(e) => setReps(Number(e.target.value))}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-[#9AA4B2]">Descanso (seg)</label>
                    <input
                      className={`${inputCls} font-mono tabular-nums`}
                      type="number"
                      min={0}
                      max={1800}
                      value={restSec}
                      onChange={(e) => setRestSec(Number(e.target.value))}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-[#9AA4B2]">Esforço (RPE 1–10)</label>
                    <input
                      className={`${inputCls} font-mono tabular-nums`}
                      type="number"
                      step="0.5"
                      min={1}
                      max={10}
                      value={rpe}
                      onChange={(e) => setRpe(Number(e.target.value))}
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2.5 text-xs text-[#CBD3DE] cursor-pointer py-1">
                  <input
                    type="checkbox"
                    checked={toFailure}
                    onChange={(e) => setToFailure(e.target.checked)}
                    className="accent-[#FF8F5E] w-4 h-4"
                  />
                  Chegou até a falha muscular
                </label>
                <div className="space-y-1">
                  <label className="text-xs text-[#9AA4B2]">Observações (opcional)</label>
                  <input
                    className={inputCls}
                    placeholder="Ex: execução controlada, pausa no peito"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    maxLength={300}
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={savingSet}
                className="w-full h-11 rounded-2xl bg-[#C8F135] text-[#090C10] font-bold text-sm flex items-center justify-center gap-2 hover:brightness-105 transition disabled:opacity-60"
              >
                {savingSet ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                Registrar série
              </button>
            </form>

            {/* Muscle Anatomy Card (Screenshot 2 inspired) */}
            <div className="bg-[#13171D] rounded-3xl p-5 border border-white/5 flex items-center gap-4">
              <MuscleAnatomySvg muscleGroup={muscleGroup} />
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-semibold text-[#C8F135]">Foco biomecânico</p>
                <p className="text-sm font-bold">{muscleGroup}</p>
                <p className="text-xs text-[#8E99A8] leading-relaxed">
                  Mantenha estabilidade escapular, amplitude controlada e aumente a carga apenas quando atingir o topo da faixa de repetições com boa técnica.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- SUBTAB 2: WORKOUT SESSIONS --- */}
      {subTab === 'history' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form onSubmit={handleAddSession} className="lg:col-span-5 bg-[#13171D] rounded-3xl p-5 border border-white/5 space-y-4">
            <h3 className="text-base font-bold">Nova sessão de treino</h3>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs text-[#9AA4B2]">Título do treino</label>
                <input
                  className={inputCls}
                  placeholder="Ex: Treino A — Peito, ombro e tríceps"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  maxLength={100}
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#9AA4B2]">Grupos musculares</label>
                <input
                  className={inputCls}
                  value={newMuscles}
                  onChange={(e) => setNewMuscles(e.target.value)}
                  maxLength={160}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-[#9AA4B2]">Duração (min)</label>
                  <input
                    className={`${inputCls} font-mono tabular-nums`}
                    type="number"
                    min={1}
                    max={480}
                    value={newDuration}
                    onChange={(e) => setNewDuration(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-[#9AA4B2]">Gasto est. (kcal)</label>
                  <input
                    className={`${inputCls} font-mono tabular-nums`}
                    type="number"
                    min={0}
                    max={5000}
                    value={newKcal}
                    onChange={(e) => setNewKcal(Number(e.target.value))}
                  />
                </div>
              </div>
            </div>
            <button
              type="submit"
              disabled={savingSession}
              className="w-full h-11 rounded-2xl bg-[#C8F135] text-[#090C10] font-bold text-sm flex items-center justify-center gap-2 hover:brightness-105 transition disabled:opacity-60"
            >
              {savingSession ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Salvar sessão concluída
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {workouts.length === 0 ? (
              <div className="bg-[#13171D] rounded-3xl p-8 border border-white/5 text-center text-sm text-[#7D8794]">
                Nenhuma sessão registrada ainda. Adicione seu treino ao lado ou converse com o IA Coach.
              </div>
            ) : (
              workouts.map((w) => (
                <div
                  key={w.id}
                  className="bg-[#13171D] rounded-2xl p-4 border border-white/5 flex items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => onToggleWorkoutStatus(w.id, w.status === 'completed' ? 'planned' : 'completed')}
                      className={`mt-0.5 w-7 h-7 rounded-full flex items-center justify-center shrink-0 border transition ${
                        w.status === 'completed'
                          ? 'bg-[#C8F135] border-[#C8F135] text-[#090C10]'
                          : 'border-white/25 text-transparent hover:border-[#C8F135]'
                      }`}
                      aria-label="Alternar conclusão"
                    >
                      <Check className="w-4 h-4 stroke-[3]" />
                    </button>
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">{w.title}</p>
                      <p className="text-xs text-[#8E99A8] mt-0.5">
                        {w.date.slice(8, 10)}/{w.date.slice(5, 7)} · {w.durationMin} min · {w.estimatedKcal || 0} kcal
                        {w.muscleGroups ? ` · ${w.muscleGroups}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteWorkout(w.id)}
                    className="p-2 text-[#7D8794] hover:text-[#FF5C5C] transition shrink-0"
                    aria-label="Excluir sessão"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* --- SUBTAB 3: AI TRAINER PROGRAMS & ANNUAL ROADMAP --- */}
      {subTab === 'programs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 bg-[#13171D] rounded-3xl p-5 border border-white/5 space-y-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#C8F135] inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Personal Trainer IA
              </p>
              <h3 className="text-lg font-bold">Montar plano estruturado</h3>
              <p className="text-xs text-[#8E99A8] leading-relaxed">
                Gere um ciclo anual em fases sequenciais por semanas ou apenas uma fase nova.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 p-1 bg-[#1A1F27] rounded-xl">
              <button
                type="button"
                onClick={() => setPlanMode('annual')}
                className={`py-2 px-2 rounded-lg text-xs font-bold transition ${
                  planMode === 'annual' ? 'bg-[#C8F135] text-[#090C10]' : 'text-[#9AA4B2] hover:text-white'
                }`}
              >
                Plano anual (4 fases)
              </button>
              <button
                type="button"
                onClick={() => setPlanMode('single')}
                className={`py-2 px-2 rounded-lg text-xs font-bold transition ${
                  planMode === 'single' ? 'bg-[#C8F135] text-[#090C10]' : 'text-[#9AA4B2] hover:text-white'
                }`}
              >
                Fase única
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-xs text-[#9AA4B2]">Divisão de treinamento</label>
              <div className="grid grid-cols-3 gap-2">
                {SPLIT_OPTIONS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSplitType(sp)}
                    className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition whitespace-nowrap ${
                      splitType === sp
                        ? 'bg-[#C8F135] text-[#090C10] border-[#C8F135]'
                        : 'bg-[#1A1F27] text-[#CBD3DE] border-white/10'
                    }`}
                  >
                    {sp}
                  </button>
                ))}
              </div>
            </div>

            {planMode === 'single' && (
              <div className="space-y-1">
                <label className="text-xs text-[#9AA4B2]">Duração da fase (semanas)</label>
                <input
                  type="number"
                  min={2}
                  max={52}
                  className={`${inputCls} font-mono tabular-nums`}
                  value={durationWeeks}
                  onChange={(e) => setDurationWeeks(Number(e.target.value))}
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs text-[#9AA4B2]">Pausa recente ou observação (opcional)</label>
              <textarea
                rows={3}
                className={inputCls}
                placeholder="Ex: Foco em hipertrofia sustentável com 3x/semana e deload a cada 6 semanas."
                value={breakNote}
                onChange={(e) => setBreakNote(e.target.value)}
                maxLength={300}
              />
            </div>

            {planError && <p className="text-xs text-[#FF8A8A]">{planError}</p>}

            <button
              type="button"
              onClick={handleGeneratePlan}
              disabled={!isOnline || generatingPlan}
              className="w-full h-11 rounded-2xl bg-[#C8F135] text-[#090C10] font-bold text-sm flex items-center justify-center gap-2 hover:brightness-105 transition disabled:opacity-60"
            >
              {!isOnline ? (
                <WifiOff className="w-4 h-4" />
              ) : generatingPlan ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              {!isOnline
                ? 'Conecte à internet para gerar com IA'
                : generatingPlan
                  ? 'Montando seu plano...'
                  : planMode === 'annual'
                    ? `Gerar plano anual ${splitType}`
                    : `Gerar fase ${splitType} (${durationWeeks} sem.)`}
            </button>
          </div>

          <div className="lg:col-span-7 space-y-5">
            {plans.length === 0 ? (
              <div className="bg-[#13171D] rounded-3xl p-8 border border-white/5 text-center space-y-2">
                <Calendar className="w-7 h-7 text-[#6F7A88] mx-auto" />
                <p className="text-sm text-[#9AA4B2]">
                  Nenhum programa salvo ainda. Gere um plano anual em fases ou uma fase única ao lado.
                </p>
              </div>
            ) : (
              <>
                {timeline.totalWeeks > 0 && (
                  <div className="bg-[#13171D] rounded-2xl p-4 border border-white/5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-2 font-semibold text-[#F4F6F9]">
                      <Layers className="w-4 h-4 text-[#C8F135]" />
                      Ciclo planejado: {timeline.items.length} {timeline.items.length === 1 ? 'fase' : 'fases'}
                    </span>
                    <span className="font-mono text-[#C8F135] font-bold">
                      {timeline.totalWeeks} semanas no total
                    </span>
                  </div>
                )}

                {timeline.active && (
                  <div className="space-y-3">
                    <h3 className="text-sm font-bold text-[#C8F135]">Plano atual</h3>
                    {renderPlanCard(timeline.active, true)}
                  </div>
                )}

                {timeline.upcoming.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-sm font-bold text-[#FF8F5E]">
                      Próximos planos na sequência ({timeline.upcoming.length})
                    </h3>
                    {timeline.upcoming.map((item) => renderPlanCard(item, false))}
                  </div>
                )}

                {timeline.completed.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-sm font-bold text-[#8E99A8]">
                      Fases concluídas ({timeline.completed.length})
                    </h3>
                    {timeline.completed.map((item) => renderPlanCard(item, false))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
