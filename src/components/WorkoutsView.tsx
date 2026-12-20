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
} from 'lucide-react';
import type { UserProfile, WorkoutPlan, WorkoutSession, WorkoutSet } from '../types';
import { getTodayIso, IMAGES } from '../types';
import { analyzeWorkoutsWithAi, generateTrainerProgram } from '../lib/aiApi';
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
  onDeletePlan,
}: WorkoutsViewProps) {
  const [subTab, setSubTab] = useState<'logger' | 'history' | 'programs'>('logger');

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
  const [breakNote, setBreakNote] = useState('');
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [planError, setPlanError] = useState('');

  const today = getTodayIso();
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
      const res = await generateTrainerProgram(profile, splitType, breakNote);
      await onAddPlan({
        name: res.name || `Programa ${splitType}`,
        splitType: res.splitType || splitType,
        goal: profile.goal,
        summary: res.summary,
        scheduleText: res.scheduleText,
        deloadNote: res.deloadNote,
        isActive: true,
      });
      setBreakNote('');
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Erro ao gerar programa.');
    } finally {
      setGeneratingPlan(false);
    }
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

      {/* --- SUBTAB 3: AI TRAINER PROGRAMS --- */}
      {subTab === 'programs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 bg-[#13171D] rounded-3xl p-5 border border-white/5 space-y-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#C8F135] inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Personal Trainer IA
              </p>
              <h3 className="text-lg font-bold">Montar programa completo</h3>
              <p className="text-xs text-[#8E99A8]">
                Respeita seu objetivo, equipamentos, frequência e limitações físicas informadas no perfil.
              </p>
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

            <div className="space-y-1">
              <label className="text-xs text-[#9AA4B2]">Pausa recente ou necessidade de deload (opcional)</label>
              <textarea
                rows={3}
                className={inputCls}
                placeholder="Ex: Fiquei 2 semanas sem treinar por viagem e quero retornar com segurança."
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
              {isOnline ? `Gerar programa ${splitType}` : 'Conecte à internet para gerar com IA'}
            </button>
          </div>

          <div className="lg:col-span-7 space-y-4">
            {plans.length === 0 ? (
              <div className="bg-[#13171D] rounded-3xl p-8 border border-white/5 text-center space-y-2">
                <Calendar className="w-7 h-7 text-[#6F7A88] mx-auto" />
                <p className="text-sm text-[#9AA4B2]">Nenhum programa salvo ainda. Gere uma divisão personalizada ao lado.</p>
              </div>
            ) : (
              plans.map((p) => (
                <div key={p.id} className="bg-[#13171D] rounded-3xl p-5 border border-white/5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#C8F135] font-medium">Divisão {p.splitType}</p>
                      <h4 className="text-lg font-bold">{p.name}</h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeletePlan(p.id)}
                      className="p-2 text-[#7D8794] hover:text-[#FF5C5C] transition"
                      aria-label="Excluir programa"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  {p.summary && <p className="text-xs text-[#CBD3DE] leading-relaxed">{p.summary}</p>}
                  <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-[#DCE2EA] bg-[#1A1F27] rounded-2xl p-4 border border-white/5 leading-relaxed">
                    {p.scheduleText}
                  </pre>
                  {p.deloadNote && (
                    <p className="text-xs text-[#FF8F5E] bg-[#FF8F5E]/10 rounded-xl p-3 border border-[#FF8F5E]/20">
                      <strong>Deload & segurança:</strong> {p.deloadNote}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
