import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  DailyLog,
  DailyTargets,
  FoodEntry,
  MealReminder,
  StreakData,
  UserProfile,
} from '../types';
import { calcStreak } from '../utils/streak';
import { scheduleMealReminders } from '../utils/notifications';
import { localDateStr } from '../utils/date';
import {
  upsertProfile,
  upsertTargets,
  upsertSettings,
  insertFoodEntry,
  deleteFoodEntry,
  updateFoodEntry,
  upsertWeightLog,
  fetchProfile,
  fetchTargets,
  fetchSettings,
  fetchFoodLogs,
  fetchWeightLogs,
} from '../lib/db';

const TODAY = () => localDateStr();

const DEFAULT_TARGETS: DailyTargets = {
  calories: 2000,
  protein: 150,
  carbs: 225,
  fat: 65,
  water: 2500,
};

export const DEFAULT_MEAL_REMINDERS: MealReminder[] = [
  { id: '1', name: 'Breakfast', time: '08:00', enabled: true },
  { id: '2', name: 'Lunch',     time: '12:00', enabled: true },
  { id: '3', name: 'Dinner',    time: '19:00', enabled: true },
];

interface CalStore {
  isLoaded: boolean;
  hasCompletedOnboarding: boolean;
  profile: UserProfile | null;
  targets: DailyTargets;
  logs: Record<string, DailyLog>;
  apiKey: string;
  mealReminders: MealReminder[];
  weightLogs: Record<string, number>;

  completeOnboarding: (profile: UserProfile, targets: DailyTargets) => void;
  setProfile: (profile: UserProfile) => void;
  setTargets: (targets: DailyTargets) => void;
  setApiKey: (key: string) => void;
  setMealReminders: (reminders: MealReminder[]) => void;
  addEntry: (entry: FoodEntry, date?: string) => void;
  removeEntry: (entryId: string, date?: string) => void;
  updateEntry: (entryId: string, updates: Partial<Pick<FoodEntry, 'name' | 'calories' | 'protein' | 'carbs' | 'fat' | 'ingredients'>>, date?: string) => void;
  updateWater: (ml: number, date?: string) => void;
  addWeightLog: (weight: number, date?: string) => void;

  getLog: (date?: string) => DailyLog;
  getStreak: () => StreakData;
  getLatestWeight: () => { weight: number; date: string } | null;

  loadFromStorage: () => Promise<void>;
  clearLocalData: () => void;
}

const defaultLog = (date: string): DailyLog => ({ date, entries: [], waterIntake: 0 });

const CACHE_KEYS = ['profile', 'targets', 'logs', 'apiKey', 'mealReminders', 'hasCompletedOnboarding', 'weightLogs'];

function persistLogs(logs: Record<string, DailyLog>) {
  AsyncStorage.setItem('logs', JSON.stringify(logs));
}

export const useCalStore = create<CalStore>((set, get) => ({
  isLoaded: false,
  hasCompletedOnboarding: false,
  profile: null,
  targets: DEFAULT_TARGETS,
  logs: {},
  apiKey: '',
  mealReminders: DEFAULT_MEAL_REMINDERS,
  weightLogs: {},

  completeOnboarding: (profile, targets) => {
    set({ profile, targets, hasCompletedOnboarding: true });
    AsyncStorage.multiSet([
      ['profile', JSON.stringify(profile)],
      ['targets', JSON.stringify(targets)],
      ['hasCompletedOnboarding', 'true'],
    ]);
    upsertProfile(profile);
    upsertTargets(targets);
    upsertSettings({ hasCompletedOnboarding: true });
  },

  setProfile: (profile) => {
    set({ profile });
    AsyncStorage.setItem('profile', JSON.stringify(profile));
    upsertProfile(profile);
  },

  setTargets: (targets) => {
    set({ targets });
    AsyncStorage.setItem('targets', JSON.stringify(targets));
    upsertTargets(targets);
  },

  setApiKey: (apiKey) => {
    set({ apiKey });
    AsyncStorage.setItem('apiKey', apiKey);
  },

  setMealReminders: (mealReminders) => {
    set({ mealReminders });
    AsyncStorage.setItem('mealReminders', JSON.stringify(mealReminders));
    scheduleMealReminders(mealReminders);
    upsertSettings({ mealReminders });
  },

  addEntry: (entry, date = TODAY()) => {
    set((state) => {
      const existing = state.logs[date] ?? defaultLog(date);
      const updated = { ...existing, entries: [...existing.entries, entry] };
      const logs = { ...state.logs, [date]: updated };
      persistLogs(logs);
      return { logs };
    });
    insertFoodEntry(entry, date);
  },

  removeEntry: (entryId, date = TODAY()) => {
    set((state) => {
      const existing = state.logs[date];
      if (!existing) return state;
      const updated = { ...existing, entries: existing.entries.filter((e) => e.id !== entryId) };
      const logs = { ...state.logs, [date]: updated };
      persistLogs(logs);
      return { logs };
    });
    deleteFoodEntry(entryId);
  },

  updateEntry: (entryId, updates, date = TODAY()) => {
    set((state) => {
      const existing = state.logs[date];
      if (!existing) return state;
      const entries = existing.entries.map((e) => e.id === entryId ? { ...e, ...updates } : e);
      const logs = { ...state.logs, [date]: { ...existing, entries } };
      persistLogs(logs);
      return { logs };
    });
    updateFoodEntry(entryId, updates);
  },

  updateWater: (ml, date = TODAY()) => {
    set((state) => {
      const existing = state.logs[date] ?? defaultLog(date);
      const updated = { ...existing, waterIntake: existing.waterIntake + ml };
      const logs = { ...state.logs, [date]: updated };
      persistLogs(logs);
      return { logs };
    });
  },

  addWeightLog: (weight, date = TODAY()) => {
    set((state) => {
      const weightLogs = { ...state.weightLogs, [date]: weight };
      AsyncStorage.setItem('weightLogs', JSON.stringify(weightLogs));
      return { weightLogs };
    });
    upsertWeightLog(date, weight);
  },

  getLog: (date = TODAY()) => get().logs[date] ?? defaultLog(date),
  getStreak: () => calcStreak(get().logs),
  getLatestWeight: () => {
    const { weightLogs } = get();
    const dates = Object.keys(weightLogs).sort().reverse();
    if (dates.length === 0) return null;
    return { weight: weightLogs[dates[0]], date: dates[0] };
  },

  clearLocalData: () => {
    AsyncStorage.multiRemove(CACHE_KEYS);
    set({
      isLoaded: false,
      hasCompletedOnboarding: false,
      profile: null,
      targets: DEFAULT_TARGETS,
      logs: {},
      mealReminders: DEFAULT_MEAL_REMINDERS,
      weightLogs: {},
    });
  },

  loadFromStorage: async () => {
    // ── Phase 1: AsyncStorage — instant, unblocks the UI immediately ──────
    const [profileRaw, targetsRaw, logsRaw, apiKeyRaw, remindersRaw, onboardedRaw, weightLogsRaw] =
      await AsyncStorage.multiGet(['profile', 'targets', 'logs', 'apiKey', 'mealReminders', 'hasCompletedOnboarding', 'weightLogs']);

    const mealReminders: MealReminder[] = remindersRaw[1] ? JSON.parse(remindersRaw[1]) : DEFAULT_MEAL_REMINDERS;

    let profile: UserProfile | null = null;
    if (profileRaw[1]) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const raw: any = JSON.parse(profileRaw[1]);
      if (raw.heightFt === undefined && raw.height !== undefined) {
        const totalInches = raw.height / 2.54;
        raw.heightFt = Math.floor(totalInches / 12);
        raw.heightIn  = Math.round(totalInches % 12);
        if (raw.weightUnit === 'kg') raw.weight = Math.round(raw.weight * 2.205);
        delete raw.weightUnit; delete raw.heightUnit; delete raw.height;
        AsyncStorage.setItem('profile', JSON.stringify(raw));
      }
      profile = raw as UserProfile;
    }

    const resolvedKey = apiKeyRaw[1] ?? '';

    const logs: Record<string, DailyLog> = logsRaw[1] ? JSON.parse(logsRaw[1]) : {};
    const weightLogs: Record<string, number> = weightLogsRaw[1] ? JSON.parse(weightLogsRaw[1]) : {};
    const cachedTargets: DailyTargets = targetsRaw[1] ? JSON.parse(targetsRaw[1]) : DEFAULT_TARGETS;

    // App is unblocked — show UI from cache immediately
    set({
      isLoaded: true,
      hasCompletedOnboarding: onboardedRaw[1] === 'true',
      profile,
      targets: cachedTargets,
      logs,
      apiKey: resolvedKey,
      mealReminders,
      weightLogs,
    });
    scheduleMealReminders(mealReminders);

    // ── Phase 2: Supabase sync in background — never blocks the UI ────────
    ;(async () => {
      const [sbProfile, sbTargets, sbSettings, sbFoodLogs, sbWeightLogs] = await Promise.allSettled([
        fetchProfile(),
        fetchTargets(),
        fetchSettings(),
        fetchFoodLogs(),
        fetchWeightLogs(),
      ]);

      const cloudProfile = sbProfile.status === 'fulfilled' ? sbProfile.value : null;

      if (cloudProfile) {
        const targets = sbTargets.status === 'fulfilled' && sbTargets.value ? sbTargets.value : cachedTargets;
        const settings = sbSettings.status === 'fulfilled' ? sbSettings.value : null;
        const rawFoodLogs = sbFoodLogs.status === 'fulfilled' ? sbFoodLogs.value : {};
        const newWeightLogs = sbWeightLogs.status === 'fulfilled' ? sbWeightLogs.value : weightLogs;

        // Build cloud logs
        const cloudLogs: Record<string, DailyLog> = {};
        for (const [date, entries] of Object.entries(rawFoodLogs)) {
          cloudLogs[date] = { date, entries, waterIntake: 0 };
        }

        // Merge: keep any local entries not present in the cloud and push them up
        const cloudEntryIds = new Set(
          Object.values(rawFoodLogs).flat().map((e) => (e as FoodEntry).id)
        );
        const mergedLogs: Record<string, DailyLog> = { ...cloudLogs };
        for (const [date, log] of Object.entries(logs)) {
          const localOnly = log.entries.filter((e) => !cloudEntryIds.has(e.id));
          if (localOnly.length > 0) {
            const existing = mergedLogs[date] ?? { date, entries: [], waterIntake: 0 };
            mergedLogs[date] = { ...existing, entries: [...existing.entries, ...localOnly] };
            for (const entry of localOnly) insertFoodEntry(entry, date).catch(() => {});
          }
        }

        // Merge weight logs — local wins only if cloud has no entry for that date
        const mergedWeightLogs: Record<string, number> = { ...weightLogs, ...newWeightLogs };

        const newReminders: MealReminder[] = settings?.mealReminders?.length
          ? settings.mealReminders : mealReminders;
        const newApiKey = resolvedKey;

        set({ hasCompletedOnboarding: true, profile: cloudProfile, targets, logs: mergedLogs, apiKey: newApiKey, mealReminders: newReminders, weightLogs: mergedWeightLogs });
        scheduleMealReminders(newReminders);

        AsyncStorage.multiSet([
          ['profile', JSON.stringify(cloudProfile)],
          ['targets', JSON.stringify(targets)],
          ['logs', JSON.stringify(mergedLogs)],
          ['mealReminders', JSON.stringify(newReminders)],
          ['weightLogs', JSON.stringify(mergedWeightLogs)],
          ['hasCompletedOnboarding', 'true'],
          ...(newApiKey ? [['apiKey', newApiKey] as [string, string]] : []),
        ]);
      } else if (profile) {
        // No cloud data yet — migrate local data up
        upsertProfile(profile).catch(() => {});
        upsertTargets(cachedTargets).catch(() => {});
        upsertSettings({ mealReminders, hasCompletedOnboarding: onboardedRaw[1] === 'true' }).catch(() => {});
        for (const [date, log] of Object.entries(logs)) {
          for (const entry of log.entries) insertFoodEntry(entry, date).catch(() => {});
        }
        for (const [date, weight] of Object.entries(weightLogs)) {
          upsertWeightLog(date, weight).catch(() => {});
        }
      }
    })().catch(() => {});
  },
}));
