import React, { useState, useMemo } from 'react';
import { Sparkles, Loader2, Trash2, Edit3, Check, X, Droplets, Plus, Minus, RefreshCw } from 'lucide-react';
import type { MealEntry, MealType, UserProfile, WaterLog } from '../types';
import { estimateDailyWaterMl, formatWaterMl, getTodayIso, IMAGES, MEAL_TYPE_LABELS } from '../types';
import { estimateMealWithAi, type NutritionEstimateResult } from '../lib/aiApi';
import { computeDailyNutritionScore } from '../lib/nutritionScore';
import { ProgressRing } from './Charts';

const MEAL_TYPE_SHORT_LABELS: Record<MealType, string> = {
  cafe: 'Café',
  lanche_manha: 'L. manhã',
  almoco: 'Almoço',
  lanche: 'Lanche',
  jantar: 'Jantar',
  ceia: 'Ceia',
  extra: 'Extra',
};

interface NutritionViewProps {
  profile: UserProfile;
  meals: MealEntry[];
  waterLogs: WaterLog[];
  onSetWaterAmount: (date: string, amountMl: number) => Promise<void>;
  onUpdateWaterGoal: (goalMl: number) => Promise<void>;
  onAddMeal: (input: Omit<MealEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  onUpdateMeal: (
    id: string,
    patch: Partial<
      Pick<
        MealEntry,
        'title' | 'totalCalories' | 'totalProteinG' | 'totalCarbsG' | 'totalFatsG' | 'isEstimated' | 'description' | 'itemsSummary'
      >
    >,
  ) => Promise<void>;
  onDeleteMeal: (id: string) => Promise<void>;
}

export function NutritionView({
  profile,
  meals,
  waterLogs,
  onSetWaterAmount,
  onUpdateWaterGoal,
  onAddMeal,
  onUpdateMeal,
  onDeleteMeal,
}: NutritionViewProps) {
  const today = getTodayIso();
  const [selectedDate, setSelectedDate] = useState(today);
  const [mealType, setMealType] = useState<MealType>('cafe');
  const [customMealLabel, setCustomMealLabel] = useState('');
  const [mealText, setMealText] = useState('');
  const [estimating, setEstimating] = useState(false);
  const [estimateError, setEstimateError] = useState('');
  const [draft, setDraft] = useState<NutritionEstimateResult | null>(null);

  // Editable draft macros
  const [editCalories, setEditCalories] = useState(0);
  const [editProtein, setEditProtein] = useState(0);
  const [editCarbs, setEditCarbs] = useState(0);
  const [editFats, setEditFats] = useState(0);
  const [editTitle, setEditTitle] = useState('');
  const [saving, setSaving] = useState(false);

  // Existing meal inline edit (food description + AI recalc, optional manual macro override)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [rowFoodText, setRowFoodText] = useState('');
  const [rowRecalculating, setRowRecalculating] = useState(false);
  const [rowEditError, setRowEditError] = useState('');
  const [showManualMacros, setShowManualMacros] = useState(false);
  const [rowCal, setRowCal] = useState(0);
  const [rowProt, setRowProt] = useState(0);
  const [rowCarbs, setRowCarbs] = useState(0);
  const [rowFats, setRowFats] = useState(0);

  // Water tracking state
  const [customWaterMl, setCustomWaterMl] = useState('');
  const [editingWaterGoal, setEditingWaterGoal] = useState(false);
  const defaultWaterGoal = profile.dailyWaterMl ?? estimateDailyWaterMl(profile.currentWeightKg);
  const [waterGoalDraft, setWaterGoalDraft] = useState(defaultWaterGoal);

  const dayWaterMl = useMemo(
    () => waterLogs.find((w) => w.date === selectedDate)?.amountMl ?? 0,
    [waterLogs, selectedDate],
  );
  const waterGoalMl = defaultWaterGoal;
  const waterPct = Math.min(100, Math.round((dayWaterMl / Math.max(1, waterGoalMl)) * 100));
  const waterLeftMl = Math.max(0, waterGoalMl - dayWaterMl);

  const weeklyWaterAvg = useMemo(() => {
    const start = new Date();
    start.setDate(start.getDate() - 6);
    const startIso = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
    const recent = waterLogs.filter((w) => w.date >= startIso && w.amountMl > 0);
    if (recent.length === 0) return 0;
    return Math.round(recent.reduce((s, w) => s + w.amountMl, 0) / recent.length);
  }, [waterLogs]);

  const handleCustomWaterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(customWaterMl.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    await onSetWaterAmount(selectedDate, dayWaterMl + Math.round(parsed));
    setCustomWaterMl('');
  };

  const handleSaveWaterGoal = async () => {
    const safe = Math.max(500, Math.min(10000, Math.round(waterGoalDraft || 2500)));
    await onUpdateWaterGoal(safe);
    setEditingWaterGoal(false);
  };

  const dayMeals = useMemo(() => meals.filter((m) => m.date === selectedDate), [meals, selectedDate]);
  const totals = useMemo(() => {
    return dayMeals.reduce(
      (acc, m) => ({
        cal: acc.cal + m.totalCalories,
        prot: acc.prot + m.totalProteinG,
        carbs: acc.carbs + m.totalCarbsG,
        fats: acc.fats + m.totalFatsG,
      }),
      { cal: 0, prot: 0, carbs: 0, fats: 0 },
    );
  }, [dayMeals]);

  const weeklyTotals = useMemo(() => {
    const start = new Date();
    start.setDate(start.getDate() - 6);
    const startIso = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
    const recent = meals.filter((m) => m.date >= startIso);
    const days = new Set(recent.map((m) => m.date)).size || 1;
    const sumCal = recent.reduce((s, m) => s + m.totalCalories, 0);
    const sumProt = recent.reduce((s, m) => s + m.totalProteinG, 0);
    return { avgCal: Math.round(sumCal / days), avgProt: Math.round(sumProt / days), count: recent.length };
  }, [meals]);

  const targetKcal = profile.dailyCalories || 2300;
  const targetProt = profile.dailyProteinG || 150;
  const targetCarbs = profile.dailyCarbsG || 250;
  const targetFats = profile.dailyFatsG || 65;
  const kcalLeft = Math.max(0, Math.round(targetKcal - totals.cal));

  const dailyScore = useMemo(
    () =>
      computeDailyNutritionScore(
        totals,
        { cal: targetKcal, prot: targetProt, carbs: targetCarbs, fats: targetFats },
        dayMeals,
      ),
    [totals, targetKcal, targetProt, targetCarbs, targetFats, dayMeals],
  );

  const handleEstimate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mealText.trim().length < 2) return;
    setEstimating(true);
    setEstimateError('');
    try {
      const labelCtx = mealType === 'extra' && customMealLabel.trim() ? `Tipo: ${customMealLabel.trim()}. ` : '';
      const ctx = `${labelCtx}Objetivo: ${profile.goal}. Preferências: ${profile.foodPreferences || 'nenhuma'}. Restante hoje: ${kcalLeft} kcal, ${Math.max(0, targetProt - totals.prot)}g proteína.`;
      const res = await estimateMealWithAi(mealText.trim(), mealType, ctx);
      setDraft(res);
      const fallbackTitle = mealType === 'extra' && customMealLabel.trim() ? customMealLabel.trim() : MEAL_TYPE_LABELS[mealType];
      setEditTitle(res.title || fallbackTitle);
      setEditCalories(Math.round(res.totalCalories || 0));
      setEditProtein(Math.round(res.totalProteinG || 0));
      setEditCarbs(Math.round(res.totalCarbsG || 0));
      setEditFats(Math.round(res.totalFatsG || 0));
    } catch (err) {
      setEstimateError(err instanceof Error ? err.message : 'Erro ao estimar refeição.');
    } finally {
      setEstimating(false);
    }
  };

  const handleSaveDraft = async () => {
    setSaving(true);
    try {
      const customLabel = mealType === 'extra' ? customMealLabel.trim() : '';
      const baseTitle = editTitle.trim() || customLabel || MEAL_TYPE_LABELS[mealType];
      const finalTitle =
        customLabel && !baseTitle.toLowerCase().includes(customLabel.toLowerCase())
          ? `${customLabel}: ${baseTitle}`
          : baseTitle;
      await onAddMeal({
        date: selectedDate,
        mealType,
        title: finalTitle.slice(0, 120),
        description: mealText.trim(),
        totalCalories: editCalories,
        totalProteinG: editProtein,
        totalCarbsG: editCarbs,
        totalFatsG: editFats,
        isEstimated: true,
        estimationNote: '',
        itemsSummary: draft?.items.map((i) => `${i.name} (${i.quantity})`).join(', ') || mealText.trim(),
      });
      setDraft(null);
      setMealText('');
      setCustomMealLabel('');
    } finally {
      setSaving(false);
    }
  };

  const handleRecalculateMeal = async (meal: MealEntry) => {
    const cleaned = rowFoodText.trim();
    if (cleaned.length < 2) {
      setRowEditError('Descreva o que foi comido (mínimo 2 caracteres).');
      return;
    }
    setRowRecalculating(true);
    setRowEditError('');
    try {
      const otherTotals = {
        cal: Math.max(0, totals.cal - meal.totalCalories),
        prot: Math.max(0, totals.prot - meal.totalProteinG),
      };
      const ctx = `Objetivo: ${profile.goal}. Preferências: ${profile.foodPreferences || 'nenhuma'}. Restante hoje (sem esta refeição): ${Math.max(0, Math.round(targetKcal - otherTotals.cal))} kcal, ${Math.max(0, Math.round(targetProt - otherTotals.prot))}g proteína.`;
      const res = await estimateMealWithAi(cleaned, meal.mealType, ctx);
      await onUpdateMeal(meal.id, {
        title: (res.title || meal.title || MEAL_TYPE_LABELS[meal.mealType]).slice(0, 120),
        description: cleaned,
        itemsSummary: res.items.map((i) => `${i.name} (${i.quantity})`).join(', ') || cleaned,
        totalCalories: Math.round(res.totalCalories || 0),
        totalProteinG: Math.round(res.totalProteinG || 0),
        totalCarbsG: Math.round(res.totalCarbsG || 0),
        totalFatsG: Math.round(res.totalFatsG || 0),
        isEstimated: true,
      });
      setEditingId(null);
      setShowManualMacros(false);
    } catch (err) {
      setRowEditError(err instanceof Error ? err.message : 'Não foi possível recalcular agora.');
    } finally {
      setRowRecalculating(false);
    }
  };

  const handleSaveManualRowEdit = async (meal: MealEntry) => {
    await onUpdateMeal(meal.id, {
      description: rowFoodText.trim() || meal.description,
      totalCalories: rowCal,
      totalProteinG: rowProt,
      totalCarbsG: rowCarbs,
      totalFatsG: rowFats,
      isEstimated: false,
    });
    setEditingId(null);
    setShowManualMacros(false);
  };

  const inputCls =
    'w-full bg-elevated border border-line rounded-xl px-3 py-2 text-sm text-ink focus:outline-none focus:border-accent-2';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Diário Alimentar</h1>
          <p className="text-xs text-ink-muted mt-1">
            Descreva sua refeição em texto natural. Os valores são estimativas ajustáveis manualmente.
          </p>
        </div>
        <input
          type="date"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
          className="bg-surface border border-line rounded-xl px-3.5 py-2 text-xs font-mono text-ink focus:outline-none focus:border-accent-2"
        />
      </div>

      {/* Top Row: My Diary Calorie Ring + Smart Text Input */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Summary Card (Screenshot 1 My Diary inspired!) */}
        <div className="lg:col-span-5 bg-surface rounded-3xl p-5 sm:p-6 border border-line flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-3">
              <div>
                <p className="text-xs text-ink-muted">Consumido</p>
                <p className="text-2xl font-extrabold font-mono tabular-nums">
                  {Math.round(totals.cal)} <span className="text-xs font-normal text-ink-faint">kcal</span>
                </p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Meta diária</p>
                <p className="text-base font-bold font-mono tabular-nums text-ink-soft">
                  {targetKcal} <span className="text-xs font-normal text-ink-faint">kcal</span>
                </p>
              </div>
              <p className="text-xs text-ink-faint">
                Média 7 dias: <span className="font-mono tabular-nums text-ink-soft">{weeklyTotals.avgCal} kcal</span> ·{' '}
                <span className="font-mono tabular-nums text-ink-soft">{weeklyTotals.avgProt}g prot</span>
              </p>
            </div>

            <ProgressRing value={totals.cal} max={targetKcal} size={126} strokeWidth={11} color="var(--ms-accent-2)">
              <span className="text-2xl font-extrabold font-mono tabular-nums leading-none">{kcalLeft}</span>
              <span className="text-xs text-ink-muted mt-1">kcal restantes</span>
            </ProgressRing>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-3 border-t border-line">
            {[
              { label: 'Carboidratos', val: Math.round(totals.carbs), max: targetCarbs, color: 'var(--ms-accent-2)' },
              { label: 'Proteínas', val: Math.round(totals.prot), max: targetProt, color: 'var(--ms-accent)' },
              { label: 'Gorduras', val: Math.round(totals.fats), max: targetFats, color: '#7AA2F7' },
            ].map((m) => {
              const rem = Math.max(0, m.max - m.val);
              const over = Math.max(0, m.val - m.max);
              return (
                <div key={m.label} className="space-y-1.5 min-w-0">
                  <p className="text-xs text-ink-muted truncate">{m.label}</p>
                  <p className="text-xs font-mono tabular-nums text-ink leading-tight whitespace-nowrap">
                    <span className="font-bold">{m.val}</span>
                    <span className="text-ink-faint"> / {m.max}g</span>
                  </p>
                  <div className="h-1.5 rounded-full bg-line-strong overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, Math.round((m.val / Math.max(1, m.max)) * 100))}%`,
                        backgroundColor: over > 0 ? '#FF8F5E' : m.color,
                      }}
                    />
                  </div>
                  <p
                    className={`text-xs font-mono tabular-nums truncate ${
                      over > 0 ? 'text-accent-2' : rem === 0 ? 'text-accent' : 'text-ink-muted'
                    }`}
                  >
                    {over > 0 ? `+${over}g acima` : rem === 0 ? 'Meta batida' : `${rem}g restam`}
                  </p>
                </div>
              );
            })}
          </div>
          {/* Daily 0-10 Nutrition Score (Macros + Food Quality) */}
          <div className="pt-3 border-t border-line space-y-2.5">
            {dailyScore ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-ink-muted">Nota do dia · Macros e qualidade</p>
                    <p className="text-sm font-bold text-ink mt-0.5">
                      {dailyScore.label}
                      {dailyScore.isPartialDay ? (
                        <span className="text-xs font-normal text-ink-faint"> · parcial</span>
                      ) : null}
                    </p>
                  </div>
                  <div className="flex items-baseline gap-0.5 shrink-0 bg-elevated border border-line rounded-2xl px-3 py-1.5">
                    <span
                      className={`text-xl font-extrabold font-mono tabular-nums leading-none ${
                        dailyScore.overall >= 7.5
                          ? 'text-accent'
                          : dailyScore.overall >= 5.5
                            ? 'text-accent-2'
                            : 'text-[#FF8A8A]'
                      }`}
                    >
                      {dailyScore.overall.toFixed(1).replace('.', ',')}
                    </span>
                    <span className="text-xs font-mono text-ink-faint">/10</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: 'Macros', value: dailyScore.macroScore, color: 'var(--ms-accent-2)' },
                    { label: 'Qualidade', value: dailyScore.qualityScore, color: 'var(--ms-accent)' },
                  ].map((s) => (
                    <div key={s.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-ink-muted">{s.label}</span>
                        <span className="font-mono tabular-nums font-semibold text-ink">
                          {s.value.toFixed(1).replace('.', ',')}/10
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-line-strong overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.min(100, Math.round(s.value * 10))}%`,
                            backgroundColor: s.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <p className="text-xs text-ink-muted leading-snug">{dailyScore.tip}</p>
              </>
            ) : (
              <div className="flex items-center justify-between gap-2 text-xs text-ink-faint">
                <span>Nota do dia (0 a 10)</span>
                <span>Registre refeições para avaliar</span>
              </div>
            )}
          </div>
        </div>

        {/* Smart AI Meal Input */}
        <div className="lg:col-span-7 bg-surface rounded-3xl p-5 sm:p-6 border border-line space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-base font-bold inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-accent-2" /> Registrar refeição com IA
            </h2>
            <div className="w-full flex flex-wrap items-center gap-1 bg-elevated p-1 rounded-xl">
              {(Object.keys(MEAL_TYPE_LABELS) as MealType[]).map((mt) => (
                <button
                  key={mt}
                  type="button"
                  onClick={() => setMealType(mt)}
                  className={`flex-1 min-w-[68px] px-2 py-2 rounded-lg text-xs font-semibold whitespace-nowrap text-center transition ${
                    mealType === mt ? 'bg-accent-2 text-accent-2-ink' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {MEAL_TYPE_SHORT_LABELS[mt]}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleEstimate} className="space-y-3">
            {mealType === 'extra' && (
              <input
                type="text"
                className={inputCls}
                placeholder="Nome dessa refeição (ex: Pré-treino, Pós-treino, Lanche extra, Belisco)"
                value={customMealLabel}
                onChange={(e) => setCustomMealLabel(e.target.value)}
                maxLength={60}
              />
            )}
            <textarea
              rows={3}
              className={inputCls}
              placeholder={
                mealType === 'extra'
                  ? 'Ex: "1 banana, 20 g de pasta de amendoim e 1 scoop de whey."'
                  : 'Ex: "Café da manhã: 100 g de tapioca, 2 ovos e 300 ml de leite."'
              }
              value={mealText}
              onChange={(e) => setMealText(e.target.value)}
              maxLength={600}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setMealText('100 g de tapioca, 2 ovos e 300 ml de leite')}
                className="text-xs text-ink-muted hover:text-accent-2 transition"
              >
                Usar exemplo: tapioca, ovos e leite
              </button>
              <button
                type="submit"
                disabled={estimating || mealText.trim().length < 2}
                className="px-5 py-2.5 rounded-xl bg-accent-2 text-accent-2-ink font-bold text-xs inline-flex items-center gap-2 hover:brightness-105 transition disabled:opacity-50"
              >
                {estimating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {estimating ? 'Calculando...' : 'Estimar nutrientes'}
              </button>
            </div>
          </form>

          {estimateError && <p className="text-xs text-[#FF8A8A]">{estimateError}</p>}

          {draft && (
            <div className="bg-elevated rounded-2xl p-4 border border-accent-2/30 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <label className="text-xs text-ink-muted">Título da refeição</label>
                  <input className={inputCls} value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
                </div>
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  className="p-1.5 text-ink-faint hover:text-ink mt-4"
                  aria-label="Descartar rascunho"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { label: 'Calorias', val: editCalories, set: setEditCalories },
                  { label: 'Proteína (g)', val: editProtein, set: setEditProtein },
                  { label: 'Carbs (g)', val: editCarbs, set: setEditCarbs },
                  { label: 'Gordura (g)', val: editFats, set: setEditFats },
                ].map((f) => (
                  <div key={f.label}>
                    <label className="text-xs text-ink-muted">{f.label}</label>
                    <input
                      type="number"
                      min={0}
                      className={`${inputCls} font-mono tabular-nums`}
                      value={f.val}
                      onChange={(e) => f.set(Number(e.target.value))}
                    />
                  </div>
                ))}
              </div>

              {draft.suggestion && (
                <p className="text-xs text-accent leading-relaxed">
                  <strong>Sugestão compatível:</strong> {draft.suggestion}
                </p>
              )}

              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={saving}
                className="w-full h-10 rounded-xl bg-accent text-accent-ink font-bold text-xs inline-flex items-center justify-center gap-2 hover:brightness-105 transition disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                Salvar no diário alimentar
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Hydration / Water Intake Card */}
      <div className="bg-surface rounded-3xl p-5 sm:p-6 border border-line space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#38BDF8]/15 text-[#38BDF8] flex items-center justify-center shrink-0">
              <Droplets className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold leading-tight">Hidratação</h2>
              <p className="text-xs text-ink-muted mt-0.5">
                {waterLeftMl > 0
                  ? `Faltam ${formatWaterMl(waterLeftMl)} para a meta diária`
                  : 'Meta de água atingida hoje!'}
                {weeklyWaterAvg > 0 ? ` · Média 7 dias: ${formatWaterMl(weeklyWaterAvg)}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {editingWaterGoal ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={500}
                  max={10000}
                  step={100}
                  value={waterGoalDraft}
                  onChange={(e) => setWaterGoalDraft(Number(e.target.value))}
                  className="w-24 bg-elevated border border-[#38BDF8]/40 rounded-xl px-2.5 py-1.5 text-xs font-mono tabular-nums text-ink focus:outline-none"
                  aria-label="Meta diária de água em ml"
                />
                <button
                  type="button"
                  onClick={handleSaveWaterGoal}
                  className="p-1.5 rounded-lg bg-[#38BDF8] text-accent-ink"
                  aria-label="Salvar meta de água"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWaterGoalDraft(waterGoalMl);
                    setEditingWaterGoal(false);
                  }}
                  className="p-1.5 rounded-lg bg-elevated text-ink-muted"
                  aria-label="Cancelar edição da meta"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setWaterGoalDraft(waterGoalMl);
                  setEditingWaterGoal(true);
                }}
                className="text-right group"
                title="Ajustar meta diária de água"
              >
                <p className="text-xl font-extrabold font-mono tabular-nums leading-none text-ink">
                  {formatWaterMl(dayWaterMl)}{' '}
                  <span className="text-xs font-normal text-ink-faint">/ {formatWaterMl(waterGoalMl)}</span>
                </p>
                <p className="text-xs text-[#38BDF8] group-hover:underline mt-0.5">
                  {waterPct}% · editar meta
                </p>
              </button>
            )}
          </div>
        </div>

        <div className="h-2.5 rounded-full bg-line-strong overflow-hidden">
          <div
            className="h-full rounded-full bg-[#38BDF8] transition-all duration-300"
            style={{ width: `${waterPct}%` }}
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { label: '+200 ml', delta: 200 },
              { label: '+250 ml', delta: 250 },
              { label: '+500 ml', delta: 500 },
              { label: '+1 L', delta: 1000 },
            ].map((btn) => (
              <button
                key={btn.delta}
                type="button"
                onClick={() => void onSetWaterAmount(selectedDate, dayWaterMl + btn.delta)}
                className="px-3 py-2 rounded-xl bg-[#38BDF8]/15 border border-[#38BDF8]/30 text-[#38BDF8] text-xs font-bold hover:bg-[#38BDF8]/25 active:scale-[0.98] transition whitespace-nowrap inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                {btn.label.slice(1)}
              </button>
            ))}
            {dayWaterMl > 0 && (
              <button
                type="button"
                onClick={() => void onSetWaterAmount(selectedDate, Math.max(0, dayWaterMl - 250))}
                className="px-3 py-2 rounded-xl bg-elevated border border-line text-ink-muted text-xs font-semibold hover:text-ink transition whitespace-nowrap inline-flex items-center gap-1"
                aria-label="Subtrair 250 ml"
              >
                <Minus className="w-3.5 h-3.5" />
                250 ml
              </button>
            )}
          </div>

          <form onSubmit={handleCustomWaterSubmit} className="flex items-center gap-2">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={5000}
              placeholder="Outro (ml)"
              value={customWaterMl}
              onChange={(e) => setCustomWaterMl(e.target.value)}
              className="w-28 bg-elevated border border-line rounded-xl px-3 py-2 text-xs font-mono tabular-nums text-ink placeholder:text-ink-faint focus:outline-none focus:border-[#38BDF8]"
            />
            <button
              type="submit"
              disabled={!customWaterMl || Number(customWaterMl) <= 0}
              className="px-3.5 py-2 rounded-xl bg-[#38BDF8] text-accent-ink text-xs font-bold hover:brightness-105 transition disabled:opacity-50 whitespace-nowrap"
            >
              Adicionar
            </button>
          </form>
        </div>
      </div>

      {/* Logged Meals List with Food Thumbnails (Screenshot 1 Breakfast card style!) */}
      <div className="space-y-3">
        <h3 className="text-base font-bold">Refeições registradas em {selectedDate.slice(8, 10)}/{selectedDate.slice(5, 7)}</h3>
        {dayMeals.length === 0 ? (
          <div className="bg-surface rounded-3xl p-8 border border-line text-center text-sm text-ink-faint">
            Nenhuma refeição registrada nesta data. Descreva o que comeu acima para calcular automaticamente.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {dayMeals.map((m) => {
              const photo =
                m.mealType === 'cafe' || m.mealType === 'lanche_manha' || m.mealType === 'lanche' || m.mealType === 'extra'
                  ? IMAGES.tapiocaEggs
                  : IMAGES.chickenRice;
              const isEditing = editingId === m.id;
              return (
                <div
                  key={m.id}
                  className="bg-surface rounded-2xl p-4 border border-line flex gap-3.5 items-start"
                >
                  <img
                    src={photo}
                    alt={m.title}
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 rounded-xl object-cover shrink-0 border border-line"
                  />
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs text-accent-2 font-medium">
                          {MEAL_TYPE_LABELS[m.mealType]} {m.isEstimated ? '· Estimado' : '· Ajustado'}
                        </p>
                        <h4 className="text-sm font-bold truncate">{m.title}</h4>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) {
                              setEditingId(null);
                              setRowEditError('');
                              setShowManualMacros(false);
                            } else {
                              setEditingId(m.id);
                              setRowFoodText(m.description || m.itemsSummary || m.title);
                              setRowEditError('');
                              setShowManualMacros(false);
                              setRowCal(m.totalCalories);
                              setRowProt(m.totalProteinG);
                              setRowCarbs(m.totalCarbsG);
                              setRowFats(m.totalFatsG);
                            }
                          }}
                          className="p-1.5 text-ink-faint hover:text-accent transition"
                          aria-label="Editar alimentos da refeição"
                          title="Editar o que foi comido"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMeal(m.id)}
                          className="p-1.5 text-ink-faint hover:text-[#FF5C5C] transition"
                          aria-label="Excluir refeição"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2 pt-1">
                        <label className="text-xs text-ink-muted block">O que você comeu?</label>
                        <textarea
                          rows={2}
                          className="w-full bg-elevated border border-line rounded-xl px-2.5 py-2 text-xs text-ink focus:outline-none focus:border-accent-2"
                          value={rowFoodText}
                          onChange={(e) => setRowFoodText(e.target.value)}
                          placeholder="Ex: 100g de tapioca, 2 ovos e 1 banana"
                          maxLength={600}
                        />
                        {rowEditError && <p className="text-xs text-[#FF8A8A]">{rowEditError}</p>}

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleRecalculateMeal(m)}
                            disabled={rowRecalculating || rowFoodText.trim().length < 2}
                            className="px-3 py-1.5 rounded-lg bg-accent-2 text-accent-2-ink text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                          >
                            {rowRecalculating ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="w-3.5 h-3.5" />
                            )}
                            {rowRecalculating ? 'Recalculando...' : 'Recalcular com IA'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setRowEditError('');
                              setShowManualMacros(false);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-elevated text-ink-muted text-xs font-semibold hover:text-ink"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowManualMacros((v) => !v)}
                            className="text-xs text-ink-faint hover:text-ink underline ml-auto"
                          >
                            {showManualMacros ? 'Ocultar números' : 'Ajustar números'}
                          </button>
                        </div>

                        {showManualMacros && (
                          <div className="space-y-2 pt-2 border-t border-line">
                            <div className="grid grid-cols-4 gap-1.5">
                              {[
                                { label: 'kcal', val: rowCal, set: setRowCal },
                                { label: 'P (g)', val: rowProt, set: setRowProt },
                                { label: 'C (g)', val: rowCarbs, set: setRowCarbs },
                                { label: 'G (g)', val: rowFats, set: setRowFats },
                              ].map((f) => (
                                <div key={f.label}>
                                  <span className="text-xs text-ink-faint block mb-0.5">{f.label}</span>
                                  <input
                                    type="number"
                                    min={0}
                                    className="w-full bg-elevated border border-line rounded-lg px-2 py-1 text-xs font-mono text-ink"
                                    value={f.val}
                                    onChange={(e) => f.set(Number(e.target.value))}
                                  />
                                </div>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleSaveManualRowEdit(m)}
                              className="px-3 py-1 rounded-lg bg-accent text-accent-ink text-xs font-bold"
                            >
                              Salvar números
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <>
                        <p className="text-xs text-ink-muted line-clamp-1">{m.itemsSummary || m.description}</p>
                        <div className="flex items-center gap-3 text-xs font-mono tabular-nums pt-0.5 flex-wrap">
                          <span className="text-ink font-semibold">{Math.round(m.totalCalories)} kcal</span>
                          <span className="text-accent">P {Math.round(m.totalProteinG)}g</span>
                          <span className="text-accent-2">C {Math.round(m.totalCarbsG)}g</span>
                          <span className="text-[#7AA2F7]">G {Math.round(m.totalFatsG)}g</span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
