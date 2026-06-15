import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput,
  TouchableOpacity, Alert, Switch,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useCalStore } from '../store/useCalStore';
import { calcDailyTargets } from '../utils/macros';
import { requestPermissions } from '../utils/notifications';
import { supabase } from '../lib/supabase';
import { Colors, MacroColors, FontSize, Spacing, BorderRadius, DisplayFont } from '../constants/theme';
import type { ActivityLevel, Goal, MealReminder, Sex, UserProfile } from '../types';

const ACTIVITY_OPTIONS: { key: ActivityLevel; label: string; desc: string }[] = [
  { key: 'sedentary',   label: 'Sedentary',       desc: 'Desk job, little to no exercise' },
  { key: 'light',       label: 'Lightly Active',   desc: 'Exercise 1–3 days/week' },
  { key: 'moderate',    label: 'Moderately Active', desc: 'Exercise 3–5 days/week' },
  { key: 'active',      label: 'Very Active',       desc: 'Exercise 6–7 days/week' },
  { key: 'very_active', label: 'Extremely Active',  desc: 'Twice daily or physical job' },
];

const GOAL_OPTIONS: { key: Goal; label: string; desc: string }[] = [
  { key: 'lose',         label: 'Lose Weight',    desc: '−500 kcal/day deficit' },
  { key: 'maintain',     label: 'Maintain',        desc: 'Match energy expenditure' },
  { key: 'build_muscle', label: 'Build Muscle',    desc: '+200 kcal lean surplus' },
  { key: 'gain',         label: 'Gain Weight',     desc: '+500 kcal bulk surplus' },
];

// 24-hour string "HH:MM" → { hour: 1–12, minute: 0–59, isPM }
function parseTime(time: string): { hour: number; minute: number; isPM: boolean } {
  const parts = time.split(':');
  const h = parseInt(parts[0], 10) || 0;
  const m = parseInt(parts[1], 10) || 0;
  return { hour: h % 12 || 12, minute: m, isPM: h >= 12 };
}

// { hour: 1–12, minute, isPM } → "HH:MM" 24-hour
function to24h(hour: number, minute: number, isPM: boolean): string {
  let h = hour % 12;
  if (isPM) h += 12;
  return `${String(h).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const {
    profile, targets, apiKey, mealReminders,
    setProfile, setTargets, setApiKey, setMealReminders,
  } = useCalStore();

  // Profile fields
  const [name,     setName]     = useState(profile?.name      ?? '');
  const [sex,      setSex]      = useState<Sex>(profile?.sex  ?? 'male');
  const [age,      setAge]      = useState(String(profile?.age      ?? ''));
  const [weight,   setWeight]   = useState(String(profile?.weight   ?? ''));
  const [heightFt, setHeightFt] = useState(String(profile?.heightFt ?? ''));
  const [heightIn, setHeightIn] = useState(String(profile?.heightIn ?? ''));
  const [activity, setActivity] = useState<ActivityLevel>(profile?.activityLevel ?? 'moderate');
  const [goal,     setGoal]     = useState<Goal>(profile?.goal ?? 'maintain');

  // Manual target overrides
  const [calTarget,  setCalTarget]  = useState(String(targets.calories));
  const [protTarget, setProtTarget] = useState(String(targets.protein));
  const [carbTarget, setCarbTarget] = useState(String(targets.carbs));
  const [fatTarget,  setFatTarget]  = useState(String(targets.fat));

  // API key
  const [key,     setKey]     = useState(apiKey);
  const [showKey, setShowKey] = useState(false);

  // Meal reminders (local copy for editing)
  const [reminders, setReminders] = useState<MealReminder[]>(mealReminders);

  const handleRecalculate = () => {
    const w  = parseFloat(weight);
    const ft = parseInt(heightFt, 10);
    const a  = parseInt(age, 10);
    if (isNaN(w) || isNaN(ft) || isNaN(a)) {
      Alert.alert('Incomplete profile', 'Fill in age, weight, and height first.');
      return;
    }
    const calc = calcDailyTargets({
      name, sex, age: a, weight: w,
      heightFt: ft, heightIn: parseInt(heightIn, 10) || 0,
      activityLevel: activity, goal,
    });
    setCalTarget(String(calc.calories));
    setProtTarget(String(calc.protein));
    setCarbTarget(String(calc.carbs));
    setFatTarget(String(calc.fat));
    Alert.alert('Recalculated', `New target: ${calc.calories} kcal/day`);
  };

  const handleSave = () => {
    const w  = parseFloat(weight);
    const ft = parseInt(heightFt, 10);
    const a  = parseInt(age, 10);
    if (isNaN(w) || isNaN(ft) || isNaN(a)) {
      Alert.alert('Missing info', 'Please fill in all profile fields.');
      return;
    }
    const updated: UserProfile = {
      name: name.trim() || 'You', sex, age: a, weight: w,
      heightFt: ft, heightIn: parseInt(heightIn, 10) || 0,
      activityLevel: activity, goal,
    };
    setProfile(updated);
    setTargets({
      calories: parseInt(calTarget, 10)  || 2000,
      protein:  parseInt(protTarget, 10) || 150,
      carbs:    parseInt(carbTarget, 10) || 225,
      fat:      parseInt(fatTarget, 10)  || 65,
      water: targets.water,
    });
    Alert.alert('Saved', 'Profile and targets updated.');
  };

  const handleSaveApiKey = () => {
    setApiKey(key.trim());
    Alert.alert('Saved', 'API key stored locally.');
  };

  // ── Meal reminder handlers ─────────────────────────────────────────────────

  const toggleReminder = (id: string) =>
    setReminders(prev => prev.map(r => r.id === id ? { ...r, enabled: !r.enabled } : r));

  const updateReminderName = (id: string, name: string) =>
    setReminders(prev => prev.map(r => r.id === id ? { ...r, name } : r));

  const updateReminderHour = (id: string, hourStr: string) =>
    setReminders(prev => prev.map(r => {
      if (r.id !== id) return r;
      const { minute, isPM } = parseTime(r.time);
      const h = Math.min(12, Math.max(1, parseInt(hourStr, 10) || 12));
      return { ...r, time: to24h(h, minute, isPM) };
    }));

  const updateReminderMinute = (id: string, minStr: string) =>
    setReminders(prev => prev.map(r => {
      if (r.id !== id) return r;
      const { hour, isPM } = parseTime(r.time);
      const m = Math.min(59, Math.max(0, parseInt(minStr, 10) || 0));
      return { ...r, time: to24h(hour, m, isPM) };
    }));

  const toggleAmPm = (id: string) =>
    setReminders(prev => prev.map(r => {
      if (r.id !== id) return r;
      const { hour, minute, isPM } = parseTime(r.time);
      return { ...r, time: to24h(hour, minute, !isPM) };
    }));

  const deleteReminder = (id: string) => {
    Alert.alert('Delete reminder', 'Remove this meal reminder?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: () => setReminders(prev => prev.filter(r => r.id !== id)),
      },
    ]);
  };

  const addReminder = () => {
    setReminders(prev => [...prev, { id: Date.now().toString(), name: 'Meal', time: '12:00', enabled: true }]);
  };

  const saveReminders = async () => {
    const granted = await requestPermissions();
    if (!granted) {
      Alert.alert('Permission required', 'Enable notifications in Settings to use meal reminders.');
      return;
    }
    setMealReminders(reminders);
    Alert.alert('Saved', 'Meal reminders updated.');
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ paddingTop: insets.top + Spacing.md, paddingBottom: insets.bottom + Spacing.xl }}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.pageTitle}>Settings</Text>

      {/* ── Profile ────────────────────────── */}
      <SectionHeader title="Profile" />
      <View style={styles.card}>
        <Field label="Name" value={name} onChange={setName} placeholder="Your name" />

        <Text style={styles.fieldLabel}>Biological Sex</Text>
        <View style={styles.chipRow}>
          {(['male', 'female'] as Sex[]).map((s) => (
            <TouchableOpacity
              key={s}
              style={[styles.chip, { flex: 1 }, sex === s && styles.chipActive]}
              onPress={() => setSex(s)}
            >
              <Text style={[styles.chipText, sex === s && styles.chipTextActive]}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Field label="Age"          value={age}    onChange={setAge}    placeholder="25"  keyboard="numeric" />
        <Field label="Weight (lbs)" value={weight} onChange={setWeight} placeholder="160" keyboard="decimal-pad" />

        <Text style={[styles.fieldLabel, { marginTop: Spacing.xs }]}>Height</Text>
        <View style={styles.heightRow}>
          <View style={{ flex: 1 }}>
            <TextInput
              style={styles.input}
              value={heightFt}
              onChangeText={setHeightFt}
              placeholder="5"
              keyboardType="numeric"
              placeholderTextColor={Colors.textSecondary}
            />
            <Text style={styles.heightUnit}>ft</Text>
          </View>
          <View style={{ flex: 1 }}>
            <TextInput
              style={styles.input}
              value={heightIn}
              onChangeText={setHeightIn}
              placeholder="10"
              keyboardType="numeric"
              placeholderTextColor={Colors.textSecondary}
            />
            <Text style={styles.heightUnit}>in</Text>
          </View>
        </View>

        <Text style={[styles.fieldLabel, { marginTop: Spacing.sm }]}>Activity Level</Text>
        {ACTIVITY_OPTIONS.map(({ key: k, label, desc }) => (
          <TouchableOpacity
            key={k}
            style={[styles.activityRow, activity === k && styles.activityRowActive]}
            onPress={() => setActivity(k)}
          >
            <View style={[styles.radioOuter, activity === k && styles.radioOuterActive]}>
              {activity === k && <View style={styles.radioInner} />}
            </View>
            <View>
              <Text style={[styles.activityLabel, activity === k && { color: Colors.primary }]}>{label}</Text>
              <Text style={styles.activityDesc}>{desc}</Text>
            </View>
          </TouchableOpacity>
        ))}

        <Text style={[styles.fieldLabel, { marginTop: Spacing.md }]}>Goal</Text>
        <View style={styles.goalGrid}>
          {GOAL_OPTIONS.map(({ key: k, label, desc }) => (
            <TouchableOpacity
              key={k}
              style={[styles.goalCard, goal === k && styles.goalCardActive]}
              onPress={() => setGoal(k)}
            >
              <Text style={[styles.goalLabel, goal === k && styles.goalLabelActive]}>{label}</Text>
              <Text style={[styles.goalDesc, goal === k && { color: 'rgba(255,255,255,0.8)' }]}>{desc}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* ── Daily Targets ──────────────────── */}
      <SectionHeader title="Daily Targets" subtitle="Auto-calculated from your profile, or override manually" />
      <View style={styles.card}>
        <View style={styles.targetRow}>
          <GoalField label="Calories" unit="kcal" value={calTarget}  onChange={setCalTarget}  color={Colors.primary}     />
          <GoalField label="Protein"  unit="g"    value={protTarget} onChange={setProtTarget} color={MacroColors.protein} />
          <GoalField label="Carbs"    unit="g"    value={carbTarget} onChange={setCarbTarget} color={MacroColors.carbs}   />
          <GoalField label="Fat"      unit="g"    value={fatTarget}  onChange={setFatTarget}  color={MacroColors.fat}     />
        </View>
        <TouchableOpacity style={styles.recalcBtn} onPress={handleRecalculate}>
          <Text style={styles.recalcText}>Recalculate from profile</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
        <Text style={styles.saveBtnText}>Save Profile & Targets</Text>
      </TouchableOpacity>

      {/* ── Meal Reminders ─────────────────── */}
      <SectionHeader title="Meal Reminders" subtitle="Daily push notifications to log your meals" />
      <View style={styles.card}>
        {reminders.map((reminder) => {
          const { hour, minute, isPM } = parseTime(reminder.time);
          return (
            <View key={reminder.id} style={styles.reminderCard}>
              {/* Row 1: toggle + name + delete */}
              <View style={styles.reminderTop}>
                <Switch
                  value={reminder.enabled}
                  onValueChange={() => toggleReminder(reminder.id)}
                  trackColor={{ false: Colors.border, true: Colors.primary + '60' }}
                  thumbColor={reminder.enabled ? Colors.primary : Colors.textSecondary}
                />
                <TextInput
                  style={styles.reminderNameInput}
                  value={reminder.name}
                  onChangeText={(t) => updateReminderName(reminder.id, t)}
                  placeholder="Meal name"
                  placeholderTextColor={Colors.textSecondary}
                />
                <TouchableOpacity onPress={() => deleteReminder(reminder.id)} style={styles.deleteBtn}>
                  <Ionicons name="trash-outline" size={18} color={Colors.error} />
                </TouchableOpacity>
              </View>

              {/* Row 2: time picker */}
              <View style={styles.timeRow}>
                <TextInput
                  style={styles.timeSegment}
                  value={String(hour)}
                  onChangeText={(v) => updateReminderHour(reminder.id, v)}
                  keyboardType="numeric"
                  maxLength={2}
                  selectTextOnFocus
                  placeholderTextColor={Colors.textSecondary}
                />
                <Text style={styles.timeColon}>:</Text>
                <TextInput
                  style={styles.timeSegment}
                  value={String(minute).padStart(2, '0')}
                  onChangeText={(v) => updateReminderMinute(reminder.id, v)}
                  keyboardType="numeric"
                  maxLength={2}
                  selectTextOnFocus
                  placeholderTextColor={Colors.textSecondary}
                />
                <TouchableOpacity
                  style={[styles.ampmBtn, !isPM && styles.ampmBtnActive]}
                  onPress={() => toggleAmPm(reminder.id)}
                >
                  <Text style={[styles.ampmText, !isPM && styles.ampmTextActive]}>AM</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.ampmBtn, isPM && styles.ampmBtnActive]}
                  onPress={() => toggleAmPm(reminder.id)}
                >
                  <Text style={[styles.ampmText, isPM && styles.ampmTextActive]}>PM</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })}

        <TouchableOpacity style={styles.addReminderBtn} onPress={addReminder}>
          <Ionicons name="add" size={18} color={Colors.primary} />
          <Text style={styles.addReminderText}>Add reminder</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.saveBtn, { marginTop: Spacing.md }]} onPress={saveReminders}>
          <Text style={styles.saveBtnText}>Save Reminders</Text>
        </TouchableOpacity>
      </View>

      {/* ── Claude API Key ─────────────────── */}
      <SectionHeader title="AI Settings" subtitle="Required for food scanning and voice input" />
      <View style={styles.card}>
        <Text style={styles.fieldLabel}>Claude API Key</Text>
        <View style={styles.keyRow}>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            value={key}
            onChangeText={setKey}
            placeholder="sk-ant-..."
            placeholderTextColor={Colors.textSecondary}
            secureTextEntry={!showKey}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TouchableOpacity onPress={() => setShowKey((v) => !v)} style={styles.eyeBtn}>
            <Ionicons name={showKey ? 'eye-off-outline' : 'eye-outline'} size={20} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>
        <Text style={styles.keyHint}>Stored locally on your device only. Get yours at console.anthropic.com.</Text>
        <TouchableOpacity style={[styles.saveBtn, { marginTop: Spacing.md }]} onPress={handleSaveApiKey}>
          <Text style={styles.saveBtnText}>Save API Key</Text>
        </TouchableOpacity>
      </View>

      {/* ── About ──────────────────────────── */}
      <SectionHeader title="About" />
      <View style={styles.card}>
        <InfoRow label="App"      value="Mizan AI" />
        <InfoRow label="Version"  value="1.0.0" />
        <InfoRow label="AI Model" value="claude-sonnet-4-6" />
        <InfoRow label="Formula"  value="Mifflin-St Jeor (1990)" />
      </View>

      {/* ── Account ──────────────────────── */}
      <SectionHeader title="Account" />
      <View style={styles.card}>
        <TouchableOpacity
          style={styles.signOutBtn}
          activeOpacity={0.8}
          onPress={() =>
            Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Sign Out', style: 'destructive', onPress: () => supabase.auth.signOut() },
            ])
          }
        >
          <Ionicons name="log-out-outline" size={18} color={Colors.error} />
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={{ marginTop: Spacing.lg, marginBottom: Spacing.xs }}>
      <Text style={sectionStyles.title}>{title}</Text>
      {subtitle && <Text style={sectionStyles.sub}>{subtitle}</Text>}
    </View>
  );
}

function Field({ label, value, onChange, placeholder, keyboard }: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; keyboard?: 'default' | 'numeric' | 'decimal-pad';
}) {
  return (
    <View style={{ marginBottom: Spacing.sm }}>
      <Text style={fieldStyles.label}>{label}</Text>
      <TextInput
        style={fieldStyles.input}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        keyboardType={keyboard ?? 'default'}
        placeholderTextColor={Colors.textSecondary}
      />
    </View>
  );
}

function GoalField({ label, unit, value, onChange, color }: {
  label: string; unit: string; value: string; onChange: (v: string) => void; color: string;
}) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={[fieldStyles.label, { textAlign: 'center' }]}>{label}</Text>
      <TextInput
        style={[goalFieldStyles.input, { borderColor: color }]}
        value={value}
        onChangeText={onChange}
        keyboardType="numeric"
        selectTextOnFocus
        textAlign="center"
        placeholderTextColor={Colors.textSecondary}
      />
      <Text style={fieldStyles.label}>{unit}</Text>
    </View>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={infoStyles.row}>
      <Text style={infoStyles.label}>{label}</Text>
      <Text style={infoStyles.value}>{value}</Text>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const sectionStyles = StyleSheet.create({
  title: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.text },
  sub: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 2 },
});

const fieldStyles = StyleSheet.create({
  label: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.textSecondary, marginBottom: 4 },
  input: {
    backgroundColor: Colors.surfaceHigh, borderRadius: BorderRadius.sm,
    padding: Spacing.sm, fontSize: FontSize.md, color: Colors.text,
    borderWidth: 1, borderColor: Colors.border,
  },
});

const goalFieldStyles = StyleSheet.create({
  input: {
    fontSize: FontSize.xl, fontWeight: '700', color: Colors.text,
    borderWidth: 2, borderRadius: BorderRadius.sm, padding: Spacing.sm,
    width: 70, textAlign: 'center',
    backgroundColor: Colors.surfaceHigh,
  },
});

const infoStyles = StyleSheet.create({
  row: {
    flexDirection: 'row', justifyContent: 'space-between',
    paddingVertical: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border,
  },
  label: { fontSize: FontSize.md, color: Colors.textSecondary },
  value: { fontSize: FontSize.md, fontWeight: '600', color: Colors.text },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background, paddingHorizontal: Spacing.md },
  pageTitle: { fontSize: FontSize.xxl, fontWeight: '700', color: Colors.text, fontFamily: DisplayFont },
  card: { backgroundColor: Colors.surface, borderRadius: BorderRadius.md, padding: Spacing.md },
  fieldLabel: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.textSecondary, marginBottom: 4 },
  chipRow: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.sm },
  chip: {
    paddingHorizontal: Spacing.sm, paddingVertical: 8,
    borderRadius: BorderRadius.sm, borderWidth: 1.5, borderColor: Colors.border,
    backgroundColor: Colors.surfaceHigh, alignItems: 'center',
  },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { fontSize: FontSize.sm, color: Colors.textSecondary, fontWeight: '600' },
  chipTextActive: { color: '#fff' },
  heightRow: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.sm },
  heightUnit: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 4, marginLeft: 2 },
  activityRow: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border,
  },
  activityRowActive: {},
  radioOuter: {
    width: 20, height: 20, borderRadius: 10,
    borderWidth: 2, borderColor: Colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  radioOuterActive: { borderColor: Colors.primary },
  radioInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.primary },
  activityLabel: { fontSize: FontSize.md, fontWeight: '600', color: Colors.text },
  activityDesc: { fontSize: FontSize.xs, color: Colors.textSecondary },
  goalGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  goalCard: {
    flexBasis: '48%', flexGrow: 1,
    backgroundColor: Colors.surfaceHigh, borderRadius: BorderRadius.sm,
    borderWidth: 1.5, borderColor: Colors.border,
    padding: Spacing.sm,
  },
  goalCardActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  goalLabel: { fontSize: FontSize.sm, fontWeight: '700', color: Colors.text },
  goalLabelActive: { color: '#fff' },
  goalDesc: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 2 },
  targetRow: { flexDirection: 'row', gap: Spacing.sm },
  recalcBtn: {
    marginTop: Spacing.md, paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm, borderWidth: 1.5, borderColor: Colors.primary,
    alignItems: 'center',
  },
  recalcText: { fontSize: FontSize.sm, fontWeight: '700', color: Colors.primary },
  saveBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.md,
    padding: Spacing.md, alignItems: 'center', marginTop: Spacing.md,
  },
  saveBtnText: { color: '#fff', fontSize: FontSize.md, fontWeight: '700' },

  // Meal reminders
  reminderCard: {
    backgroundColor: Colors.surfaceHigh,
    borderRadius: BorderRadius.sm,
    padding: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  reminderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  reminderNameInput: {
    flex: 1,
    fontSize: FontSize.md,
    fontWeight: '600',
    color: Colors.text,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingVertical: 3,
  },
  deleteBtn: { padding: Spacing.xs },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 44,
    gap: 6,
  },
  timeSegment: {
    width: 38,
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.primary,
    textAlign: 'center',
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.sm,
    paddingVertical: 5,
  },
  timeColon: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  ampmBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  ampmBtnActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  ampmText: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  ampmTextActive: { color: '#fff' },
  addReminderBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingTop: Spacing.md,
  },
  addReminderText: { fontSize: FontSize.sm, color: Colors.primary, fontWeight: '600' },

  // API key
  keyRow: { flexDirection: 'row', gap: Spacing.sm, alignItems: 'center', marginBottom: Spacing.xs },
  eyeBtn: { padding: Spacing.xs },
  keyHint: { fontSize: FontSize.xs, color: Colors.textSecondary, lineHeight: 16 },
  input: {
    backgroundColor: Colors.surfaceHigh, borderRadius: BorderRadius.sm,
    padding: Spacing.sm, fontSize: FontSize.md, color: Colors.text,
    borderWidth: 1, borderColor: Colors.border,
  },
  signOutBtn: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  signOutText: { fontSize: FontSize.md, fontWeight: '600', color: Colors.error },
});
