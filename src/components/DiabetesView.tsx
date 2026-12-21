import React, { useState, useMemo } from 'react';
import { ShieldAlert, Plus, Trash2, Sparkles, Loader2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { GlucoseContext, GlucoseLog, MealEntry, UserProfile, WorkoutSession } from '../types';
import { getTodayIso, GLUCOSE_CONTEXT_LABELS } from '../types';
import { getDiabetesInsightsWithAi } from '../lib/aiApi';
import { AreaLineChart } from './Charts';
import { DiabetesReport } from './DiabetesReport';

interface DiabetesViewProps {
  profile: UserProfile;
  glucoseLogs: GlucoseLog[];
  meals: MealEntry[];
  workouts: WorkoutSession[];
  onAddGlucoseLog: (input: Omit<GlucoseLog, 'id' | 'ownerId' | 'createdAt'>) => Promise<string>;
  onDeleteGlucoseLog: (id: string) => Promise<void>;
  onUpdateLimits: (low: number, high: number) => Promise<void>;
}

export function DiabetesView({
  profile,
  glucoseLogs,
  meals,
  workouts,
  onAddGlucoseLog,
  onDeleteGlucoseLog,
  onUpdateLimits,
}: DiabetesViewProps) {
  const now = new Date();
  const [date, setDate] = useState(getTodayIso());
  const [time, setTime] = useState(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
  const [valueMgDl, setValueMgDl] = useState(110);
  const [context, setContext] = useState<GlucoseContext>('jejum');
  const [carbsG, setCarbsG] = useState('');
  const [exerciseNote, setExerciseNote] = useState('');
  const [insulinNote, setInsulinNote] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [lowLimit, setLowLimit] = useState(profile.glucoseLowLimit || 70);
  const [highLimit, setHighLimit] = useState(profile.glucoseHighLimit || 180);
  const [savingLimits, setSavingLimits] = useState(false);

  const [insights, setInsights] = useState('');
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [insightsError, setInsightsError] = useState('');

  const chartData = useMemo(() => {
    return [...glucoseLogs]
      .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
      .slice(-18)
      .map((g) => ({
        label: g.time,
        value: g.valueMgDl,
      }));
  }, [glucoseLogs]);

  const hypoCount = glucoseLogs.filter((g) => g.episodeType === 'hypo').length;
  const hyperCount = glucoseLogs.filter((g) => g.episodeType === 'hyper').length;
  const lastLog = glucoseLogs[0];
  const activeAlert =
    lastLog && (lastLog.valueMgDl < lowLimit || lastLog.valueMgDl > highLimit) ? lastLog : null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const episodeType = valueMgDl < lowLimit ? 'hypo' : valueMgDl > highLimit ? 'hyper' : 'normal';
      await onAddGlucoseLog({
        date,
        time,
        valueMgDl,
        context,
        carbsG: carbsG ? Number(carbsG) : undefined,
        exerciseNote,
        insulinNote,
        episodeType,
        notes,
      });
      setCarbsG('');
      setExerciseNote('');
      setInsulinNote('');
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveLimits = async () => {
    setSavingLimits(true);
    try {
      await onUpdateLimits(lowLimit, highLimit);
    } finally {
      setSavingLimits(false);
    }
  };

  const handleInsights = async () => {
    setLoadingInsights(true);
    setInsightsError('');
    try {
      const res = await getDiabetesInsightsWithAi({
        glucoseLogs,
        meals,
        workouts,
        lowLimit,
        highLimit,
      });
      setInsights(res.insights);
    } catch (err) {
      setInsightsError(err instanceof Error ? err.message : 'Erro ao gerar resumo educativo.');
    } finally {
      setLoadingInsights(false);
    }
  };

  const inputCls =
    'w-full bg-elevated border border-line rounded-xl px-3 py-2 text-sm text-ink focus:outline-none focus:border-accent-2';

  return (
    <div className="space-y-6 print:space-y-0">
      <div className="print:hidden">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Modo Especial para Diabetes</h1>
        <p className="text-xs text-ink-muted mt-1">
          Organização de glicemia, carboidratos, exercícios e anotações para levar às suas consultas.
        </p>
      </div>

      {/* Mandatory Safety Disclaimer */}
      <div className="bg-elevated rounded-2xl p-4 border border-accent-2/35 flex items-start gap-3 print:hidden">
        <ShieldAlert className="w-5 h-5 text-accent-2 shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs text-ink-body leading-relaxed">
          <p className="font-bold text-ink">Aviso obrigatório de segurança</p>
          <p>
            Este módulo tem finalidade estritamente educativa e organizacional. O meushape <strong>não calcula, não prescreve e não altera doses de insulina</strong> ou medicamentos, não realiza diagnósticos e não substitui seu endocrinologista ou nutricionista.
          </p>
        </div>
      </div>

      {/* Active Educational Safety Alert */}
      {activeAlert && (
        <div className="bg-[#FF5C5C]/10 border border-[#FF5C5C]/35 rounded-2xl p-4 flex items-start gap-3 print:hidden">
          <AlertTriangle className="w-5 h-5 text-[#FF8A8A] shrink-0 mt-0.5" />
          <div className="text-xs text-ink-body leading-relaxed">
            <p className="font-bold">
              Atenção educativa: última medição ({activeAlert.valueMgDl} mg/dL){' '}
              {activeAlert.valueMgDl < lowLimit ? 'abaixo' : 'acima'} do seu limite configurado ({lowLimit}–{highLimit} mg/dL).
            </p>
            <p className="mt-0.5">
              Evite iniciar exercícios físicos em caso de risco e siga exatamente o plano individual orientado pela sua equipe de saúde. Em caso de sintomas intensos, procure assistência médica imediatamente.
            </p>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 print:hidden">
        <div className="bg-surface rounded-2xl p-4 border border-line">
          <p className="text-xs text-ink-muted">Última medição</p>
          <p className="text-2xl font-extrabold font-mono tabular-nums mt-1">
            {lastLog ? `${lastLog.valueMgDl} mg/dL` : '--'}
          </p>
          {lastLog && <p className="text-[11px] text-ink-faint">{GLUCOSE_CONTEXT_LABELS[lastLog.context]} · {lastLog.time}</p>}
        </div>
        <div className="bg-surface rounded-2xl p-4 border border-line">
          <p className="text-xs text-ink-muted">Episódios de hipoglicemia (&lt;{lowLimit})</p>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-accent-2 mt-1">{hypoCount}</p>
        </div>
        <div className="bg-surface rounded-2xl p-4 border border-line">
          <p className="text-xs text-ink-muted">Episódios de hiperglicemia (&gt;{highLimit})</p>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-[#FF8A8A] mt-1">{hyperCount}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start print:block">
        <div className="lg:col-span-7 space-y-5 print:space-y-0">
          <div className="bg-surface rounded-3xl p-5 border border-line space-y-4 print:bg-transparent print:border-0 print:p-0 print:shadow-none print:space-y-0">
            <div className="flex items-center justify-between gap-2 flex-wrap print:hidden">
              <div>
                <h2 className="text-base font-bold">Curva glicêmica (mg/dL)</h2>
                <p className="text-xs text-ink-muted">Linhas tracejadas indicam seus limites de alerta configurados.</p>
              </div>
              <button
                type="button"
                onClick={handleInsights}
                disabled={loadingInsights || glucoseLogs.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-elevated border border-accent-2/30 text-accent-2 text-xs font-semibold hover:bg-elevated-hover transition disabled:opacity-50"
              >
                {loadingInsights ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                Resumo para consulta
              </button>
            </div>
            <div className="print:hidden">
              <AreaLineChart
                data={chartData}
                unit="mg/dL"
                color="var(--ms-accent-2)"
                height={190}
                lowThreshold={lowLimit}
                highThreshold={highLimit}
              />
            </div>
            {insightsError && <p className="text-xs text-[#FF8A8A] print:hidden">{insightsError}</p>}
            {insights && (
              <DiabetesReport
                markdown={insights}
                patientName={profile.name}
                lowLimit={lowLimit}
                highLimit={highLimit}
              />
            )}
          </div>

          {/* History List */}
          <div className="bg-surface rounded-3xl p-5 border border-line space-y-3 print:hidden">
            <h3 className="text-base font-bold">Diário de medições</h3>
            {glucoseLogs.length === 0 ? (
              <p className="text-sm text-ink-faint text-center py-6">Nenhuma medição registrada ainda.</p>
            ) : (
              <div className="space-y-2.5">
                {glucoseLogs.map((g) => (
                  <div
                    key={g.id}
                    className="bg-elevated rounded-2xl p-3.5 border border-line flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono tabular-nums font-bold text-base">{g.valueMgDl} mg/dL</span>
                        <span
                          className={`text-xs font-medium inline-flex items-center gap-1 ${
                            g.episodeType === 'hypo'
                              ? 'text-accent-2'
                              : g.episodeType === 'hyper'
                                ? 'text-[#FF8A8A]'
                                : 'text-accent'
                          }`}
                        >
                          {g.episodeType === 'normal' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5" />
                          )}
                          {g.episodeType === 'hypo'
                            ? 'Atenção: Baixa'
                            : g.episodeType === 'hyper'
                              ? 'Atenção: Alta'
                              : 'Dentro da faixa'}
                        </span>
                      </div>
                      <p className="text-xs text-ink-muted">
                        {g.date.slice(8, 10)}/{g.date.slice(5, 7)} às {g.time} · {GLUCOSE_CONTEXT_LABELS[g.context]}
                        {g.carbsG !== undefined ? ` · ${g.carbsG}g carboidratos` : ''}
                      </p>
                      {(g.insulinNote || g.exerciseNote || g.notes) && (
                        <p className="text-xs text-ink-soft">
                          {[g.insulinNote && `Insulina anotada: ${g.insulinNote}`, g.exerciseNote && `Exercício: ${g.exerciseNote}`, g.notes]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteGlucoseLog(g.id)}
                      className="p-1.5 text-ink-faint hover:text-[#FF5C5C] shrink-0"
                      aria-label="Excluir medição"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Manual Form & Alert Thresholds */}
        <div className="lg:col-span-5 space-y-5 print:hidden">
          <form onSubmit={handleSave} className="bg-surface rounded-3xl p-5 border border-line space-y-3.5">
            <h3 className="text-base font-bold">Registrar glicemia</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-ink-muted">Data</label>
                <input className={inputCls} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-ink-muted">Horário</label>
                <input className={inputCls} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-ink-muted">Glicemia (mg/dL)</label>
                <input
                  className={`${inputCls} font-mono tabular-nums`}
                  type="number"
                  min={20}
                  max={800}
                  value={valueMgDl}
                  onChange={(e) => setValueMgDl(Number(e.target.value))}
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-ink-muted">Contexto</label>
                <select className={inputCls} value={context} onChange={(e) => setContext(e.target.value as GlucoseContext)}>
                  {(Object.keys(GLUCOSE_CONTEXT_LABELS) as GlucoseContext[]).map((ctx) => (
                    <option key={ctx} value={ctx}>
                      {GLUCOSE_CONTEXT_LABELS[ctx]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-ink-muted">Carboidratos da refeição (g, opcional)</label>
              <input className={`${inputCls} font-mono`} type="number" min={0} max={500} value={carbsG} onChange={(e) => setCarbsG(e.target.value)} placeholder="45" />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-ink-muted">Exercício relacionado (opcional)</label>
              <input className={inputCls} value={exerciseNote} onChange={(e) => setExerciseNote(e.target.value)} placeholder="Ex: Musculação 50 min" maxLength={200} />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-ink-muted">Registro pessoal de insulina aplicada (apenas anotação)</label>
              <input className={inputCls} value={insulinNote} onChange={(e) => setInsulinNote(e.target.value)} placeholder="Apenas registro do que você aplicou" maxLength={200} />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-ink-muted">Observações para consulta</label>
              <input className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Sintomas, sono, estresse..." maxLength={400} />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full h-11 rounded-2xl bg-accent-2 text-accent-2-ink font-bold text-sm flex items-center justify-center gap-2 hover:brightness-105 transition disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Salvar medição
            </button>
          </form>

          <div className="bg-surface rounded-3xl p-5 border border-line space-y-3">
            <h3 className="text-sm font-bold">Limites de alerta personalizados</h3>
            <p className="text-xs text-ink-muted">Configure conforme orientação da sua equipe médica.</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-ink-muted">Alerta baixa (mg/dL)</label>
                <input
                  type="number"
                  min={40}
                  max={120}
                  className={`${inputCls} font-mono`}
                  value={lowLimit}
                  onChange={(e) => setLowLimit(Number(e.target.value))}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-ink-muted">Alerta alta (mg/dL)</label>
                <input
                  type="number"
                  min={130}
                  max={400}
                  className={`${inputCls} font-mono`}
                  value={highLimit}
                  onChange={(e) => setHighLimit(Number(e.target.value))}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={handleSaveLimits}
              disabled={savingLimits}
              className="w-full py-2.5 rounded-xl bg-elevated border border-line text-xs font-semibold hover:border-accent-2 transition"
            >
              {savingLimits ? 'Salvando...' : 'Atualizar limites'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
