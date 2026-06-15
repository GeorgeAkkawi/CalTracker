import type { ActivityLevel, DailyTargets, Goal, Macros, FoodEntry, Sex, UserProfile } from '../types';

// ─── Unit conversion helpers ──────────────────────────────────────────────────

export function lbsToKg(lbs: number): number {
  return lbs * 0.453592;
}

export function ftInToCm(ft: number, inches: number): number {
  return (ft * 12 + inches) * 2.54;
}

// ─── BMR / TDEE ──────────────────────────────────────────────────────────────
// Mifflin-St Jeor (1990) — most validated equation for modern populations.
// Outperforms Harris-Benedict in controlled studies (Frankenfield 2005, JADA).
// Inputs must be metric (kg, cm).

export function calcBMR(
  weightKg: number,
  heightCm: number,
  age: number,
  sex: Sex,
): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return sex === 'male' ? base + 5 : base - 161;
}

// Activity multipliers per Ainsworth Compendium / ACSM guidelines
export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary:   1.2,
  light:       1.375,
  moderate:    1.55,
  active:      1.725,
  very_active: 1.9,
};

export function calcTDEE(
  weightKg: number,
  heightCm: number,
  age: number,
  sex: Sex,
  activityLevel: ActivityLevel,
): number {
  return Math.round(calcBMR(weightKg, heightCm, age, sex) * ACTIVITY_MULTIPLIERS[activityLevel]);
}

// ─── Goal adjustments + macro targets ────────────────────────────────────────

export const GOAL_ADJUSTMENTS: Record<Goal, number> = {
  lose:          -500,
  maintain:         0,
  build_muscle:   200,
  gain:           500,
};

const PROTEIN_PER_KG: Record<Goal, number> = {
  lose:         2.2,
  maintain:     1.6,
  build_muscle: 2.2,
  gain:         1.8,
};

export function calcDailyTargets(profile: UserProfile): DailyTargets {
  const weightKg  = lbsToKg(profile.weight);
  const heightCm  = ftInToCm(profile.heightFt, profile.heightIn);
  const { age, sex, activityLevel, goal } = profile;

  const tdee = calcTDEE(weightKg, heightCm, age, sex, activityLevel);

  let calories = tdee + GOAL_ADJUSTMENTS[goal];
  calories = Math.max(calories, sex === 'female' ? 1200 : 1500);

  const protein = Math.round(weightKg * PROTEIN_PER_KG[goal]);
  const fat     = Math.round((calories * 0.25) / 9);
  const carbs   = Math.round((calories - protein * 4 - fat * 9) / 4);

  return {
    calories: Math.round(calories),
    protein:  Math.max(protein, 50),
    carbs:    Math.max(carbs, 50),
    fat:      Math.max(fat, 30),
    water:    Math.round(weightKg * 35),
  };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

export function sumMacros(entries: FoodEntry[]): Macros {
  return entries.reduce(
    (acc, e) => ({
      calories: acc.calories + e.calories,
      protein:  acc.protein  + e.protein,
      carbs:    acc.carbs    + e.carbs,
      fat:      acc.fat      + e.fat,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  );
}

export function macroProgress(consumed: number, target: number): number {
  if (target === 0) return 0;
  return Math.min(consumed / target, 1);
}

export function formatMacro(value: number, unit = 'g'): string {
  return `${Math.round(value)}${unit}`;
}
