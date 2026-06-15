import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

const CLAUDE_API_URL = 'https://api.anthropic.com/v1/messages';
const MODEL = 'claude-sonnet-4-6';

export interface JourneyDayContext {
  date: string;
  calories: number;
  protein: number;
  deficit: number;      // positive = deficit (ate less than target), negative = surplus
  proteinHit: boolean;
  items: number;
  weight?: number;      // lbs logged that day, if available
}

const GOAL_LABELS: Record<string, string> = {
  lose: 'lose weight (calorie deficit is desired)',
  maintain: 'maintain weight (balance is desired)',
  build_muscle: 'build muscle (slight calorie surplus is desired)',
  gain: 'gain weight (calorie surplus is desired)',
};

const WEIGHT_RULES = `
WEIGHT INTERPRETATION (apply only when weight data is present):
- A single-day drop of 3+ lbs is almost never fat loss — it is water, glycogen, or scale variance. Mention this plainly and educationally.
- A sustained drop of 0.5–1.5 lbs/week on a deficit is healthy and on track.
- Weight creeping up slightly while in deficit? Common causes: water retention, sodium, hormones, muscle gain. Do not alarm the user.
- Always ground weight observations in the calorie data for that day — connect the dots.
- If no weight is logged for a day, do not speculate about weight for that day.`;

// ─── Daily Insights ──────────────────────────────────────────────────────────

export async function generateJourneyInsights(
  days: JourneyDayContext[],
  targets: { calories: number; protein: number },
  goal: string,
  streakDays: number,
  apiKey: string,
): Promise<Record<string, string>> {
  if (!apiKey || days.length === 0) return {};

  const prompt = `You are a precise, factual nutrition and wellness coach. Write a short reflection for each day using ONLY the numbers in the data below — never invent values.

User goal: ${GOAL_LABELS[goal] ?? goal}
Daily targets: ${targets.calories} kcal, ${targets.protein}g protein
Current streak: ${streakDays} days

FRAMING RULES:
- If goal is "lose weight": a calorie deficit is PROGRESS. Never warn about muscle loss for normal deficits.
- If goal is "build muscle" or "gain weight": a surplus is PROGRESS.
- Only flag extremes that actually appear in the data (e.g. <800 cal total is extreme; 1400 on a 2000 target is a normal deficit).
- Reference multi-day patterns when you see them.
- Sound like a knowledgeable friend — specific, never alarming for normal numbers.
- Each insight must be under 25 words.
- Only cite numbers that appear in the data below.
${WEIGHT_RULES}

Daily data:
${days.map(d =>
  `${d.date}: ate ${d.calories} cal (target ${targets.calories}), ` +
  `protein ${d.protein}g ${d.proteinHit ? '(hit goal)' : '(missed goal)'}, ` +
  `${d.deficit > 0 ? `${d.deficit} cal under target` : `${Math.abs(d.deficit)} cal over target`}, ` +
  `${d.items} items logged` +
  (d.weight !== undefined ? `, weight ${d.weight} lbs` : '')
).join('\n')}

Return ONLY JSON, no markdown:
[{"date":"YYYY-MM-DD","insight":"..."}]`;

  try {
    const data = await callClaude(prompt, 1024, apiKey);
    const text = data.content.find((c: { type: string }) => c.type === 'text')?.text ?? '[]';
    const clean = text.replace(/```json?\n?/gi, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(clean) as { date: string; insight: string }[];
    return Object.fromEntries(parsed.map(({ date, insight }) => [date, insight]));
  } catch {
    return {};
  }
}

// ─── Weekly / Monthly Period Insights ────────────────────────────────────────

export async function generatePeriodInsight(
  type: 'weekly' | 'monthly',
  days: JourneyDayContext[],
  targets: { calories: number; protein: number },
  goal: string,
  streakDays: number,
  apiKey: string,
): Promise<string> {
  if (!apiKey || days.length === 0) return '';

  const period = type === 'weekly' ? 'week' : 'month';
  const avgCals = Math.round(days.reduce((s, d) => s + d.calories, 0) / days.length);
  const proteinHitDays = days.filter(d => d.proteinHit).length;
  const deficitDays = days.filter(d => d.deficit > 0).length;

  const weightDays = days.filter(d => d.weight !== undefined);
  const weightTrend = weightDays.length >= 2
    ? (() => {
        const first = weightDays[weightDays.length - 1].weight!;
        const last  = weightDays[0].weight!;
        const diff  = last - first;
        return `Weight moved from ${first} lbs to ${last} lbs (${diff >= 0 ? '+' : ''}${diff.toFixed(1)} lbs over ${weightDays.length} logged days)`;
      })()
    : weightDays.length === 1
      ? `Weight logged once: ${weightDays[0].weight} lbs`
      : 'No weight data logged this period';

  const prompt = `You are a precise, factual nutrition and wellness coach writing a ${period} summary.

User goal: ${GOAL_LABELS[goal] ?? goal}
Daily targets: ${targets.calories} kcal, ${targets.protein}g protein
Current streak: ${streakDays} days
Days analyzed: ${days.length}

Aggregate stats for this ${period}:
- Average calories: ${avgCals} kcal/day (target: ${targets.calories})
- Days hitting protein goal: ${proteinHitDays} of ${days.length}
- Days under calorie target: ${deficitDays} of ${days.length}
- Lowest day: ${Math.min(...days.map(d => d.calories))} cal
- Highest day: ${Math.max(...days.map(d => d.calories))} cal
- ${weightTrend}

IMPORTANT:
- Use ONLY the numbers above. Do not invent averages or totals.
- Frame deficit/surplus based on the user's goal.
- Write 2–3 sentences: identify the main pattern, celebrate what worked, give ONE concrete suggestion.
- Do not use generic phrases like "great job" — be specific to the numbers.
${WEIGHT_RULES}

Return ONLY the summary text, no JSON, no markdown.`;

  try {
    const data = await callClaude(prompt, 600, apiKey);
    return data.content.find((c: { type: string }) => c.type === 'text')?.text?.trim() ?? '';
  } catch {
    return '';
  }
}

// ─── Caching helpers ─────────────────────────────────────────────────────────

export function getWeeklyCacheKey(): string {
  const now = new Date();
  const day = now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() - (day === 0 ? 6 : day - 1));
  return `journey_weekly_${monday.toISOString().split('T')[0]}`;
}

export function getMonthlyCacheKey(): string {
  const now = new Date();
  return `journey_monthly_${now.getFullYear()}_${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export const DAILY_INSIGHTS_KEY = 'journey_daily_insights_v2';

export async function sendMonthlyPushNotification(insight: string): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') return;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Your Monthly Journey Recap',
        body: insight.length > 100 ? insight.slice(0, 97) + '...' : insight,
        sound: true,
      },
      trigger: null,
    });
  } catch { /* silent */ }
}

// ─── Shared fetch helper ──────────────────────────────────────────────────────

async function callClaude(prompt: string, maxTokens: number, apiKey: string) {
  const response = await fetch(CLAUDE_API_URL, {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: maxTokens,
      messages: [{ role: 'user', content: prompt }],
    }),
  });
  if (!response.ok) throw new Error(`API error ${response.status}`);
  return response.json() as Promise<{ content: Array<{ type: string; text?: string }> }>;
}
