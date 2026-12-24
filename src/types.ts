export type UserGoal = 'hipertrofia' | 'emagrecimento' | 'manutencao' | 'condicionamento';
export type ExperienceLevel = 'iniciante' | 'intermediario' | 'avancado';
export type UserSex = 'masculino' | 'feminino' | 'outro' | 'nao_informado';
export type PlanTier = 'free' | 'premium';
export type MealType = 'cafe' | 'lanche_manha' | 'almoco' | 'lanche' | 'jantar' | 'ceia' | 'extra';
export type GlucoseContext =
  | 'jejum'
  | 'pre_refeicao'
  | 'pos_refeicao'
  | 'pre_treino'
  | 'pos_treino'
  | 'dormir'
  | 'outro';
export type EpisodeType = 'normal' | 'hypo' | 'hyper';
export type MemoryCategory = 'treino' | 'nutricao' | 'saude' | 'lesao' | 'preferencia' | 'rotina';
export type AppTab = 'home' | 'workouts' | 'nutrition' | 'coach' | 'progress' | 'diabetes' | 'profile';

export interface UserProfile {
  ownerId: string;
  name: string;
  email?: string;
  age?: number;
  sex?: UserSex;
  heightCm?: number;
  currentWeightKg?: number;
  targetWeightKg?: number;
  goal: UserGoal;
  experience: ExperienceLevel;
  weeklyFrequency: number;
  equipment?: string;
  limitations?: string;
  foodPreferences?: string;
  activeSplit?: string;
  planTier: PlanTier;
  dailyCalories?: number;
  dailyProteinG?: number;
  dailyCarbsG?: number;
  dailyFatsG?: number;
  dailyWaterMl?: number;
  diabetesEnabled: boolean;
  glucoseLowLimit?: number;
  glucoseHighLimit?: number;
  streakDays?: number;
  onboardingCompleted: boolean;
  healthConsentAccepted: boolean;
  healthConsentAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkoutSession {
  id: string;
  ownerId: string;
  date: string;
  title: string;
  splitTag?: string;
  muscleGroups?: string;
  durationMin: number;
  estimatedKcal?: number;
  rpe?: number;
  notes?: string;
  status: 'planned' | 'completed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkoutSet {
  id: string;
  ownerId: string;
  workoutId?: string;
  date: string;
  exerciseName: string;
  muscleGroup: string;
  setNumber: number;
  weightKg: number;
  reps: number;
  restSec?: number;
  rpe?: number;
  toFailure: boolean;
  notes?: string;
  createdAt?: unknown;
}

export type PlanStatus = 'active' | 'upcoming' | 'completed';

export interface MacroTargets {
  dailyCalories: number;
  dailyProteinG: number;
  dailyCarbsG: number;
  dailyFatsG: number;
  dailyWaterMl?: number;
}

export interface WorkoutPlan {
  id: string;
  ownerId: string;
  name: string;
  splitType: string;
  goal?: string;
  summary?: string;
  scheduleText: string;
  deloadNote?: string;
  isActive: boolean;
  durationWeeks?: number;
  phaseOrder?: number;
  startDate?: string;
  planStatus?: PlanStatus;
  targetCalories?: number;
  targetProteinG?: number;
  targetCarbsG?: number;
  targetFatsG?: number;
  targetWaterMl?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MealEntry {
  id: string;
  ownerId: string;
  date: string;
  mealType: MealType;
  title: string;
  description?: string;
  totalCalories: number;
  totalProteinG: number;
  totalCarbsG: number;
  totalFatsG: number;
  isEstimated: boolean;
  estimationNote?: string;
  itemsSummary?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WaterLog {
  id: string;
  ownerId: string;
  date: string;
  amountMl: number;
  goalMl?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BodyLog {
  id: string;
  ownerId: string;
  date: string;
  weightKg: number;
  waistCm?: number;
  chestCm?: number;
  armsCm?: number;
  shouldersCm?: number;
  thighsCm?: number;
  calvesCm?: number;
  notes?: string;
  createdAt?: unknown;
}

export interface GlucoseLog {
  id: string;
  ownerId: string;
  date: string;
  time: string;
  valueMgDl: number;
  context: GlucoseContext;
  carbsG?: number;
  exerciseNote?: string;
  insulinNote?: string;
  episodeType: EpisodeType;
  notes?: string;
  createdAt?: unknown;
}

export interface ChatMessage {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  content: string;
  actionSummary?: string;
  createdAt?: unknown;
}

export interface AiMemoryItem {
  id: string;
  ownerId: string;
  category: MemoryCategory;
  fact: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const IMAGES = {
  upperBody: '/src/assets/images/hero_upper_body_1797735813564.jpg',
  benchPress: '/src/assets/images/hero_bench_press_1797735815592.jpg',
  fullBody: '/src/assets/images/hero_full_body_1797735813878.jpg',
  muscleBack: '/src/assets/images/muscle_back_1797818031421.jpg',
  muscleShoulders: '/src/assets/images/muscle_shoulders_1797818031772.jpg',
  muscleBiceps: '/src/assets/images/muscle_biceps_1797818031584.jpg',
  muscleTriceps: '/src/assets/images/muscle_triceps_1797818032752.jpg',
  muscleLegs: '/src/assets/images/muscle_legs_1797818033349.jpg',
  muscleAbs: '/src/assets/images/muscle_abs_1797818031734.jpg',
  tapiocaEggs: '/src/assets/images/meal_tapioca_eggs_1797735813588.jpg',
  chickenRice: '/src/assets/images/meal_chicken_rice_1797735814299.jpg',
  avatar: '/src/assets/images/avatar_athlete_1797735814605.jpg',
} as const;

export function getMuscleHeroImage(muscleGroup: string): string {
  const normalized = (muscleGroup || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (normalized.includes('costa') || normalized.includes('dorsal') || normalized.includes('trapezio')) {
    return IMAGES.muscleBack;
  }
  if (normalized.includes('ombro') || normalized.includes('deltoide')) {
    return IMAGES.muscleShoulders;
  }
  if (normalized.includes('bicep') || normalized.includes('antebraco')) {
    return IMAGES.muscleBiceps;
  }
  if (normalized.includes('tricep')) {
    return IMAGES.muscleTriceps;
  }
  if (
    normalized.includes('perna') ||
    normalized.includes('gluteo') ||
    normalized.includes('coxa') ||
    normalized.includes('quadriceps') ||
    normalized.includes('posterior') ||
    normalized.includes('panturrilha')
  ) {
    return IMAGES.muscleLegs;
  }
  if (normalized.includes('abdom') || normalized.includes('core') || normalized.includes('lombar')) {
    return IMAGES.muscleAbs;
  }
  return IMAGES.benchPress;
}

export const GOAL_LABELS: Record<UserGoal, string> = {
  hipertrofia: 'Hipertrofia',
  emagrecimento: 'Emagrecimento',
  manutencao: 'Manutenção',
  condicionamento: 'Condicionamento',
};

export const EXPERIENCE_LABELS: Record<ExperienceLevel, string> = {
  iniciante: 'Iniciante',
  intermediario: 'Intermediário',
  avancado: 'Avançado',
};

export const MEAL_TYPE_LABELS: Record<MealType, string> = {
  cafe: 'Café da manhã',
  lanche_manha: 'Lanche da manhã',
  almoco: 'Almoço',
  lanche: 'Lanche',
  jantar: 'Jantar',
  ceia: 'Ceia',
  extra: 'Extra / Outro',
};

export const GLUCOSE_CONTEXT_LABELS: Record<GlucoseContext, string> = {
  jejum: 'Em jejum',
  pre_refeicao: 'Pré-refeição',
  pos_refeicao: 'Pós-refeição',
  pre_treino: 'Pré-treino',
  pos_treino: 'Pós-treino',
  dormir: 'Antes de dormir',
  outro: 'Outro momento',
};

export const MEMORY_CATEGORY_LABELS: Record<MemoryCategory, string> = {
  treino: 'Treino',
  nutricao: 'Nutrição',
  saude: 'Saúde',
  lesao: 'Restrição / Lesão',
  preferencia: 'Preferência',
  rotina: 'Rotina',
};

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function estimateDailyTargets(params: {
  weightKg: number;
  heightCm: number;
  age: number;
  sex: UserSex;
  weeklyFrequency: number;
  goal: UserGoal;
}) {
  const { weightKg, heightCm, age, sex, weeklyFrequency, goal } = params;
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'feminino' ? -161 : 5);
  const activity = weeklyFrequency >= 5 ? 1.62 : weeklyFrequency >= 3 ? 1.48 : 1.32;
  let calories = Math.round(base * activity);
  if (goal === 'hipertrofia') calories += 250;
  if (goal === 'emagrecimento') calories -= 380;
  calories = Math.max(1200, Math.min(6000, calories));

  const proteinG = Math.round(weightKg * (goal === 'emagrecimento' ? 2.0 : 1.8));
  const fatsG = Math.round((calories * 0.25) / 9);
  const carbsG = Math.max(40, Math.round((calories - proteinG * 4 - fatsG * 9) / 4));

  return {
    dailyCalories: calories,
    dailyProteinG: proteinG,
    dailyCarbsG: carbsG,
    dailyFatsG: fatsG,
  };
}

export function estimateDailyWaterMl(weightKg?: number): number {
  const base = weightKg && weightKg > 0 ? Math.round((weightKg * 35) / 100) * 100 : 2500;
  return Math.max(1500, Math.min(5000, base));
}

export function formatWaterMl(ml: number): string {
  const safe = Math.max(0, Math.round(ml));
  if (safe >= 1000) {
    return `${(safe / 1000).toLocaleString('pt-BR', { minimumFractionDigits: safe % 1000 === 0 ? 0 : 1, maximumFractionDigits: 2 })} L`;
  }
  return `${safe} ml`;
}
