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
