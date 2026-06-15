import type { DailyLog, StreakData } from '../types';
import { localDateStr } from './date';

export function calcStreak(logs: Record<string, DailyLog>): StreakData {
  const datesWithEntries = Object.keys(logs)
    .filter((d) => logs[d].entries.length > 0)
    .sort(); // ascending

  if (datesWithEntries.length === 0) {
    return { current: 0, longest: 0, lastLoggedDate: null };
  }

  const today = localDateStr();
  const yesterday = offsetDate(-1);
  const lastDate = datesWithEntries[datesWithEntries.length - 1];

  // Streak is broken if last log was before yesterday
  const isActive = lastDate === today || lastDate === yesterday;

  // Calculate longest streak across all history
  let longest = 1;
  let runLength = 1;
  for (let i = 1; i < datesWithEntries.length; i++) {
    const prev = new Date(datesWithEntries[i - 1]);
    const curr = new Date(datesWithEntries[i]);
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86_400_000);
    if (diffDays === 1) {
      runLength++;
      if (runLength > longest) longest = runLength;
    } else {
      runLength = 1;
    }
  }

  if (!isActive) {
    return { current: 0, longest, lastLoggedDate: lastDate };
  }

  // Calculate current streak counting backwards from the last logged date
  let current = 1;
  for (let i = datesWithEntries.length - 1; i > 0; i--) {
    const prev = new Date(datesWithEntries[i - 1]);
    const curr = new Date(datesWithEntries[i]);
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86_400_000);
    if (diffDays === 1) {
      current++;
    } else {
      break;
    }
  }

  return { current, longest: Math.max(longest, current), lastLoggedDate: lastDate };
}

export function offsetDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return localDateStr(d);
}

/** Returns an array of ISO date strings for the last `count` days (descending) */
export function lastNDates(count: number): string[] {
  return Array.from({ length: count }, (_, i) => offsetDate(-i));
}
