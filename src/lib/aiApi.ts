import { auth } from './firebase';
import { getApiBaseUrl, isCapacitorNative, normalizeApiBaseUrl } from './platform';
import type { MacroTargets, MealType, UserProfile, WorkoutSet, GlucoseLog, MealEntry, WorkoutSession, AiMemoryItem } from '../types';

export interface EstimatedMealItem {
  name: string;
  quantity: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatsG: number;
}

export interface NutritionEstimateResult {
  title: string;
  items: EstimatedMealItem[];
  totalCalories: number;
  totalProteinG: number;
  totalCarbsG: number;
  totalFatsG: number;
  estimationNote?: string;
  suggestion: string;
}

export interface TrainerProgramResult {
  name: string;
  splitType: string;
  durationWeeks?: number;
  phaseOrder?: number;
  summary: string;
  scheduleText: string;
  deloadNote: string;
  macroTargets?: MacroTargets;
}

export interface DetectedWorkoutSet {
  exerciseName: string;
  muscleGroup: string;
  weightKg: number;
  reps: number;
  rpe?: number;
  toFailure?: boolean;
}

export interface ChatDetectedAction {
  type: 'none' | 'weight' | 'meal' | 'workout' | 'sets' | 'glucose' | 'water' | 'macro_targets';
  weightKg?: number;
  waterMl?: number;
  macroTargets?: MacroTargets;
  title?: string;
  mealType?: MealType;
  calories?: number;
  proteinG?: number;
  carbsG?: number;
  fatsG?: number;
  muscleGroups?: string;
  durationMin?: number;
  estimatedKcal?: number;
  sets?: DetectedWorkoutSet[];
  glucoseMgDl?: number;
  glucoseContext?: GlucoseLog['context'];
}

export interface ChatResponseResult {
  reply: string;
  actionSummary?: string;
  detectedAction: ChatDetectedAction;
  newMemory?: {
    category: AiMemoryItem['category'];
    fact: string;
  };
}

function buildApiUrl(path: string, overrideBaseUrl?: string): string {
  const base = overrideBaseUrl !== undefined ? normalizeApiBaseUrl(overrideBaseUrl) : getApiBaseUrl();
  if (!base && isCapacitorNative()) {
    throw new Error(
      'Servidor de IA não configurado neste APK. Abra Perfil > Servidor de IA e informe a URL HTTPS do seu backend online.',
    );
  }
  return `${base}${path}`;
}

export async function checkAiServerHealth(overrideBaseUrl?: string): Promise<boolean> {
  const url = buildApiUrl('/api/health', overrideBaseUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, { method: 'GET', signal: controller.signal });
    if (!res.ok) return false;
    const data = await res.json().catch(() => ({}));
    return Boolean(data?.ok);
  } finally {
    clearTimeout(timeout);
  }
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const url = buildApiUrl(path);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const idToken = await currentUser.getIdToken();
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
    } catch {
      // Proceed without Authorization header if offline token refresh fails
    }
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(
      isCapacitorNative()
        ? 'Não foi possível alcançar o servidor de IA. Verifique sua internet e a URL em Perfil > Servidor de IA.'
        : 'Erro ao comunicar com o servidor de IA.',
    );
  }
  const contentType = res.headers.get('content-type') || '';
  if (isCapacitorNative() && (res.redirected || (res.ok && !contentType.includes('application/json')))) {
    throw new Error(
      'A URL configurada em Perfil > Servidor de IA exige login no navegador ou não é o servidor publicado. Publique o app e use a URL final HTTPS.',
    );
  }
  const data = contentType.includes('application/json') ? await res.json().catch(() => ({})) : {};
  if (!res.ok) {
    if (isCapacitorNative() && res.status === 404) {
      throw new Error(
        'Servidor de IA não encontrado (404) nessa URL. Publique o app e atualize o endereço em Perfil > Servidor de IA.',
      );
    }
    throw new Error(data?.error || 'Erro ao comunicar com o servidor de IA.');
  }
  return data as T;
}

export function estimateMealWithAi(
  mealText: string,
  mealType: MealType,
  userContext: string,
): Promise<NutritionEstimateResult> {
  return postJson<NutritionEstimateResult>('/api/ai/nutrition-estimate', {
    mealText,
    mealType,
    userContext,
  });
}

export function generateTrainerProgram(
  profile: UserProfile,
  splitType: string,
  breakNote: string,
  durationWeeks: number = 12,
): Promise<TrainerProgramResult> {
  return postJson<TrainerProgramResult>('/api/ai/trainer-program', {
    profile,
    splitType,
    breakNote,
    durationWeeks,
    mode: 'single',
  });
}

export function generateAnnualTrainerPlan(
  profile: UserProfile,
  splitType: string,
  breakNote: string,
): Promise<{ phases: TrainerProgramResult[] }> {
  return postJson<{ phases: TrainerProgramResult[] }>('/api/ai/trainer-program', {
    profile,
    splitType,
    breakNote,
    mode: 'annual',
  });
}

export function analyzeWorkoutsWithAi(
  sets: WorkoutSet[],
  profile: UserProfile,
): Promise<{ analysis: string }> {
  return postJson<{ analysis: string }>('/api/ai/workout-analysis', {
    sets,
    profile,
  });
}

export function sendChatWithAi(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  memories: Array<{ category: string; fact: string }>;
  contextSummary: string;
}): Promise<ChatResponseResult> {
  return postJson<ChatResponseResult>('/api/ai/chat', params);
}

export function getDiabetesInsightsWithAi(params: {
  glucoseLogs: GlucoseLog[];
  meals: MealEntry[];
  workouts: WorkoutSession[];
  lowLimit: number;
  highLimit: number;
}): Promise<{ insights: string }> {
  return postJson<{ insights: string }>('/api/ai/diabetes-insights', params);
}
