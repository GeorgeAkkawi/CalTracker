import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Rect, Line, Circle, Text as SvgText, G, Defs, ClipPath } from 'react-native-svg';
import { useCalStore } from '../store/useCalStore';
import { sumMacros } from '../utils/macros';
import { scheduleWeightNudge } from '../utils/notifications';
import { lastNDates } from '../utils/streak';
import { Colors, MacroColors, FontSize, Spacing, BorderRadius, DisplayFont } from '../constants/theme';
import { localDateStr } from '../utils/date';
import {
  generateJourneyInsights,
  generatePeriodInsight,
  getWeeklyCacheKey,
  getMonthlyCacheKey,
  DAILY_INSIGHTS_KEY,
  sendMonthlyPushNotification,
  type JourneyDayContext,
} from '../services/claudeJourney';
import type { DailyLog } from '../types';

const CARD_PADDING = Spacing.md;
type Period = '7d' | '30d';

// ─── Stacked Bar Chart ────────────────────────────────────────────────────────

const CHART_H = 160;
const Y_LABEL_W = 44;
const Y_RIGHT_W = 42;
const BAR_RADIUS = 3;

interface DayBar {
  label: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

const WeekOverviewChart = React.memo(function WeekOverviewChart({ data, target, weightData, width }: {
  data: DayBar[];
  target: number;
  weightData: (number | null)[];
  width: number;
}) {
  const maxCal = Math.max(target * 1.25, ...data.map((d) => d.calories), 200);
  const innerW = width - Y_LABEL_W - Y_RIGHT_W;
  const barW = Math.floor((innerW / data.length) * 0.55);
  const gap = innerW / data.length;
  const toCalH = (v: number) => (v / maxCal) * CHART_H;
  const calTicks = [0, Math.round(target / 2), target];
  const toX = (i: number) => Y_LABEL_W + i * gap + gap / 2;

  const defined = weightData.filter((w): w is number => w !== null);
  const hasWeight = defined.length > 0;

  let wYMin = 0, wYMax = 1, wRange = 1;
  let displayWTicks: number[] = [];
  if (hasWeight) {
    const minW = Math.min(...defined);
    const maxW = Math.max(...defined);
    // Span exactly the data range — same lbs => ±2 lb window, otherwise floor to ceil
    wYMin = minW === maxW ? Math.floor(minW) - 2 : Math.floor(minW);
    wYMax = minW === maxW ? Math.ceil(maxW)  + 2 : Math.ceil(maxW);
    wRange = wYMax - wYMin || 1;
    const allTicks: number[] = [];
    for (let t = wYMin; t <= wYMax; t++) allTicks.push(t);
    const step = Math.ceil(allTicks.length / 6) || 1;
    displayWTicks = allTicks.filter((_, i) => i % step === 0);
  }
  const toWeightY = (w: number) => CHART_H - ((w - wYMin) / wRange) * toCalH(target);

  const bars = data.map((d, i) => {
    const cx = toX(i);
    const x = cx - barW / 2;
    const fatH   = toCalH(d.fat    * 9);
    const carbsH = toCalH(d.carbs  * 4);
    const protH  = toCalH(d.protein * 4);
    const totalH = fatH + carbsH + protH;
    return { cx, x, fatH, carbsH, protH, totalH, hasData: d.calories > 0 };
  });

  const wPts = weightData.map((w, i) => w !== null ? { x: toX(i), y: toWeightY(w) } : null);

  const MIN_LABEL_H = 16;

  return (
    <Svg width={width} height={CHART_H + 28}>
      <Defs>
        {bars.map(({ x, totalH }, i) => (
          <ClipPath key={i} id={`col-${i}`}>
            <Rect x={x} y={CHART_H - totalH} width={barW} height={totalH} rx={BAR_RADIUS} />
          </ClipPath>
        ))}
      </Defs>

      {/* Calorie grid + left labels */}
      {calTicks.map((val) => {
        const y = CHART_H - toCalH(val);
        const isTarget = val === target;
        return (
          <G key={val}>
            <Line
              x1={Y_LABEL_W} y1={y} x2={width - Y_RIGHT_W} y2={y}
              stroke={isTarget ? Colors.primary : Colors.border}
              strokeWidth={isTarget ? 1.5 : 1}
              strokeDasharray={isTarget ? '5,4' : undefined}
              opacity={isTarget ? 0.7 : 0.5}
            />
            <SvgText x={Y_LABEL_W - 6} y={y + 4} textAnchor="end" fontSize={10}
              fill={isTarget ? Colors.primary : Colors.textSecondary}
              fontWeight={isTarget ? '600' : '400'}>
              {val === 0 ? '0' : val >= 1000 ? `${(val / 1000).toFixed(1)}k` : String(val)}
            </SvgText>
          </G>
        );
      })}

      {/* Weight right-axis labels */}
      {hasWeight && displayWTicks.map((t) => (
        <SvgText key={`wt-${t}`} x={width - Y_RIGHT_W + 6} y={toWeightY(t) + 4}
          textAnchor="start" fontSize={10} fill={Colors.text} opacity={0.55}>
          {t}
        </SvgText>
      ))}

      {/* Bars */}
      {bars.map(({ cx, x, fatH, carbsH, protH, totalH, hasData }, i) => (
        <G key={data[i].label}>
          {!hasData ? (
            <Rect x={x} y={CHART_H - 3} width={barW} height={3} rx={1} fill={Colors.border} opacity={0.5} />
          ) : (
            <G clipPath={`url(#col-${i})`}>
              {fatH > 0 && <Rect x={x} y={CHART_H - fatH} width={barW} height={fatH} fill={MacroColors.fat} />}
              {fatH > MIN_LABEL_H && (
                <SvgText x={cx} y={CHART_H - fatH / 2 + 4} textAnchor="middle" fontSize={8} fill="rgba(255,255,255,0.9)" fontWeight="700">
                  {Math.round(data[i].fat)}
                </SvgText>
              )}
              {carbsH > 0 && <Rect x={x} y={CHART_H - fatH - carbsH} width={barW} height={carbsH} fill={MacroColors.carbs} />}
              {carbsH > MIN_LABEL_H && (
                <SvgText x={cx} y={CHART_H - fatH - carbsH / 2 + 4} textAnchor="middle" fontSize={8} fill="rgba(255,255,255,0.9)" fontWeight="700">
                  {Math.round(data[i].carbs)}
                </SvgText>
              )}
              {protH > 0 && <Rect x={x} y={CHART_H - totalH} width={barW} height={protH} fill={MacroColors.protein} />}
              {protH > MIN_LABEL_H && (
                <SvgText x={cx} y={CHART_H - totalH + protH / 2 + 4} textAnchor="middle" fontSize={8} fill="rgba(255,255,255,0.9)" fontWeight="700">
                  {Math.round(data[i].protein)}
                </SvgText>
              )}
            </G>
          )}
          <SvgText x={cx} y={CHART_H + 18} textAnchor="middle" fontSize={11} fill={Colors.textSecondary} fontWeight="600">
            {data[i].label}
          </SvgText>
        </G>
      ))}

      {/* Weight line */}
      {hasWeight && wPts.map((p, i) => {
        if (!p) return null;
        let next: typeof p | null = null;
        for (let j = i + 1; j < wPts.length; j++) { if (wPts[j]) { next = wPts[j]; break; } }
        if (!next) return null;
        return <Line key={`wl-${i}`} x1={p.x} y1={p.y} x2={next.x} y2={next.y} stroke={Colors.text} strokeWidth={2} opacity={0.8} />;
      })}

      {/* Weight dots */}
      {hasWeight && wPts.map((p, i) => p ? (
        <G key={`wd-${i}`}>
          <Circle cx={p.x} cy={p.y} r={5} fill={Colors.surface} stroke={Colors.text} strokeWidth={2.5} opacity={0.85} />
        </G>
      ) : null)}
    </Svg>
  );
});

function ChartLegend({ showWeight }: { showWeight: boolean }) {
  return (
    <View style={legendStyles.row}>
      {[
        { label: 'Protein', color: MacroColors.protein },
        { label: 'Carbs',   color: MacroColors.carbs   },
        { label: 'Fat',     color: MacroColors.fat     },
      ].map(({ label, color }) => (
        <View key={label} style={legendStyles.item}>
          <View style={[legendStyles.dot, { backgroundColor: color }]} />
          <Text style={legendStyles.label}>{label}</Text>
        </View>
      ))}
      {showWeight && (
        <View style={legendStyles.item}>
          <View style={legendStyles.lineSwatch} />
          <Text style={legendStyles.label}>Weight</Text>
        </View>
      )}
    </View>
  );
}

const legendStyles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.lg, justifyContent: 'center', marginTop: Spacing.sm, flexWrap: 'wrap' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  lineSwatch: { width: 14, height: 2.5, backgroundColor: Colors.text, borderRadius: 1, opacity: 0.8 },
  label: { fontSize: FontSize.xs, color: Colors.textSecondary, fontWeight: '600' },
});

// ─── Period Insight Card ──────────────────────────────────────────────────────

function PeriodCard({ type, subtitle, insight, loading }: {
  type: 'weekly' | 'monthly';
  subtitle: string;
  insight: string | null;
  loading: boolean;
}) {
  const isWeekly = type === 'weekly';
  return (
    <View style={[periodStyles.card, isWeekly ? periodStyles.cardWeekly : periodStyles.cardMonthly]}>
      <View style={periodStyles.header}>
        <Text style={periodStyles.badge}>{isWeekly ? 'WEEKLY' : 'MONTHLY'}</Text>
        <Text style={periodStyles.subtitle}>{subtitle}</Text>
      </View>
      {loading && !insight ? (
        <View style={periodStyles.loadRow}>
          <ActivityIndicator size="small" color={Colors.primary} />
          <Text style={periodStyles.loadText}>Generating your recap...</Text>
        </View>
      ) : insight ? (
        <Text style={periodStyles.text}>{insight}</Text>
      ) : null}
    </View>
  );
}

const periodStyles = StyleSheet.create({
  card: {
    borderRadius: BorderRadius.md, padding: Spacing.md, marginBottom: Spacing.sm,
    borderLeftWidth: 3,
  },
  cardWeekly: { backgroundColor: Colors.surface, borderLeftColor: Colors.primary },
  cardMonthly: { backgroundColor: Colors.surface, borderLeftColor: Colors.primaryLight },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.sm },
  badge: {
    fontSize: 9, fontWeight: '800', color: Colors.primary, letterSpacing: 1,
    borderWidth: 1, borderColor: Colors.primary, borderRadius: BorderRadius.sm,
    paddingHorizontal: 5, paddingVertical: 2,
  },
  subtitle: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.textSecondary },
  loadRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  loadText: { fontSize: FontSize.sm, color: Colors.textSecondary, fontStyle: 'italic' },
  text: { fontSize: FontSize.sm, color: Colors.text, lineHeight: 22 },
});

// ─── Day Card ─────────────────────────────────────────────────────────────────

function MacroChip({ label, value, color, hit }: {
  label: string; value: number; color: string; hit: boolean;
}) {
  return (
    <View style={[
      chipStyles.chip,
      { borderColor: color + '55', backgroundColor: hit ? color + '18' : 'transparent' },
    ]}>
      <Text style={[chipStyles.text, { color: hit ? color : Colors.textSecondary }]}>
        {label} {Math.round(value)}g
      </Text>
    </View>
  );
}

const chipStyles = StyleSheet.create({
  chip: { borderWidth: 1, borderRadius: BorderRadius.full, paddingHorizontal: 8, paddingVertical: 3 },
  text: { fontSize: FontSize.xs, fontWeight: '600' },
});

function DayCard({ dateStr, log, targets, insight, loading }: {
  dateStr: string;
  log: DailyLog;
  targets: { calories: number; protein: number; carbs: number; fat: number };
  insight: string | undefined;
  loading: boolean;
}) {
  const macros = sumMacros(log.entries);
  const deficit = targets.calories - macros.calories;
  const progress = Math.min(macros.calories / targets.calories, 1);

  const todayStr = localDateStr();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yStr = localDateStr(yesterday);

  const d = new Date(dateStr + 'T12:00:00');
  const dateLabel = dateStr === todayStr ? 'Today'
    : dateStr === yStr ? 'Yesterday'
    : d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });

  return (
    <View style={dayCardStyles.card}>
      <View style={dayCardStyles.header}>
        <Text style={dayCardStyles.dateLabel}>{dateLabel}</Text>
        <View style={[dayCardStyles.badge, deficit >= 0 ? dayCardStyles.badgeDef : dayCardStyles.badgeSur]}>
          <Text style={[dayCardStyles.badgeText, deficit >= 0 ? dayCardStyles.badgeDefText : dayCardStyles.badgeSurText]}>
            {deficit >= 0 ? `−${deficit} cal` : `+${Math.abs(deficit)} cal`}
          </Text>
        </View>
      </View>

      <View style={dayCardStyles.barTrack}>
        <View style={[dayCardStyles.barFill, {
          width: `${progress * 100}%` as unknown as number,
          backgroundColor: deficit >= 0 ? Colors.primary : Colors.error,
        }]} />
      </View>
      <Text style={dayCardStyles.calText}>
        {macros.calories.toLocaleString()} / {targets.calories.toLocaleString()} kcal
      </Text>

      <View style={dayCardStyles.macroRow}>
        <MacroChip label="P" value={macros.protein} color={MacroColors.protein} hit={macros.protein >= targets.protein * 0.9} />
        <MacroChip label="C" value={macros.carbs}   color={MacroColors.carbs}   hit={macros.carbs >= targets.carbs * 0.8}     />
        <MacroChip label="F" value={macros.fat}     color={MacroColors.fat}     hit={macros.fat <= targets.fat * 1.15}         />
      </View>

      {loading && !insight ? (
        <View style={dayCardStyles.insightLoad}>
          <ActivityIndicator size="small" color={Colors.primary} />
        </View>
      ) : insight ? (
        <Text style={dayCardStyles.insight}>{insight}</Text>
      ) : null}
    </View>
  );
}

const dayCardStyles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.sm },
  dateLabel: { fontSize: FontSize.md, fontWeight: '700', color: Colors.text, fontFamily: DisplayFont },
  badge: { paddingHorizontal: Spacing.sm, paddingVertical: 3, borderRadius: BorderRadius.full },
  badgeDef: { backgroundColor: Colors.primary + '22' },
  badgeSur: { backgroundColor: Colors.error + '22' },
  badgeText: { fontSize: FontSize.xs, fontWeight: '700' },
  badgeDefText: { color: Colors.primary },
  badgeSurText: { color: Colors.error },
  barTrack: {
    height: 5, backgroundColor: Colors.border,
    borderRadius: BorderRadius.full, overflow: 'hidden', marginBottom: 4,
  },
  barFill: { height: '100%' as unknown as number, borderRadius: BorderRadius.full },
  calText: { fontSize: FontSize.xs, color: Colors.textSecondary, marginBottom: Spacing.sm },
  macroRow: { flexDirection: 'row', gap: Spacing.xs },
  insightLoad: { paddingTop: Spacing.sm, alignItems: 'center' },
  insight: {
    fontSize: FontSize.sm, color: Colors.textSecondary,
    fontStyle: 'italic', marginTop: Spacing.sm, lineHeight: 20,
  },
  insightPending: {
    fontSize: FontSize.xs, color: Colors.border,
    fontStyle: 'italic', marginTop: Spacing.sm,
  },
});

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function ProgressScreen() {
  const insets = useSafeAreaInsets();
  const { logs, targets, profile, apiKey, weightLogs, getStreak, getLatestWeight } = useCalStore();
  const [period, setPeriod] = useState<Period>('7d');
  const [chartWidth, setChartWidth] = useState(0);

  const latestWeight = getLatestWeight();

  // Insight state
  const [dailyInsights, setDailyInsights] = useState<Record<string, string>>({});
  const [weeklyInsight, setWeeklyInsight] = useState<string | null>(null);
  const [monthlyInsight, setMonthlyInsight] = useState<string | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [cacheLoaded, setCacheLoaded] = useState(false);

  const streak = getStreak();
  const days = period === '7d' ? 7 : 30;
  const dates = lastNDates(days).reverse();

  const chartDates = lastNDates(7).reverse();
  const chartData: DayBar[] = chartDates.map((d) => {
    const log = logs[d];
    const macros = log ? sumMacros(log.entries) : { calories: 0, protein: 0, carbs: 0, fat: 0 };
    const weekday = new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' });
    return { label: weekday.slice(0, 2), ...macros };
  });

  const periodLogs = dates.map((d) => logs[d]).filter(Boolean);
  const trackedDays = periodLogs.length;
  const avgCals = trackedDays > 0
    ? Math.round(periodLogs.reduce((s, l) => s + sumMacros(l.entries).calories, 0) / trackedDays)
    : 0;
  const totalEntries = periodLogs.reduce((s, l) => s + l.entries.length, 0);
  const goalHitDays = periodLogs.filter((l) => {
    const c = sumMacros(l.entries).calories;
    return c >= targets.calories * 0.85 && c <= targets.calories * 1.15;
  }).length;

  // Last 14 logged days
  const loggedDays = useMemo(() => {
    const result: string[] = [];
    const now = new Date();
    for (let i = 0; i < 60; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const ds = localDateStr(d);
      if (logs[ds]?.entries.length > 0) {
        result.push(ds);
        if (result.length >= 14) break;
      }
    }
    return result;
  }, [logs]);

  // Load cached insights from AsyncStorage, then allow generation
  useEffect(() => {
    const load = async () => {
      try {
        const [dailyRaw, weeklyRaw, monthlyRaw] = await AsyncStorage.multiGet([
          DAILY_INSIGHTS_KEY,
          getWeeklyCacheKey(),
          getMonthlyCacheKey(),
        ]);
        if (dailyRaw[1]) setDailyInsights(JSON.parse(dailyRaw[1]) as Record<string, string>);
        if (weeklyRaw[1]) setWeeklyInsight(weeklyRaw[1]);
        if (monthlyRaw[1]) setMonthlyInsight(monthlyRaw[1]);
      } catch { /* silent */ } finally {
        setCacheLoaded(true);
      }
    };
    load();
  }, []);

  // Generate missing insights — strictly once per day/week/month
  const generateInsights = useCallback(async () => {
    if (!apiKey || loggedDays.length === 0 || !cacheLoaded) return;

    const missingDays = loggedDays.slice(0, 7).filter(ds => !dailyInsights[ds]);

    const needWeekly = !weeklyInsight;
    const needMonthly = !monthlyInsight;

    if (missingDays.length === 0 && !needWeekly && !needMonthly) return;

    setInsightsLoading(true);
    const goal = profile?.goal ?? 'maintain';

    try {
      // Daily insights for missing days
      if (missingDays.length > 0) {
        const daysData: JourneyDayContext[] = missingDays.map(ds => {
          const m = sumMacros(logs[ds].entries);
          return {
            date: ds,
            calories: m.calories,
            protein: m.protein,
            deficit: targets.calories - m.calories,
            proteinHit: m.protein >= targets.protein * 0.9,
            items: logs[ds].entries.length,
            weight: weightLogs[ds],
          };
        });
        const newInsights = await generateJourneyInsights(
          daysData, { calories: targets.calories, protein: targets.protein },
          goal, streak.current, apiKey,
        );
        if (Object.keys(newInsights).length > 0) {
          const merged = { ...dailyInsights, ...newInsights };
          setDailyInsights(merged);
          await AsyncStorage.setItem(DAILY_INSIGHTS_KEY, JSON.stringify(merged));
        }
      }

      // Weekly insight
      if (needWeekly && loggedDays.slice(0, 7).length >= 3) {
        const daysData: JourneyDayContext[] = loggedDays.slice(0, 7).map(ds => {
          const m = sumMacros(logs[ds].entries);
          return {
            date: ds,
            calories: m.calories,
            protein: m.protein,
            deficit: targets.calories - m.calories,
            proteinHit: m.protein >= targets.protein * 0.9,
            items: logs[ds].entries.length,
            weight: weightLogs[ds],
          };
        });
        const insight = await generatePeriodInsight(
          'weekly', daysData,
          { calories: targets.calories, protein: targets.protein },
          goal, streak.current, apiKey,
        );
        if (insight) {
          setWeeklyInsight(insight);
          await AsyncStorage.setItem(getWeeklyCacheKey(), insight);
        }
      }

      // Monthly insight
      if (needMonthly && loggedDays.length >= 5) {
        const daysData: JourneyDayContext[] = loggedDays.slice(0, 14).map(ds => {
          const m = sumMacros(logs[ds].entries);
          return {
            date: ds,
            calories: m.calories,
            protein: m.protein,
            deficit: targets.calories - m.calories,
            proteinHit: m.protein >= targets.protein * 0.9,
            items: logs[ds].entries.length,
            weight: weightLogs[ds],
          };
        });
        const insight = await generatePeriodInsight(
          'monthly', daysData,
          { calories: targets.calories, protein: targets.protein },
          goal, streak.current, apiKey,
        );
        if (insight) {
          setMonthlyInsight(insight);
          await AsyncStorage.setItem(getMonthlyCacheKey(), insight);
          await sendMonthlyPushNotification(insight);
        }
      }
    } finally {
      setInsightsLoading(false);
    }
  }, [apiKey, loggedDays, dailyInsights, weeklyInsight, monthlyInsight, targets, profile, streak, cacheLoaded]);

  // Run once after cache loads, then never again on focus (no constant updates)
  useEffect(() => {
    if (cacheLoaded) generateInsights();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheLoaded]);

  // Weight nudge: fire once per day if weight not logged for 2+ days
  useEffect(() => {
    const checkNudge = async () => {
      if (Platform.OS === 'web') return;
      const todayStr = localDateStr();
      const lastNudge = await AsyncStorage.getItem('lastWeightNudgeDate').catch(() => null);
      if (lastNudge === todayStr) return;
      const noWeightFor2Days = !latestWeight ||
        Math.floor((Date.now() - new Date(latestWeight.date).getTime()) / 86400000) >= 2;
      if (noWeightFor2Days) {
        await scheduleWeightNudge();
        await AsyncStorage.setItem('lastWeightNudgeDate', todayStr);
      }
    };
    checkNudge();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const now = new Date();
  const weekStart = (() => {
    const d = new Date(now);
    const day = d.getDay();
    d.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  })();
  const monthLabel = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ paddingTop: insets.top + Spacing.md, paddingBottom: insets.bottom + Spacing.xl }}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.title}>Progress</Text>

      {/* Streak row */}
      <View style={styles.streakRow}>
        <StatPill label="Current streak" value={`${streak.current} days`} />
        <StatPill label="Longest streak"  value={`${streak.longest} days`} />
        <StatPill label="Days logged"
          value={`${Object.keys(logs).filter((d) => logs[d].entries.length > 0).length}`} />
      </View>

      {/* Combined calories + weight chart */}
      <Text style={styles.sectionTitle}>This Week</Text>
      <View
        style={styles.chartCard}
        onLayout={(e) => setChartWidth(e.nativeEvent.layout.width - CARD_PADDING * 2)}
      >
        {chartWidth > 0 && (
          <WeekOverviewChart
            data={chartData}
            target={targets.calories}
            weightData={chartDates.map(d => weightLogs[d] ?? null)}
            width={chartWidth}
          />
        )}
        <ChartLegend showWeight={chartDates.some(d => weightLogs[d] !== undefined)} />
        <Text style={styles.goalLine}>Goal: {targets.calories.toLocaleString()} kcal/day</Text>
      </View>

      {/* Period selector */}
      <View style={styles.periodRow}>
        {(['7d', '30d'] as Period[]).map((p) => (
          <TouchableOpacity
            key={p}
            style={[styles.periodBtn, period === p && styles.periodBtnActive]}
            onPress={() => setPeriod(p)}
          >
            <Text style={[styles.periodText, period === p && styles.periodTextActive]}>
              {p === '7d' ? 'Last 7 Days' : 'Last 30 Days'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Stats grid */}
      <View style={styles.statsGrid}>
        <View style={styles.statsRow}>
          <StatCard label="Days Tracked" value={`${trackedDays}`} sub={`of ${days}`} />
          <StatCard label="Avg Calories" value={avgCals > 0 ? avgCals.toLocaleString() : '—'} sub="kcal/day" />
        </View>
        <View style={styles.statsRow}>
          <StatCard label="Goal Hit"     value={`${goalHitDays}`}  sub="days ±15%" />
          <StatCard label="Food Entries" value={`${totalEntries}`} sub="items" />
        </View>
      </View>

      {/* Your Story section */}
      {loggedDays.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>Your Story</Text>

          {/* Monthly overview */}
          {(monthlyInsight || (insightsLoading && loggedDays.length >= 5)) && (
            <PeriodCard
              type="monthly"
              subtitle={monthLabel}
              insight={monthlyInsight}
              loading={insightsLoading}
            />
          )}

          {/* Weekly recap */}
          {(weeklyInsight || (insightsLoading && loggedDays.slice(0, 7).length >= 3)) && (
            <PeriodCard
              type="weekly"
              subtitle={`Week of ${weekStart}`}
              insight={weeklyInsight}
              loading={insightsLoading}
            />
          )}

          {/* Daily cards */}
          {loggedDays.map(ds => (
            <DayCard
              key={ds}
              dateStr={ds}
              log={logs[ds]}
              targets={targets}
              insight={dailyInsights[ds]}
              loading={insightsLoading}
            />
          ))}
        </>
      )}
    </ScrollView>
  );
}

// ─── Stat components ──────────────────────────────────────────────────────────

function StatPill({ label, value }: { label: string; value: string }) {
  return (
    <View style={pillStyles.pill}>
      <Text style={pillStyles.value}>{value}</Text>
      <Text style={pillStyles.label}>{label}</Text>
    </View>
  );
}

function StatCard({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <View style={cardStyles.card}>
      <Text style={cardStyles.value}>{value}</Text>
      <Text style={cardStyles.sub}>{sub}</Text>
      <Text style={cardStyles.label}>{label}</Text>
    </View>
  );
}

const pillStyles = StyleSheet.create({
  pill: {
    flex: 1, backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md, padding: Spacing.sm, alignItems: 'center',
  },
  value: { fontSize: FontSize.lg, fontWeight: '800', color: Colors.text },
  label: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 2, textAlign: 'center' },
});

const cardStyles = StyleSheet.create({
  card: {
    flex: 1, backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md, padding: Spacing.md, alignItems: 'center',
  },
  value: { fontSize: FontSize.xxl, fontWeight: '800', color: Colors.primary },
  sub: { fontSize: FontSize.xs, color: Colors.textSecondary },
  label: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.text, marginTop: 2 },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background, paddingHorizontal: Spacing.md },
  title: { fontSize: FontSize.xxl, fontWeight: '700', color: Colors.text, marginBottom: Spacing.md, fontFamily: DisplayFont },
  streakRow: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.lg },
  sectionTitle: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.text, marginBottom: Spacing.sm },
  chartCard: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    padding: CARD_PADDING, marginBottom: Spacing.lg,
  },
  goalLine: { fontSize: FontSize.xs, color: Colors.textSecondary, textAlign: 'center', marginTop: 6 },
  periodRow: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.sm },
  periodBtn: {
    flex: 1, paddingVertical: Spacing.sm, borderRadius: BorderRadius.sm,
    alignItems: 'center', backgroundColor: Colors.surfaceHigh,
    borderWidth: 1.5, borderColor: Colors.border,
  },
  periodBtnActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  periodText: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.textSecondary },
  periodTextActive: { color: '#fff' },
  statsGrid: { gap: Spacing.sm, marginBottom: Spacing.lg },
  statsRow: { flexDirection: 'row', gap: Spacing.sm },
});
