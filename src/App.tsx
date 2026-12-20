import { useEffect, useState, useCallback, useRef } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  Home,
  Dumbbell,
  Utensils,
  MessageSquare,
  TrendingUp,
  Droplets,
  User as UserIcon,
  Zap,
  Loader2,
} from 'lucide-react';
import { auth, testConnection } from './lib/firebase';
import {
  getUserProfile,
  createUserProfile,
  updateUserProfile,
  listWorkouts,
  addWorkout,
  updateWorkoutStatus,
  deleteWorkout,
  listWorkoutSets,
  addWorkoutSet,
  deleteWorkoutSet,
  listWorkoutPlans,
  addWorkoutPlan,
  deleteWorkoutPlan,
  listMeals,
  addMeal,
  updateMeal,
  deleteMeal,
  listBodyLogs,
  addBodyLog,
  deleteBodyLog,
  listGlucoseLogs,
  addGlucoseLog,
  deleteGlucoseLog,
  listChatMessages,
  addChatMessage,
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
  MealEntry,
  UserProfile,
  WorkoutPlan,
  WorkoutSession,
  WorkoutSet,
} from './types';
import { IMAGES } from './types';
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

function FittrackApp() {
  const isOnline = useOnlineStatus();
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
  const [bodyLogs, setBodyLogs] = useState<BodyLog[]>([]);
  const [glucoseLogs, setGlucoseLogs] = useState<GlucoseLog[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [memories, setMemories] = useState<AiMemoryItem[]>([]);

  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [justSynced, setJustSynced] = useState(false);
  const flushingRef = useRef(false);

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [seeding, setSeeding] = useState(false);

  const activeUid = user?.uid || offlineUid;

  // Hydrate offline snapshot right away if booting offline
  useEffect(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const lastUid = getLastCachedUid();
      if (lastUid) {
        const snap = loadOfflineSnapshot(lastUid);
        if (snap?.profile) {
          setOfflineUid(lastUid);
          setProfile(snap.profile);
          setWorkouts(snap.workouts);
          setSets(snap.sets);
          setPlans(snap.plans);
          setMeals(snap.meals);
          setBodyLogs(snap.bodyLogs);
          setGlucoseLogs(snap.glucoseLogs);
          setChatMessages(snap.chatMessages);
          setMemories(snap.memories);
          setPendingCount(loadPendingQueue(lastUid).length);
        }
      }
    }
    void testConnection();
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
      bodyLogs,
      glucoseLogs,
      chatMessages,
      memories,
    });
  }, [activeUid, profile, workouts, sets, plans, meals, bodyLogs, glucoseLogs, chatMessages, memories]);

  const loadAllData = useCallback(async (uid: string) => {
    setLoadingData(true);
    setLoadError('');
    setPendingCount(loadPendingQueue(uid).length);

    // Load local snapshot first for instant rendering
    const cached = loadOfflineSnapshot(uid);
    if (cached?.profile) {
      setProfile(cached.profile);
      setWorkouts(cached.workouts);
      setSets(cached.sets);
      setPlans(cached.plans);
      setMeals(cached.meals);
      setBodyLogs(cached.bodyLogs);
      setGlucoseLogs(cached.glucoseLogs);
      setChatMessages(cached.chatMessages);
      setMemories(cached.memories);
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLoadingData(false);
      return;
    }

    try {
      const prof = await getUserProfile(uid);
      setProfile(prof);
      if (prof && prof.onboardingCompleted) {
        const [w, s, p, m, b, g, c, mem] = await Promise.all([
          listWorkouts(uid),
          listWorkoutSets(uid),
          listWorkoutPlans(uid),
          listMeals(uid),
          listBodyLogs(uid),
          listGlucoseLogs(uid),
          listChatMessages(uid),
          listAiMemories(uid),
        ]);
        setWorkouts(w);
        setSets(s);
        setPlans(p);
        setMeals(m);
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

  // Flush pending offline writes once device is back online & signed in
  const flushOfflineQueue = useCallback(
    async (uid: string) => {
      if (flushingRef.current) return;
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
    } else if (authReady && !user && !offlineUid) {
      setProfile(null);
      setWorkouts([]);
      setSets([]);
      setPlans([]);
      setMeals([]);
      setBodyLogs([]);
      setGlucoseLogs([]);
      setChatMessages([]);
      setMemories([]);
    }
  }, [authReady, user, offlineUid, loadAllData]);

  useEffect(() => {
    if (isOnline && user?.uid && pendingCount > 0) {
      void flushOfflineQueue(user.uid);
    }
  }, [isOnline, user?.uid, pendingCount, flushOfflineQueue]);

  if (!authReady && !profile) {
    return (
      <div className="min-h-screen bg-[#090C10] text-[#F4F6F9] flex flex-col items-center justify-center gap-3">
        <span className="w-12 h-12 rounded-2xl bg-[#C8F135] text-[#090C10] flex items-center justify-center">
          <Zap className="w-6 h-6 fill-current" />
        </span>
        <div className="flex items-center gap-2 text-sm text-[#9AA4B2]">
          <Loader2 className="w-4 h-4 animate-spin text-[#C8F135]" />
          Carregando FITTRACK AI...
        </div>
      </div>
    );
  }

  if (user && loadingData && !profile) {
    return (
      <div className="min-h-screen bg-[#090C10] text-[#F4F6F9] flex flex-col items-center justify-center gap-3">
        <span className="w-12 h-12 rounded-2xl bg-[#C8F135] text-[#090C10] flex items-center justify-center">
          <Zap className="w-6 h-6 fill-current" />
        </span>
        <div className="flex items-center gap-2 text-sm text-[#9AA4B2]">
          <Loader2 className="w-4 h-4 animate-spin text-[#C8F135]" />
          Carregando seus treinos...
        </div>
      </div>
    );
  }

  if (!user && !profile) {
    return <AuthScreen />;
  }

  if (loadError && user) {
    return (
      <div className="min-h-screen bg-[#090C10] text-[#F4F6F9] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#13171D] rounded-3xl p-6 border border-white/10 text-center space-y-4">
          <h2 className="text-lg font-bold">Não foi possível conectar aos seus dados</h2>
          <p className="text-xs text-[#9AA4B2] break-words">{loadError.slice(0, 220)}</p>
          <button
            type="button"
            onClick={() => void loadAllData(user.uid)}
            className="px-5 py-2.5 rounded-xl bg-[#C8F135] text-[#090C10] text-xs font-bold"
          >
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  if (!profile || !profile.onboardingCompleted) {
    if (!user) return <AuthScreen />;
    return (
      <OnboardingModal
        defaultName={user.displayName || 'Atleta'}
        defaultEmail={user.email || ''}
        onSave={async (newProfile) => {
          await createUserProfile(user.uid, newProfile);
          await loadAllData(user.uid);
        }}
      />
    );
  }

  const uid = activeUid || profile.ownerId;

  const refreshProfile = async () => {
    if (!isOnline || !user) return;
    const p = await getUserProfile(uid);
    if (p) setProfile(p);
  };

  const handleSeedDemo = async () => {
    if (!isOnline || !user) return;
    setSeeding(true);
    try {
      await seedSampleRecords(uid);
      await loadAllData(uid);
    } finally {
      setSeeding(false);
    }
  };

  const handleAddWorkout = async (input: Omit<WorkoutSession, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => {
    if (!isOnline || !user) {
      const tempId = `local_w_${Date.now()}`;
      const localItem: WorkoutSession = { id: tempId, ownerId: uid, ...input };
      setWorkouts((prev) => [localItem, ...prev]);
      const q = enqueueOfflineOp(uid, {
        id: `op_${Date.now()}`,
        type: 'addWorkout',
        tempId,
        payload: input,
        queuedAt: new Date().toISOString(),
      });
      setPendingCount(q.length);
      return tempId;
    }
    const id = await addWorkout(uid, input);
    setWorkouts(await listWorkouts(uid));
    return id;
  };

  const handleAddSet = async (input: Omit<WorkoutSet, 'id' | 'ownerId' | 'createdAt'>) => {
    if (!isOnline || !user) {
      const tempId = `local_s_${Date.now()}`;
      const localItem: WorkoutSet = { id: tempId, ownerId: uid, ...input };
      setSets((prev) => [localItem, ...prev]);
      const q = enqueueOfflineOp(uid, {
        id: `op_${Date.now()}`,
        type: 'addSet',
        tempId,
        payload: input,
        queuedAt: new Date().toISOString(),
      });
      setPendingCount(q.length);
      return tempId;
    }
    const id = await addWorkoutSet(uid, input);
    setSets(await listWorkoutSets(uid));
    return id;
  };

  const handleAddBodyLog = async (input: Omit<BodyLog, 'id' | 'ownerId' | 'createdAt'>) => {
    if (!isOnline || !user) {
      const tempId = `local_b_${Date.now()}`;
      const localItem: BodyLog = { id: tempId, ownerId: uid, ...input };
      setBodyLogs((prev) => [localItem, ...prev]);
      setProfile((prev) => (prev ? { ...prev, currentWeightKg: input.weightKg } : prev));
      const q = enqueueOfflineOp(uid, {
        id: `op_${Date.now()}`,
        type: 'addBodyLog',
        tempId,
        payload: input,
        queuedAt: new Date().toISOString(),
      });
      setPendingCount(q.length);
      return tempId;
    }
    const id = await addBodyLog(uid, input);
    await updateUserProfile(uid, { currentWeightKg: input.weightKg });
    setBodyLogs(await listBodyLogs(uid));
    await refreshProfile();
    return id;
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

  return (
    <div className="min-h-screen bg-[#090C10] text-[#F4F6F9] flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#0D1116] border-r border-white/5 p-5 justify-between sticky top-0 h-screen">
        <div className="space-y-7">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-2.5 px-1 text-left"
          >
            <span className="w-9 h-9 rounded-xl bg-[#C8F135] text-[#090C10] flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5 fill-current" />
            </span>
            <span className="font-display font-extrabold text-lg tracking-tight whitespace-nowrap">
              FITTRACK AI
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
                        ? 'bg-[#FF8F5E]/15 text-[#FF8F5E]'
                        : 'bg-[#C8F135]/15 text-[#C8F135]'
                      : 'text-[#8E99A8] hover:text-[#F4F6F9] hover:bg-white/[0.04]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <PWAInstallButton fullWidth />
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className="flex items-center gap-3 p-2.5 rounded-2xl bg-[#13171D] hover:bg-[#1A1F27] border border-white/5 text-left transition"
        >
          <img
            src={IMAGES.avatar}
            alt={profile.name}
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-xl object-cover shrink-0"
          />
          <div className="min-w-0">
            <p className="text-xs font-bold truncate">{profile.name}</p>
            <p className="text-[11px] text-[#8E99A8] truncate">
              {isOnline ? (profile.planTier === 'premium' ? 'Plano Premium' : 'Online') : 'Offline'}
            </p>
          </div>
        </button>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact Mobile Top Bar (strictly <= 56px tall) */}
        <header className="lg:hidden sticky top-0 z-30 h-14 px-4 bg-[#090C10]/90 backdrop-blur-md border-b border-white/5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <span className="w-7 h-7 rounded-lg bg-[#C8F135] text-[#090C10] flex items-center justify-center">
              <Zap className="w-4 h-4 fill-current" />
            </span>
            <span className="font-display font-extrabold text-sm tracking-tight">FITTRACK AI</span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            {profile.diabetesEnabled && (
              <button
                type="button"
                onClick={() => setActiveTab('diabetes')}
                className={`min-h-[34px] px-2.5 rounded-xl flex items-center gap-1 text-xs font-semibold transition ${
                  activeTab === 'diabetes'
                    ? 'bg-[#FF8F5E] text-[#090C10]'
                    : 'bg-[#13171D] text-[#FF8F5E] border border-white/10'
                }`}
                aria-label="Abrir Modo Diabetes"
              >
                <Droplets className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="w-9 h-9 rounded-xl overflow-hidden border border-white/15 shrink-0"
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

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          <OfflineBanner
            isOnline={isOnline}
            pendingCount={pendingCount}
            syncing={syncing}
            justSynced={justSynced}
          />

          {activeTab === 'home' && (
            <DashboardView
              profile={profile}
              workouts={workouts}
              meals={meals}
              bodyLogs={bodyLogs}
              glucoseLogs={glucoseLogs}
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
              onToggleWorkoutStatus={async (id, status) => {
                setWorkouts((prev) => prev.map((w) => (w.id === id ? { ...w, status } : w)));
                if (isOnline && user && !id.startsWith('local_')) {
                  await updateWorkoutStatus(uid, id, status);
                }
              }}
              onDeleteWorkout={async (id) => {
                setWorkouts((prev) => prev.filter((w) => w.id !== id));
                if (isOnline && user && !id.startsWith('local_')) {
                  await deleteWorkout(uid, id);
                }
              }}
              onAddSet={handleAddSet}
              onDeleteSet={async (id) => {
                setSets((prev) => prev.filter((s) => s.id !== id));
                if (isOnline && user && !id.startsWith('local_')) {
                  await deleteWorkoutSet(uid, id);
                }
              }}
              onAddPlan={async (input) => {
                const id = await addWorkoutPlan(uid, input);
                setPlans(await listWorkoutPlans(uid));
                return id;
              }}
              onDeletePlan={async (id) => {
                setPlans((prev) => prev.filter((p) => p.id !== id));
                if (isOnline && user) {
                  await deleteWorkoutPlan(uid, id);
                }
              }}
            />
          )}

          {activeTab === 'nutrition' && (
            <NutritionView
              profile={profile}
              meals={meals}
              onAddMeal={async (input) => {
                const id = await addMeal(uid, input);
                setMeals(await listMeals(uid));
                return id;
              }}
              onUpdateMeal={async (id, patch) => {
                await updateMeal(uid, id, patch);
                setMeals(await listMeals(uid));
              }}
              onDeleteMeal={async (id) => {
                setMeals((prev) => prev.filter((m) => m.id !== id));
                if (isOnline && user) {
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
              meals={meals}
              bodyLogs={bodyLogs}
              glucoseLogs={glucoseLogs}
              onAddChatMessage={async (input) => {
                const id = await addChatMessage(uid, input);
                setChatMessages(await listChatMessages(uid));
                return id;
              }}
              onAddMemory={async (input) => {
                const id = await addAiMemory(uid, input);
                setMemories(await listAiMemories(uid));
                return id;
              }}
              onDeleteMemory={async (id) => {
                setMemories((prev) => prev.filter((m) => m.id !== id));
                if (isOnline && user) {
                  await deleteAiMemory(uid, id);
                }
              }}
              onAddMeal={async (input) => {
                const id = await addMeal(uid, input);
                setMeals(await listMeals(uid));
                return id;
              }}
              onAddWorkout={handleAddWorkout}
              onAddBodyLog={handleAddBodyLog}
              onAddGlucoseLog={async (input) => {
                const id = await addGlucoseLog(uid, input);
                setGlucoseLogs(await listGlucoseLogs(uid));
                return id;
              }}
            />
          )}

          {activeTab === 'progress' && (
            <ProgressView
              profile={profile}
              workouts={workouts}
              sets={sets}
              bodyLogs={bodyLogs}
              onAddBodyLog={handleAddBodyLog}
              onDeleteBodyLog={async (id) => {
                setBodyLogs((prev) => prev.filter((b) => b.id !== id));
                if (isOnline && user && !id.startsWith('local_')) {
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
                const id = await addGlucoseLog(uid, input);
                setGlucoseLogs(await listGlucoseLogs(uid));
                return id;
              }}
              onDeleteGlucoseLog={async (id) => {
                setGlucoseLogs((prev) => prev.filter((g) => g.id !== id));
                if (isOnline && user) {
                  await deleteGlucoseLog(uid, id);
                }
              }}
              onUpdateLimits={async (low, high) => {
                await updateUserProfile(uid, { glucoseLowLimit: low, glucoseHighLimit: high });
                await refreshProfile();
              }}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileView
              profile={profile}
              allData={{ workouts, sets, plans, meals, bodyLogs, glucoseLogs, chatMessages, memories }}
              onUpdateProfile={async (patch) => {
                setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
                if (isOnline && user) {
                  await updateUserProfile(uid, patch);
                  await refreshProfile();
                }
              }}
              onDeleteAllData={async () => {
                if (user && isOnline) {
                  await deleteAllUserData(uid);
                }
                clearOfflineCache(uid);
                setProfile(null);
              }}
              onSignOut={async () => {
                clearOfflineCache(uid);
                setOfflineUid(null);
                if (user) await signOut(auth);
              }}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom 5-Tab Navigation Bar (strictly <= 64px height, >=44px touch targets) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0D1116]/95 backdrop-blur-md border-t border-white/10 pb-safe">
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
                      ? 'text-[#FF8F5E]'
                      : 'text-[#C8F135]'
                    : 'text-[#7D8794]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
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
