import React, { useState, useEffect } from 'react';
import { Plus, Trash2, ChevronUp, ChevronDown, Clock, Dumbbell, Check, Loader2, X } from 'lucide-react';
import type { WorkoutPlan } from '../types';
import { parsePlanWorkoutDays } from '../lib/planUtils';
import { getExercisesForMuscle } from '../lib/exerciseCatalog';
import { ExerciseAnimation } from './ExerciseAnimation';

export const TECHNIQUE_OPTIONS = [
  'Tradicional',
  'Rest-Pause',
  'Drop-Set',
  'Bi-Set',
  'Tri-Set',
  'Super-Set',
  'Myo-Reps',
  'Isometria',
  'Pirâmide',
  'FST-7',
  'Cluster Set',
  'Outro',
] as const;

const REST_PRESETS = [45, 60, 90, 120, 180];
const DAY_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const CUSTOM_SPLITS = ['Único', 'AB', 'ABC', 'ABCD', 'ABCDE', 'Full Body', 'Upper / Lower'];

export interface CustomExerciseDraft {
  id: string;
  name: string;
  muscleGroup: string;
  sets: number;
  reps: string;
  restSec: number;
  technique: string;
  customTechnique: string;
  note: string;
}

interface CustomDayDraft {
  id: string;
  label: string;
  exercises: CustomExerciseDraft[];
}

interface CustomWorkoutBuilderProps {
  muscleGroups: string[];
  initialPlan?: WorkoutPlan | null;
  onCancelEdit?: () => void;
  onSave: (plan: {
    name: string;
    splitType: string;
    durationWeeks: number;
    summary: string;
    scheduleText: string;
    deloadNote: string;
    activateNow: boolean;
  }) => Promise<void>;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function createEmptyExercise(defaultMuscle = 'Peito'): CustomExerciseDraft {
  return {
    id: makeId('ex'),
    name: '',
    muscleGroup: defaultMuscle,
    sets: 3,
    reps: '8-12',
    restSec: 90,
    technique: 'Tradicional',
    customTechnique: '',
    note: '',
  };
}

function parseInitialPlanState(plan: WorkoutPlan, muscleGroups: string[]) {
  const durationMatch = plan.scheduleText.match(/~?\s*(\d{2,3})\s*min/i);
  const parsedMinutes = durationMatch ? Math.max(10, Math.min(240, Number(durationMatch[1]))) : 50;
  const parsedDays = parsePlanWorkoutDays(plan.scheduleText);

  const days: CustomDayDraft[] =
    parsedDays.length > 0
      ? parsedDays.map((day, idx) => ({
          id: makeId(`day_${idx}`),
          label: day.shortLabel || day.title || `Treino ${DAY_LETTERS[idx] || idx + 1}`,
          exercises: day.exercises.map((ex) => {
            const safeMuscle = muscleGroups.includes(ex.muscleGroup)
              ? ex.muscleGroup
              : muscleGroups[0] || 'Peito';
            const rawTech = (ex.technique || '').trim();
            const isKnownTech = TECHNIQUE_OPTIONS.some(
              (opt) => opt.toLowerCase() === rawTech.toLowerCase(),
            );
            const matchedTech = isKnownTech
              ? TECHNIQUE_OPTIONS.find((opt) => opt.toLowerCase() === rawTech.toLowerCase()) || 'Tradicional'
              : rawTech
                ? 'Outro'
                : 'Tradicional';
            const noteMatch = ex.details.match(/\(([^)]{2,80})\)\s*$/);
            const cleanReps = ex.targetRepsLabel
              ? ex.targetRepsLabel.replace(/\s*reps?$/i, '').replace(/–/g, '-').trim()
              : String(ex.suggestedReps || '10');

            return {
              id: makeId('ex'),
              name: ex.name,
              muscleGroup: safeMuscle,
              sets: ex.targetSets || 3,
              reps: cleanReps,
              restSec: ex.restSec || 90,
              technique: matchedTech,
              customTechnique: matchedTech === 'Outro' ? rawTech : '',
              note: noteMatch ? noteMatch[1].trim() : '',
            };
          }),
        }))
      : [
          {
            id: makeId('day'),
            label: 'Treino A',
            exercises: [createEmptyExercise(muscleGroups[0] || 'Peito')],
          },
        ];

  const cleanDeload = plan.deloadNote
    ? plan.deloadNote.replace(/^Observa[cç][oõ]es do atleta:\s*/i, '').trim()
    : '';

  return {
    planName: plan.name || '',
    splitType: CUSTOM_SPLITS.includes(plan.splitType) ? plan.splitType : 'ABC',
    sessionDurationMin: parsedMinutes,
    durationWeeks: plan.durationWeeks || 8,
    extraNotes: cleanDeload.startsWith('Mantenha execução controlada') ? '' : cleanDeload,
    days,
  };
}

function formatDayScheduleText(
  days: CustomDayDraft[],
  sessionDurationMin: number,
  extraNotes: string,
): string {
  const blocks: string[] = [];
  const introLines = [
    `Treino personalizado · Tempo estimado: ${sessionDurationMin} min por sessão.`,
  ];
  if (extraNotes.trim()) {
    introLines.push(extraNotes.trim());
  }
  blocks.push(`ORGANIZAÇÃO:\n${introLines.join(' ')}`);

  days.forEach((day, idx) => {
    const cleanExercises = day.exercises.filter((ex) => ex.name.trim().length >= 2);
    if (cleanExercises.length === 0) return;

    const muscles = Array.from(new Set(cleanExercises.map((e) => e.muscleGroup))).join(', ');
    const heading = day.label.trim() || `Treino ${DAY_LETTERS[idx] || idx + 1}`;
    const safeHeading = /treino|dia|sess[aã]o|upper|lower|push|pull|legs|full\s*body/i.test(heading)
      ? heading
      : `Treino ${DAY_LETTERS[idx] || idx + 1} — ${heading}`;

    const lines = cleanExercises.map((ex, eIdx) => {
      const repsLabel = ex.reps.trim() || '10-12';
      const repsText = /rep|falha|s\b|seg|min/i.test(repsLabel) ? repsLabel : `${repsLabel} reps`;
      const tech =
        ex.technique === 'Outro'
          ? ex.customTechnique.trim()
          : ex.technique && ex.technique !== 'Tradicional'
            ? ex.technique
            : '';
      const noteText = ex.note.trim();
      const parts = [
        `${ex.sets}x${repsText}`,
        `descanso ${Math.max(0, Math.round(ex.restSec || 0))}s`,
      ];
      let line = `${eIdx + 1}. ${ex.name.trim()}: ${parts.join(', ')}`;
      if (tech) line += ` — ${tech}`;
      if (noteText) line += ` (${noteText})`;
      return line;
    });

    blocks.push(`${safeHeading} (${muscles} · ~${sessionDurationMin} min):\n${lines.join('\n')}`);
  });

  return blocks.join('\n\n').slice(0, 3900);
}

export function CustomWorkoutBuilder({
  muscleGroups,
  initialPlan,
  onCancelEdit,
  onSave,
}: CustomWorkoutBuilderProps) {
  const isEditing = Boolean(initialPlan);
  const [planName, setPlanName] = useState('');
  const [splitType, setSplitType] = useState('ABC');
  const [sessionDurationMin, setSessionDurationMin] = useState(50);
  const [durationWeeks, setDurationWeeks] = useState(8);
  const [extraNotes, setExtraNotes] = useState('');
  const [activateNow, setActivateNow] = useState(true);
  const [days, setDays] = useState<CustomDayDraft[]>([
    {
      id: makeId('day'),
      label: 'Treino A',
      exercises: [createEmptyExercise(muscleGroups[0] || 'Peito')],
    },
  ]);
  const [activeDayIdx, setActiveDayIdx] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (initialPlan) {
      const hydrated = parseInitialPlanState(initialPlan, muscleGroups);
      setPlanName(hydrated.planName);
      setSplitType(hydrated.splitType);
      setSessionDurationMin(hydrated.sessionDurationMin);
      setDurationWeeks(hydrated.durationWeeks);
      setExtraNotes(hydrated.extraNotes);
      setDays(hydrated.days);
      setActiveDayIdx(0);
      setError('');
    }
  }, [initialPlan, muscleGroups]);

  const safeDayIdx = Math.min(activeDayIdx, days.length - 1);
  const activeDay = days[safeDayIdx];

  const updateDay = (dayIdx: number, updater: (day: CustomDayDraft) => CustomDayDraft) => {
    setDays((prev) => prev.map((d, i) => (i === dayIdx ? updater(d) : d)));
  };

  const addDay = () => {
    const nextLetter = DAY_LETTERS[days.length] || String(days.length + 1);
    const nextDay: CustomDayDraft = {
      id: makeId('day'),
      label: `Treino ${nextLetter}`,
      exercises: [createEmptyExercise(muscleGroups[days.length % muscleGroups.length] || 'Costas')],
    };
    setDays((prev) => [...prev, nextDay]);
    setActiveDayIdx(days.length);
  };

  const removeDay = (dayIdx: number) => {
    if (days.length <= 1) return;
    setDays((prev) => prev.filter((_, i) => i !== dayIdx));
    setActiveDayIdx((prev) => Math.max(0, prev >= dayIdx ? prev - 1 : prev));
  };

  const addExercise = () => {
    const lastMuscle = activeDay.exercises[activeDay.exercises.length - 1]?.muscleGroup || muscleGroups[0] || 'Peito';
    updateDay(safeDayIdx, (day) => ({
      ...day,
      exercises: [...day.exercises, createEmptyExercise(lastMuscle)],
    }));
  };

  const updateExercise = (exId: string, patch: Partial<CustomExerciseDraft>) => {
    updateDay(safeDayIdx, (day) => ({
      ...day,
      exercises: day.exercises.map((ex) => (ex.id === exId ? { ...ex, ...patch } : ex)),
    }));
  };

  const removeExercise = (exId: string) => {
    updateDay(safeDayIdx, (day) => ({
      ...day,
      exercises: day.exercises.length > 1 ? day.exercises.filter((ex) => ex.id !== exId) : day.exercises,
    }));
  };

  const moveExercise = (idx: number, direction: -1 | 1) => {
    updateDay(safeDayIdx, (day) => {
      const target = idx + direction;
      if (target < 0 || target >= day.exercises.length) return day;
      const next = [...day.exercises];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...day, exercises: next };
    });
  };

  const totalExercisesCount = days.reduce(
    (sum, d) => sum + d.exercises.filter((ex) => ex.name.trim().length >= 2).length,
    0,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (planName.trim().length < 2) {
      setError('Dê um nome para o seu treino (ex: Hipertrofia ABC).');
      return;
    }
    if (totalExercisesCount === 0) {
      setError('Adicione pelo menos 1 exercício com nome.');
      return;
    }

    const safeMinutes = Math.max(10, Math.min(240, Math.round(sessionDurationMin || 50)));
    const safeWeeks = Math.max(1, Math.min(104, Math.round(durationWeeks || 8)));
    const scheduleText = formatDayScheduleText(days, safeMinutes, extraNotes);
    const activeDaysCount = days.filter((d) => d.exercises.some((ex) => ex.name.trim().length >= 2)).length;
    const summary = `Treino personalizado (${activeDaysCount} ${activeDaysCount === 1 ? 'dia' : 'dias'} · ${totalExercisesCount} ${totalExercisesCount === 1 ? 'exercício' : 'exercícios'} · ~${safeMinutes} min por sessão).`;

    setSaving(true);
    try {
      await onSave({
        name: planName.trim().slice(0, 120),
        splitType,
        durationWeeks: safeWeeks,
        summary,
        scheduleText,
        deloadNote: extraNotes.trim()
          ? `Observações do atleta: ${extraNotes.trim().slice(0, 260)}`
          : 'Mantenha execução controlada e considere reduzir o volume em 30–40% se sentir fadiga acumulada.',
        activateNow,
      });
      if (!isEditing) {
        setPlanName('');
        setExtraNotes('');
        setDays([
          {
            id: makeId('day'),
            label: 'Treino A',
            exercises: [createEmptyExercise(muscleGroups[0] || 'Peito')],
          },
        ]);
        setActiveDayIdx(0);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar seu treino.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full bg-elevated border border-line rounded-xl px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:outline-none focus:border-accent';
  const compactInputCls =
    'w-full bg-surface border border-line rounded-xl px-2.5 py-2 text-xs sm:text-sm text-ink placeholder:text-ink-faint focus:outline-none focus:border-accent';

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {isEditing && (
        <div className="bg-accent/10 border border-accent/30 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="text-ink font-medium truncate">
            Editando: <strong className="text-accent">{initialPlan?.name}</strong>
          </span>
          {onCancelEdit && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="p-1 rounded-lg text-ink-soft hover:text-ink shrink-0 inline-flex items-center gap-1"
              aria-label="Cancelar edição"
            >
              <X className="w-3.5 h-3.5" /> Cancelar
            </button>
          )}
        </div>
      )}

      <div className="space-y-3">
        <div className="space-y-1">
          <label className="text-xs text-ink-muted">Nome do treino</label>
          <input
            type="text"
            className={inputCls}
            placeholder="Ex: Meu ABC Hipertrofia ou Peito e Tríceps"
            value={planName}
            onChange={(e) => setPlanName(e.target.value)}
            maxLength={100}
            required
          />
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="space-y-1">
            <label className="text-xs text-ink-muted">Divisão</label>
            <select
              className={inputCls}
              value={splitType}
              onChange={(e) => setSplitType(e.target.value)}
            >
              {CUSTOM_SPLITS.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-ink-muted inline-flex items-center gap-1">
              <Clock className="w-3 h-3" /> Tempo (min)
            </label>
            <input
              type="number"
              min={10}
              max={240}
              className={`${inputCls} font-mono tabular-nums`}
              value={sessionDurationMin}
              onChange={(e) => setSessionDurationMin(Number(e.target.value))}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-ink-muted">Semanas</label>
            <input
              type="number"
              min={1}
              max={104}
              className={`${inputCls} font-mono tabular-nums`}
              value={durationWeeks}
              onChange={(e) => setDurationWeeks(Number(e.target.value))}
            />
          </div>
        </div>
      </div>

      {/* Days Tabs */}
      <div className="space-y-2.5 pt-1 border-t border-line">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs font-semibold text-ink-soft">Dias e exercícios</span>
          {days.length < 6 && (
            <button
              type="button"
              onClick={addDay}
              className="text-xs font-semibold text-accent inline-flex items-center gap-1 hover:underline"
            >
              <Plus className="w-3.5 h-3.5" /> Adicionar dia
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {days.map((d, idx) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setActiveDayIdx(idx)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition shrink-0 ${
                idx === safeDayIdx
                  ? 'bg-accent text-accent-ink'
                  : 'bg-elevated border border-line text-ink-muted hover:text-ink'
              }`}
            >
              {d.label.trim() || `Dia ${idx + 1}`}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            className={inputCls}
            placeholder="Nome deste dia (ex: Treino A — Peito e Ombro)"
            value={activeDay.label}
            onChange={(e) => updateDay(safeDayIdx, (d) => ({ ...d, label: e.target.value }))}
            maxLength={60}
          />
          {days.length > 1 && (
            <button
              type="button"
              onClick={() => removeDay(safeDayIdx)}
              className="p-2.5 rounded-xl bg-elevated border border-line text-ink-faint hover:text-[#FF5C5C] shrink-0"
              aria-label="Remover dia"
              title="Remover este dia"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Exercise Cards */}
      <div className="space-y-3">
        {activeDay.exercises.map((ex, idx) => {
          const suggestions = getExercisesForMuscle(ex.muscleGroup);
          const selectedPreset = suggestions.includes(ex.name) ? ex.name : '';

          return (
            <div key={ex.id} className="bg-elevated rounded-2xl p-3.5 border border-line space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-accent">
                  <Dumbbell className="w-3.5 h-3.5" />
                  Exercício {idx + 1}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveExercise(idx, -1)}
                    disabled={idx === 0}
                    className="p-1 rounded-lg text-ink-faint hover:text-ink disabled:opacity-30"
                    aria-label="Mover para cima"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveExercise(idx, 1)}
                    disabled={idx === activeDay.exercises.length - 1}
                    className="p-1 rounded-lg text-ink-faint hover:text-ink disabled:opacity-30"
                    aria-label="Mover para baixo"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                  {activeDay.exercises.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeExercise(ex.id)}
                      className="p-1 rounded-lg text-ink-faint hover:text-[#FF5C5C]"
                      aria-label="Remover exercício"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Muscle category + quick exercise selector + editable name */}
              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <div className="sm:col-span-5">
                    <label className="text-[11px] text-ink-muted block mb-0.5">Parte do corpo</label>
                    <select
                      className={compactInputCls}
                      value={ex.muscleGroup}
                      onChange={(e) => {
                        const nextMuscle = e.target.value;
                        updateExercise(ex.id, { muscleGroup: nextMuscle });
                      }}
                      aria-label="Grupo muscular"
                    >
                      {muscleGroups.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-7">
                    <label className="text-[11px] text-ink-muted block mb-0.5">
                      Escolher exercício de {ex.muscleGroup}
                    </label>
                    <select
                      className={compactInputCls}
                      value={selectedPreset}
                      onChange={(e) => {
                        if (e.target.value) {
                          updateExercise(ex.id, { name: e.target.value });
                        }
                      }}
                      aria-label={`Lista de exercícios de ${ex.muscleGroup}`}
                    >
                      <option value="">Selecionar da lista...</option>
                      {suggestions.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] text-ink-muted block mb-0.5">
                    Nome do exercício (pode digitar ou editar)
                  </label>
                  <input
                    type="text"
                    className={compactInputCls}
                    placeholder="Ex: Supino reto com halteres"
                    value={ex.name}
                    onChange={(e) => updateExercise(ex.id, { name: e.target.value })}
                    maxLength={90}
                  />
                </div>

                {/* Live Animated Exercise Preview */}
                <ExerciseAnimation exerciseName={ex.name} muscleGroup={ex.muscleGroup} size="sm" />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-0.5">
                  <label className="text-[11px] text-ink-muted">Séries</label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    className={`${compactInputCls} font-mono tabular-nums`}
                    value={ex.sets}
                    onChange={(e) => updateExercise(ex.id, { sets: Number(e.target.value) })}
                  />
                </div>
                <div className="space-y-0.5">
                  <label className="text-[11px] text-ink-muted">Repetições</label>
                  <input
                    type="text"
                    className={`${compactInputCls} font-mono tabular-nums`}
                    placeholder="8-12"
                    value={ex.reps}
                    onChange={(e) => updateExercise(ex.id, { reps: e.target.value })}
                    maxLength={24}
                  />
                </div>
                <div className="space-y-0.5">
                  <label className="text-[11px] text-ink-muted">Descanso (s)</label>
                  <input
                    type="number"
                    min={0}
                    max={600}
                    className={`${compactInputCls} font-mono tabular-nums`}
                    value={ex.restSec}
                    onChange={(e) => updateExercise(ex.id, { restSec: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-ink-faint">Descanso rápido:</span>
                {REST_PRESETS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => updateExercise(ex.id, { restSec: sec })}
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-mono tabular-nums border transition ${
                      ex.restSec === sec
                        ? 'bg-accent/15 border-accent/50 text-accent font-bold'
                        : 'bg-surface border-line text-ink-muted hover:text-ink'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="space-y-0.5">
                  <label className="text-[11px] text-ink-muted">Tipo / técnica</label>
                  <select
                    className={compactInputCls}
                    value={ex.technique}
                    onChange={(e) => updateExercise(ex.id, { technique: e.target.value })}
                  >
                    {TECHNIQUE_OPTIONS.map((tech) => (
                      <option key={tech} value={tech}>
                        {tech}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-0.5">
                  <label className="text-[11px] text-ink-muted">
                    {ex.technique === 'Outro' ? 'Qual técnica?' : 'Observação (opcional)'}
                  </label>
                  {ex.technique === 'Outro' ? (
                    <input
                      type="text"
                      className={compactInputCls}
                      placeholder="Ex: Pré-exaustão, Negativa"
                      value={ex.customTechnique}
                      onChange={(e) => updateExercise(ex.id, { customTechnique: e.target.value })}
                      maxLength={40}
                    />
                  ) : (
                    <input
                      type="text"
                      className={compactInputCls}
                      placeholder="Ex: pausa embaixo, drop na última"
                      value={ex.note}
                      onChange={(e) => updateExercise(ex.id, { note: e.target.value })}
                      maxLength={80}
                    />
                  )}
                </div>
              </div>

              {ex.technique === 'Outro' && (
                <input
                  type="text"
                  className={compactInputCls}
                  placeholder="Observação opcional (ex: controlar descida em 3s)"
                  value={ex.note}
                  onChange={(e) => updateExercise(ex.id, { note: e.target.value })}
                  maxLength={80}
                />
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={addExercise}
          className="w-full py-2.5 rounded-xl bg-elevated border border-dashed border-line-strong text-xs font-semibold text-accent inline-flex items-center justify-center gap-1.5 hover:bg-elevated-hover transition"
        >
          <Plus className="w-4 h-4" /> Adicionar exercício em {activeDay.label || 'este dia'}
        </button>
      </div>

      <div className="space-y-1">
        <label className="text-xs text-ink-muted">Observações gerais do treino (opcional)</label>
        <textarea
          rows={2}
          className={inputCls}
          placeholder="Ex: Aquecer 5 min antes, focar em amplitude completa."
          value={extraNotes}
          onChange={(e) => setExtraNotes(e.target.value)}
          maxLength={250}
        />
      </div>

      {!isEditing && (
        <label className="flex items-center gap-2.5 text-xs text-ink-soft cursor-pointer">
          <input
            type="checkbox"
            checked={activateNow}
            onChange={(e) => setActivateNow(e.target.checked)}
            className="accent-[var(--ms-accent)] w-4 h-4"
          />
          Ativar este treino agora na aba Séries
        </label>
      )}

      {error && <p className="text-xs text-[#FF8A8A]">{error}</p>}

      <div className="flex items-center gap-2">
        {isEditing && onCancelEdit && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="h-11 px-4 rounded-2xl bg-elevated border border-line text-ink-soft font-semibold text-sm hover:text-ink transition"
          >
            Cancelar
          </button>
        )}
        <button
          type="submit"
          disabled={saving}
          className="flex-1 h-11 rounded-2xl bg-accent text-accent-ink font-bold text-sm flex items-center justify-center gap-2 hover:brightness-105 transition disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4 stroke-[2.5]" />}
          {saving
            ? 'Salvando...'
            : isEditing
              ? 'Salvar alterações do plano'
              : 'Salvar meu treino'}
        </button>
      </div>
    </form>
  );
}

export type SavedCustomPlan = Pick<WorkoutPlan, 'name' | 'splitType' | 'durationWeeks' | 'summary' | 'scheduleText' | 'deloadNote'>;
