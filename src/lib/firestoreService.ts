import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  UserProfile,
  WorkoutSession,
  WorkoutSet,
  WorkoutPlan,
  MealEntry,
  BodyLog,
  GlucoseLog,
  ChatMessage,
  AiMemoryItem,
  WaterLog,
} from '../types';
import { getTodayIso } from '../types';

function cleanStr(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

function clampNum(val: number | undefined, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, n));
}

function ensureDate(val?: string): string {
  if (val && /^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
  return getTodayIso();
}

// --- User Profile ---
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function createUserProfile(
  uid: string,
  profile: Omit<UserProfile, 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      name: cleanStr(profile.name, 100) || 'Atleta',
      email: cleanStr(profile.email, 160),
      age: clampNum(profile.age, 10, 120, 28),
      sex: profile.sex || 'nao_informado',
      heightCm: clampNum(profile.heightCm, 80, 260, 175),
      currentWeightKg: clampNum(profile.currentWeightKg, 20, 350, 75),
      targetWeightKg: clampNum(profile.targetWeightKg, 20, 350, 78),
      goal: profile.goal,
      experience: profile.experience,
      weeklyFrequency: clampNum(profile.weeklyFrequency, 1, 7, 4),
      equipment: cleanStr(profile.equipment, 240),
      limitations: cleanStr(profile.limitations, 400),
      foodPreferences: cleanStr(profile.foodPreferences, 400),
      activeSplit: cleanStr(profile.activeSplit, 40) || 'ABC',
      planTier: profile.planTier === 'premium' ? 'premium' : 'free',
      dailyCalories: clampNum(profile.dailyCalories, 800, 10000, 2300),
      dailyProteinG: clampNum(profile.dailyProteinG, 20, 500, 150),
      dailyCarbsG: clampNum(profile.dailyCarbsG, 10, 1200, 250),
      dailyFatsG: clampNum(profile.dailyFatsG, 10, 400, 65),
      ...(profile.dailyWaterMl !== undefined
        ? { dailyWaterMl: clampNum(profile.dailyWaterMl, 500, 10000, 2500) }
        : {}),
      diabetesEnabled: Boolean(profile.diabetesEnabled),
      glucoseLowLimit: clampNum(profile.glucoseLowLimit, 40, 120, 70),
      glucoseHighLimit: clampNum(profile.glucoseHighLimit, 130, 400, 180),
      streakDays: clampNum(profile.streakDays, 0, 10000, 0),
      onboardingCompleted: Boolean(profile.onboardingCompleted),
      healthConsentAccepted: Boolean(profile.healthConsentAccepted),
      healthConsentAt: cleanStr(profile.healthConsentAt, 40) || new Date().toISOString(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  patch: Partial<Omit<UserProfile, 'ownerId' | 'createdAt' | 'updatedAt'>>,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.name !== undefined) cleanPatch.name = cleanStr(patch.name, 100) || 'Atleta';
    if (patch.email !== undefined) cleanPatch.email = cleanStr(patch.email, 160);
    if (patch.age !== undefined) cleanPatch.age = clampNum(patch.age, 10, 120, 28);
    if (patch.sex !== undefined) cleanPatch.sex = patch.sex;
    if (patch.heightCm !== undefined) cleanPatch.heightCm = clampNum(patch.heightCm, 80, 260, 175);
    if (patch.currentWeightKg !== undefined)
      cleanPatch.currentWeightKg = clampNum(patch.currentWeightKg, 20, 350, 75);
    if (patch.targetWeightKg !== undefined)
      cleanPatch.targetWeightKg = clampNum(patch.targetWeightKg, 20, 350, 78);
    if (patch.goal !== undefined) cleanPatch.goal = patch.goal;
    if (patch.experience !== undefined) cleanPatch.experience = patch.experience;
    if (patch.weeklyFrequency !== undefined)
      cleanPatch.weeklyFrequency = clampNum(patch.weeklyFrequency, 1, 7, 4);
    if (patch.equipment !== undefined) cleanPatch.equipment = cleanStr(patch.equipment, 240);
    if (patch.limitations !== undefined) cleanPatch.limitations = cleanStr(patch.limitations, 400);
    if (patch.foodPreferences !== undefined)
      cleanPatch.foodPreferences = cleanStr(patch.foodPreferences, 400);
    if (patch.activeSplit !== undefined) cleanPatch.activeSplit = cleanStr(patch.activeSplit, 40);
    if (patch.planTier !== undefined) cleanPatch.planTier = patch.planTier;
    if (patch.dailyCalories !== undefined)
      cleanPatch.dailyCalories = clampNum(patch.dailyCalories, 800, 10000, 2300);
    if (patch.dailyProteinG !== undefined)
      cleanPatch.dailyProteinG = clampNum(patch.dailyProteinG, 20, 500, 150);
    if (patch.dailyCarbsG !== undefined)
      cleanPatch.dailyCarbsG = clampNum(patch.dailyCarbsG, 10, 1200, 250);
    if (patch.dailyFatsG !== undefined)
      cleanPatch.dailyFatsG = clampNum(patch.dailyFatsG, 10, 400, 65);
    if (patch.dailyWaterMl !== undefined)
      cleanPatch.dailyWaterMl = clampNum(patch.dailyWaterMl, 500, 10000, 2500);
    if (patch.diabetesEnabled !== undefined) cleanPatch.diabetesEnabled = Boolean(patch.diabetesEnabled);
    if (patch.glucoseLowLimit !== undefined)
      cleanPatch.glucoseLowLimit = clampNum(patch.glucoseLowLimit, 40, 120, 70);
    if (patch.glucoseHighLimit !== undefined)
      cleanPatch.glucoseHighLimit = clampNum(patch.glucoseHighLimit, 130, 400, 180);
    if (patch.streakDays !== undefined)
      cleanPatch.streakDays = clampNum(patch.streakDays, 0, 10000, 0);
    if (patch.onboardingCompleted !== undefined)
      cleanPatch.onboardingCompleted = Boolean(patch.onboardingCompleted);
    if (patch.healthConsentAccepted !== undefined)
      cleanPatch.healthConsentAccepted = Boolean(patch.healthConsentAccepted);
    if (patch.healthConsentAt !== undefined)
      cleanPatch.healthConsentAt = cleanStr(patch.healthConsentAt, 40);

    await updateDoc(doc(db, 'users', uid), cleanPatch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// --- Workouts ---
export async function listWorkouts(uid: string): Promise<WorkoutSession[]> {
  const path = `users/${uid}/workouts`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('date', 'desc'),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkoutSession, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addWorkout(
  uid: string,
  input: Omit<WorkoutSession, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const path = `users/${uid}/workouts`;
  try {
    const ref = await addDoc(collection(db, path), {
      ownerId: uid,
      date: ensureDate(input.date),
      title: cleanStr(input.title, 100) || 'Treino de Musculação',
      splitTag: cleanStr(input.splitTag, 24),
      muscleGroups: cleanStr(input.muscleGroups, 160),
      durationMin: clampNum(input.durationMin, 1, 480, 50),
      estimatedKcal: clampNum(input.estimatedKcal, 0, 6000, 320),
      rpe: clampNum(input.rpe, 1, 10, 7),
      notes: cleanStr(input.notes, 600),
      status: input.status === 'planned' ? 'planned' : 'completed',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateWorkoutStatus(
  uid: string,
  workoutId: string,
  status: 'planned' | 'completed',
): Promise<void> {
  const path = `users/${uid}/workouts/${workoutId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'workouts', workoutId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteWorkout(uid: string, workoutId: string): Promise<void> {
  const path = `users/${uid}/workouts/${workoutId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'workouts', workoutId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Workout Sets ---
export async function listWorkoutSets(uid: string): Promise<WorkoutSet[]> {
  const path = `users/${uid}/workoutSets`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('date', 'desc'),
      limit(120),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkoutSet, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addWorkoutSet(
  uid: string,
  input: Omit<WorkoutSet, 'id' | 'ownerId' | 'createdAt'>,
): Promise<string> {
  const path = `users/${uid}/workoutSets`;
  try {
    const ref = await addDoc(collection(db, path), {
      ownerId: uid,
      workoutId: cleanStr(input.workoutId, 128),
      date: ensureDate(input.date),
      exerciseName: cleanStr(input.exerciseName, 100) || 'Exercício',
      muscleGroup: cleanStr(input.muscleGroup, 40) || 'Peito',
      setNumber: clampNum(input.setNumber, 1, 50, 1),
      weightKg: clampNum(input.weightKg, 0, 1000, 0),
      reps: clampNum(input.reps, 0, 500, 8),
      restSec: clampNum(input.restSec, 0, 1800, 90),
      rpe: clampNum(input.rpe, 1, 10, 8),
      toFailure: Boolean(input.toFailure),
      notes: cleanStr(input.notes, 300),
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteWorkoutSet(uid: string, setId: string): Promise<void> {
  const path = `users/${uid}/workoutSets/${setId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'workoutSets', setId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Workout Plans ---
export async function listWorkoutPlans(uid: string): Promise<WorkoutPlan[]> {
  const path = `users/${uid}/workoutPlans`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkoutPlan, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addWorkoutPlan(
  uid: string,
  input: Omit<WorkoutPlan, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const path = `users/${uid}/workoutPlans`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      name: cleanStr(input.name, 120) || 'Programa Personalizado',
      splitType: cleanStr(input.splitType, 30) || 'ABC',
      goal: cleanStr(input.goal, 40),
      summary: cleanStr(input.summary, 1200),
      scheduleText: cleanStr(input.scheduleText, 4000) || 'Treino A / B / C',
      deloadNote: cleanStr(input.deloadNote, 500),
      isActive: Boolean(input.isActive),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.durationWeeks !== undefined) {
      payload.durationWeeks = Math.round(clampNum(input.durationWeeks, 1, 104, 8));
    }
    if (input.phaseOrder !== undefined) {
      payload.phaseOrder = Math.round(clampNum(input.phaseOrder, 1, 52, 1));
    }
    if (input.startDate && /^\d{4}-\d{2}-\d{2}$/.test(input.startDate)) {
      payload.startDate = input.startDate;
    }
    if (input.planStatus) {
      payload.planStatus = input.planStatus;
    }
    if (input.targetCalories !== undefined && Number.isFinite(input.targetCalories)) {
      payload.targetCalories = Math.round(clampNum(input.targetCalories, 800, 10000, 2300));
    }
    if (input.targetProteinG !== undefined && Number.isFinite(input.targetProteinG)) {
      payload.targetProteinG = Math.round(clampNum(input.targetProteinG, 20, 500, 150));
    }
    if (input.targetCarbsG !== undefined && Number.isFinite(input.targetCarbsG)) {
      payload.targetCarbsG = Math.round(clampNum(input.targetCarbsG, 10, 1200, 250));
    }
    if (input.targetFatsG !== undefined && Number.isFinite(input.targetFatsG)) {
      payload.targetFatsG = Math.round(clampNum(input.targetFatsG, 10, 400, 65));
    }
    if (input.targetWaterMl !== undefined && Number.isFinite(input.targetWaterMl)) {
      payload.targetWaterMl = Math.round(clampNum(input.targetWaterMl, 500, 10000, 2500));
    }
    const ref = await addDoc(collection(db, path), payload);
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateWorkoutPlan(
  uid: string,
  planId: string,
  patch: Partial<
    Pick<
      WorkoutPlan,
      | 'name'
      | 'splitType'
      | 'summary'
      | 'scheduleText'
      | 'deloadNote'
      | 'isActive'
      | 'durationWeeks'
      | 'phaseOrder'
      | 'startDate'
      | 'planStatus'
      | 'targetCalories'
      | 'targetProteinG'
      | 'targetCarbsG'
      | 'targetFatsG'
      | 'targetWaterMl'
    >
  >,
): Promise<void> {
  const path = `users/${uid}/workoutPlans/${planId}`;
  try {
    const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.name !== undefined) cleanPatch.name = cleanStr(patch.name, 120) || 'Programa Personalizado';
    if (patch.splitType !== undefined) cleanPatch.splitType = cleanStr(patch.splitType, 30) || 'ABC';
    if (patch.summary !== undefined) cleanPatch.summary = cleanStr(patch.summary, 1200);
    if (patch.scheduleText !== undefined) cleanPatch.scheduleText = cleanStr(patch.scheduleText, 4000) || 'Treino A / B / C';
    if (patch.deloadNote !== undefined) cleanPatch.deloadNote = cleanStr(patch.deloadNote, 500);
    if (patch.isActive !== undefined) cleanPatch.isActive = Boolean(patch.isActive);
    if (patch.durationWeeks !== undefined) {
      cleanPatch.durationWeeks = Math.round(clampNum(patch.durationWeeks, 1, 104, 8));
    }
    if (patch.phaseOrder !== undefined) {
      cleanPatch.phaseOrder = Math.round(clampNum(patch.phaseOrder, 1, 52, 1));
    }
    if (patch.startDate !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(patch.startDate)) {
      cleanPatch.startDate = patch.startDate;
    }
    if (patch.planStatus !== undefined) cleanPatch.planStatus = patch.planStatus;
    if (patch.targetCalories !== undefined && Number.isFinite(patch.targetCalories)) {
      cleanPatch.targetCalories = Math.round(clampNum(patch.targetCalories, 800, 10000, 2300));
    }
    if (patch.targetProteinG !== undefined && Number.isFinite(patch.targetProteinG)) {
      cleanPatch.targetProteinG = Math.round(clampNum(patch.targetProteinG, 20, 500, 150));
    }
    if (patch.targetCarbsG !== undefined && Number.isFinite(patch.targetCarbsG)) {
      cleanPatch.targetCarbsG = Math.round(clampNum(patch.targetCarbsG, 10, 1200, 250));
    }
    if (patch.targetFatsG !== undefined && Number.isFinite(patch.targetFatsG)) {
      cleanPatch.targetFatsG = Math.round(clampNum(patch.targetFatsG, 10, 400, 65));
    }
    if (patch.targetWaterMl !== undefined && Number.isFinite(patch.targetWaterMl)) {
      cleanPatch.targetWaterMl = Math.round(clampNum(patch.targetWaterMl, 500, 10000, 2500));
    }
    await updateDoc(doc(db, 'users', uid, 'workoutPlans', planId), cleanPatch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function activateWorkoutPlan(
  uid: string,
  targetPlanId: string,
  allPlans: WorkoutPlan[],
  startDate: string,
): Promise<void> {
  const path = `users/${uid}/workoutPlans`;
  try {
    const batch = writeBatch(db);
    const validStart = ensureDate(startDate);
    for (const p of allPlans) {
      if (p.id.startsWith('local_')) continue;
      const ref = doc(db, 'users', uid, 'workoutPlans', p.id);
      if (p.id === targetPlanId) {
        batch.update(ref, {
          isActive: true,
          planStatus: 'active',
          startDate: validStart,
          updatedAt: serverTimestamp(),
        });
      } else if (p.isActive || p.planStatus === 'active') {
        batch.update(ref, {
          isActive: false,
          planStatus: 'upcoming',
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteWorkoutPlan(uid: string, planId: string): Promise<void> {
  const path = `users/${uid}/workoutPlans/${planId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'workoutPlans', planId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Meals ---
export async function listMeals(uid: string): Promise<MealEntry[]> {
  const path = `users/${uid}/meals`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('date', 'desc'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MealEntry, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addMeal(
  uid: string,
  input: Omit<MealEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const path = `users/${uid}/meals`;
  try {
    const ref = await addDoc(collection(db, path), {
      ownerId: uid,
      date: ensureDate(input.date),
      mealType: input.mealType,
      title: cleanStr(input.title, 120) || 'Refeição',
      description: cleanStr(input.description, 600),
      totalCalories: clampNum(input.totalCalories, 0, 10000, 0),
      totalProteinG: clampNum(input.totalProteinG, 0, 500, 0),
      totalCarbsG: clampNum(input.totalCarbsG, 0, 1000, 0),
      totalFatsG: clampNum(input.totalFatsG, 0, 500, 0),
      isEstimated: Boolean(input.isEstimated),
      estimationNote: cleanStr(input.estimationNote, 400),
      itemsSummary: cleanStr(input.itemsSummary, 1200),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateMeal(
  uid: string,
  mealId: string,
  patch: Partial<
    Pick<
      MealEntry,
      'title' | 'totalCalories' | 'totalProteinG' | 'totalCarbsG' | 'totalFatsG' | 'isEstimated' | 'description' | 'itemsSummary'
    >
  >,
): Promise<void> {
  const path = `users/${uid}/meals/${mealId}`;
  try {
    const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.title !== undefined) cleanPatch.title = cleanStr(patch.title, 120) || 'Refeição';
    if (patch.description !== undefined) cleanPatch.description = cleanStr(patch.description, 600);
    if (patch.itemsSummary !== undefined) cleanPatch.itemsSummary = cleanStr(patch.itemsSummary, 1200);
    if (patch.totalCalories !== undefined) cleanPatch.totalCalories = clampNum(patch.totalCalories, 0, 10000, 0);
    if (patch.totalProteinG !== undefined) cleanPatch.totalProteinG = clampNum(patch.totalProteinG, 0, 500, 0);
    if (patch.totalCarbsG !== undefined) cleanPatch.totalCarbsG = clampNum(patch.totalCarbsG, 0, 1000, 0);
    if (patch.totalFatsG !== undefined) cleanPatch.totalFatsG = clampNum(patch.totalFatsG, 0, 500, 0);
    if (patch.isEstimated !== undefined) cleanPatch.isEstimated = Boolean(patch.isEstimated);
    await updateDoc(doc(db, 'users', uid, 'meals', mealId), cleanPatch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMeal(uid: string, mealId: string): Promise<void> {
  const path = `users/${uid}/meals/${mealId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'meals', mealId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Water Logs (Daily Hydration) ---
export async function listWaterLogs(uid: string): Promise<WaterLog[]> {
  const path = `users/${uid}/waterLogs`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('date', 'desc'),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WaterLog, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertWaterLog(
  uid: string,
  date: string,
  amountMl: number,
  goalMl?: number,
): Promise<void> {
  const validDate = ensureDate(date);
  const path = `users/${uid}/waterLogs/${validDate}`;
  const safeAmount = Math.round(clampNum(amountMl, 0, 15000, 0));
  const safeGoal = goalMl !== undefined ? Math.round(clampNum(goalMl, 500, 10000, 2500)) : undefined;
  try {
    const ref = doc(db, 'users', uid, 'waterLogs', validDate);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const patch: Record<string, unknown> = {
        amountMl: safeAmount,
        updatedAt: serverTimestamp(),
      };
      if (safeGoal !== undefined) patch.goalMl = safeGoal;
      await updateDoc(ref, patch);
    } else {
      const payload: Record<string, unknown> = {
        ownerId: uid,
        date: validDate,
        amountMl: safeAmount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (safeGoal !== undefined) payload.goalMl = safeGoal;
      await setDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteWaterLog(uid: string, date: string): Promise<void> {
  const validDate = ensureDate(date);
  const path = `users/${uid}/waterLogs/${validDate}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'waterLogs', validDate));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Body Logs ---
export async function listBodyLogs(uid: string): Promise<BodyLog[]> {
  const path = `users/${uid}/bodyLogs`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('date', 'desc'),
      limit(90),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BodyLog, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addBodyLog(
  uid: string,
  input: Omit<BodyLog, 'id' | 'ownerId' | 'createdAt'>,
): Promise<string> {
  const path = `users/${uid}/bodyLogs`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      date: ensureDate(input.date),
      weightKg: clampNum(input.weightKg, 20, 350, 75),
      notes: cleanStr(input.notes, 400),
      createdAt: serverTimestamp(),
    };
    if (input.waistCm && input.waistCm > 0) payload.waistCm = clampNum(input.waistCm, 30, 250, 80);
    if (input.chestCm && input.chestCm > 0) payload.chestCm = clampNum(input.chestCm, 40, 250, 98);
    if (input.armsCm && input.armsCm > 0) payload.armsCm = clampNum(input.armsCm, 12, 100, 35);
    if (input.shouldersCm && input.shouldersCm > 0) payload.shouldersCm = clampNum(input.shouldersCm, 50, 250, 115);
    if (input.thighsCm && input.thighsCm > 0) payload.thighsCm = clampNum(input.thighsCm, 20, 150, 56);
    if (input.calvesCm && input.calvesCm > 0) payload.calvesCm = clampNum(input.calvesCm, 15, 100, 37);

    const ref = await addDoc(collection(db, path), payload);
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteBodyLog(uid: string, logId: string): Promise<void> {
  const path = `users/${uid}/bodyLogs/${logId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'bodyLogs', logId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Glucose Logs ---
export async function listGlucoseLogs(uid: string): Promise<GlucoseLog[]> {
  const path = `users/${uid}/glucoseLogs`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('date', 'desc'),
      limit(90),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GlucoseLog, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addGlucoseLog(
  uid: string,
  input: Omit<GlucoseLog, 'id' | 'ownerId' | 'createdAt'>,
): Promise<string> {
  const path = `users/${uid}/glucoseLogs`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      date: ensureDate(input.date),
      time: cleanStr(input.time, 10) || '08:00',
      valueMgDl: clampNum(input.valueMgDl, 20, 800, 100),
      context: input.context,
      exerciseNote: cleanStr(input.exerciseNote, 200),
      insulinNote: cleanStr(input.insulinNote, 200),
      episodeType: input.episodeType,
      notes: cleanStr(input.notes, 400),
      createdAt: serverTimestamp(),
    };
    if (input.carbsG !== undefined && input.carbsG >= 0) {
      payload.carbsG = clampNum(input.carbsG, 0, 500, 0);
    }
    const ref = await addDoc(collection(db, path), payload);
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteGlucoseLog(uid: string, logId: string): Promise<void> {
  const path = `users/${uid}/glucoseLogs/${logId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'glucoseLogs', logId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Chat Messages ---
export async function listChatMessages(uid: string): Promise<ChatMessage[]> {
  const path = `users/${uid}/chatMessages`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(80),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addChatMessage(
  uid: string,
  input: Omit<ChatMessage, 'id' | 'ownerId' | 'createdAt'>,
): Promise<string> {
  const path = `users/${uid}/chatMessages`;
  try {
    const ref = await addDoc(collection(db, path), {
      ownerId: uid,
      role: input.role,
      content: cleanStr(input.content, 4000) || '...',
      actionSummary: cleanStr(input.actionSummary, 300),
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function clearChatMessages(uid: string): Promise<void> {
  const path = `users/${uid}/chatMessages`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(500));
    const snap = await getDocs(q);
    if (snap.empty) return;
    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 400) {
      const batch = writeBatch(db);
      for (const d of docs.slice(i, i + 400)) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- AI Structured Memories ---
export async function listAiMemories(uid: string): Promise<AiMemoryItem[]> {
  const path = `users/${uid}/aiMemories`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AiMemoryItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addAiMemory(
  uid: string,
  input: Omit<AiMemoryItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const path = `users/${uid}/aiMemories`;
  try {
    const ref = await addDoc(collection(db, path), {
      ownerId: uid,
      category: input.category,
      fact: cleanStr(input.fact, 300),
      active: Boolean(input.active),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateAiMemory(
  uid: string,
  memoryId: string,
  patch: Partial<Pick<AiMemoryItem, 'category' | 'fact' | 'active'>>,
): Promise<void> {
  const path = `users/${uid}/aiMemories/${memoryId}`;
  try {
    const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.category !== undefined) cleanPatch.category = patch.category;
    if (patch.fact !== undefined) cleanPatch.fact = cleanStr(patch.fact, 300);
    if (patch.active !== undefined) cleanPatch.active = Boolean(patch.active);
    await updateDoc(doc(db, 'users', uid, 'aiMemories', memoryId), cleanPatch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteAiMemory(uid: string, memoryId: string): Promise<void> {
  const path = `users/${uid}/aiMemories/${memoryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'aiMemories', memoryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- LGPD: Delete all user records (batch, <= 500 ops) ---
export async function deleteAllUserData(uid: string): Promise<void> {
  const subcollections = [
    'workouts',
    'workoutSets',
    'workoutPlans',
    'meals',
    'waterLogs',
    'bodyLogs',
    'glucoseLogs',
    'chatMessages',
    'aiMemories',
  ];
  try {
    const batch = writeBatch(db);
    for (const sub of subcollections) {
      const q = query(collection(db, `users/${uid}/${sub}`), where('ownerId', '==', uid), limit(150));
      const snap = await getDocs(q);
      snap.docs.forEach((d) => batch.delete(d.ref));
    }
    batch.delete(doc(db, 'users', uid));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}

// --- Explicit user-triggered sample seed (<= 10 docs total) ---
export async function seedSampleRecords(uid: string): Promise<void> {
  const today = getTodayIso();
  const dOffset = (daysAgo: number) => {
    const dt = new Date();
    dt.setDate(dt.getDate() - daysAgo);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  };

  try {
    const batch = writeBatch(db);
    const w1 = doc(collection(db, `users/${uid}/workouts`));
    batch.set(w1, {
      ownerId: uid,
      date: today,
      title: 'Superiores A — Peito, Ombro e Tríceps',
      splitTag: 'ABC',
      muscleGroups: 'Peito, Ombros, Tríceps',
      durationMin: 55,
      estimatedKcal: 360,
      rpe: 8,
      notes: 'Boa progressão no supino reto.',
      status: 'completed',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const sets = [
      { date: dOffset(7), exerciseName: 'Supino reto', muscleGroup: 'Peito', setNumber: 1, weightKg: 76, reps: 6, restSec: 120, rpe: 7.5, toFailure: false },
      { date: today, exerciseName: 'Supino reto', muscleGroup: 'Peito', setNumber: 1, weightKg: 80, reps: 6, restSec: 120, rpe: 8, toFailure: false },
      { date: today, exerciseName: 'Supino reto', muscleGroup: 'Peito', setNumber: 2, weightKg: 80, reps: 6, restSec: 120, rpe: 8.5, toFailure: false },
      { date: today, exerciseName: 'Supino reto', muscleGroup: 'Peito', setNumber: 3, weightKg: 86, reps: 4, restSec: 150, rpe: 9.5, toFailure: true },
    ];
    for (const s of sets) {
      batch.set(doc(collection(db, `users/${uid}/workoutSets`)), {
        ownerId: uid,
        workoutId: w1.id,
        notes: '',
        ...s,
        createdAt: serverTimestamp(),
      });
    }

    batch.set(doc(collection(db, `users/${uid}/meals`)), {
      ownerId: uid,
      date: today,
      mealType: 'cafe',
      title: 'Tapioca com ovos e leite',
      description: '100 g de tapioca, 2 ovos e 300 ml de leite integral',
      totalCalories: 590,
      totalProteinG: 26,
      totalCarbsG: 66,
      totalFatsG: 23,
      isEstimated: true,
      estimationNote: 'Valores aproximados; variam conforme marca da goma, leite e preparo.',
      itemsSummary: 'Tapioca (100g), Ovos (2 un), Leite (300ml)',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(collection(db, `users/${uid}/meals`)), {
      ownerId: uid,
      date: today,
      mealType: 'almoco',
      title: 'Frango grelhado com arroz',
      description: '200 g de arroz cozido, 150 g de peito de frango e brócolis',
      totalCalories: 530,
      totalProteinG: 49,
      totalCarbsG: 58,
      totalFatsG: 8,
      isEstimated: true,
      estimationNote: 'Estimativa aproximada sem considerar azeite extra no preparo.',
      itemsSummary: 'Arroz branco (200g), Peito de frango (150g), Brócolis (80g)',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(collection(db, `users/${uid}/bodyLogs`)), {
      ownerId: uid,
      date: dOffset(7),
      weightKg: 75.4,
      waistCm: 83.5,
      chestCm: 99,
      armsCm: 36,
      notes: 'Semana anterior',
      createdAt: serverTimestamp(),
    });

    batch.set(doc(collection(db, `users/${uid}/bodyLogs`)), {
      ownerId: uid,
      date: today,
      weightKg: 74.8,
      waistCm: 82.8,
      chestCm: 99.5,
      armsCm: 36.2,
      notes: 'Medição matinal em jejum',
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}
