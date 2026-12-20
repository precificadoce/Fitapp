import React, { useState, useMemo } from 'react';
import { Sparkles, Loader2, Trash2, Edit3, Check, X, Info } from 'lucide-react';
import type { MealEntry, MealType, UserProfile } from '../types';
import { getTodayIso, IMAGES, MEAL_TYPE_LABELS } from '../types';
import { estimateMealWithAi, type NutritionEstimateResult } from '../lib/aiApi';
import { ProgressRing } from './Charts';

interface NutritionViewProps {
  profile: UserProfile;
  meals: MealEntry[];
  onAddMeal: (input: Omit<MealEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  onUpdateMeal: (
    id: string,
    patch: Partial<Pick<MealEntry, 'title' | 'totalCalories' | 'totalProteinG' | 'totalCarbsG' | 'totalFatsG' | 'isEstimated' | 'description'>>,
  ) => Promise<void>;
  onDeleteMeal: (id: string) => Promise<void>;
}

export function NutritionView({ profile, meals, onAddMeal, onUpdateMeal, onDeleteMeal }: NutritionViewProps) {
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

  // Existing meal inline edit
  const [editingId, setEditingId] = useState<string | null>(null);
  const [rowCal, setRowCal] = useState(0);
  const [rowProt, setRowProt] = useState(0);
  const [rowCarbs, setRowCarbs] = useState(0);
  const [rowFats, setRowFats] = useState(0);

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
        estimationNote: draft?.estimationNote || 'Valores estimados aproximados.',
        itemsSummary: draft?.items.map((i) => `${i.name} (${i.quantity})`).join(', ') || mealText.trim(),
      });
      setDraft(null);
      setMealText('');
      setCustomMealLabel('');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRowEdit = async (id: string) => {
    await onUpdateMeal(id, {
      totalCalories: rowCal,
      totalProteinG: rowProt,
      totalCarbsG: rowCarbs,
      totalFatsG: rowFats,
      isEstimated: false,
    });
    setEditingId(null);
  };

  const inputCls =
    'w-full bg-[#1A1F27] border border-white/10 rounded-xl px-3 py-2 text-sm text-[#F4F6F9] focus:outline-none focus:border-[#FF8F5E]';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Diário Alimentar</h1>
          <p className="text-xs text-[#8E99A8] mt-1">
            Descreva sua refeição em texto natural. Os valores são estimativas ajustáveis manualmente.
          </p>
        </div>
        <input
          type="date"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
          className="bg-[#13171D] border border-white/10 rounded-xl px-3.5 py-2 text-xs font-mono text-[#F4F6F9] focus:outline-none focus:border-[#FF8F5E]"
        />
      </div>

      {/* Top Row: My Diary Calorie Ring + Smart Text Input */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Summary Card (Screenshot 1 My Diary inspired!) */}
        <div className="lg:col-span-5 bg-[#13171D] rounded-3xl p-5 sm:p-6 border border-white/5 flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-3">
              <div>
                <p className="text-xs text-[#8E99A8]">Consumido</p>
                <p className="text-2xl font-extrabold font-mono tabular-nums">
                  {Math.round(totals.cal)} <span className="text-xs font-normal text-[#7D8794]">kcal</span>
                </p>
              </div>
              <div>
                <p className="text-xs text-[#8E99A8]">Meta diária</p>
                <p className="text-base font-bold font-mono tabular-nums text-[#CBD3DE]">
                  {targetKcal} <span className="text-xs font-normal text-[#7D8794]">kcal</span>
                </p>
              </div>
              <p className="text-[11px] text-[#7D8794]">
                Média 7 dias: <span className="font-mono tabular-nums text-[#CBD3DE]">{weeklyTotals.avgCal} kcal</span> ·{' '}
                <span className="font-mono tabular-nums text-[#CBD3DE]">{weeklyTotals.avgProt}g prot</span>
              </p>
            </div>

            <ProgressRing value={totals.cal} max={targetKcal} size={126} strokeWidth={11} color="#FF8F5E">
              <span className="text-2xl font-extrabold font-mono tabular-nums leading-none">{kcalLeft}</span>
              <span className="text-[10px] text-[#8E99A8] mt-1">kcal restantes</span>
            </ProgressRing>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-3 border-t border-white/5">
            {[
              { label: 'Carboidratos', val: Math.round(totals.carbs), max: targetCarbs, color: '#FF8F5E' },
              { label: 'Proteínas', val: Math.round(totals.prot), max: targetProt, color: '#C8F135' },
              { label: 'Gorduras', val: Math.round(totals.fats), max: targetFats, color: '#7AA2F7' },
            ].map((m) => {
              const rem = Math.max(0, m.max - m.val);
              return (
                <div key={m.label} className="space-y-1.5">
                  <p className="text-[11px] text-[#9AA4B2] truncate">{m.label}</p>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, Math.round((m.val / Math.max(1, m.max)) * 100))}%`,
                        backgroundColor: m.color,
                      }}
                    />
                  </div>
                  <p className="text-[11px] font-mono tabular-nums text-[#CBD3DE]">{rem}g restam</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Smart AI Meal Input */}
        <div className="lg:col-span-7 bg-[#13171D] rounded-3xl p-5 sm:p-6 border border-white/5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-base font-bold inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FF8F5E]" /> Registrar refeição com IA
            </h2>
            <div className="w-full sm:w-auto grid grid-cols-3 sm:flex items-center gap-1 bg-[#1A1F27] p-1 rounded-xl">
              {(Object.keys(MEAL_TYPE_LABELS) as MealType[]).map((mt) => (
                <button
                  key={mt}
                  type="button"
                  onClick={() => setMealType(mt)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap text-center transition ${
                    mealType === mt ? 'bg-[#FF8F5E] text-[#090C10]' : 'text-[#8E99A8] hover:text-white'
                  }`}
                >
                  {MEAL_TYPE_LABELS[mt].split(' ')[0]}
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
                className="text-xs text-[#9AA4B2] hover:text-[#FF8F5E] transition"
              >
                Usar exemplo: tapioca, ovos e leite
              </button>
              <button
                type="submit"
                disabled={estimating || mealText.trim().length < 2}
                className="px-5 py-2.5 rounded-xl bg-[#FF8F5E] text-[#090C10] font-bold text-xs inline-flex items-center gap-2 hover:brightness-105 transition disabled:opacity-50"
              >
                {estimating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                Estimar nutrientes
              </button>
            </div>
          </form>

          {estimateError && <p className="text-xs text-[#FF8A8A]">{estimateError}</p>}

          {draft && (
            <div className="bg-[#1A1F27] rounded-2xl p-4 border border-[#FF8F5E]/30 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <label className="text-[11px] text-[#8E99A8]">Título da refeição</label>
                  <input className={inputCls} value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
                </div>
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  className="p-1.5 text-[#7D8794] hover:text-white mt-4"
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
                    <label className="text-[10px] text-[#8E99A8]">{f.label}</label>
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

              <p className="text-[11px] text-[#9AA4B2] flex items-start gap-1.5 leading-relaxed">
                <Info className="w-3.5 h-3.5 text-[#FF8F5E] shrink-0 mt-0.5" />
                <span>{draft.estimationNote}</span>
              </p>

              {draft.suggestion && (
                <p className="text-xs text-[#C8F135] leading-relaxed">
                  <strong>Sugestão compatível:</strong> {draft.suggestion}
                </p>
              )}

              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={saving}
                className="w-full h-10 rounded-xl bg-[#C8F135] text-[#090C10] font-bold text-xs inline-flex items-center justify-center gap-2 hover:brightness-105 transition disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                Salvar no diário alimentar
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Logged Meals List with Food Thumbnails (Screenshot 1 Breakfast card style!) */}
      <div className="space-y-3">
        <h3 className="text-base font-bold">Refeições registradas em {selectedDate.slice(8, 10)}/{selectedDate.slice(5, 7)}</h3>
        {dayMeals.length === 0 ? (
          <div className="bg-[#13171D] rounded-3xl p-8 border border-white/5 text-center text-sm text-[#7D8794]">
            Nenhuma refeição registrada nesta data. Descreva o que comeu acima para calcular automaticamente.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {dayMeals.map((m) => {
              const photo =
                m.mealType === 'cafe' || m.mealType === 'lanche' || m.mealType === 'extra'
                  ? IMAGES.tapiocaEggs
                  : IMAGES.chickenRice;
              const isEditing = editingId === m.id;
              return (
                <div
                  key={m.id}
                  className="bg-[#13171D] rounded-2xl p-4 border border-white/5 flex gap-3.5 items-start"
                >
                  <img
                    src={photo}
                    alt={m.title}
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 rounded-xl object-cover shrink-0 border border-white/5"
                  />
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] text-[#FF8F5E] font-medium">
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
                            } else {
                              setEditingId(m.id);
                              setRowCal(m.totalCalories);
                              setRowProt(m.totalProteinG);
                              setRowCarbs(m.totalCarbsG);
                              setRowFats(m.totalFatsG);
                            }
                          }}
                          className="p-1.5 text-[#7D8794] hover:text-[#C8F135] transition"
                          aria-label="Editar valores nutricionais"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMeal(m.id)}
                          className="p-1.5 text-[#7D8794] hover:text-[#FF5C5C] transition"
                          aria-label="Excluir refeição"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2 pt-1">
                        <div className="grid grid-cols-4 gap-1.5">
                          <input type="number" className="bg-[#1A1F27] rounded-lg px-2 py-1 text-xs font-mono" value={rowCal} onChange={(e) => setRowCal(Number(e.target.value))} />
                          <input type="number" className="bg-[#1A1F27] rounded-lg px-2 py-1 text-xs font-mono" value={rowProt} onChange={(e) => setRowProt(Number(e.target.value))} />
                          <input type="number" className="bg-[#1A1F27] rounded-lg px-2 py-1 text-xs font-mono" value={rowCarbs} onChange={(e) => setRowCarbs(Number(e.target.value))} />
                          <input type="number" className="bg-[#1A1F27] rounded-lg px-2 py-1 text-xs font-mono" value={rowFats} onChange={(e) => setRowFats(Number(e.target.value))} />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSaveRowEdit(m.id)}
                          className="px-3 py-1 rounded-lg bg-[#C8F135] text-[#090C10] text-xs font-bold"
                        >
                          Salvar ajuste
                        </button>
                      </div>
                    ) : (
                      <>
                        <p className="text-xs text-[#8E99A8] line-clamp-1">{m.itemsSummary || m.description}</p>
                        <div className="flex items-center gap-3 text-xs font-mono tabular-nums pt-0.5 flex-wrap">
                          <span className="text-[#F4F6F9] font-semibold">{Math.round(m.totalCalories)} kcal</span>
                          <span className="text-[#C8F135]">P {Math.round(m.totalProteinG)}g</span>
                          <span className="text-[#FF8F5E]">C {Math.round(m.totalCarbsG)}g</span>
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
