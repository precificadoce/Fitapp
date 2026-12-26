import { useEffect, useState, useCallback, useRef } from 'react';
import { onAuthStateChanged, getRedirectResult, signOut, type User } from 'firebase/auth';
import {
  Home,
  Dumbbell,
  Utensils,
  MessageSquare,
  TrendingUp,
  Droplets,
  User as UserIcon,
  Loader2,
  Palette,
} from 'lucide-react';
import { auth, testConnection } from './lib/firebase';
import {
  getUserProfile,
  createUserProfile,
  updateUserProfile,
  listWorkouts,
  addWorkout,
  listWorkoutSets,
  addWorkoutSet,
  deleteWorkoutSet,
  listWorkoutPlans,
  addWorkoutPlan,
  updateWorkoutPlan,
  activateWorkoutPlan,
  deleteWorkoutPlan,
  listMeals,
  addMeal,
  updateMeal,
  deleteMeal,
  listWaterLogs,
  upsertWaterLog,
  listBodyLogs,
  addBodyLog,
  deleteBodyLog,
  listGlucoseLogs,
  addGlucoseLog,
  deleteGlucoseLog,
  listChatMessages,
  addChatMessage,
  clearChatMessages,
  listAiMemories,
  addAiMemory,
  deleteAiMemory,
  deleteAllUserData,
  seedSampleRecords,
} from './lib/firestoreService';
import {
  saveOfflineSnapshot,
  loadOfflineSnapshot,
  getLastCachedUid,
  loadPendingQueue,
  savePendingQueue,
  enqueueOfflineOp,
  clearOfflineCache,
} from './lib/offlineCache';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import type {
  AiMemoryItem,
  AppTab,
  BodyLog,
  ChatMessage,
  GlucoseLog,
  MacroTargets,
  MealEntry,
  UserProfile,
  WaterLog,
  WorkoutPlan,
  WorkoutSession,
  WorkoutSet,
} from './types';
import { estimateDailyWaterMl, getTodayIso, IMAGES } from './types';
import { extractPlanMacroTargets, sanitizeMacroTargets } from './lib/planUtils';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { OnboardingModal } from './components/OnboardingModal';
import { DashboardView } from './components/DashboardView';
import { WorkoutsView } from './components/WorkoutsView';
import { NutritionView } from './components/NutritionView';
import { CoachView } from './components/CoachView';
import { ProgressView } from './components/ProgressView';
import { DiabetesView } from './components/DiabetesView';
import { ProfileView } from './components/ProfileView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineBanner } from './components/OfflineBanner';
import { ThemeModal } from './components/ThemePicker';
import { applyAppTheme, getSavedThemeId, type AppThemeId } from './lib/themes';
import { isCapacitorNative, signOutNativeGoogle } from './lib/platform';

const LOCAL_UID = 'local_offline_user';

function buildLocalSampleSeed(uid: string) {
  const today = getTodayIso();
  const dOffset = (daysAgo: number) => {
    const dt = new Date();
    dt.setDate(dt.getDate() - daysAgo);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  };
  return {
    workouts: [
      {
        id: 'local_seed_w1',
        ownerId: uid,
        date: today,
        title: 'Superiores A — Peito, Ombro e Tríceps',
        splitTag: 'ABC',
        muscleGroups: 'Peito, Ombros, Tríceps',
        durationMin: 55,
        estimatedKcal: 360,
        rpe: 8,
        notes: 'Boa progressão no supino reto.',
        status: 'completed' as const,
      },
    ],
    sets: [
      { id: 'local_seed_s1', ownerId: uid, workoutId: 'local_seed_w1', date: dOffset(7), exerciseName: 'Supino reto', muscleGroup: 'Peito', setNumber: 1, weightKg: 76, reps: 6, restSec: 120, rpe: 7.5, toFailure: false, notes: '' },
      { id: 'local_seed_s2', ownerId: uid, workoutId: 'local_seed_w1', date: today, exerciseName: 'Supino reto', muscleGroup: 'Peito', setNumber: 1, weightKg: 80, reps: 6, restSec: 120, rpe: 8, toFailure: false, notes: '' },
      { id: 'local_seed_s3', ownerId: uid, workoutId: 'local_seed_w1', date: today, exerciseName: 'Supino reto', muscleGroup: 'Peito', setNumber: 2, weightKg: 80, reps: 6, restSec: 120, rpe: 8.5, toFailure: false, notes: '' },
      { id: 'local_seed_s4', ownerId: uid, workoutId: 'local_seed_w1', date: today, exerciseName: 'Supino reto', muscleGroup: 'Peito', setNumber: 3, weightKg: 86, reps: 4, restSec: 150, rpe: 9.5, toFailure: true, notes: '' },
    ],
    meals: [
      {
        id: 'local_seed_m1',
        ownerId: uid,
        date: today,
        mealType: 'cafe' as const,
        title: 'Tapioca com ovos e leite',
        description: '100 g de tapioca, 2 ovos e 300 ml de leite integral',
        totalCalories: 590,
        totalProteinG: 26,
        totalCarbsG: 66,
        totalFatsG: 23,
        isEstimated: true,
        estimationNote: 'Valores aproximados; variam conforme marca da goma, leite e preparo.',
        itemsSummary: 'Tapioca (100g), Ovos (2 un), Leite (300ml)',
      },
      {
        id: 'local_seed_m2',
        ownerId: uid,
        date: today,
        mealType: 'almoco' as const,
        title: 'Frango grelhado com arroz',
        description: '200 g de arroz cozido, 150 g de peito de frango e brócolis',
        totalCalories: 530,
        totalProteinG: 49,
        totalCarbsG: 58,
        totalFatsG: 8,
        isEstimated: true,
        estimationNote: 'Estimativa aproximada sem considerar azeite extra no preparo.',
        itemsSummary: 'Arroz branco (200g), Peito de frango (150g), Brócolis (80g)',
      },
    ],
    bodyLogs: [
      { id: 'local_seed_b1', ownerId: uid, date: dOffset(7), weightKg: 75.4, waistCm: 83.5, chestCm: 99, armsCm: 36, notes: 'Semana anterior' },
      { id: 'local_seed_b2', ownerId: uid, date: today, weightKg: 74.8, waistCm: 82.8, chestCm: 99.5, armsCm: 36.2, notes: 'Medição matinal em jejum' },
    ],
  };
}

function FittrackApp() {
  const isOnline = useOnlineStatus();
  const nativeApp = isCapacitorNative();
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [offlineUid, setOfflineUid] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [workouts, setWorkouts] = useState<WorkoutSession[]>([]);
  const [sets, setSets] = useState<WorkoutSet[]>([]);
  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
  const [meals, setMeals] = useState<MealEntry[]>([]);
  const [waterLogs, setWaterLogs] = useState<WaterLog[]>([]);
  const [bodyLogs, setBodyLogs] = useState<BodyLog[]>([]);
  const [glucoseLogs, setGlucoseLogs] = useState<GlucoseLog[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [memories, setMemories] = useState<AiMemoryItem[]>([]);

  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [justSynced, setJustSynced] = useState(false);
  const flushingRef = useRef(false);
  const waterSaveTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const waterLogsRef = useRef<WaterLog[]>([]);
  waterLogsRef.current = waterLogs;

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [seeding, setSeeding] = useState(false);
  const [themeId, setThemeId] = useState<AppThemeId>(() => getSavedThemeId());
  const [themeModalOpen, setThemeModalOpen] = useState(false);

  useEffect(() => {
    applyAppTheme(themeId);
  }, [themeId]);

  const handleSelectTheme = useCallback((next: AppThemeId) => {
    setThemeId(next);
    applyAppTheme(next);
  }, []);

  const activeUid = user?.uid || offlineUid;
  const isLocalOnlyMode = !user && activeUid === LOCAL_UID;

  // Hydrate offline snapshot on boot (supports both previously synced accounts AND local offline APK mode)
  useEffect(() => {
    const lastUid = getLastCachedUid();
    if (lastUid && (lastUid === LOCAL_UID || !navigator.onLine)) {
      const snap = loadOfflineSnapshot(lastUid);
      if (snap?.profile) {
        setOfflineUid(lastUid);
        setProfile(snap.profile);
        setWorkouts(snap.workouts);
        setSets(snap.sets);
        setPlans(snap.plans);
        setMeals(snap.meals);
        setWaterLogs(snap.waterLogs ?? []);
        setBodyLogs(snap.bodyLogs);
        setGlucoseLogs(snap.glucoseLogs);
        setChatMessages(snap.chatMessages);
        setMemories(snap.memories);
        setPendingCount(loadPendingQueue(lastUid).length);
      }
    }
    void testConnection();
    void getRedirectResult(auth).catch(() => {
      // Ignore redirect errors when no redirect flow was active
    });
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Persist snapshot to localStorage whenever data changes (for instant offline gym access)
  useEffect(() => {
    if (!activeUid || !profile) return;
    saveOfflineSnapshot(activeUid, {
      profile,
      workouts,
      sets,
      plans,
      meals,
      waterLogs,
      bodyLogs,
      glucoseLogs,
      chatMessages,
      memories,
    });
  }, [activeUid, profile, workouts, sets, plans, meals, waterLogs, bodyLogs, glucoseLogs, chatMessages, memories]);

  const loadAllData = useCallback(async (uid: string) => {
    setLoadingData(true);
    setLoadError('');
    setPendingCount(loadPendingQueue(uid).length);

    const cached = loadOfflineSnapshot(uid);
    if (cached?.profile) {
      setProfile(cached.profile);
      setWorkouts(cached.workouts);
      setSets(cached.sets);
      setPlans(cached.plans);
      setMeals(cached.meals);
      setWaterLogs(cached.waterLogs ?? []);
      setBodyLogs(cached.bodyLogs);
      setGlucoseLogs(cached.glucoseLogs);
      setChatMessages(cached.chatMessages);
      setMemories(cached.memories);
    }

    if (uid === LOCAL_UID || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      setLoadingData(false);
      return;
    }

    try {
      const prof = await getUserProfile(uid);
      setProfile(prof);
      if (prof && prof.onboardingCompleted) {
        const [w, s, p, m, wt, b, g, c, mem] = await Promise.all([
          listWorkouts(uid),
          listWorkoutSets(uid),
          listWorkoutPlans(uid),
          listMeals(uid),
          listWaterLogs(uid).catch(() => cached?.waterLogs ?? []),
          listBodyLogs(uid),
          listGlucoseLogs(uid),
          listChatMessages(uid),
          listAiMemories(uid),
        ]);
        setWorkouts(w);
        setSets(s);
        setPlans(p);
        setMeals(m);
        setWaterLogs(wt);
        setBodyLogs(b);
        setGlucoseLogs(g);
        setChatMessages(c);
        setMemories(mem);
      }
    } catch (err) {
      if (!cached?.profile) {
        setLoadError(err instanceof Error ? err.message : 'Erro ao carregar dados.');
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  const flushOfflineQueue = useCallback(
    async (uid: string) => {
      if (flushingRef.current || uid === LOCAL_UID) return;
      const queue = loadPendingQueue(uid);
      if (queue.length === 0) return;

      flushingRef.current = true;
      setSyncing(true);
      const remaining = [];
      let syncedAny = false;

      try {
        for (const op of queue) {
          try {
            if (op.type === 'addWorkout') {
              await addWorkout(uid, op.payload);
              syncedAny = true;
            } else if (op.type === 'addSet') {
              await addWorkoutSet(uid, op.payload);
              syncedAny = true;
            } else if (op.type === 'addBodyLog') {
              await addBodyLog(uid, op.payload);
              await updateUserProfile(uid, { currentWeightKg: op.payload.weightKg });
              syncedAny = true;
            } else if (op.type === 'setWaterLog') {
              await upsertWaterLog(uid, op.payload.date, op.payload.amountMl, op.payload.goalMl);
              syncedAny = true;
            }
          } catch {
            remaining.push(op);
          }
        }
        savePendingQueue(uid, remaining);
        setPendingCount(remaining.length);
        if (syncedAny) {
          await loadAllData(uid);
          setJustSynced(true);
          setTimeout(() => setJustSynced(false), 4500);
        }
      } finally {
        setSyncing(false);
        flushingRef.current = false;
      }
    },
    [loadAllData],
  );

  useEffect(() => {
    if (authReady && user) {
      setOfflineUid(null);
      void loadAllData(user.uid);
    }
  }, [authReady, user, loadAllData]);

  useEffect(() => {
    if (isOnline && user?.uid && pendingCount > 0) {
      void flushOfflineQueue(user.uid);
    }
  }, [isOnline, user?.uid, pendingCount, flushOfflineQueue]);

  const handleContinueOffline = () => {
    const existingSnap = loadOfflineSnapshot(LOCAL_UID);
    setOfflineUid(LOCAL_UID);
    if (existingSnap?.profile) {
      setProfile(existingSnap.profile);
      setWorkouts(existingSnap.workouts);
      setSets(existingSnap.sets);
      setPlans(existingSnap.plans);
      setMeals(existingSnap.meals);
      setWaterLogs(existingSnap.waterLogs ?? []);
      setBodyLogs(existingSnap.bodyLogs);
      setGlucoseLogs(existingSnap.glucoseLogs);
      setChatMessages(existingSnap.chatMessages);
      setMemories(existingSnap.memories);
    } else {
      setProfile({
        ownerId: LOCAL_UID,
        name: 'Atleta',
        email: '',
        age: 28,
        sex: 'masculino',
        heightCm: 175,
        currentWeightKg: 75,
        targetWeightKg: 78,
        goal: 'hipertrofia',
        experience: 'intermediario',
        weeklyFrequency: 4,
        equipment: 'Academia completa',
        limitations: '',
        foodPreferences: 'Arroz, feijão, frango, ovos, tapioca',
        activeSplit: 'ABC',
        planTier: 'free',
        dailyCalories: 2450,
        dailyProteinG: 145,
        dailyCarbsG: 295,
        dailyFatsG: 68,
        diabetesEnabled: false,
        glucoseLowLimit: 70,
        glucoseHighLimit: 180,
        streakDays: 0,
        onboardingCompleted: false,
        healthConsentAccepted: false,
      });
    }
  };

  if (!authReady && !profile) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex flex-col items-center justify-center gap-3">
        <img
          src="/meushape-icon.png"
          alt="meushape"
          className="w-16 h-16 rounded-2xl object-contain"
        />
        <div className="flex items-center gap-2 text-sm text-ink-muted">
          <Loader2 className="w-4 h-4 animate-spin text-accent" />
          Carregando meushape...
        </div>
      </div>
    );
  }

  if (user && loadingData && !profile) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex flex-col items-center justify-center gap-3">
        <img
          src="/meushape-icon.png"
          alt="meushape"
          className="w-16 h-16 rounded-2xl object-contain"
        />
        <div className="flex items-center gap-2 text-sm text-ink-muted">
          <Loader2 className="w-4 h-4 animate-spin text-accent" />
          Carregando seus treinos...
        </div>
      </div>
    );
  }

  if (!activeUid && !profile) {
    return <AuthScreen onContinueOffline={handleContinueOffline} />;
  }

  if (loadError && user) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-surface rounded-3xl p-6 border border-line-strong text-center space-y-4">
          <h2 className="text-lg font-bold">Não foi possível conectar aos seus dados</h2>
          <p className="text-xs text-ink-muted break-words">{loadError.slice(0, 220)}</p>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => void loadAllData(user.uid)}
              className="px-5 py-2.5 rounded-xl bg-accent text-accent-ink text-xs font-bold"
            >
              Tentar novamente
            </button>
            <button
              type="button"
              onClick={handleContinueOffline}
              className="px-5 py-2.5 rounded-xl bg-elevated text-ink-soft text-xs font-semibold border border-line"
            >
              Usar offline neste aparelho
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!profile || !profile.onboardingCompleted) {
    return (
      <OnboardingModal
        defaultName={user?.displayName || profile?.name || 'Atleta'}
        defaultEmail={user?.email || ''}
        isOnline={isOnline}
        onSave={async (newProfile, generatedPlans) => {
          if (user && isOnline) {
            await createUserProfile(user.uid, newProfile);
            for (const plan of generatedPlans) {
              await addWorkoutPlan(user.uid, plan);
            }
            await loadAllData(user.uid);
          } else {
            const localProf: UserProfile = {
              ownerId: LOCAL_UID,
              ...newProfile,
            };
            const localPlans: WorkoutPlan[] = generatedPlans.map((plan, idx) => ({
              id: `local_p_${Date.now()}_${idx}`,
              ownerId: LOCAL_UID,
              ...plan,
            }));
            const mergedPlans = localPlans.length > 0 ? [...localPlans, ...plans] : plans;
            setOfflineUid(LOCAL_UID);
            setProfile(localProf);
            setPlans(mergedPlans);
            saveOfflineSnapshot(LOCAL_UID, {
              profile: localProf,
              workouts,
              sets,
              plans: mergedPlans,
              meals,
              waterLogs,
              bodyLogs,
              glucoseLogs,
              chatMessages,
              memories,
            });
          }
        }}
      />
    );
  }

  const uid = activeUid || profile.ownerId;
  const canUseCloud = Boolean(user && isOnline && !isLocalOnlyMode);

  const refreshProfile = async () => {
    if (!canUseCloud) return;
    const p = await getUserProfile(uid);
    if (p) setProfile(p);
  };

  const handleSeedDemo = async () => {
    setSeeding(true);
    try {
      if (canUseCloud) {
        await seedSampleRecords(uid);
        await loadAllData(uid);
      } else {
        const sample = buildLocalSampleSeed(uid);
        setWorkouts(sample.workouts);
        setSets(sample.sets);
        setMeals(sample.meals);
        setBodyLogs(sample.bodyLogs);
      }
    } finally {
      setSeeding(false);
    }
  };

  const handleAddWorkout = async (input: Omit<WorkoutSession, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => {
    if (!canUseCloud) {
      const tempId = `local_w_${Date.now()}`;
      const localItem: WorkoutSession = { id: tempId, ownerId: uid, ...input };
      setWorkouts((prev) => [localItem, ...prev]);
      if (!isLocalOnlyMode) {
        const q = enqueueOfflineOp(uid, {
          id: `op_${Date.now()}`,
          type: 'addWorkout',
          tempId,
          payload: input,
          queuedAt: new Date().toISOString(),
        });
        setPendingCount(q.length);
      }
      return tempId;
    }
    const id = await addWorkout(uid, input);
    setWorkouts(await listWorkouts(uid));
    return id;
  };

  const handleAddSet = async (input: Omit<WorkoutSet, 'id' | 'ownerId' | 'createdAt'>) => {
    if (!canUseCloud) {
      const tempId = `local_s_${Date.now()}`;
      const localItem: WorkoutSet = { id: tempId, ownerId: uid, ...input };
      setSets((prev) => [localItem, ...prev]);
      if (!isLocalOnlyMode) {
        const q = enqueueOfflineOp(uid, {
          id: `op_${Date.now()}`,
          type: 'addSet',
          tempId,
          payload: input,
          queuedAt: new Date().toISOString(),
        });
        setPendingCount(q.length);
      }
      return tempId;
    }
    const id = await addWorkoutSet(uid, input);
    setSets(await listWorkoutSets(uid));
    return id;
  };

  const handleAddBodyLog = async (input: Omit<BodyLog, 'id' | 'ownerId' | 'createdAt'>) => {
    if (!canUseCloud) {
      const tempId = `local_b_${Date.now()}`;
      const localItem: BodyLog = { id: tempId, ownerId: uid, ...input };
      setBodyLogs((prev) => [localItem, ...prev]);
      setProfile((prev) => (prev ? { ...prev, currentWeightKg: input.weightKg } : prev));
      if (!isLocalOnlyMode) {
        const q = enqueueOfflineOp(uid, {
          id: `op_${Date.now()}`,
          type: 'addBodyLog',
          tempId,
          payload: input,
          queuedAt: new Date().toISOString(),
        });
        setPendingCount(q.length);
      }
      return tempId;
    }
    const id = await addBodyLog(uid, input);
    await updateUserProfile(uid, { currentWeightKg: input.weightKg });
    setBodyLogs(await listBodyLogs(uid));
    await refreshProfile();
    return id;
  };

  const handleSetWaterAmount = async (date: string, amountMl: number, goalMlOverride?: number) => {
    const safeAmount = Math.max(0, Math.min(15000, Math.round(amountMl)));
    const goalMl = goalMlOverride ?? profile.dailyWaterMl ?? estimateDailyWaterMl(profile.currentWeightKg);

    setWaterLogs((prev) => {
      const idx = prev.findIndex((w) => w.date === date);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], amountMl: safeAmount, goalMl };
        return next;
      }
      return [{ id: date, ownerId: uid, date, amountMl: safeAmount, goalMl }, ...prev].sort((a, b) =>
        b.date.localeCompare(a.date),
      );
    });

    if (!canUseCloud) {
      if (!isLocalOnlyMode) {
        const filtered = loadPendingQueue(uid).filter(
          (op) => !(op.type === 'setWaterLog' && op.payload.date === date),
        );
        filtered.push({
          id: `op_water_${date}_${Date.now()}`,
          type: 'setWaterLog',
          tempId: date,
          payload: { date, amountMl: safeAmount, goalMl },
          queuedAt: new Date().toISOString(),
        });
        savePendingQueue(uid, filtered);
        setPendingCount(filtered.length);
      }
      return;
    }

    if (waterSaveTimersRef.current[date]) {
      clearTimeout(waterSaveTimersRef.current[date]);
    }
    waterSaveTimersRef.current[date] = setTimeout(() => {
      delete waterSaveTimersRef.current[date];
      void upsertWaterLog(uid, date, safeAmount, goalMl).catch(() => {
        const filtered = loadPendingQueue(uid).filter(
          (op) => !(op.type === 'setWaterLog' && op.payload.date === date),
        );
        filtered.push({
          id: `op_water_${date}_${Date.now()}`,
          type: 'setWaterLog',
          tempId: date,
          payload: { date, amountMl: safeAmount, goalMl },
          queuedAt: new Date().toISOString(),
        });
        savePendingQueue(uid, filtered);
        setPendingCount(filtered.length);
      });
    }, 1000);
  };

  const handleAddWater = async (date: string, deltaMl: number) => {
    const current = waterLogsRef.current.find((w) => w.date === date)?.amountMl ?? 0;
    await handleSetWaterAmount(date, current + deltaMl);
  };

  const handleUpdateWaterGoal = async (goalMl: number) => {
    const safeGoal = Math.max(500, Math.min(10000, Math.round(goalMl)));
    setProfile((prev) => (prev ? { ...prev, dailyWaterMl: safeGoal } : prev));
    if (canUseCloud) {
      await updateUserProfile(uid, { dailyWaterMl: safeGoal });
      await refreshProfile();
    }
  };

  const handleUpdatePlan = async (
    id: string,
    patch: Partial<
      Pick<
        WorkoutPlan,
        'name' | 'splitType' | 'summary' | 'scheduleText' | 'deloadNote' | 'durationWeeks' | 'phaseOrder' | 'startDate' | 'planStatus' | 'isActive'
      >
    >,
  ) => {
    setPlans((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    if (canUseCloud && !id.startsWith('local_')) {
      await updateWorkoutPlan(uid, id, patch);
      setPlans(await listWorkoutPlans(uid));
    }
  };

  const handleUpdateMacroTargets = async (rawTargets: MacroTargets, syncActivePlan = true) => {
    const clean = sanitizeMacroTargets(rawTargets);
    if (!clean) return;
    const patch: Partial<UserProfile> = {
      dailyCalories: clean.dailyCalories,
      dailyProteinG: clean.dailyProteinG,
      dailyCarbsG: clean.dailyCarbsG,
      dailyFatsG: clean.dailyFatsG,
      ...(clean.dailyWaterMl ? { dailyWaterMl: clean.dailyWaterMl } : {}),
    };
    setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
    if (canUseCloud) {
      await updateUserProfile(uid, patch);
      await refreshProfile();
    }
    if (syncActivePlan) {
      const activePlan = plans.find((p) => p.isActive || p.planStatus === 'active');
      if (activePlan) {
        const planMacroPatch = {
          targetCalories: clean.dailyCalories,
          targetProteinG: clean.dailyProteinG,
          targetCarbsG: clean.dailyCarbsG,
          targetFatsG: clean.dailyFatsG,
          ...(clean.dailyWaterMl ? { targetWaterMl: clean.dailyWaterMl } : {}),
        };
        setPlans((prev) => prev.map((p) => (p.id === activePlan.id ? { ...p, ...planMacroPatch } : p)));
        if (canUseCloud && !activePlan.id.startsWith('local_')) {
          await updateWorkoutPlan(uid, activePlan.id, planMacroPatch);
          setPlans(await listWorkoutPlans(uid));
        }
      }
    }
  };

  const handleActivatePlan = async (id: string) => {
    const today = getTodayIso();
    const snapshot = plans;
    const targetPlan = snapshot.find((p) => p.id === id);
    setPlans((prev) =>
      prev.map((p) => {
        if (p.id === id) {
          return { ...p, isActive: true, planStatus: 'active', startDate: today };
        }
        if (p.isActive || p.planStatus === 'active') {
          return { ...p, isActive: false, planStatus: 'upcoming' };
        }
        return p;
      }),
    );
    if (canUseCloud && !id.startsWith('local_')) {
      await activateWorkoutPlan(uid, id, snapshot, today);
      setPlans(await listWorkoutPlans(uid));
    }
    if (targetPlan) {
      const planMacros = extractPlanMacroTargets(targetPlan);
      if (planMacros) {
        await handleUpdateMacroTargets(planMacros, false);
      }
    }
  };

  const navItems: Array<{ id: AppTab; label: string; icon: typeof Home }> = [
    { id: 'home', label: 'Início', icon: Home },
    { id: 'workouts', label: 'Treinos', icon: Dumbbell },
    { id: 'nutrition', label: 'Nutrição', icon: Utensils },
    { id: 'coach', label: 'IA Coach', icon: MessageSquare },
    { id: 'progress', label: 'Evolução', icon: TrendingUp },
  ];

  const desktopExtraNav: Array<{ id: AppTab; label: string; icon: typeof Home }> = [
    ...(profile.diabetesEnabled ? [{ id: 'diabetes' as AppTab, label: 'Diabetes', icon: Droplets }] : []),
    { id: 'profile', label: 'Perfil', icon: UserIcon },
  ];

  const isCoachTab = activeTab === 'coach';

  return (
      <div
        className={`bg-canvas text-ink flex flex-col lg:flex-row print:bg-white print:block ${
          isCoachTab ? 'h-[100dvh] overflow-hidden' : 'min-h-screen'
        }`}
      >
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-bar border-r border-line p-5 justify-between sticky top-0 h-screen print:hidden">
        <div className="space-y-7">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-2.5 px-1 text-left"
          >
            <img
              src="/meushape-icon.png"
              alt="meushape"
              className="w-9 h-9 rounded-xl object-contain shrink-0"
            />
            <span className="font-display font-extrabold text-lg tracking-tight whitespace-nowrap">
              <span className="text-ink">meu</span>
              <span className="text-[#FF9E1F]">shape</span>
            </span>
          </button>

          <nav className="space-y-1.5">
            {[...navItems, ...desktopExtraNav].map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition whitespace-nowrap ${
                    isActive
                      ? item.id === 'diabetes' || item.id === 'nutrition'
                        ? 'bg-accent-2/15 text-accent-2'
                        : 'bg-accent/15 text-accent'
                      : 'text-ink-muted hover:text-ink hover:bg-elevated'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {!nativeApp && <PWAInstallButton fullWidth />}
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => setThemeModalOpen(true)}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-ink-soft bg-elevated/70 hover:bg-elevated border border-line transition whitespace-nowrap"
          >
            <Palette className="w-4 h-4 text-accent shrink-0" />
            <span>Temas e cores</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-surface hover:bg-elevated border border-line text-left transition"
          >
            <img
              src={IMAGES.avatar}
              alt={profile.name}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-xl object-cover shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-bold text-ink truncate">{profile.name}</p>
              <p className="text-[11px] text-ink-muted truncate">
                {isLocalOnlyMode ? 'Salvo no aparelho' : isOnline ? 'Online' : 'Offline'}
              </p>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className={`flex-1 flex flex-col min-w-0 ${isCoachTab ? 'min-h-0 overflow-hidden' : ''}`}>
        {/* Compact Mobile Top Bar with safe-area padding */}
        <header className="lg:hidden sticky top-0 z-30 min-h-14 pt-safe pb-2 px-4 bg-canvas/90 backdrop-blur-md border-b border-line flex items-center justify-between gap-2 print:hidden">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <img
              src="/meushape-icon.png"
              alt="meushape"
              className="w-8 h-8 rounded-lg object-contain shrink-0"
            />
            <span className="font-display font-extrabold text-sm tracking-tight">
              <span className="text-ink">meu</span>
              <span className="text-[#FF9E1F]">shape</span>
            </span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            {!nativeApp && <PWAInstallButton compact />}
            <button
              type="button"
              onClick={() => setThemeModalOpen(true)}
              className="w-9 h-9 rounded-xl bg-surface border border-line flex items-center justify-center text-accent shrink-0"
              aria-label="Mudar tema do app"
            >
              <Palette className="w-4 h-4" />
            </button>
            {profile.diabetesEnabled && (
              <button
                type="button"
                onClick={() => setActiveTab('diabetes')}
                className={`min-h-[36px] px-2.5 rounded-xl flex items-center gap-1 text-xs font-semibold transition ${
                  activeTab === 'diabetes'
                    ? 'bg-accent-2 text-accent-2-ink'
                    : 'bg-surface text-accent-2 border border-line'
                }`}
                aria-label="Abrir Modo Diabetes"
              >
                <Droplets className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="w-9 h-9 rounded-xl overflow-hidden border border-line-strong shrink-0"
              aria-label="Abrir perfil"
            >
              <img
                src={IMAGES.avatar}
                alt={profile.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </button>
          </div>
        </header>

        <main
          className={
            isCoachTab
              ? 'flex-1 min-h-0 w-full max-w-4xl mx-auto px-2.5 sm:px-6 lg:px-8 pt-2 pb-[calc(4rem+max(1.25rem,env(safe-area-inset-bottom,0px))+0.5rem)] lg:py-5 flex flex-col overflow-hidden'
              : 'flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 pb-28 lg:pb-10 print:max-w-none print:p-0'
          }
        >
          <div className="print:hidden">
            <OfflineBanner
              isOnline={isOnline}
              pendingCount={pendingCount}
              syncing={syncing}
              justSynced={justSynced}
            />
          </div>

          {activeTab === 'home' && (
            <DashboardView
              profile={profile}
              workouts={workouts}
              sets={sets}
              plans={plans}
              meals={meals}
              waterLogs={waterLogs}
              bodyLogs={bodyLogs}
              glucoseLogs={glucoseLogs}
              onAddWater={handleAddWater}
              onNavigate={setActiveTab}
              onSeedDemo={handleSeedDemo}
              seeding={seeding}
            />
          )}

          {activeTab === 'workouts' && (
            <WorkoutsView
              profile={profile}
              isOnline={isOnline}
              onOpenCoach={() => setActiveTab('coach')}
              workouts={workouts}
              sets={sets}
              plans={plans}
              onAddWorkout={handleAddWorkout}
              onAddSet={handleAddSet}
              onDeleteSet={async (id) => {
                setSets((prev) => prev.filter((s) => s.id !== id));
                if (canUseCloud && !id.startsWith('local_')) {
                  await deleteWorkoutSet(uid, id);
                }
              }}
              onAddPlan={async (input) => {
                if (!canUseCloud) {
                  const id = `local_p_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
                  setPlans((prev) => [{ id, ownerId: uid, ...input }, ...prev]);
                  return id;
                }
                const id = await addWorkoutPlan(uid, input);
                setPlans(await listWorkoutPlans(uid));
                return id;
              }}
              onUpdatePlan={handleUpdatePlan}
              onActivatePlan={handleActivatePlan}
              onUpdateMacroTargets={handleUpdateMacroTargets}
              onDeletePlan={async (id) => {
                setPlans((prev) => prev.filter((p) => p.id !== id));
                if (canUseCloud && !id.startsWith('local_')) {
                  await deleteWorkoutPlan(uid, id);
                }
              }}
            />
          )}

          {activeTab === 'nutrition' && (
            <NutritionView
              profile={profile}
              meals={meals}
              waterLogs={waterLogs}
              onSetWaterAmount={handleSetWaterAmount}
              onUpdateWaterGoal={handleUpdateWaterGoal}
              onAddMeal={async (input) => {
                if (!canUseCloud) {
                  const id = `local_m_${Date.now()}`;
                  setMeals((prev) => [{ id, ownerId: uid, ...input }, ...prev]);
                  return id;
                }
                const id = await addMeal(uid, input);
                setMeals(await listMeals(uid));
                return id;
              }}
              onUpdateMeal={async (id, patch) => {
                setMeals((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
                if (canUseCloud && !id.startsWith('local_')) {
                  await updateMeal(uid, id, patch);
                }
              }}
              onDeleteMeal={async (id) => {
                setMeals((prev) => prev.filter((m) => m.id !== id));
                if (canUseCloud && !id.startsWith('local_')) {
                  await deleteMeal(uid, id);
                }
              }}
            />
          )}

          {activeTab === 'coach' && (
            <CoachView
              profile={profile}
              isOnline={isOnline}
              messages={chatMessages}
              memories={memories}
              workouts={workouts}
              sets={sets}
              plans={plans}
              meals={meals}
              waterLogs={waterLogs}
              bodyLogs={bodyLogs}
              glucoseLogs={glucoseLogs}
              onAddChatMessage={async (input) => {
                if (!canUseCloud) {
                  const id = `local_c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
                  setChatMessages((prev) => [...prev, { id, ownerId: uid, ...input }]);
                  return id;
                }
                const id = await addChatMessage(uid, input);
                setChatMessages(await listChatMessages(uid));
                return id;
              }}
              onClearChatMessages={async () => {
                setChatMessages([]);
                if (canUseCloud) {
                  await clearChatMessages(uid);
                }
              }}
              onAddMemory={async (input) => {
                if (!canUseCloud) {
                  const id = `local_mem_${Date.now()}`;
                  setMemories((prev) => [{ id, ownerId: uid, ...input }, ...prev]);
                  return id;
                }
                const id = await addAiMemory(uid, input);
                setMemories(await listAiMemories(uid));
                return id;
              }}
              onDeleteMemory={async (id) => {
                setMemories((prev) => prev.filter((m) => m.id !== id));
                if (canUseCloud && !id.startsWith('local_')) {
                  await deleteAiMemory(uid, id);
                }
              }}
              onAddMeal={async (input) => {
                if (!canUseCloud) {
                  const id = `local_m_${Date.now()}`;
                  setMeals((prev) => [{ id, ownerId: uid, ...input }, ...prev]);
                  return id;
                }
                const id = await addMeal(uid, input);
                setMeals(await listMeals(uid));
                return id;
              }}
              onAddWater={handleAddWater}
              onAddWorkout={handleAddWorkout}
              onAddSet={handleAddSet}
              onAddBodyLog={handleAddBodyLog}
              onAddGlucoseLog={async (input) => {
                if (!canUseCloud) {
                  const id = `local_g_${Date.now()}`;
                  setGlucoseLogs((prev) => [{ id, ownerId: uid, ...input }, ...prev]);
                  return id;
                }
                const id = await addGlucoseLog(uid, input);
                setGlucoseLogs(await listGlucoseLogs(uid));
                return id;
              }}
              onUpdateMacroTargets={handleUpdateMacroTargets}
            />
          )}

          {activeTab === 'progress' && (
            <ProgressView
              profile={profile}
              workouts={workouts}
              sets={sets}
              plans={plans}
              bodyLogs={bodyLogs}
              onAddBodyLog={handleAddBodyLog}
              onDeleteBodyLog={async (id) => {
                setBodyLogs((prev) => prev.filter((b) => b.id !== id));
                if (canUseCloud && !id.startsWith('local_')) {
                  await deleteBodyLog(uid, id);
                }
              }}
            />
          )}

          {activeTab === 'diabetes' && (
            <DiabetesView
              profile={profile}
              glucoseLogs={glucoseLogs}
              meals={meals}
              workouts={workouts}
              onAddGlucoseLog={async (input) => {
                if (!canUseCloud) {
                  const id = `local_g_${Date.now()}`;
                  setGlucoseLogs((prev) => [{ id, ownerId: uid, ...input }, ...prev]);
                  return id;
                }
                const id = await addGlucoseLog(uid, input);
                setGlucoseLogs(await listGlucoseLogs(uid));
                return id;
              }}
              onDeleteGlucoseLog={async (id) => {
                setGlucoseLogs((prev) => prev.filter((g) => g.id !== id));
                if (canUseCloud && !id.startsWith('local_')) {
                  await deleteGlucoseLog(uid, id);
                }
              }}
              onUpdateLimits={async (low, high) => {
                setProfile((prev) => (prev ? { ...prev, glucoseLowLimit: low, glucoseHighLimit: high } : prev));
                if (canUseCloud) {
                  await updateUserProfile(uid, { glucoseLowLimit: low, glucoseHighLimit: high });
                  await refreshProfile();
                }
              }}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileView
              profile={profile}
              activeTheme={themeId}
              onSelectTheme={handleSelectTheme}
              allData={{ workouts, sets, plans, meals, waterLogs, bodyLogs, glucoseLogs, chatMessages, memories }}
              onUpdateProfile={async (patch) => {
                setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
                if (canUseCloud) {
                  await updateUserProfile(uid, patch);
                  await refreshProfile();
                }
              }}
              onDeleteAllData={async () => {
                if (canUseCloud) {
                  await deleteAllUserData(uid);
                }
                clearOfflineCache(uid);
                setOfflineUid(null);
                setProfile(null);
                setWorkouts([]);
                setSets([]);
                setPlans([]);
                setMeals([]);
                setWaterLogs([]);
                setBodyLogs([]);
                setGlucoseLogs([]);
                setChatMessages([]);
                setMemories([]);
              }}
              onSignOut={async () => {
                if (user) {
                  clearOfflineCache(uid);
                  await signOutNativeGoogle();
                  await signOut(auth);
                }
                setOfflineUid(null);
                setProfile(null);
              }}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom 5-Tab Navigation Bar with Android safe-area padding */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-bar/95 backdrop-blur-md border-t border-line-strong pb-safe print:hidden">
        <div className="grid grid-cols-5 h-16 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition ${
                  isActive
                    ? item.id === 'nutrition'
                      ? 'text-accent-2'
                      : 'text-accent'
                    : 'text-ink-faint'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <ThemeModal
        open={themeModalOpen}
        activeTheme={themeId}
        onSelectTheme={handleSelectTheme}
        onClose={() => setThemeModalOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FittrackApp />
    </ErrorBoundary>
  );
}
