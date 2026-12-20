import React, { useState, useMemo } from 'react';
import { Dumbbell, Clock, Flame, Layers, Plus, Trash2, Loader2, Calendar } from 'lucide-react';
import type { BodyLog, UserProfile, WorkoutPlan, WorkoutSession, WorkoutSet } from '../types';
import { getTodayIso } from '../types';
import { buildPlanTimeline } from '../lib/planUtils';
import { AreaLineChart, MuscleDonutChart } from './Charts';

interface ProgressViewProps {
  profile: UserProfile;
  workouts: WorkoutSession[];
  sets: WorkoutSet[];
  plans: WorkoutPlan[];
  bodyLogs: BodyLog[];
  onAddBodyLog: (input: Omit<BodyLog, 'id' | 'ownerId' | 'createdAt'>) => Promise<string>;
  onDeleteBodyLog: (id: string) => Promise<void>;
}

const SLICE_COLORS = ['#C8F135', '#8EC924', '#FF8F5E', '#7AA2F7', '#5E6B7D'];

export function ProgressView({
  profile,
  workouts,
  sets,
  plans,
  bodyLogs,
  onAddBodyLog,
  onDeleteBodyLog,
}: ProgressViewProps) {
  const [date, setDate] = useState(getTodayIso());
  const [weightKg, setWeightKg] = useState(bodyLogs[0]?.weightKg ?? profile.currentWeightKg ?? 75);
  const [waistCm, setWaistCm] = useState('');
  const [chestCm, setChestCm] = useState('');
  const [armsCm, setArmsCm] = useState('');
  const [shouldersCm, setShouldersCm] = useState('');
  const [thighsCm, setThighsCm] = useState('');
  const [calvesCm, setCalvesCm] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const completedWorkouts = workouts.filter((w) => w.status === 'completed');
  const totalMinutes = completedWorkouts.reduce((s, w) => s + w.durationMin, 0);
  const totalKcal = completedWorkouts.reduce((s, w) => s + (w.estimatedKcal || 300), 0);
  const planTimeline = useMemo(
    () => buildPlanTimeline(plans, sets, workouts, getTodayIso()),
    [plans, sets, workouts],
  );

  const muscleSlices = useMemo(() => {
    const counts = new Map<string, number>();
    sets.forEach((s) => {
      counts.set(s.muscleGroup, (counts.get(s.muscleGroup) ?? 0) + 1);
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([label, value], i) => ({
        label,
        value,
        color: SLICE_COLORS[i % SLICE_COLORS.length],
      }));
  }, [sets]);

  const weightSeries = useMemo(() => {
    return [...bodyLogs]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14)
      .map((b) => ({
        label: `${b.date.slice(8, 10)}/${b.date.slice(5, 7)}`,
        value: Number(b.weightKg.toFixed(1)),
      }));
  }, [bodyLogs]);

  const weeklyAvgWeight = useMemo(() => {
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 6);
    const iso = `${weekAgo.getFullYear()}-${String(weekAgo.getMonth() + 1).padStart(2, '0')}-${String(weekAgo.getDate()).padStart(2, '0')}`;
    const recent = bodyLogs.filter((b) => b.date >= iso);
    if (recent.length === 0) return null;
    const avg = recent.reduce((s, b) => s + b.weightKg, 0) / recent.length;
    return { avg: avg.toFixed(1), count: recent.length };
  }, [bodyLogs]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onAddBodyLog({
        date,
        weightKg,
        waistCm: waistCm ? Number(waistCm) : undefined,
        chestCm: chestCm ? Number(chestCm) : undefined,
        armsCm: armsCm ? Number(armsCm) : undefined,
        shouldersCm: shouldersCm ? Number(shouldersCm) : undefined,
        thighsCm: thighsCm ? Number(thighsCm) : undefined,
        calvesCm: calvesCm ? Number(calvesCm) : undefined,
        notes,
      });
      setWaistCm('');
      setChestCm('');
      setArmsCm('');
      setShouldersCm('');
      setThighsCm('');
      setCalvesCm('');
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full bg-[#1A1F27] border border-white/10 rounded-xl px-3 py-2 text-sm text-[#F4F6F9] font-mono tabular-nums focus:outline-none focus:border-[#C8F135]';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Progresso e Evolução Corporal</h1>
        <p className="text-xs text-[#8E99A8] mt-1">
          Acompanhe foco muscular, volume de treino, médias semanais de peso e medidas corporais.
        </p>
      </div>

      {/* 4-Column Summary Strip (Screenshot 2 Progress inspired!) */}
      <div className="bg-[#13171D] rounded-3xl p-5 border border-white/5 grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Treinos', val: String(completedWorkouts.length), icon: Dumbbell, color: 'text-[#C8F135]' },
          { label: 'Tempo total', val: `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`, icon: Clock, color: 'text-[#CBD3DE]' },
          { label: 'Calorias est.', val: `${totalKcal}`, icon: Flame, color: 'text-[#FF8F5E]' },
          { label: 'Séries salvas', val: String(sets.length), icon: Layers, color: 'text-[#C8F135]' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="space-y-1 text-center sm:text-left">
              <Icon className={`w-4 h-4 ${item.color} mx-auto sm:mx-0`} />
              <p className="text-2xl font-extrabold font-mono tabular-nums">{item.val}</p>
              <p className="text-xs text-[#8E99A8]">{item.label}</p>
            </div>
          );
        })}
      </div>

      {/* Training Cycle / Annual Plan Progress */}
      {planTimeline.items.length > 0 && (
        <div className="bg-[#13171D] rounded-3xl p-5 sm:p-6 border border-white/5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold inline-flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#C8F135]" />
              Ciclo de treinamento
            </h2>
            <span className="text-xs font-mono text-[#C8F135]">
              {planTimeline.totalWeeks} semanas planejadas
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {planTimeline.items.map((item) => {
              const isAct = item.status === 'active';
              const isDone = item.status === 'completed';
              return (
                <div
                  key={item.plan.id}
                  className={`rounded-2xl p-4 border space-y-2 ${
                    isAct
                      ? 'bg-[#C8F135]/10 border-[#C8F135]/40'
                      : 'bg-[#1A1F27] border-white/5'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`font-bold ${
                        isAct ? 'text-[#C8F135]' : isDone ? 'text-[#8E99A8]' : 'text-[#FF8F5E]'
                      }`}
                    >
                      {isAct ? 'Atual' : isDone ? 'Concluído' : 'Próximo'}
                    </span>
                    <span className="font-mono text-[#8E99A8]">
                      Sem. {item.startWeek}–{item.endWeek}
                    </span>
                  </div>
                  <p className="text-sm font-bold leading-snug line-clamp-2">{item.plan.name}</p>
                  <p className="text-xs text-[#9AA4B2]">
                    {isAct && item.currentWeek
                      ? `Semana ${item.currentWeek}/${item.durationWeeks} · ${item.setsCount} séries`
                      : `${item.durationWeeks} semanas · Div. ${item.plan.splitType}`}
                  </p>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${isAct ? 'bg-[#C8F135]' : isDone ? 'bg-[#8E99A8]' : 'bg-white/15'}`}
                      style={{ width: `${item.progressPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-5">
          {/* Muscle Focus Donut Chart */}
          <div className="bg-[#13171D] rounded-3xl p-5 sm:p-6 border border-white/5 space-y-4">
            <h2 className="text-base font-bold">Foco muscular (por séries)</h2>
            <MuscleDonutChart slices={muscleSlices} />
          </div>

          {/* Body Weight & Weekly Average */}
          <div className="bg-[#13171D] rounded-3xl p-5 sm:p-6 border border-white/5 space-y-4">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <h2 className="text-base font-bold">Evolução de peso corporal</h2>
                <p className="text-xs text-[#8E99A8]">
                  Evite tirar conclusões por uma única pesagem; priorize a média semanal.
                </p>
              </div>
              {weeklyAvgWeight && (
                <div className="text-right">
                  <p className="text-[11px] text-[#8E99A8]">Média 7 dias ({weeklyAvgWeight.count} reg.)</p>
                  <p className="text-xl font-extrabold font-mono tabular-nums text-[#C8F135]">
                    {weeklyAvgWeight.avg} kg
                  </p>
                </div>
              )}
            </div>
            <AreaLineChart data={weightSeries} unit="kg" color="#C8F135" height={185} />
          </div>

          {/* History Table */}
          <div className="bg-[#13171D] rounded-3xl p-5 border border-white/5 space-y-3 overflow-x-auto">
            <h3 className="text-base font-bold">Histórico de medidas</h3>
            <table className="w-full text-left border-collapse min-w-[460px]">
              <thead>
                <tr className="text-[11px] text-[#7D8794] border-b border-white/5">
                  <th className="py-2 pr-2 font-medium">Data</th>
                  <th className="py-2 pr-2 font-medium">Peso</th>
                  <th className="py-2 pr-2 font-medium">Abd.</th>
                  <th className="py-2 pr-2 font-medium">Peito</th>
                  <th className="py-2 pr-2 font-medium">Braço</th>
                  <th className="py-2 text-right font-medium">Ação</th>
                </tr>
              </thead>
              <tbody>
                {bodyLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-xs text-[#7D8794]">
                      Nenhum registro corporal ainda.
                    </td>
                  </tr>
                ) : (
                  bodyLogs.map((b) => (
                    <tr key={b.id} className="border-b border-white/5 text-sm">
                      <td className="py-2.5 pr-2 font-mono text-xs text-[#8E99A8]">
                        {b.date.slice(8, 10)}/{b.date.slice(5, 7)}
                      </td>
                      <td className="py-2.5 pr-2 font-mono font-semibold">{b.weightKg.toFixed(1)} kg</td>
                      <td className="py-2.5 pr-2 font-mono text-xs text-[#CBD3DE]">{b.waistCm ? `${b.waistCm} cm` : '-'}</td>
                      <td className="py-2.5 pr-2 font-mono text-xs text-[#CBD3DE]">{b.chestCm ? `${b.chestCm} cm` : '-'}</td>
                      <td className="py-2.5 pr-2 font-mono text-xs text-[#CBD3DE]">{b.armsCm ? `${b.armsCm} cm` : '-'}</td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteBodyLog(b.id)}
                          className="p-1 text-[#7D8794] hover:text-[#FF5C5C]"
                          aria-label="Excluir registro"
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

        {/* Right Column: New Measurement Form */}
        <form onSubmit={handleSave} className="lg:col-span-5 bg-[#13171D] rounded-3xl p-5 sm:p-6 border border-white/5 space-y-4">
          <h3 className="text-base font-bold">Registrar pesagem e medidas</h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1 col-span-2">
              <label className="text-xs text-[#9AA4B2]">Data</label>
              <input className={inputCls} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-1 col-span-2">
              <label className="text-xs text-[#9AA4B2]">Peso corporal (kg)</label>
              <input className={inputCls} type="number" step="0.1" min={20} max={350} value={weightKg} onChange={(e) => setWeightKg(Number(e.target.value))} required />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#9AA4B2]">Abdômen (cm)</label>
              <input className={inputCls} type="number" step="0.1" value={waistCm} onChange={(e) => setWaistCm(e.target.value)} placeholder="82.5" />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#9AA4B2]">Peitoral (cm)</label>
              <input className={inputCls} type="number" step="0.1" value={chestCm} onChange={(e) => setChestCm(e.target.value)} placeholder="99" />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#9AA4B2]">Braços (cm)</label>
              <input className={inputCls} type="number" step="0.1" value={armsCm} onChange={(e) => setArmsCm(e.target.value)} placeholder="36" />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#9AA4B2]">Ombros (cm)</label>
              <input className={inputCls} type="number" step="0.1" value={shouldersCm} onChange={(e) => setShouldersCm(e.target.value)} placeholder="115" />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#9AA4B2]">Coxas (cm)</label>
              <input className={inputCls} type="number" step="0.1" value={thighsCm} onChange={(e) => setThighsCm(e.target.value)} placeholder="56" />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#9AA4B2]">Panturrilhas (cm)</label>
              <input className={inputCls} type="number" step="0.1" value={calvesCm} onChange={(e) => setCalvesCm(e.target.value)} placeholder="37" />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-[#9AA4B2]">Observações</label>
            <input
              className="w-full bg-[#1A1F27] border border-white/10 rounded-xl px-3 py-2 text-sm text-[#F4F6F9] focus:outline-none focus:border-[#C8F135]"
              placeholder="Ex: Em jejum após acordar"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={400}
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full h-11 rounded-2xl bg-[#C8F135] text-[#090C10] font-bold text-sm flex items-center justify-center gap-2 hover:brightness-105 transition disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Salvar registro corporal
          </button>
        </form>
      </div>
    </div>
  );
}
