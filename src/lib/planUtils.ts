import type { PlanStatus, WorkoutPlan, WorkoutSession, WorkoutSet } from '../types';
import { getTodayIso } from '../types';

export interface PlanScheduleSection {
  title: string;
  intro?: string;
  items: Array<{ num?: string; text: string }>;
  isWorkoutDay: boolean;
}

export interface PlanTimelineItem {
  plan: WorkoutPlan;
  status: PlanStatus;
  phaseNumber: number;
  durationWeeks: number;
  startWeek: number;
  endWeek: number;
  currentWeek: number | null;
  progressPct: number;
  setsCount: number;
  workoutsCount: number;
}

export function getEffectivePlanStatus(plan: WorkoutPlan): PlanStatus {
  if (plan.planStatus === 'active' || plan.planStatus === 'upcoming' || plan.planStatus === 'completed') {
    return plan.planStatus;
  }
  return plan.isActive ? 'active' : 'upcoming';
}

export function sortPlansSequentially(plans: WorkoutPlan[]): WorkoutPlan[] {
  return [...plans].sort((a, b) => {
    const orderA = typeof a.phaseOrder === 'number' && a.phaseOrder > 0 ? a.phaseOrder : 999;
    const orderB = typeof b.phaseOrder === 'number' && b.phaseOrder > 0 ? b.phaseOrder : 999;
    if (orderA !== orderB) return orderA - orderB;

    const statusRank = (p: WorkoutPlan) => {
      const s = getEffectivePlanStatus(p);
      return s === 'active' ? 0 : s === 'upcoming' ? 1 : 2;
    };
    const rankDiff = statusRank(a) - statusRank(b);
    if (rankDiff !== 0) return rankDiff;
    return a.name.localeCompare(b.name, 'pt-BR');
  });
}

function diffDaysIso(startIso: string, endIso: string): number {
  const start = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${endIso}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  return Math.floor((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
}

export function addDaysIso(iso: string, days: number): string {
  const dt = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return iso;
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function formatShortDate(iso?: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '--/--';
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

export function getActivePlan(plans: WorkoutPlan[]): WorkoutPlan | null {
  const sorted = sortPlansSequentially(plans);
  return sorted.find((p) => getEffectivePlanStatus(p) === 'active') ?? null;
}

export function buildPlanTimeline(
  plans: WorkoutPlan[],
  sets: WorkoutSet[],
  workouts: WorkoutSession[],
  todayIso: string = getTodayIso(),
): {
  items: PlanTimelineItem[];
  active: PlanTimelineItem | null;
  upcoming: PlanTimelineItem[];
  completed: PlanTimelineItem[];
  totalWeeks: number;
} {
  const sorted = sortPlansSequentially(plans);
  let cursorWeek = 1;

  const items: PlanTimelineItem[] = sorted.map((plan, idx) => {
    const status = getEffectivePlanStatus(plan);
    const durationWeeks = Math.max(1, Math.min(104, Math.round(plan.durationWeeks || 8)));
    const startWeek = cursorWeek;
    const endWeek = cursorWeek + durationWeeks - 1;
    cursorWeek = endWeek + 1;

    let currentWeek: number | null = null;
    let progressPct = status === 'completed' ? 100 : 0;
    let setsCount = 0;
    let workoutsCount = 0;

    if (status === 'active') {
      const startDate = plan.startDate && /^\d{4}-\d{2}-\d{2}$/.test(plan.startDate) ? plan.startDate : todayIso;
      const elapsedDays = Math.max(0, diffDaysIso(startDate, todayIso));
      currentWeek = Math.min(durationWeeks, Math.floor(elapsedDays / 7) + 1);
      progressPct = Math.min(100, Math.round((currentWeek / durationWeeks) * 100));
      const endDateIso = addDaysIso(startDate, durationWeeks * 7);
      setsCount = sets.filter((s) => s.date >= startDate && s.date <= endDateIso).length;
      workoutsCount = workouts.filter(
        (w) => w.status === 'completed' && w.date >= startDate && w.date <= endDateIso,
      ).length;
    } else if (status === 'completed' && plan.startDate && /^\d{4}-\d{2}-\d{2}$/.test(plan.startDate)) {
      const endDateIso = addDaysIso(plan.startDate, durationWeeks * 7);
      setsCount = sets.filter((s) => s.date >= plan.startDate! && s.date <= endDateIso).length;
      workoutsCount = workouts.filter(
        (w) => w.status === 'completed' && w.date >= plan.startDate! && w.date <= endDateIso,
      ).length;
    }

    return {
      plan,
      status,
      phaseNumber: typeof plan.phaseOrder === 'number' && plan.phaseOrder > 0 ? plan.phaseOrder : idx + 1,
      durationWeeks,
      startWeek,
      endWeek,
      currentWeek,
      progressPct,
      setsCount,
      workoutsCount,
    };
  });

  const active = items.find((i) => i.status === 'active') ?? null;
  const upcoming = items.filter((i) => i.status === 'upcoming');
  const completed = items.filter((i) => i.status === 'completed');

  return {
    items,
    active,
    upcoming,
    completed,
    totalWeeks: items.reduce((sum, i) => sum + i.durationWeeks, 0),
  };
}

/**
 * Safely parses BOTH legacy single-line pipe-delimited AI schedules
 * ("ORGANIZACAO SEMANAL: ... | AQUECIMENTO ... | TREINO A (...): ... 1) ... 2) ...")
 * AND multi-line structured schedules into neat sections with exercise rows.
 */
export function parseScheduleSections(rawSchedule: string): PlanScheduleSection[] {
  const cleaned = (rawSchedule || '').replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  // Split by pipe separators or explicit blank-line section breaks
  let rawChunks: string[];
  if (cleaned.includes(' | ')) {
    rawChunks = cleaned.split(/\s*\|\s*/);
  } else if (cleaned.includes('|') && cleaned.split('\n').length <= 3) {
    rawChunks = cleaned.split(/\s*\|\s*/);
  } else {
    rawChunks = cleaned.split(/\n{2,}/);
  }

  const sections: PlanScheduleSection[] = [];

  for (const chunkRaw of rawChunks) {
    const chunk = chunkRaw.trim();
    if (!chunk) continue;

    // Extract section title if chunk starts with "LABEL:" (or first line is a heading)
    let title = '';
    let body = chunk;

    const firstNewline = chunk.indexOf('\n');
    const firstLine = firstNewline >= 0 ? chunk.slice(0, firstNewline).trim() : '';
    const colonIdx = chunk.indexOf(':');

    if (firstNewline >= 0 && firstLine.length <= 95 && !/^\d{1,2}[.)]\s+/.test(firstLine)) {
      title = firstLine.replace(/^#+\s*/, '').replace(/:$/, '').trim();
      body = chunk.slice(firstNewline + 1).trim();
    } else if (colonIdx > 0 && colonIdx <= 95) {
      title = chunk.slice(0, colonIdx).replace(/^#+\s*/, '').trim();
      body = chunk.slice(colonIdx + 1).trim();
    } else {
      title = 'Orientações';
    }

    const isWorkoutDay = /treino\s+[a-z0-9]|sess[aã]o\s+[a-z0-9]|dia\s+\d|upper|lower|push|pull|legs|full\s*body/i.test(
      title,
    );

    // Split numbered exercises whether inline ("1) Supino...; 2) Remada...") or multiline
    let normalizedBody = body.replace(/([.;])\s+(\d{1,2}[.)]\s+)/g, '$1\n$2');
    normalizedBody = normalizedBody.replace(/(^|\s)(\d{1,2}\)\s+)/g, (match, prefix, numToken) => {
      if (prefix === '\n' || prefix === '') return `${prefix}${numToken}`;
      return `\n${numToken}`;
    });
    normalizedBody = normalizedBody.replace(/([.;])\s+([-*•]\s+)/g, '$1\n$2');

    const lines = normalizedBody
      .split('\n')
      .map((l) => l.trim().replace(/;\s*$/, ''))
      .filter(Boolean);

    const introParts: string[] = [];
    const items: Array<{ num?: string; text: string }> = [];

    for (const line of lines) {
      const numMatch = line.match(/^(\d{1,2})[.)]\s+([\s\S]+)$/);
      if (numMatch) {
        items.push({ num: numMatch[1], text: numMatch[2].trim() });
        continue;
      }
      const bulletMatch = line.match(/^[-*•]\s+([\s\S]+)$/);
      if (bulletMatch) {
        items.push({ text: bulletMatch[1].trim() });
        continue;
      }
      if (items.length === 0) {
        introParts.push(line);
      } else {
        items[items.length - 1].text += ` ${line}`;
      }
    }

    sections.push({
      title,
      intro: introParts.length > 0 ? introParts.join(' ') : undefined,
      items,
      isWorkoutDay,
    });
  }

  return sections;
}

export function sanitizeMacroTargets(
  raw?: Partial<{
    dailyCalories: number;
    dailyProteinG: number;
    dailyCarbsG: number;
    dailyFatsG: number;
    dailyWaterMl?: number;
  }> | null,
): {
  dailyCalories: number;
  dailyProteinG: number;
  dailyCarbsG: number;
  dailyFatsG: number;
  dailyWaterMl?: number;
} | null {
  if (!raw || typeof raw !== 'object') return null;
  const kcal = Number(raw.dailyCalories);
  const prot = Number(raw.dailyProteinG);
  const carbs = Number(raw.dailyCarbsG);
  const fats = Number(raw.dailyFatsG);
  if (
    !Number.isFinite(kcal) || kcal <= 0 ||
    !Number.isFinite(prot) || prot <= 0 ||
    !Number.isFinite(carbs) || carbs <= 0 ||
    !Number.isFinite(fats) || fats <= 0
  ) {
    return null;
  }
  const result: {
    dailyCalories: number;
    dailyProteinG: number;
    dailyCarbsG: number;
    dailyFatsG: number;
    dailyWaterMl?: number;
  } = {
    dailyCalories: Math.max(800, Math.min(10000, Math.round(kcal))),
    dailyProteinG: Math.max(20, Math.min(500, Math.round(prot))),
    dailyCarbsG: Math.max(10, Math.min(1200, Math.round(carbs))),
    dailyFatsG: Math.max(10, Math.min(400, Math.round(fats))),
  };
  if (raw.dailyWaterMl !== undefined) {
    const water = Number(raw.dailyWaterMl);
    if (Number.isFinite(water) && water > 0) {
      result.dailyWaterMl = Math.max(500, Math.min(10000, Math.round(water)));
    }
  }
  return result;
}

export function extractPlanMacroTargets(plan: WorkoutPlan) {
  return sanitizeMacroTargets({
    dailyCalories: plan.targetCalories,
    dailyProteinG: plan.targetProteinG,
    dailyCarbsG: plan.targetCarbsG,
    dailyFatsG: plan.targetFatsG,
    dailyWaterMl: plan.targetWaterMl,
  });
}

export function formatMacroSummary(targets: {
  dailyCalories: number;
  dailyProteinG: number;
  dailyCarbsG: number;
  dailyFatsG: number;
  dailyWaterMl?: number;
}): string {
  const base = `${targets.dailyCalories} kcal · P ${targets.dailyProteinG}g · C ${targets.dailyCarbsG}g · G ${targets.dailyFatsG}g`;
  return targets.dailyWaterMl ? `${base} · ${(targets.dailyWaterMl / 1000).toFixed(1).replace('.', ',')}L água` : base;
}

export interface ParsedPlanExercise {
  name: string;
  targetSets: number;
  targetRepsLabel: string;
  suggestedReps: number;
  restSec: number;
  muscleGroup: string;
  details: string;
  technique?: string;
}

export interface ParsedPlanDay {
  id: string;
  shortLabel: string;
  title: string;
  exercises: ParsedPlanExercise[];
}

function inferMuscleGroup(text: string): string {
  const s = text.toLowerCase();
  if (/supino|crucifixo(?!\s*inverso)|pec\s*deck|crossover|peitoral|peito|flex[aã]o/.test(s)) return 'Peito';
  if (/puxada|remada|barra\s*fixa|pulldown|serrote|costas|dorsal|levantamento\s*terra/.test(s)) return 'Costas';
  if (/desenvolvimento|eleva[cç][aã]o\s*lateral|eleva[cç][aã]o\s*frontal|face\s*pull|crucifixo\s*inverso|deltoide|ombro|arnold/.test(s)) return 'Ombros';
  if (/b[ií]ceps|rosca|scott|martelo/.test(s)) return 'Bíceps';
  if (/tr[ií]ceps|corda|franc[eê]s|testa|mergulho/.test(s)) return 'Tríceps';
  if (/agachamento|leg\s*press|extensora|flexora|stiff|panturrilha|passada|afundo|b[uú]lgaro|quadr[ií]ceps|posterior|perna/.test(s)) return 'Pernas';
  if (/eleva[cç][aã]o\s*p[eé]lvica|gl[uú]teo|abdut|coice|hip\s*thrust/.test(s)) return 'Glúteos';
  if (/abd[oô]men|prancha|abdominal|infra|supra|crunch/.test(s)) return 'Abdômen';
  return 'Peito';
}

export function parsePlanWorkoutDays(scheduleText: string): ParsedPlanDay[] {
  const sections = parseScheduleSections(scheduleText);
  const days: ParsedPlanDay[] = [];

  for (const sec of sections) {
    if (!sec.isWorkoutDay || sec.items.length === 0) continue;

    const shortMatch = sec.title.match(/(treino\s+[a-z0-9]+|sess[aã]o\s+[a-z0-9]+|dia\s+\d+|upper\s*[a-b]?|lower\s*[a-b]?|push|pull|legs|full\s*body\s*[a-b]?)/i);
    const shortLabel = shortMatch
      ? shortMatch[1].replace(/\s+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
      : `Dia ${days.length + 1}`;

    const exercises: ParsedPlanExercise[] = sec.items
      .map((item) => {
        const raw = item.text.trim();
        if (!raw) return null;

        // Exercise name: before ":" if concise, otherwise before sets pattern
        let name = raw;
        let prescription = raw;
        const colonIdx = raw.indexOf(':');
        if (colonIdx > 1 && colonIdx <= 80) {
          name = raw.slice(0, colonIdx).trim();
          prescription = raw.slice(colonIdx + 1).trim();
        } else {
          const splitMatch = raw.match(/^(.+?)\s+(?=\d{1,2}\s*(?:s[eé]ries?|x\s*\d))/i);
          if (splitMatch && splitMatch[1].length >= 2) {
            name = splitMatch[1].replace(/[-–—:,]+$/, '').trim();
            prescription = raw.slice(splitMatch[1].length).trim();
          }
        }
        name = name.replace(/\s+/g, ' ').slice(0, 100);
        if (name.length < 2) return null;

        // Target sets: "3 series", "4 séries", "3x8-10"
        let targetSets = 3;
        const setsWordMatch = prescription.match(/(\d{1,2})\s*s[eé]ries?/i);
        const setsXMatch = prescription.match(/(\d{1,2})\s*x\s*\d/i);
        if (setsWordMatch) {
          targetSets = Number(setsWordMatch[1]);
        } else if (setsXMatch) {
          targetSets = Number(setsXMatch[1]);
        }
        targetSets = Math.max(1, Math.min(12, Math.round(targetSets || 3)));

        // Target reps: "6-10 reps", "8–12 repetições", "x 12"
        let targetRepsLabel = '';
        let suggestedReps = 10;
        const repsMatch = prescription.match(/(?:x|de)\s*(\d{1,2}(?:\s*[-–a]\s*\d{1,2})?)\s*(?:reps?|repeti[cç][oõ]es)?/i);
        const timeMatch = prescription.match(/x\s*(\d{1,3})\s*s\b/i);
        if (timeMatch) {
          targetRepsLabel = `${timeMatch[1]}s`;
          suggestedReps = 1;
        } else if (repsMatch) {
          const rawRange = repsMatch[1].replace(/\s*a\s*/i, '–').replace(/\s*-\s*/, '–').replace(/\s+/g, '');
          targetRepsLabel = `${rawRange} reps`;
          const nums = rawRange.split('–').map(Number).filter((n) => Number.isFinite(n) && n > 0);
          if (nums.length === 2) {
            suggestedReps = Math.round((nums[0] + nums[1]) / 2);
          } else if (nums.length === 1) {
            suggestedReps = nums[0];
          }
        }

        // Rest seconds: "descanso 150s", "descanso 2 min"
        let restSec = 90;
        const restMatch = prescription.match(/descanso\s*(?:de\s*)?(\d{1,3})\s*(min|m\b|seg|s\b)?/i);
        if (restMatch) {
          const val = Number(restMatch[1]);
          const unit = (restMatch[2] || 's').toLowerCase();
          restSec = unit.startsWith('m') ? val * 60 : val;
          restSec = Math.max(15, Math.min(600, Math.round(restSec)));
        }

        let technique: string | undefined;
        const dashMatch = prescription.match(/[—–]\s*([^()]+?)(?:\s*\(|$)/);
        if (dashMatch && dashMatch[1].trim().length >= 2 && dashMatch[1].trim().length <= 40) {
          technique = dashMatch[1].trim();
        } else {
          const techKeyword = prescription.match(
            /\b(rest[\s-]*pause|drop[\s-]*set|bi[\s-]*set|tri[\s-]*set|super[\s-]*set|myo[\s-]*reps?|isometria|pir[âa]mide|fst[\s-]*7|cluster\s*set)\b/i,
          );
          if (techKeyword) {
            technique = techKeyword[1];
          }
        }

        const muscleFromName = inferMuscleGroup(name);
        const muscleGroup =
          /peito|costas|ombro|b[ií]ceps|tr[ií]ceps|perna|gl[uú]teo|abd/i.test(name) || muscleFromName !== 'Peito'
            ? muscleFromName
            : /supino|crucifixo|pec|cross|flex[aã]o/i.test(name)
              ? 'Peito'
              : inferMuscleGroup(sec.title);

        return {
          name,
          targetSets,
          targetRepsLabel,
          suggestedReps,
          restSec,
          muscleGroup,
          details: prescription,
          ...(technique ? { technique } : {}),
        };
      })
      .filter((ex): ex is ParsedPlanExercise => ex !== null);

    if (exercises.length > 0) {
      days.push({
        id: `day-${days.length}-${shortLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        shortLabel,
        title: sec.title,
        exercises,
      });
    }
  }

  return days;
}
