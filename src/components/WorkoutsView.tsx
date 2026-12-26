import React, { useState, useMemo, useEffect, useRef } from 'react';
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
  X,
  ArrowRight,
  Trophy,
  Edit3,
} from 'lucide-react';
import type { MacroTargets, UserProfile, WorkoutPlan, WorkoutSession, WorkoutSet } from '../types';
import { getMuscleHeroImage, getTodayIso } from '../types';
import { analyzeWorkoutsWithAi, generateAnnualTrainerPlan, generateTrainerProgram } from '../lib/aiApi';
import {
  buildPlanTimeline,
  extractPlanMacroTargets,
  formatMacroSummary,
  formatShortDate,
  parsePlanWorkoutDays,
  parseScheduleSections,
  sanitizeMacroTargets,
  type ParsedPlanExercise,
  type PlanTimelineItem,
} from '../lib/planUtils';
import { AreaLineChart, MuscleAnatomySvg } from './Charts';
import { CustomWorkoutBuilder } from './CustomWorkoutBuilder';
import { ExerciseAnimation } from './ExerciseAnimation';
import { getExercisesForMuscle } from '../lib/exerciseCatalog';

interface WorkoutsViewProps {
  profile: UserProfile;
  isOnline: boolean;
  onOpenCoach: () => void;
  workouts: WorkoutSession[];
  sets: WorkoutSet[];
  plans: WorkoutPlan[];
  onAddWorkout: (input: Omit<WorkoutSession, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  onAddSet: (input: Omit<WorkoutSet, 'id' | 'ownerId' | 'createdAt'>) => Promise<string>;
  onDeleteSet: (id: string) => Promise<void>;
  onAddPlan: (input: Omit<WorkoutPlan, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  onUpdatePlan: (
    id: string,
    patch: Partial<
      Pick<
        WorkoutPlan,
        'name' | 'splitType' | 'summary' | 'scheduleText' | 'deloadNote' | 'durationWeeks' | 'phaseOrder' | 'startDate' | 'planStatus' | 'isActive'
      >
    >,
  ) => Promise<void>;
  onActivatePlan: (id: string) => Promise<void>;
  onDeletePlan: (id: string) => Promise<void>;
  onUpdateMacroTargets: (targets: MacroTargets, syncActivePlan?: boolean) => Promise<void>;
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
  onAddSet,
  onDeleteSet,
  onAddPlan,
  onUpdatePlan,
  onActivatePlan,
  onDeletePlan,
  onUpdateMacroTargets,
}: WorkoutsViewProps) {
  const [subTab, setSubTab] = useState<'logger' | 'programs'>('programs');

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

  // AI Analysis & Program Generator
  const [analysis, setAnalysis] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState('');

  const [splitType, setSplitType] = useState(profile.activeSplit || 'ABC');
  const [builderMode, setBuilderMode] = useState<'ai' | 'custom'>('ai');
  const [editingPlan, setEditingPlan] = useState<WorkoutPlan | null>(null);
  const [planMode, setPlanMode] = useState<'single' | 'annual'>('annual');
  const [durationWeeks, setDurationWeeks] = useState(12);
  const [breakNote, setBreakNote] = useState('');
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [planError, setPlanError] = useState('');
  const [expandedPlans, setExpandedPlans] = useState<Record<string, boolean>>({});
  const [editingPlanWeeksId, setEditingPlanWeeksId] = useState<string | null>(null);
  const [planWeeksDraft, setPlanWeeksDraft] = useState(12);
  const builderCardRef = useRef<HTMLDivElement | null>(null);

  const [selectedDayId, setSelectedDayId] = useState<string>('');
  const [completionBanner, setCompletionBanner] = useState<{
    id: number;
    mode: 'next' | 'day_done';
    completedName: string;
    nextName?: string;
    dayLabel?: string;
    dayMuscles?: string;
    exerciseCount?: number;
  } | null>(null);
  const [savingDaySession, setSavingDaySession] = useState(false);
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initializedPlanRef = useRef<string>('');

  const today = getTodayIso();
  const timeline = useMemo(() => buildPlanTimeline(plans, sets, workouts, today), [plans, sets, workouts, today]);
  const activePlan = timeline.active?.plan ?? null;
  const planDays = useMemo(
    () => (activePlan ? parsePlanWorkoutDays(activePlan.scheduleText) : []),
    [activePlan],
  );

  const countSetsToday = (name: string) =>
    sets.filter(
      (s) => s.date === today && s.exerciseName.trim().toLowerCase() === name.trim().toLowerCase(),
    ).length;

  const findLastWeight = (name: string): number | null => {
    const key = name.trim().toLowerCase();
    const matches = sets
      .filter((s) => s.exerciseName.trim().toLowerCase() === key && s.weightKg > 0)
      .sort((a, b) => b.date.localeCompare(a.date) || b.setNumber - a.setNumber);
    return matches[0]?.weightKg ?? null;
  };

  const applyPlanExercise = (ex: ParsedPlanExercise) => {
    setExerciseName(ex.name);
    setMuscleGroup(ex.muscleGroup);
    setRestSec(ex.restSec);
    setReps(ex.suggestedReps);
    const prevW = findLastWeight(ex.name);
    if (prevW !== null) {
      setWeightKg(prevW);
    }
  };

  const currentDay = useMemo(() => {
    if (planDays.length === 0) return null;
    return planDays.find((d) => d.id === selectedDayId) ?? planDays[0];
  }, [planDays, selectedDayId]);

  // Auto-select initial day and first incomplete exercise when active plan loads/changes
  useEffect(() => {
    if (!activePlan || planDays.length === 0) return;
    if (initializedPlanRef.current === activePlan.id) return;
    initializedPlanRef.current = activePlan.id;

    // Pick a day that already has progress today, otherwise the first day
    const dayWithProgress = planDays.find((d) =>
      d.exercises.some((ex) =>
        sets.some(
          (s) => s.date === today && s.exerciseName.trim().toLowerCase() === ex.name.trim().toLowerCase(),
        ),
      ),
    );
    const chosen = dayWithProgress ?? planDays[0];
    setSelectedDayId(chosen.id);
    const firstPending = chosen.exercises.find((ex) => {
      const done = sets.filter(
        (s) => s.date === today && s.exerciseName.trim().toLowerCase() === ex.name.trim().toLowerCase(),
      ).length;
      return done < ex.targetSets;
    }) ?? chosen.exercises[0];
    if (firstPending) {
      setExerciseName(firstPending.name);
      setMuscleGroup(firstPending.muscleGroup);
      setRestSec(firstPending.restSec);
      setReps(firstPending.suggestedReps);
      const prevW = sets
        .filter((s) => s.exerciseName.trim().toLowerCase() === firstPending.name.trim().toLowerCase() && s.weightKg > 0)
        .sort((a, b) => b.date.localeCompare(a.date) || b.setNumber - a.setNumber)[0]?.weightKg;
      if (prevW !== undefined) setWeightKg(prevW);
    }
  }, [activePlan, planDays, sets, today]);

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    };
  }, []);

  const currentPlanExerciseIdx = useMemo(() => {
    if (!currentDay) return -1;
    return currentDay.exercises.findIndex(
      (ex) => ex.name.trim().toLowerCase() === exerciseName.trim().toLowerCase(),
    );
  }, [currentDay, exerciseName]);

  const currentPlanExercise = currentDay && currentPlanExerciseIdx >= 0
    ? currentDay.exercises[currentPlanExerciseIdx]
    : null;

  const todaySetsForActive = useMemo(
    () =>
      sets.filter(
        (s) => s.date === today && s.exerciseName.trim().toLowerCase() === exerciseName.trim().toLowerCase(),
      ).length,
    [sets, today, exerciseName],
  );

  const dayCompletedCount = useMemo(() => {
    if (!currentDay) return 0;
    return currentDay.exercises.filter((ex) => countSetsToday(ex.name) >= ex.targetSets).length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentDay, sets, today]);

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

  const showBanner = (payload: NonNullable<typeof completionBanner>, autoHideMs?: number) => {
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    setCompletionBanner(payload);
    if (autoHideMs) {
      bannerTimerRef.current = setTimeout(() => {
        setCompletionBanner(null);
        bannerTimerRef.current = null;
      }, autoHideMs);
    }
  };

  const handleSelectDay = (dayId: string) => {
    setSelectedDayId(dayId);
    const day = planDays.find((d) => d.id === dayId);
    if (!day) return;
    const firstPending = day.exercises.find((ex) => countSetsToday(ex.name) < ex.targetSets) ?? day.exercises[0];
    if (firstPending) {
      applyPlanExercise(firstPending);
    }
  };

  const handleSaveCompletedDay = async () => {
    if (!currentDay || !activePlan) return;
    setSavingDaySession(true);
    try {
      const muscles = Array.from(new Set(currentDay.exercises.map((e) => e.muscleGroup))).join(', ');
      await onAddWorkout({
        date: today,
        title: `${currentDay.shortLabel} — ${activePlan.name}`.slice(0, 100),
        splitTag: activePlan.splitType,
        muscleGroups: muscles.slice(0, 160),
        durationMin: Math.max(25, currentDay.exercises.length * 8),
        estimatedKcal: Math.max(150, currentDay.exercises.length * 52),
        rpe: 8,
        notes: `Concluído seguindo o plano ${activePlan.name}.`,
        status: 'completed',
      });
      setCompletionBanner(null);
    } finally {
      setSavingDaySession(false);
    }
  };

  const handleAddSet = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = exerciseName.trim();
    if (!trimmedName) return;
    setSavingSet(true);
    try {
      const todaySetsCount = countSetsToday(trimmedName);
      await onAddSet({
        workoutId: workouts[0]?.id || '',
        date: today,
        exerciseName: trimmedName,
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

      // Auto-advance to the next exercise when completing the final target set of the active plan exercise
      if (currentDay && currentPlanExercise && currentPlanExerciseIdx >= 0) {
        const newCountForThis = todaySetsCount + 1;
        if (newCountForThis >= currentPlanExercise.targetSets) {
          const totalEx = currentDay.exercises.length;
          let nextEx: ParsedPlanExercise | null = null;

          // Search forward first, then wrap around for any skipped exercise
          for (let offset = 1; offset < totalEx; offset++) {
            const candidate = currentDay.exercises[(currentPlanExerciseIdx + offset) % totalEx];
            const candCount = countSetsToday(candidate.name);
            if (candCount < candidate.targetSets) {
              nextEx = candidate;
              break;
            }
          }

          if (nextEx) {
            showBanner(
              {
                id: Date.now(),
                mode: 'next',
                completedName: currentPlanExercise.name,
                nextName: nextEx.name,
              },
              5200,
            );
            applyPlanExercise(nextEx);
          } else {
            showBanner({
              id: Date.now(),
              mode: 'day_done',
              completedName: currentPlanExercise.name,
              dayLabel: currentDay.shortLabel,
              dayMuscles: Array.from(new Set(currentDay.exercises.map((ex) => ex.muscleGroup))).join(', '),
              exerciseCount: totalEx,
            });
          }
        }
      }
    } finally {
      setSavingSet(false);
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
          const phaseMacros = sanitizeMacroTargets(ph.macroTargets);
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
          if (makeActive && phaseMacros) {
            await onUpdateMacroTargets(phaseMacros, false);
          }
        }
      } else {
        const res = await generateTrainerProgram(profile, splitType, breakNote, durationWeeks);
        const nextOrder = plans.reduce((max, p) => Math.max(max, p.phaseOrder || 0), 0) + 1;
        const makeActive = !timeline.active;
        const phaseMacros = sanitizeMacroTargets(res.macroTargets);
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
        if (makeActive && phaseMacros) {
          await onUpdateMacroTargets(phaseMacros, false);
        }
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
    const planMacros = extractPlanMacroTargets(p);

    return (
      <div
        key={p.id}
        className={`bg-surface rounded-3xl p-5 border space-y-4 ${
          isActive ? 'border-accent/40' : 'border-line'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`text-xs font-bold ${
                  isActive ? 'text-accent' : isCompleted ? 'text-ink-muted' : 'text-accent-2'
                }`}
              >
                {isActive ? 'EM ANDAMENTO' : isCompleted ? 'CONCLUÍDO' : 'PRÓXIMA FASE'}
              </span>
              <span className="text-xs text-ink-muted font-mono">
                · Fase {phaseNumber} · Sem. {startWeek}–{endWeek} ({wks} sem.)
              </span>
            </div>
            <h4 className="text-lg font-bold leading-snug">{p.name}</h4>
            <p className="text-xs text-ink-muted">
              Divisão {p.splitType}
              {isActive && p.startDate ? ` · Início ${formatShortDate(p.startDate)}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingPlan(p);
                setBuilderMode('custom');
                setTimeout(() => {
                  builderCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 60);
              }}
              className="p-2 text-ink-faint hover:text-accent transition"
              aria-label="Editar plano"
              title="Editar exercícios e treinos deste plano"
            >
              <Edit3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (editingPlan?.id === p.id) setEditingPlan(null);
                onDeletePlan(p.id);
              }}
              className="p-2 text-ink-faint hover:text-[#FF5C5C] transition"
              aria-label="Excluir programa"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Active Week Progress Bar */}
        {isActive && currentWeek !== null && (
          <div className="bg-elevated rounded-2xl p-3.5 border border-line space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-ink">
                Semana {currentWeek} de {wks}
              </span>
              <span className="font-mono text-accent">
                {workoutsCount} treinos · {setsCount} séries
              </span>
            </div>
            <div className="h-2 rounded-full bg-line-strong overflow-hidden">
              <div
                className="h-full rounded-full bg-accent transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {p.summary && <p className="text-sm text-ink-soft leading-relaxed">{p.summary}</p>}

        {planMacros && (
          <div className="bg-elevated rounded-2xl px-3.5 py-2.5 border border-accent-2/20 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-accent-2">Pacote treino + macros</span>
            <span className="text-xs font-mono tabular-nums text-ink">
              {formatMacroSummary(planMacros)}
            </span>
          </div>
        )}

        {/* Plan Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {!isActive && (
            <button
              type="button"
              onClick={() => void onActivatePlan(p.id)}
              className="px-3.5 py-2 rounded-xl bg-accent text-accent-ink text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-105 transition"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Ativar agora
            </button>
          )}
          {isActive && (
            <>
              <button
                type="button"
                onClick={() => setSubTab('logger')}
                className="px-3.5 py-2 rounded-xl bg-accent text-accent-ink text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-105 transition"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Registrar séries
              </button>
              <button
                type="button"
                onClick={() => void onUpdatePlan(p.id, { planStatus: 'completed', isActive: false })}
                className="px-3.5 py-2 rounded-xl bg-elevated border border-line text-accent text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-elevated-hover transition"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Concluir fase
              </button>
            </>
          )}

          {editingPlanWeeksId === p.id ? (
            <div className="inline-flex items-center gap-1.5">
              <input
                type="number"
                min={1}
                max={104}
                value={planWeeksDraft}
                onChange={(e) => setPlanWeeksDraft(Number(e.target.value))}
                className="w-16 bg-elevated border border-accent/40 rounded-lg px-2 py-1.5 text-xs font-mono text-ink"
              />
              <span className="text-xs text-ink-muted">sem.</span>
              <button
                type="button"
                onClick={async () => {
                  await onUpdatePlan(p.id, { durationWeeks: Math.max(1, Math.min(104, planWeeksDraft || 8)) });
                  setEditingPlanWeeksId(null);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-accent text-accent-ink text-xs font-bold"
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
              className="px-3 py-2 rounded-xl bg-elevated border border-line text-xs text-ink-soft hover:text-ink transition"
            >
              Duração: {wks} sem.
            </button>
          )}

          <button
            type="button"
            onClick={() => toggleExpandPlan(p.id, defaultExpanded)}
            className="ml-auto px-3 py-2 rounded-xl bg-elevated border border-line text-xs font-semibold text-ink-soft hover:text-ink inline-flex items-center gap-1.5 transition"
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
                    ? 'bg-surface-alt border-line'
                    : 'bg-surface-alt border-line'
                }`}
              >
                <div className="flex items-center gap-2">
                  {sec.isWorkoutDay && <Dumbbell className="w-4 h-4 text-accent shrink-0" />}
                  <h5 className="text-sm font-bold text-ink leading-snug">{sec.title}</h5>
                </div>
                {sec.intro && (
                  <p className="text-sm text-ink-soft leading-relaxed">{sec.intro}</p>
                )}
                {sec.items.length > 0 && (
                  <div className="space-y-2 pt-0.5">
                    {sec.items.map((ex, eIdx) => (
                      <div key={eIdx} className="flex items-start gap-2.5 text-sm leading-relaxed">
                        {ex.num ? (
                          <span className="mt-0.5 min-w-[1.5rem] h-6 px-1.5 rounded-lg bg-accent/15 text-accent text-xs font-bold font-mono flex items-center justify-center shrink-0">
                            {ex.num}
                          </span>
                        ) : (
                          <span className="w-2 h-2 rounded-full bg-accent mt-2 shrink-0" />
                        )}
                        <span className="text-ink-body flex-1 min-w-0">{ex.text}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {p.deloadNote && (
              <p className="text-xs sm:text-sm text-accent-2 bg-accent-2/10 rounded-2xl p-3.5 border border-accent-2/20 leading-relaxed">
                <strong>Deload & segurança:</strong> {p.deloadNote}
              </p>
            )}
          </div>
        )}
      </div>
    );
  };

  const activeHeroImage = getMuscleHeroImage(muscleGroup);
  const inputCls =
    'w-full bg-elevated border border-line rounded-xl px-3 py-2 text-sm text-ink focus:outline-none focus:border-accent';

  return (
    <div className="space-y-6 min-w-0 max-w-full overflow-x-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Diário de Treinamento</h1>
          <p className="text-xs text-ink-muted mt-1">
            Registre cargas, repetições, descanso, RPE e acompanhe progressão segura com IA.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-surface rounded-xl border border-line shrink-0">
          {[
            { id: 'logger' as const, label: 'Séries' },
            { id: 'programs' as const, label: 'Planos / IA' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition whitespace-nowrap ${
                subTab === t.id ? 'bg-accent text-accent-ink' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* --- SUBTAB 1: EXERCISE LOGGER (Guided by Active Plan) --- */}
      {subTab === 'logger' && (
        <div className="space-y-5">
          {/* Animated Exercise Completion Banner */}
          {completionBanner && (
            <div
              key={completionBanner.id}
              className="animate-celebrate-pop rounded-3xl p-4 sm:p-5 bg-gradient-to-r from-accent/20 via-surface-alt to-surface border border-accent/50 shadow-lg shadow-accent/10 flex flex-wrap items-center justify-between gap-3"
              role="status"
              aria-live="polite"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-accent text-accent-ink flex items-center justify-center shrink-0 animate-check-bounce">
                  {completionBanner.mode === 'day_done' ? (
                    <Trophy className="w-6 h-6 stroke-[2.2]" />
                  ) : (
                    <CheckCircle2 className="w-6 h-6 stroke-[2.4]" />
                  )}
                </div>
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm sm:text-base font-extrabold text-ink leading-tight">
                    {completionBanner.mode === 'day_done'
                      ? `${completionBanner.dayLabel} concluído!`
                      : 'Exercício concluído! Vamos para o próximo!'}
                  </p>
                  <p className="text-xs sm:text-sm text-ink-soft leading-snug">
                    {completionBanner.mode === 'day_done' ? (
                      <>
                        Você fechou todos os <span className="font-semibold text-accent">{completionBanner.exerciseCount} exercícios</span> de hoje.
                      </>
                    ) : (
                      <>
                        <span className="text-ink-muted line-through">{completionBanner.completedName}</span>{' '}
                        <ArrowRight className="w-3.5 h-3.5 inline text-accent mx-0.5" />{' '}
                        <span className="font-bold text-accent">{completionBanner.nextName}</span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 ml-auto">
                {completionBanner.mode === 'day_done' && (
                  <button
                    type="button"
                    disabled={savingDaySession}
                    onClick={() => void handleSaveCompletedDay()}
                    className="px-4 py-2 rounded-xl bg-accent text-accent-ink text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-105 transition disabled:opacity-60"
                  >
                    {savingDaySession ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    Salvar treino
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCompletionBanner(null)}
                  className="p-2 rounded-xl bg-elevated text-ink-muted hover:text-ink transition"
                  aria-label="Fechar aviso"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Active Plan Day Selector & Exercise Queue */}
          {activePlan && currentDay && (
            <div className="bg-surface rounded-3xl p-4 sm:p-5 border border-accent/20 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-accent">
                    Seguindo plano atual{timeline.active?.currentWeek ? ` · Semana ${timeline.active.currentWeek}/${timeline.active.durationWeeks}` : ''}
                  </p>
                  <h3 className="text-base font-bold truncate">{activePlan.name}</h3>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {planDays.map((day) => {
                    const isSelected = day.id === currentDay.id;
                    return (
                      <button
                        key={day.id}
                        type="button"
                        onClick={() => handleSelectDay(day.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                          isSelected
                            ? 'bg-accent text-accent-ink'
                            : 'bg-elevated text-ink-muted hover:text-ink border border-line'
                        }`}
                      >
                        {day.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Overall Day Progress */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-muted truncate pr-2">{currentDay.title}</span>
                  <span className="font-mono tabular-nums font-semibold text-accent shrink-0">
                    {dayCompletedCount} / {currentDay.exercises.length} exercícios
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-line-strong overflow-hidden">
                  <div
                    className="h-full rounded-full bg-accent transition-all duration-500"
                    style={{
                      width: `${Math.round((dayCompletedCount / Math.max(1, currentDay.exercises.length)) * 100)}%`,
                    }}
                  />
                </div>
              </div>

              {/* Exercise Chips Queue */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {currentDay.exercises.map((ex, idx) => {
                  const doneSets = countSetsToday(ex.name);
                  const isDone = doneSets >= ex.targetSets;
                  const isCurrent = idx === currentPlanExerciseIdx;
                  return (
                    <button
                      key={`${currentDay.id}-ex-${idx}`}
                      type="button"
                      onClick={() => applyPlanExercise(ex)}
                      className={`px-3 py-2 rounded-2xl border text-left shrink-0 transition flex items-center gap-2 ${
                        isCurrent
                          ? 'bg-accent/15 border-accent text-ink'
                          : isDone
                            ? 'bg-accent/10/70 border-accent/30 text-ink-soft'
                            : 'bg-elevated border-line text-ink-muted hover:text-ink'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full text-[11px] font-bold font-mono flex items-center justify-center shrink-0 ${
                          isDone
                            ? 'bg-accent text-accent-ink'
                            : isCurrent
                              ? 'bg-accent/25 text-accent'
                              : 'bg-line-strong text-ink-muted'
                        }`}
                      >
                        {isDone ? <Check className="w-3 h-3 stroke-[3]" /> : idx + 1}
                      </span>
                      <div className="min-w-0 max-w-[165px]">
                        <p className={`text-xs font-semibold truncate ${isDone && !isCurrent ? 'line-through text-ink-muted' : ''}`}>
                          {ex.name}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-ink-muted truncate">
                          {Math.min(doneSets, ex.targetSets)}/{ex.targetSets} séries
                          {ex.targetRepsLabel ? ` · ${ex.targetRepsLabel}` : ''}
                          {ex.technique ? ` · ${ex.technique}` : ''}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-5">
            {/* Hero Exercise Photo Card */}
            <div className="relative rounded-3xl overflow-hidden h-48 sm:h-56 border border-line flex items-end p-5">
              <img
                key={activeHeroImage}
                src={activeHeroImage}
                alt={exerciseName}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover transition-opacity duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#090C10]/90 via-[#090C10]/60 to-transparent" />
              <div className="relative z-10 w-full flex flex-wrap items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-white/85 dark:text-accent font-medium">
                    {currentPlanExercise && currentDay
                      ? `${currentDay.shortLabel} · Exercício ${currentPlanExerciseIdx + 1} de ${currentDay.exercises.length}`
                      : 'Exercício em foco'}
                  </p>
                  <h2 className="text-2xl font-extrabold tracking-tight leading-snug text-white">{exerciseName || 'Selecione'}</h2>
                  {currentPlanExercise && (
                    <p className="text-xs text-[#D5DCE6] mt-0.5 font-mono tabular-nums">
                      Meta: {currentPlanExercise.targetSets} séries
                      {currentPlanExercise.targetRepsLabel ? ` × ${currentPlanExercise.targetRepsLabel}` : ''}
                      {currentPlanExercise.technique ? ` · ${currentPlanExercise.technique}` : ''}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-4 text-xs text-[#D5DCE6] shrink-0">
                  <span className="inline-flex items-center gap-1">
                    <Dumbbell className="w-3.5 h-3.5 text-white dark:text-accent" /> {muscleGroup}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-[#FFBA96] dark:text-accent-2" /> {restSec}s
                  </span>
                </div>
              </div>
            </div>

            {/* Working Sets Table */}
            <div className="bg-surface rounded-3xl p-5 border border-line space-y-4">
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
                          ? 'bg-accent/15 text-accent border border-accent/30'
                          : 'bg-elevated text-ink-muted hover:text-ink'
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
                    <tr className="text-[11px] text-ink-faint border-b border-line">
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
                        <td colSpan={7} className="py-8 text-center text-sm text-ink-faint">
                          Nenhuma série registrada para {exerciseName}. Adicione a primeira ao lado.
                        </td>
                      </tr>
                    ) : (
                      setsForExercise.map((s) => (
                        <tr key={s.id} className="border-b border-line text-sm">
                          <td className="py-3 pr-3 font-mono tabular-nums text-xs text-ink-muted">
                            {s.date.slice(8, 10)}/{s.date.slice(5, 7)}
                          </td>
                          <td className="py-3 pr-3 font-mono tabular-nums text-ink-soft">#{s.setNumber}</td>
                          <td className="py-3 pr-3 font-mono tabular-nums font-semibold text-ink">
                            {s.weightKg} kg
                          </td>
                          <td className="py-3 pr-3 font-mono tabular-nums text-ink">{s.reps}</td>
                          <td className="py-3 pr-3 font-mono tabular-nums text-ink-muted">{s.rpe ?? '-'}</td>
                          <td className="py-3 pr-3">
                            {s.toFailure ? (
                              <span className="inline-flex items-center gap-1 text-xs text-accent-2">
                                <Flame className="w-3.5 h-3.5" /> Sim
                              </span>
                            ) : (
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-accent/20 text-accent">
                                <Check className="w-3 h-3" />
                              </span>
                            )}
                          </td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() => onDeleteSet(s.id)}
                              className="p-1.5 text-ink-faint hover:text-[#FF5C5C] transition"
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
            <div className="bg-surface rounded-3xl p-5 border border-line space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs text-ink-muted">Evolução estimada (1RM Epley)</p>
                  <h3 className="text-base font-bold">{exerciseName}</h3>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleAnalyze}
                    disabled={!isOnline || analyzing || sets.length === 0}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-elevated border border-accent/30 text-accent text-xs font-semibold hover:bg-elevated-hover transition disabled:opacity-50"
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
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-accent/10 text-accent text-xs font-semibold hover:bg-accent/20 transition"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Conversar
                  </button>
                </div>
              </div>
              <AreaLineChart data={strengthSeries} unit="kg" color="var(--ms-accent)" height={175} />
              {analysisError && <p className="text-xs text-[#FF8A8A]">{analysisError}</p>}
              {analysis && (
                <div className="p-4 rounded-2xl bg-elevated border border-line text-sm text-ink-body whitespace-pre-wrap leading-relaxed">
                  {analysis}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Add Set Form + Muscle Map */}
          <div className="lg:col-span-5 space-y-5">
            <form onSubmit={handleAddSet} className="bg-surface rounded-3xl p-5 border border-line space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold">Registrar nova série</h3>
                <span className="text-xs font-mono tabular-nums font-bold text-accent">
                  {currentPlanExercise
                    ? todaySetsForActive >= currentPlanExercise.targetSets
                      ? `${todaySetsForActive}/${currentPlanExercise.targetSets} feitas`
                      : `Série ${todaySetsForActive + 1} de ${currentPlanExercise.targetSets}`
                    : `Série #${todaySetsForActive + 1} hoje`}
                </span>
              </div>

              {/* Visual Set Scale / Step Marker */}
              {currentPlanExercise && (
                <div className="bg-elevated rounded-2xl p-3.5 border border-line space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-ink-soft font-medium">
                      Progresso das séries
                    </span>
                    <span className="font-mono tabular-nums text-ink-muted">
                      {Math.min(todaySetsForActive, currentPlanExercise.targetSets)} / {currentPlanExercise.targetSets}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {Array.from({ length: currentPlanExercise.targetSets }).map((_, sIdx) => {
                      const stepNum = sIdx + 1;
                      const done = stepNum <= todaySetsForActive;
                      const isActiveStep = stepNum === todaySetsForActive + 1;
                      return (
                        <React.Fragment key={stepNum}>
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold font-mono shrink-0 transition-all duration-300 ${
                              done
                                ? 'bg-accent text-accent-ink'
                                : isActiveStep
                                  ? 'bg-accent/15 border-2 border-accent text-accent scale-105'
                                  : 'bg-surface border border-line text-ink-faint'
                            }`}
                          >
                            {done ? <Check className="w-4 h-4 stroke-[3]" /> : stepNum}
                          </div>
                          {sIdx < currentPlanExercise.targetSets - 1 && (
                            <div className="flex-1 h-1 rounded-full bg-line-strong overflow-hidden min-w-[8px]">
                              <div
                                className={`h-full rounded-full bg-accent transition-all duration-300 ${
                                  done ? 'w-full' : 'w-0'
                                }`}
                              />
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                  {(currentPlanExercise.targetRepsLabel || currentPlanExercise.technique) && (
                    <p className="text-xs text-ink-muted">
                      {currentPlanExercise.targetRepsLabel ? (
                        <>
                          Alvo: <span className="font-mono text-ink">{currentPlanExercise.targetRepsLabel}</span>
                          {' · '}
                        </>
                      ) : null}
                      Descanso: <span className="font-mono text-ink">{currentPlanExercise.restSec}s</span>
                      {currentPlanExercise.technique ? (
                        <>
                          {' · '}Técnica: <span className="font-semibold text-accent-2">{currentPlanExercise.technique}</span>
                        </>
                      ) : null}
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs text-ink-muted">Grupo muscular</label>
                  <select className={inputCls} value={muscleGroup} onChange={(e) => setMuscleGroup(e.target.value)}>
                    {MUSCLE_GROUPS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-ink-muted">Escolher exercício de {muscleGroup} (opcional)</label>
                  <select
                    className={inputCls}
                    value={getExercisesForMuscle(muscleGroup).includes(exerciseName) ? exerciseName : ''}
                    onChange={(e) => {
                      if (e.target.value) setExerciseName(e.target.value);
                    }}
                  >
                    <option value="">Selecionar da lista...</option>
                    {getExercisesForMuscle(muscleGroup).map((ex) => (
                      <option key={ex} value={ex}>
                        {ex}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-ink-muted">Exercício (pode digitar ou editar)</label>
                  <input
                    className={inputCls}
                    value={exerciseName}
                    onChange={(e) => setExerciseName(e.target.value)}
                    placeholder="Ex: Supino reto"
                    maxLength={100}
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs text-ink-muted">Peso (kg)</label>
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
                    <label className="text-xs text-ink-muted">Repetições</label>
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
                    <label className="text-xs text-ink-muted">Descanso (seg)</label>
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
                    <label className="text-xs text-ink-muted">Esforço (RPE 1–10)</label>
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
                <label className="flex items-center gap-2.5 text-xs text-ink-soft cursor-pointer py-1">
                  <input
                    type="checkbox"
                    checked={toFailure}
                    onChange={(e) => setToFailure(e.target.checked)}
                    className="accent-[#FF8F5E] w-4 h-4"
                  />
                  Chegou até a falha muscular
                </label>
                <div className="space-y-1">
                  <label className="text-xs text-ink-muted">Observações (opcional)</label>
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
                className="w-full h-12 rounded-2xl bg-accent text-accent-ink font-bold text-sm flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.99] transition disabled:opacity-60"
              >
                {savingSet ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : currentPlanExercise && todaySetsForActive + 1 === currentPlanExercise.targetSets ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                {currentPlanExercise
                  ? todaySetsForActive >= currentPlanExercise.targetSets
                    ? `Registrar série extra (#${todaySetsForActive + 1})`
                    : todaySetsForActive + 1 === currentPlanExercise.targetSets
                      ? `Concluir exercício (${currentPlanExercise.targetSets}/${currentPlanExercise.targetSets})`
                      : `Registrar série ${todaySetsForActive + 1} de ${currentPlanExercise.targetSets}`
                  : `Registrar série #${todaySetsForActive + 1}`}
              </button>
            </form>

            {/* Animated Exercise Movement + Muscle Anatomy Card */}
            <div className="bg-surface rounded-3xl p-5 border border-line space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <p className="text-xs font-semibold text-accent">Execução animada</p>
                  <p className="text-sm font-bold text-ink truncate">{exerciseName || muscleGroup}</p>
                  <p className="text-xs text-ink-muted leading-relaxed">
                    Controle a descida, mantenha postura estável e suba com firmeza.
                  </p>
                </div>
                <ExerciseAnimation exerciseName={exerciseName} muscleGroup={muscleGroup} size="md" />
              </div>

              <div className="pt-3 border-t border-line flex items-center gap-4">
                <MuscleAnatomySvg muscleGroup={muscleGroup} />
                <div className="space-y-1 min-w-0">
                  <p className="text-xs font-semibold text-accent-2">Músculo alvo</p>
                  <p className="text-sm font-bold">{muscleGroup}</p>
                  <p className="text-xs text-ink-muted leading-relaxed">
                    Aumente a carga apenas ao atingir o topo das repetições com boa técnica.
                  </p>
                </div>
              </div>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* --- SUBTAB 2: AI TRAINER PROGRAMS & ANNUAL ROADMAP --- */}
      {subTab === 'programs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div ref={builderCardRef} className="lg:col-span-5 bg-surface rounded-3xl p-5 border border-line space-y-4">
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-elevated rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setEditingPlan(null);
                  setBuilderMode('ai');
                }}
                className={`py-2 px-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                  builderMode === 'ai' ? 'bg-accent text-accent-ink' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Montar com IA
              </button>
              <button
                type="button"
                onClick={() => setBuilderMode('custom')}
                className={`py-2 px-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                  builderMode === 'custom' ? 'bg-accent text-accent-ink' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Dumbbell className="w-3.5 h-3.5" />
                {editingPlan ? 'Editando treino' : 'Criar meu treino'}
              </button>
            </div>

            {builderMode === 'custom' ? (
              <div className="space-y-3">
                <div className="space-y-1">
                  <h3 className="text-lg font-bold">
                    {editingPlan ? 'Editar plano de treino' : 'Criar treino personalizado'}
                  </h3>
                  <p className="text-xs text-ink-muted leading-relaxed">
                    {editingPlan
                      ? 'Adicione exercícios que faltaram, altere séries, descanso ou técnicas e salve no mesmo plano.'
                      : 'Escolha exercícios por categoria ou digite o nome, defina séries, repetições, descanso e técnicas.'}
                  </p>
                </div>
                <CustomWorkoutBuilder
                  key={editingPlan?.id || 'new'}
                  muscleGroups={MUSCLE_GROUPS}
                  initialPlan={editingPlan}
                  onCancelEdit={() => setEditingPlan(null)}
                  onSave={async (custom) => {
                    if (editingPlan) {
                      await onUpdatePlan(editingPlan.id, {
                        name: custom.name,
                        splitType: custom.splitType,
                        summary: custom.summary,
                        scheduleText: custom.scheduleText,
                        deloadNote: custom.deloadNote,
                        durationWeeks: custom.durationWeeks,
                      });
                      setEditingPlan(null);
                      initializedPlanRef.current = '';
                      return;
                    }
                    const nextOrder = plans.reduce((max, p) => Math.max(max, p.phaseOrder || 0), 0) + 1;
                    const makeActive = custom.activateNow || !timeline.active;
                    const newId = await onAddPlan({
                      name: custom.name,
                      splitType: custom.splitType,
                      goal: profile.goal,
                      summary: custom.summary,
                      scheduleText: custom.scheduleText,
                      deloadNote: custom.deloadNote,
                      durationWeeks: custom.durationWeeks,
                      phaseOrder: nextOrder,
                      startDate: makeActive ? today : undefined,
                      planStatus: makeActive ? 'active' : 'upcoming',
                      isActive: makeActive,
                    });
                    if (custom.activateNow && newId) {
                      await onActivatePlan(newId);
                      initializedPlanRef.current = '';
                      setSubTab('logger');
                    }
                  }}
                />
              </div>
            ) : (
              <>
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-accent inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" /> Personal Trainer IA
                  </p>
                  <h3 className="text-lg font-bold">Montar plano estruturado</h3>
                  <p className="text-xs text-ink-muted leading-relaxed">
                    Gere um ciclo anual em fases sequenciais por semanas ou apenas uma fase nova.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 p-1 bg-elevated rounded-xl">
                  <button
                    type="button"
                    onClick={() => setPlanMode('annual')}
                    className={`py-2 px-2 rounded-lg text-xs font-bold transition ${
                      planMode === 'annual' ? 'bg-accent text-accent-ink' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    Plano anual (4 fases)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlanMode('single')}
                    className={`py-2 px-2 rounded-lg text-xs font-bold transition ${
                      planMode === 'single' ? 'bg-accent text-accent-ink' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    Fase única
                  </button>
                </div>

                <div className="space-y-2">
                  <label className="text-xs text-ink-muted">Divisão de treinamento</label>
                  <div className="grid grid-cols-3 gap-2">
                    {SPLIT_OPTIONS.map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => setSplitType(sp)}
                        className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition whitespace-nowrap ${
                          splitType === sp
                            ? 'bg-accent text-accent-ink border-accent'
                            : 'bg-elevated text-ink-soft border-line'
                        }`}
                      >
                        {sp}
                      </button>
                    ))}
                  </div>
                </div>

                {planMode === 'single' && (
                  <div className="space-y-1">
                    <label className="text-xs text-ink-muted">Duração da fase (semanas)</label>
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
                  <label className="text-xs text-ink-muted">Pausa recente ou observação (opcional)</label>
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
                  className="w-full h-11 rounded-2xl bg-accent text-accent-ink font-bold text-sm flex items-center justify-center gap-2 hover:brightness-105 transition disabled:opacity-60"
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
              </>
            )}
          </div>

          <div className="lg:col-span-7 space-y-5">
            {plans.length === 0 ? (
              <div className="bg-surface rounded-3xl p-8 border border-line text-center space-y-2">
                <Calendar className="w-7 h-7 text-ink-faint mx-auto" />
                <p className="text-sm text-ink-muted">
                  Nenhum programa salvo ainda. Gere um plano anual em fases ou uma fase única ao lado.
                </p>
              </div>
            ) : (
              <>
                {timeline.totalWeeks > 0 && (
                  <div className="bg-surface rounded-2xl p-4 border border-line flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-2 font-semibold text-ink">
                      <Layers className="w-4 h-4 text-accent" />
                      Ciclo planejado: {timeline.items.length} {timeline.items.length === 1 ? 'fase' : 'fases'}
                    </span>
                    <span className="font-mono text-accent font-bold">
                      {timeline.totalWeeks} semanas no total
                    </span>
                  </div>
                )}

                {timeline.active && (
                  <div className="space-y-3">
                    <h3 className="text-sm font-bold text-accent">Plano atual</h3>
                    {renderPlanCard(timeline.active, true)}
                  </div>
                )}

                {timeline.upcoming.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-sm font-bold text-accent-2">
                      Próximos planos na sequência ({timeline.upcoming.length})
                    </h3>
                    {timeline.upcoming.map((item) => renderPlanCard(item, false))}
                  </div>
                )}

                {timeline.completed.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-sm font-bold text-ink-muted">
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
