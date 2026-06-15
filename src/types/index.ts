// ─── Food & Logging ──────────────────────────────────────────────────────────

export interface FoodEntry {
  id: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  servingSize: number;
  servingUnit: string;
  mealType: MealType;
  timestamp: string;
  imageUri?: string;
  ingredients?: FoodEntry[];
}

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface DailyLog {
  date: string;
  entries: FoodEntry[];
  waterIntake: number;
}

// ─── AI Scan ─────────────────────────────────────────────────────────────────

export interface ScanResult {
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  servingDescription: string;
  confidence: 'high' | 'medium' | 'low';
}

// ─── User & Goals ─────────────────────────────────────────────────────────────

export type Sex = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type Goal = 'lose' | 'maintain' | 'gain' | 'build_muscle';

export interface UserProfile {
  name: string;
  sex: Sex;
  age: number;
  weight: number;      // lbs
  heightFt: number;   // feet component (e.g. 5 for 5'10")
  heightIn: number;   // inches component (0–11)
  activityLevel: ActivityLevel;
  goal: Goal;
}

export interface DailyTargets {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  water: number;
}

export interface Macros {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

// ─── Streak ──────────────────────────────────────────────────────────────────

export interface StreakData {
  current: number;
  longest: number;
  lastLoggedDate: string | null;
}

// ─── Meal Reminders ───────────────────────────────────────────────────────────

export interface MealReminder {
  id: string;
  name: string;    // "Breakfast", "Lunch", "Dinner", or custom
  time: string;    // "HH:MM" 24-hour format
  enabled: boolean;
}

// ─── Navigation ───────────────────────────────────────────────────────────────

export type RootStackParamList = {
  Auth: undefined;
  Onboarding: undefined;
  Tabs: undefined;
  Camera: { date?: string };
  ScanResult: { result: ScanResult; imageUri: string; date?: string };
  VoiceInput: { date?: string };
};

export type MainTabParamList = {
  Home: undefined;
  Progress: undefined;
  Settings: undefined;
};
