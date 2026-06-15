import { supabase } from './supabase';
import type { FoodEntry, UserProfile, DailyTargets, MealReminder } from '../types';

// ─── Auth ─────────────────────────────────────────────────────────────────────

export async function ensureAnonymousSession(): Promise<string | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (user) return user.id;

  const { data, error } = await supabase.auth.signInAnonymously();
  if (error || !data.user) {
    console.warn('[db] anonymous sign-in failed:', error?.message);
    return null;
  }
  return data.user.id;
}


// ─── Profile ──────────────────────────────────────────────────────────────────

export async function upsertProfile(profile: UserProfile): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from('profiles').upsert({
    id: user.id,
    name: profile.name,
    sex: profile.sex,
    age: profile.age,
    weight: profile.weight,
    height_ft: profile.heightFt,
    height_in: profile.heightIn,
    activity_level: profile.activityLevel,
    goal: profile.goal,
    updated_at: new Date().toISOString(),
  });
}

export async function fetchProfile(): Promise<UserProfile | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from('profiles').select('*').eq('id', user.id).single();
  if (!data) return null;
  return {
    name: data.name ?? '',
    sex: data.sex,
    age: data.age,
    weight: data.weight,
    heightFt: data.height_ft,
    heightIn: data.height_in,
    activityLevel: data.activity_level,
    goal: data.goal,
  };
}

// ─── Targets ─────────────────────────────────────────────────────────────────

export async function upsertTargets(targets: DailyTargets): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from('targets').upsert({
    id: user.id,
    calories: targets.calories,
    protein: targets.protein,
    carbs: targets.carbs,
    fat: targets.fat,
    water: targets.water,
    updated_at: new Date().toISOString(),
  });
}

export async function fetchTargets(): Promise<DailyTargets | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from('targets').select('*').eq('id', user.id).single();
  if (!data) return null;
  return {
    calories: data.calories,
    protein: data.protein,
    carbs: data.carbs,
    fat: data.fat,
    water: data.water,
  };
}

// ─── Settings ─────────────────────────────────────────────────────────────────

export async function upsertSettings(opts: {
  mealReminders?: MealReminder[];
  hasCompletedOnboarding?: boolean;
}): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const patch: Record<string, unknown> = { id: user.id, updated_at: new Date().toISOString() };
  if (opts.mealReminders !== undefined) patch.meal_reminders = opts.mealReminders;
  if (opts.hasCompletedOnboarding !== undefined) patch.has_completed_onboarding = opts.hasCompletedOnboarding;
  await supabase.from('settings').upsert(patch);
}

export async function fetchSettings(): Promise<{
  mealReminders: MealReminder[];
  hasCompletedOnboarding: boolean;
} | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from('settings').select('*').eq('id', user.id).single();
  if (!data) return null;
  return {
    mealReminders: (data.meal_reminders as MealReminder[]) ?? [],
    hasCompletedOnboarding: data.has_completed_onboarding ?? false,
  };
}

// ─── Food logs ────────────────────────────────────────────────────────────────

export async function insertFoodEntry(entry: FoodEntry, date: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const { error } = await supabase.from('food_logs').insert({
    id: entry.id,
    user_id: user.id,
    date,
    name: entry.name,
    calories: entry.calories,
    protein: entry.protein,
    carbs: entry.carbs,
    fat: entry.fat,
    serving_size: entry.servingSize,
    serving_unit: entry.servingUnit,
    meal_type: entry.mealType,
    entry_timestamp: entry.timestamp,
    image_uri: entry.imageUri ?? null,
    ingredients: entry.ingredients ?? null,
  });
  if (error) console.warn('[db] insertFoodEntry failed:', error.message, 'id:', entry.id);
}

export async function deleteFoodEntry(entryId: string): Promise<void> {
  await supabase.from('food_logs').delete().eq('id', entryId);
}

export async function updateFoodEntry(
  entryId: string,
  updates: Partial<Pick<FoodEntry, 'name' | 'calories' | 'protein' | 'carbs' | 'fat' | 'ingredients'>>,
): Promise<void> {
  const patch: Record<string, unknown> = {};
  if (updates.name       !== undefined) patch.name        = updates.name;
  if (updates.calories   !== undefined) patch.calories    = updates.calories;
  if (updates.protein    !== undefined) patch.protein     = updates.protein;
  if (updates.carbs      !== undefined) patch.carbs       = updates.carbs;
  if (updates.fat        !== undefined) patch.fat         = updates.fat;
  if (updates.ingredients !== undefined) patch.ingredients = updates.ingredients ?? null;
  await supabase.from('food_logs').update(patch).eq('id', entryId);
}

export async function fetchFoodLogs(): Promise<Record<string, FoodEntry[]>> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return {};
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 90);
  const cutoffStr = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`;
  const { data } = await supabase
    .from('food_logs')
    .select('*')
    .eq('user_id', user.id)
    .gte('date', cutoffStr)
    .order('entry_timestamp', { ascending: true });
  if (!data) return {};

  const result: Record<string, FoodEntry[]> = {};
  for (const row of data) {
    const dateKey = row.date as string;
    if (!result[dateKey]) result[dateKey] = [];
    result[dateKey].push({
      id: row.id,
      name: row.name,
      calories: row.calories,
      protein: row.protein,
      carbs: row.carbs,
      fat: row.fat,
      servingSize: row.serving_size,
      servingUnit: row.serving_unit,
      mealType: row.meal_type,
      timestamp: row.entry_timestamp,
      imageUri: row.image_uri ?? undefined,
      ingredients: row.ingredients ?? undefined,
    });
  }
  return result;
}

// ─── Weight logs ──────────────────────────────────────────────────────────────

export async function upsertWeightLog(date: string, weightLbs: number): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from('weight_logs').upsert({
    user_id: user.id,
    date,
    weight_lbs: weightLbs,
    logged_at: new Date().toISOString(),
  }, { onConflict: 'user_id,date' });
}

export async function fetchWeightLogs(): Promise<Record<string, number>> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return {};
  const { data } = await supabase
    .from('weight_logs')
    .select('date, weight_lbs')
    .eq('user_id', user.id);
  if (!data) return {};
  return Object.fromEntries(data.map((r) => [r.date as string, r.weight_lbs as number]));
}
