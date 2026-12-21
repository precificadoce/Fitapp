import {
  Flame,
  Play,
  Dumbbell,
  Utensils,
  MessageSquare,
  TrendingUp,
  Droplets,
  Check,
  Sparkles,
  Scale,
  Target,
} from 'lucide-react';
import type {
  AppTab,
  BodyLog,
  GlucoseLog,
  MealEntry,
  UserProfile,
  WaterLog,
  WorkoutPlan,
  WorkoutSession,
  WorkoutSet,
} from '../types';
import { estimateDailyWaterMl, formatWaterMl, getTodayIso, GOAL_LABELS, IMAGES } from '../types';
import { buildPlanTimeline, extractPlanMacroTargets, formatMacroSummary } from '../lib/planUtils';
import { ProgressRing } from './Charts';

interface DashboardViewProps {
  profile: UserProfile;
  workouts: WorkoutSession[];
  sets: WorkoutSet[];
  plans: WorkoutPlan[];
  meals: MealEntry[];
  waterLogs: WaterLog[];
  bodyLogs: BodyLog[];
  glucoseLogs: GlucoseLog[];
  onAddWater: (date: string, deltaMl: number) => Promise<void>;
  onNavigate: (tab: AppTab) => void;
  onSeedDemo: () => Promise<void>;
  seeding: boolean;
}

const WEEK_DAYS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

export function DashboardView({
  profile,
  workouts,
  sets,
  plans,
  meals,
  waterLogs,
  bodyLogs,
  glucoseLogs,
  onAddWater,
  onNavigate,
  onSeedDemo,
  seeding,
}: DashboardViewProps) {
  const today = getTodayIso();
  const planTimeline = buildPlanTimeline(plans, sets, workouts, today);
  const todayMeals = meals.filter((m) => m.date === today);
  const caloriesEaten = Math.round(todayMeals.reduce((s, m) => s + m.totalCalories, 0));
  const proteinEaten = Math.round(todayMeals.reduce((s, m) => s + m.totalProteinG, 0));
  const carbsEaten = Math.round(todayMeals.reduce((s, m) => s + m.totalCarbsG, 0));
  const fatsEaten = Math.round(todayMeals.reduce((s, m) => s + m.totalFatsG, 0));
  const todayWaterMl = waterLogs.find((w) => w.date === today)?.amountMl ?? 0;
  const waterGoalMl = profile.dailyWaterMl ?? estimateDailyWaterMl(profile.currentWeightKg);
  const waterPct = Math.min(100, Math.round((todayWaterMl / Math.max(1, waterGoalMl)) * 100));

  const targetKcal = profile.dailyCalories || 2300;
  const targetProt = profile.dailyProteinG || 150;
  const targetCarbs = profile.dailyCarbsG || 250;
  const targetFats = profile.dailyFatsG || 65;

  const kcalLeft = Math.max(0, targetKcal - caloriesEaten);
  const burnedKcal = workouts
    .filter((w) => w.date === today && w.status === 'completed')
    .reduce((s, w) => s + (w.estimatedKcal || 300), 0);

  // Weekly completed workouts (last 7 days)
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 6);
  const weekAgoIso = `${weekAgo.getFullYear()}-${String(weekAgo.getMonth() + 1).padStart(2, '0')}-${String(weekAgo.getDate()).padStart(2, '0')}`;
  const recentCompleted = workouts.filter((w) => w.status === 'completed' && w.date >= weekAgoIso);
  const completedCount = Math.min(profile.weeklyFrequency, recentCompleted.length);
  const weekPct = Math.round((completedCount / Math.max(1, profile.weeklyFrequency)) * 100);

  const latestWeight = bodyLogs[0]?.weightKg ?? profile.currentWeightKg ?? 0;
  const lastWorkout = workouts.find((w) => w.status === 'completed') || workouts[0];
  const lastGlucose = glucoseLogs[0];

  const firstName = profile.name.split(' ')[0];
  const hasAnyData = workouts.length > 0 || meals.length > 0 || bodyLogs.length > 0;

  return (
    <div className="space-y-6">
      {/* Greeting Header matching Screenshot 2 */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm text-ink-muted">Bom dia, {firstName}</p>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-[1.08] [text-wrap:balance]">
            Pronto para evoluir <span className="text-accent">sua força.</span>
          </h1>
          <p className="text-xs text-ink-faint">
            {GOAL_LABELS[profile.goal]} · Divisão {profile.activeSplit || 'ABC'} · Meta {profile.weeklyFrequency} treinos/semana
          </p>
        </div>

        <div className="flex items-center gap-3">
          {!hasAnyData && (
            <button
              type="button"
              onClick={onSeedDemo}
              disabled={seeding}
              className="px-4 py-2.5 rounded-xl bg-elevated border border-line text-xs font-semibold text-accent hover:bg-elevated-hover transition whitespace-nowrap disabled:opacity-60"
            >
              {seeding ? 'Carregando...' : 'Carregar exemplo'}
            </button>
          )}
          <div className="flex items-center gap-2.5 bg-surface border border-line rounded-2xl px-4 py-2.5">
            <Flame className="w-5 h-5 text-accent-2" />
            <div>
              <p className="text-xs text-ink-muted leading-tight">Sequência</p>
              <p className="text-sm font-bold font-mono tabular-nums text-ink">
                {profile.streakDays ?? recentCompleted.length} dias
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main 2-Column Responsive Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left Column */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* Weekly Progress Card (Screenshot 2 inspired) */}
          <div className="bg-surface rounded-3xl p-5 sm:p-6 border border-line flex items-center justify-between gap-4">
            <div className="space-y-3 min-w-0">
              <div>
                <p className="text-xs text-ink-muted">Progresso semanal</p>
                <p className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums tracking-tight mt-0.5">
                  {completedCount} <span className="text-ink-faint">/ {profile.weeklyFrequency}</span>
                </p>
                <p className="text-xs text-ink-muted">Treinos concluídos nesta semana</p>
              </div>
              <div className="flex items-center gap-2">
                {WEEK_DAYS.map((day, idx) => {
                  const done = idx < completedCount;
                  return (
                    <div key={`${day}-${idx}`} className="flex flex-col items-center gap-1">
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition ${
                          done
                            ? 'bg-accent text-accent-ink'
                            : 'bg-elevated text-ink-faint border border-line'
                        }`}
                      >
                        {done ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : day}
                      </span>
                      <span className="text-xs text-ink-faint">{day}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <ProgressRing value={completedCount} max={profile.weeklyFrequency} size={98} strokeWidth={9} color="var(--ms-accent)">
              <span className="text-xl font-extrabold font-mono tabular-nums">{weekPct}%</span>
            </ProgressRing>
          </div>

          {/* Today's Workout Hero Photo Card (Both Screenshots inspired) */}
          <div className="relative rounded-3xl overflow-hidden min-h-[235px] sm:min-h-[260px] flex flex-col justify-end p-5 sm:p-6 border border-line group">
            <img
              src={IMAGES.upperBody}
              alt="Treino de força superior"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090C10]/90 via-[#090C10]/60 to-[#090C10]/20" />
            <div className="relative z-10 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <p className="text-xs font-semibold text-white/85 dark:text-accent">
                    {planTimeline.active
                      ? `Plano atual · Fase ${planTimeline.active.phaseNumber} · Semana ${planTimeline.active.currentWeek} de ${planTimeline.active.durationWeeks}`
                      : 'Treino programado'}
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight text-white">
                    {planTimeline.active
                      ? planTimeline.active.plan.name
                      : lastWorkout
                        ? lastWorkout.title
                        : `Treino ${profile.activeSplit || 'ABC'} — Superiores`}
                  </h2>
                  <p className="text-xs text-[#D5DCE6]">
                    {planTimeline.active
                      ? `Divisão ${planTimeline.active.plan.splitType} · ${planTimeline.active.setsCount} séries nesta fase`
                      : lastWorkout
                        ? `${lastWorkout.durationMin} min · ${lastWorkout.muscleGroups || 'Força e hipertrofia'}`
                        : '50 min · Foco em hipertrofia e progressão'}
                  </p>
                  {planTimeline.active && (() => {
                    const activeMacros = extractPlanMacroTargets(planTimeline.active.plan);
                    if (!activeMacros) return null;
                    return (
                      <p className="text-xs font-mono tabular-nums text-[#FFBA96] dark:text-accent-2">
                        {formatMacroSummary(activeMacros)}
                      </p>
                    );
                  })()}
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('workouts')}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-white text-[#0F172A] dark:bg-accent dark:text-accent-ink font-bold text-sm hover:brightness-95 active:scale-[0.98] transition whitespace-nowrap shrink-0"
                >
                  {planTimeline.active ? 'Abrir plano' : 'Iniciar treino'}
                  <Play className="w-4 h-4 fill-current" />
                </button>
              </div>
              {planTimeline.active && (
                <div className="h-1.5 rounded-full bg-white/25 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-white dark:bg-accent transition-all duration-300"
                    style={{ width: `${planTimeline.active.progressPct}%` }}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Upcoming Sequential Phases Preview */}
          {planTimeline.upcoming.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('workouts')}
              className="bg-surface hover:bg-elevated border border-line rounded-2xl p-4 text-left space-y-2.5 transition"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-accent-2">Próximas fases do ciclo</span>
                <span className="text-ink-muted font-mono">{planTimeline.totalWeeks} sem. total</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {planTimeline.upcoming.slice(0, 2).map((item) => (
                  <div
                    key={item.plan.id}
                    className="bg-elevated rounded-xl px-3.5 py-2.5 border border-line min-w-0"
                  >
                    <p className="text-xs font-semibold text-ink truncate">{item.plan.name}</p>
                    <p className="text-xs text-ink-muted font-mono mt-0.5">
                      Sem. {item.startWeek}–{item.endWeek} · {item.durationWeeks} sem.
                    </p>
                  </div>
                ))}
              </div>
            </button>
          )}

          {/* Quick Actions 4-Tile Strip (Screenshot 2) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { tab: 'workouts' as AppTab, label: 'Treinos', icon: Dumbbell, accent: 'text-accent' },
              { tab: 'nutrition' as AppTab, label: 'Nutrição', icon: Utensils, accent: 'text-accent-2' },
              { tab: 'coach' as AppTab, label: 'IA Coach', icon: MessageSquare, accent: 'text-accent' },
              {
                tab: (profile.diabetesEnabled ? 'diabetes' : 'progress') as AppTab,
                label: profile.diabetesEnabled ? 'Diabetes' : 'Evolução',
                icon: profile.diabetesEnabled ? Droplets : TrendingUp,
                accent: profile.diabetesEnabled ? 'text-accent-2' : 'text-accent',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onNavigate(item.tab)}
                  className="bg-surface hover:bg-elevated border border-line rounded-2xl p-4 flex flex-col items-center justify-center gap-2 transition active:scale-[0.98] min-h-[82px]"
                >
                  <Icon className={`w-5 h-5 ${item.accent}`} />
                  <span className="text-xs font-semibold text-ink-body whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          {/* Nutrition Calorie Ring Summary Card (Screenshot 1 My Diary inspired!) */}
          <div className="bg-surface rounded-3xl p-5 sm:p-6 border border-line space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-ink-muted">Balanço nutricional de hoje</p>
                <h3 className="text-lg font-bold tracking-tight mt-0.5">Diário Alimentar</h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('nutrition')}
                className="text-xs font-semibold text-accent-2 hover:underline whitespace-nowrap"
              >
                Abrir diário
              </button>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="space-y-3">
                <div>
                  <p className="text-xs text-ink-muted">Consumido</p>
                  <p className="text-xl font-bold font-mono tabular-nums text-ink">
                    {caloriesEaten} <span className="text-xs font-normal text-ink-faint">kcal</span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-ink-muted">Gasto no treino</p>
                  <p className="text-xl font-bold font-mono tabular-nums text-accent-2">
                    {burnedKcal} <span className="text-xs font-normal text-ink-faint">kcal</span>
                  </p>
                </div>
              </div>

              <ProgressRing value={caloriesEaten} max={targetKcal} size={118} strokeWidth={10} color="var(--ms-accent-2)">
                <span className="text-xl font-extrabold font-mono tabular-nums leading-none">{kcalLeft}</span>
                <span className="text-[11px] text-ink-muted mt-1">kcal restantes</span>
              </ProgressRing>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-line">
              {[
                { label: 'Proteínas', val: proteinEaten, max: targetProt, color: 'var(--ms-accent)' },
                { label: 'Carboidratos', val: carbsEaten, max: targetCarbs, color: 'var(--ms-accent-2)' },
                { label: 'Gorduras', val: fatsEaten, max: targetFats, color: '#7AA2F7' },
              ].map((m) => (
                <div key={m.label} className="space-y-1.5">
                  <p className="text-xs text-ink-muted truncate">{m.label}</p>
                  <div className="h-1.5 rounded-full bg-line-strong overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, Math.round((m.val / Math.max(1, m.max)) * 100))}%`,
                        backgroundColor: m.color,
                      }}
                    />
                  </div>
                  <p className="text-xs font-mono tabular-nums text-ink-soft">
                    {m.val} / {m.max}g
                  </p>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-line flex items-center justify-between gap-3">
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-muted inline-flex items-center gap-1.5 font-medium">
                    <Droplets className="w-3.5 h-3.5 text-[#38BDF8]" />
                    Água hoje
                  </span>
                  <span className="font-mono tabular-nums text-ink-soft">
                    {formatWaterMl(todayWaterMl)} / {formatWaterMl(waterGoalMl)}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-line-strong overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#38BDF8] transition-all duration-300"
                    style={{ width: `${waterPct}%` }}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => void onAddWater(today, 250)}
                className="px-3 py-2 rounded-xl bg-[#38BDF8]/15 border border-[#38BDF8]/30 text-[#38BDF8] text-xs font-bold hover:bg-[#38BDF8]/25 active:scale-[0.98] transition whitespace-nowrap shrink-0"
              >
                +250 ml
              </button>
            </div>
          </div>

          {/* 2x2 Compact Metrics Grid (Screenshot 1 Statistics inspired!) */}
          <div className="grid grid-cols-2 gap-3.5">
            <div className="bg-surface rounded-2xl p-4 border border-line space-y-1">
              <div className="flex items-center justify-between text-ink-muted">
                <span className="text-xs">Peso atual</span>
                <Scale className="w-4 h-4 text-accent" />
              </div>
              <p className="text-2xl font-extrabold font-mono tabular-nums">
                {latestWeight ? latestWeight.toFixed(1) : '--'}{' '}
                <span className="text-xs font-normal text-ink-faint">kg</span>
              </p>
            </div>

            <div className="bg-surface rounded-2xl p-4 border border-line space-y-1">
              <div className="flex items-center justify-between text-ink-muted">
                <span className="text-xs">Meta de peso</span>
                <Target className="w-4 h-4 text-accent-2" />
              </div>
              <p className="text-2xl font-extrabold font-mono tabular-nums">
                {profile.targetWeightKg ? profile.targetWeightKg.toFixed(1) : '--'}{' '}
                <span className="text-xs font-normal text-ink-faint">kg</span>
              </p>
            </div>

            <div className="bg-surface rounded-2xl p-4 border border-line space-y-1">
              <div className="flex items-center justify-between text-ink-muted">
                <span className="text-xs">Treinos no mês</span>
                <Dumbbell className="w-4 h-4 text-accent" />
              </div>
              <p className="text-2xl font-extrabold font-mono tabular-nums">
                {workouts.filter((w) => w.status === 'completed').length}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate(profile.diabetesEnabled ? 'diabetes' : 'progress')}
              className="bg-surface hover:bg-elevated rounded-2xl p-4 border border-line space-y-1 text-left transition"
            >
              <div className="flex items-center justify-between text-ink-muted">
                <span className="text-xs">{profile.diabetesEnabled ? 'Última glicemia' : 'Consistência'}</span>
                {profile.diabetesEnabled ? (
                  <Droplets className="w-4 h-4 text-accent-2" />
                ) : (
                  <TrendingUp className="w-4 h-4 text-accent" />
                )}
              </div>
              <p className="text-2xl font-extrabold font-mono tabular-nums">
                {profile.diabetesEnabled
                  ? lastGlucose
                    ? `${lastGlucose.valueMgDl}`
                    : '--'
                  : `${weekPct}%`}
                {profile.diabetesEnabled && lastGlucose ? (
                  <span className="text-xs font-normal text-ink-faint"> mg/dL</span>
                ) : null}
              </p>
            </button>
          </div>

          {/* Direct AI Coach Shortcut Card */}
          <button
            type="button"
            onClick={() => onNavigate('coach')}
            className="mt-auto bg-elevated hover:bg-elevated-hover border border-accent/20 rounded-3xl p-5 flex items-center justify-between gap-4 text-left transition"
          >
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-semibold text-accent inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Treinador digital
              </p>
              <p className="text-sm font-bold text-ink">Registre treinos ou refeições conversando</p>
              <p className="text-xs text-ink-muted truncate">
                Ex: "Comi 200 g de arroz e 150 g de frango"
              </p>
            </div>
            <span className="w-10 h-10 rounded-2xl bg-accent text-accent-ink flex items-center justify-center shrink-0">
              <MessageSquare className="w-5 h-5" />
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
