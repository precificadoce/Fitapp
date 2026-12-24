import type { MealEntry } from '../types';

export interface DailyNutritionScore {
  overall: number;
  macroScore: number;
  qualityScore: number;
  label: string;
  tip: string;
  isPartialDay: boolean;
}

interface MacroTotals {
  cal: number;
  prot: number;
  carbs: number;
  fats: number;
}

interface MacroTargets {
  cal: number;
  prot: number;
  carbs: number;
  fats: number;
}

function normalizeText(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function scoreAdherence(actual: number, target: number): number {
  const safeTarget = Math.max(1, target);
  const ratio = actual / safeTarget;
  if (ratio >= 0.9 && ratio <= 1.1) return 10;
  if (ratio < 0.9) return clamp((ratio / 0.9) * 10, 0, 10);
  // Over target: penalize gradually down to 0 around 175%+ of target
  const excess = ratio - 1.1;
  return clamp(10 - (excess / 0.65) * 10, 0, 10);
}

const WHOLE_FOOD_PATTERNS: Array<{ re: RegExp; weight: number }> = [
  { re: /\b(ovo|ovos|clara|claras|omelete)\b/, weight: 1.0 },
  { re: /\b(frango|peito de frango|file de frango|tilapia|salmao|peixe|atum|sardinha|patinho|carne magra|peru|tofu)\b/, weight: 1.0 },
  { re: /\b(whey|iogurte natural|iogurte grego|cottage|ricota|kefir)\b/, weight: 0.9 },
  { re: /\b(aveia|arroz integral|pao integral|macarrao integral|batata doce|mandioca|aipim|inhame|quinoa|feijao|lentilha|grao de bico|cuscuz|tapioca)\b/, weight: 0.9 },
  { re: /\b(salada|alface|rucula|espinafre|couve|brocolis|tomate|pepino|cenoura|abobrinha|berinjela|vagem|legume|legumes|verdura|verduras|vegetais)\b/, weight: 1.1 },
  { re: /\b(fruta|frutas|banana|maca|mamao|morango|laranja|tangerina|abacate|uva|melancia|melao|manga|kiwi|abacaxi|pera|ameixa|blueberry|mirtilo)\b/, weight: 1.0 },
  { re: /\b(azeite|castanha|nozes|amendoa|amendoas|chia|linhaca|pasta de amendoim|semente)\b/, weight: 0.7 },
];

const HEAVY_ULTRA_PATTERNS: Array<{ re: RegExp; penalty: number }> = [
  { re: /\b(fritura|frito|frita|batata frita|pastel|coxinha|empada|risole|salgadinho|salgado frito)\b/, penalty: 2.3 },
  { re: /\b(miojo|macarrao instantaneo|nuggets|salsicha|bacon|calabresa|fast food|mcdonald|burger king)\b/, penalty: 2.2 },
  { re: /\b(pizza|hamburguer|cheeseburger|hot dog|cachorro quente)\b/, penalty: 1.9 },
  { re: /\b(sorvete|milkshake|brigadeiro|pudim|donuts|biscoito recheado|bolacha recheada|acucar|balas|pirulito)\b/, penalty: 2.0 },
  { re: /\b(cerveja|chopp|vodka|whisky|caipirinha|vinho|bebida alcoolica)\b/, penalty: 1.8 },
];

const MILD_ULTRA_PATTERNS: Array<{ re: RegExp; penalty: number }> = [
  { re: /\b(presunto|mortadela|salame|embutido|requeijao|maionese|achocolatado|toddy|nescau)\b/, penalty: 0.7 },
  { re: /\b(biscoito|bolacha|salgado)\b/, penalty: 0.8 },
  { re: /\b(doce|sobremesa)\b/, penalty: 0.8 },
];

function scoreMealQuality(meal: MealEntry): number {
  const text = normalizeText(`${meal.title || ''} ${meal.description || ''} ${meal.itemsSummary || ''}`);
  let score = 6.0;

  let bonus = 0;
  for (const rule of WHOLE_FOOD_PATTERNS) {
    if (rule.re.test(text)) bonus += rule.weight;
  }
  score += Math.min(3.5, bonus);

  let penalty = 0;
  for (const rule of HEAVY_ULTRA_PATTERNS) {
    if (rule.re.test(text)) penalty += rule.penalty;
  }
  for (const rule of MILD_ULTRA_PATTERNS) {
    if (rule.re.test(text)) penalty += rule.penalty;
  }

  // Handle soda accurately (zero/diet has a much smaller penalty than regular sugary soda)
  const hasSoda = /\b(refrigerante|coca|coca-cola|fanta|guarana|sprite|pepsi)\b/.test(text);
  if (hasSoda) {
    const isZero = /\b(zero|diet|sem acucar|light)\b/.test(text);
    penalty += isZero ? 0.5 : 2.2;
  }

  // Handle cake (fit/oats/banana cake is treated lightly)
  if (/\bbolo\b/.test(text)) {
    const isFit = /\b(fit|aveia|banana|integral|proteico|sem acucar)\b/.test(text);
    penalty += isFit ? 0.4 : 1.7;
  }

  // Handle chocolate (dark 70%+ is much lighter penalty)
  if (/\bchocolate\b/.test(text)) {
    const isDark = /\b(70%|80%|85%|amargo|meio amargo|fit)\b/.test(text);
    penalty += isDark ? 0.2 : 1.3;
  }

  score -= penalty;

  // Bonus for solid protein density in the meal
  const cal = Math.max(1, meal.totalCalories);
  if ((meal.totalProteinG * 4) / cal >= 0.25 && meal.totalProteinG >= 15) {
    score += 0.6;
  }

  return clamp(score, 1, 10);
}

export function computeDailyNutritionScore(
  totals: MacroTotals,
  targets: MacroTargets,
  dayMeals: MealEntry[],
): DailyNutritionScore | null {
  if (dayMeals.length === 0) return null;

  const calScore = scoreAdherence(totals.cal, targets.cal);
  const protScore = scoreAdherence(totals.prot, targets.prot);
  const carbScore = scoreAdherence(totals.carbs, targets.carbs);
  const fatScore = scoreAdherence(totals.fats, targets.fats);

  const rawMacroScore = calScore * 0.35 + protScore * 0.3 + carbScore * 0.2 + fatScore * 0.15;

  let weightedQualitySum = 0;
  let totalWeight = 0;
  for (const meal of dayMeals) {
    const w = Math.max(100, meal.totalCalories || 100);
    weightedQualitySum += scoreMealQuality(meal) * w;
    totalWeight += w;
  }
  const rawQualityScore = totalWeight > 0 ? weightedQualitySum / totalWeight : 6.0;

  const macroScore = Math.round(rawMacroScore * 10) / 10;
  const qualityScore = Math.round(rawQualityScore * 10) / 10;
  const overall = Math.round((macroScore * 0.55 + qualityScore * 0.45) * 10) / 10;
  const isPartialDay = totals.cal < Math.max(1, targets.cal) * 0.65;

  let label = 'Precisa ajustar';
  if (overall >= 8.5) label = 'Excelente';
  else if (overall >= 7.0) label = 'Muito bom';
  else if (overall >= 5.5) label = 'Regular';
  else if (overall >= 3.5) label = 'Atenção';

  let tip = 'Excelente equilíbrio entre suas metas e escolhas alimentares.';
  if (isPartialDay) {
    tip =
      qualityScore >= 7.5
        ? 'Ótima qualidade até agora. Nota parcial — siga registrando suas refeições.'
        : 'Nota parcial do dia. Priorize proteína magra, frutas e vegetais nas próximas.';
  } else if (totals.prot < targets.prot * 0.8) {
    tip = 'Proteína abaixo da meta. Tente incluir ovos, frango, peixe, iogurte ou whey.';
  } else if (qualityScore < 6.0) {
    tip = 'Macros no rumo, mas vale reduzir ultraprocessados e somar mais comida natural.';
  } else if (totals.cal > targets.cal * 1.15) {
    tip = 'Calorias acima da meta do dia. Equilibre a próxima refeição com mais fibras e proteína.';
  } else if (macroScore < 6.5) {
    tip = 'Boa qualidade dos alimentos! Ajuste as porções para ficar mais perto das metas de macros.';
  }

  return {
    overall,
    macroScore,
    qualityScore,
    label,
    tip,
    isPartialDay,
  };
}
