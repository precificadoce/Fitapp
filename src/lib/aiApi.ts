import type { MealType, UserProfile, WorkoutSet, GlucoseLog, MealEntry, WorkoutSession, AiMemoryItem } from '../types';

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
  estimationNote: string;
  suggestion: string;
}

export interface TrainerProgramResult {
  name: string;
  splitType: string;
  summary: string;
  scheduleText: string;
  deloadNote: string;
}

export interface ChatDetectedAction {
  type: 'none' | 'weight' | 'meal' | 'workout' | 'glucose';
  weightKg?: number;
  title?: string;
  mealType?: MealType;
  calories?: number;
  proteinG?: number;
  carbsG?: number;
  fatsG?: number;
  muscleGroups?: string;
  durationMin?: number;
  estimatedKcal?: number;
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

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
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
): Promise<TrainerProgramResult> {
  return postJson<TrainerProgramResult>('/api/ai/trainer-program', {
    profile,
    splitType,
    breakNote,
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
