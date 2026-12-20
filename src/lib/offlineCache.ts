import type {
  AiMemoryItem,
  BodyLog,
  ChatMessage,
  GlucoseLog,
  MealEntry,
  UserProfile,
  WaterLog,
  WorkoutPlan,
  WorkoutSession,
  WorkoutSet,
} from '../types';

export interface CachedSnapshot {
  profile: UserProfile | null;
  workouts: WorkoutSession[];
  sets: WorkoutSet[];
  plans: WorkoutPlan[];
  meals: MealEntry[];
  waterLogs?: WaterLog[];
  bodyLogs: BodyLog[];
  glucoseLogs: GlucoseLog[];
  chatMessages: ChatMessage[];
  memories: AiMemoryItem[];
  savedAt: string;
}

export type PendingOfflineOp =
  | {
      id: string;
      type: 'addWorkout';
      tempId: string;
      payload: Omit<WorkoutSession, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>;
      queuedAt: string;
    }
  | {
      id: string;
      type: 'addSet';
      tempId: string;
      payload: Omit<WorkoutSet, 'id' | 'ownerId' | 'createdAt'>;
      queuedAt: string;
    }
  | {
      id: string;
      type: 'addBodyLog';
      tempId: string;
      payload: Omit<BodyLog, 'id' | 'ownerId' | 'createdAt'>;
      queuedAt: string;
    }
  | {
      id: string;
      type: 'setWaterLog';
      tempId: string;
      payload: { date: string; amountMl: number; goalMl: number };
      queuedAt: string;
    };

const cacheKey = (uid: string) => `fittrack_offline_cache_v1_${uid}`;
const queueKey = (uid: string) => `fittrack_offline_queue_v1_${uid}`;
const lastUidKey = 'fittrack_last_uid_v1';

export function saveOfflineSnapshot(uid: string, snapshot: Omit<CachedSnapshot, 'savedAt'>): void {
  try {
    localStorage.setItem(lastUidKey, uid);
    localStorage.setItem(
      cacheKey(uid),
      JSON.stringify({ ...snapshot, savedAt: new Date().toISOString() }),
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadOfflineSnapshot(uid: string): CachedSnapshot | null {
  try {
    const raw = localStorage.getItem(cacheKey(uid));
    if (!raw) return null;
    return JSON.parse(raw) as CachedSnapshot;
  } catch {
    return null;
  }
}

export function getLastCachedUid(): string | null {
  try {
    return localStorage.getItem(lastUidKey);
  } catch {
    return null;
  }
}

export function loadPendingQueue(uid: string): PendingOfflineOp[] {
  try {
    const raw = localStorage.getItem(queueKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PendingOfflineOp[]) : [];
  } catch {
    return [];
  }
}

export function savePendingQueue(uid: string, queue: PendingOfflineOp[]): void {
  try {
    localStorage.setItem(queueKey(uid), JSON.stringify(queue));
  } catch {
    // Ignore quota errors
  }
}

export function enqueueOfflineOp(uid: string, op: PendingOfflineOp): PendingOfflineOp[] {
  const next = [...loadPendingQueue(uid), op];
  savePendingQueue(uid, next);
  return next;
}

export function clearOfflineCache(uid: string): void {
  try {
    localStorage.removeItem(cacheKey(uid));
    localStorage.removeItem(queueKey(uid));
  } catch {
    // Ignore
  }
}
