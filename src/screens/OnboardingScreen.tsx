import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  ScrollView, KeyboardAvoidingView, Platform, Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCalStore } from '../store/useCalStore';
import { calcDailyTargets, calcTDEE, lbsToKg, ftInToCm } from '../utils/macros';
import { Colors, FontSize, Spacing, BorderRadius } from '../constants/theme';
import type { ActivityLevel, DailyTargets, Goal, Sex, UserProfile } from '../types';

const { width: SW } = Dimensions.get('window');
const TOTAL_STEPS = 4;

// ─── Step data ────────────────────────────────────────────────────────────────

const GOAL_OPTIONS: { key: Goal; label: string; tagline: string; adj: string }[] = [
  { key: 'lose',         label: 'Lose Weight',   tagline: '500 kcal daily deficit · ~1 lb/week', adj: 'deficit' },
  { key: 'maintain',     label: 'Maintain',       tagline: 'Match your energy expenditure',        adj: 'maintenance' },
  { key: 'build_muscle', label: 'Build Muscle',   tagline: '200 kcal surplus · high protein',      adj: 'lean surplus' },
  { key: 'gain',         label: 'Gain Weight',    tagline: '500 kcal surplus · aggressive bulk',   adj: 'surplus' },
];

const ACTIVITY_OPTIONS: { key: ActivityLevel; label: string; desc: string }[] = [
  { key: 'sedentary',   label: 'Sedentary',         desc: 'Desk job, little to no exercise' },
  { key: 'light',       label: 'Lightly Active',     desc: 'Exercise or sport 1–3 days/week' },
  { key: 'moderate',    label: 'Moderately Active',  desc: 'Exercise or sport 3–5 days/week' },
  { key: 'active',      label: 'Very Active',        desc: 'Hard exercise 6–7 days/week' },
  { key: 'very_active', label: 'Extremely Active',   desc: 'Twice-daily training or physical job' },
];

const PROTEIN_NOTE: Record<Goal, string> = {
  lose:         '2.2 g/kg — high protein preserves muscle in a deficit (ISSN)',
  maintain:     '1.6 g/kg — ACSM minimum for active individuals',
  build_muscle: '2.2 g/kg — optimises muscle protein synthesis (ISSN)',
  gain:         '1.8 g/kg — supports muscle growth during bulk',
};

// ─── Progress bar ─────────────────────────────────────────────────────────────

function StepBar({ step }: { step: number }) {
  return (
    <View style={barStyles.row}>
      {Array.from({ length: TOTAL_STEPS }, (_, i) => (
        <View
          key={i}
          style={[barStyles.seg, { backgroundColor: i < step ? Colors.primary : Colors.border }]}
        />
      ))}
    </View>
  );
}

const barStyles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6, marginBottom: Spacing.lg },
  seg: { flex: 1, height: 4, borderRadius: 2 },
});

// ─── Main screen ──────────────────────────────────────────────────────────────

export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const { completeOnboarding } = useCalStore();

  const [step, setStep] = useState(1);

  // Step 1 — goal
  const [goal, setGoal] = useState<Goal>('maintain');

  // Step 2 — profile
  const [name,      setName]      = useState('');
  const [sex,       setSex]       = useState<Sex>('male');
  const [age,       setAge]       = useState('');
  const [weight,    setWeight]    = useState('');
  const [heightFt,  setHeightFt]  = useState('');
  const [heightIn,  setHeightIn]  = useState('');

  // Step 3 — activity
  const [activity, setActivity] = useState<ActivityLevel>('moderate');

  // Derived plan (computed on step 4)
  const [plan, setPlan] = useState<DailyTargets | null>(null);
  const [validationError, setValidationError] = useState('');

  const profile = (): UserProfile => ({
    name:      name.trim() || 'You',
    sex,
    age:       parseInt(age, 10)       || 30,
    weight:    parseFloat(weight)      || 150,
    heightFt:  parseInt(heightFt, 10)  || 5,
    heightIn:  parseInt(heightIn, 10)  || 8,
    activityLevel: activity,
    goal,
  });

  const next = () => {
    if (step === 2) {
      if (!age.trim())     { setValidationError('Please enter your age.');    return; }
      if (!weight.trim())  { setValidationError('Please enter your weight.'); return; }
      if (!heightFt.trim()){ setValidationError('Please enter your height.'); return; }
    }
    setValidationError('');
    if (step === 3) {
      const p = profile();
      setPlan(calcDailyTargets(p));
    }
    setStep((s) => Math.min(s + 1, TOTAL_STEPS));
  };

  const back = () => setStep((s) => Math.max(s - 1, 1));

  const finish = () => {
    if (!plan) return;
    completeOnboarding(profile(), plan);
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        {/* Header */}
        <View style={styles.topBar}>
          {step > 1 ? (
            <TouchableOpacity onPress={back}>
              <Text style={styles.backText}>Back</Text>
            </TouchableOpacity>
          ) : <View style={{ width: 40 }} />}
          <Text style={styles.stepLabel}>Step {step} of {TOTAL_STEPS}</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <StepBar step={step} />

          {step === 1 && <StepGoal goal={goal} setGoal={setGoal} />}
          {step === 2 && (
            <StepProfile
              name={name}         setName={setName}
              sex={sex}           setSex={setSex}
              age={age}           setAge={setAge}
              weight={weight}     setWeight={setWeight}
              heightFt={heightFt} setHeightFt={setHeightFt}
              heightIn={heightIn} setHeightIn={setHeightIn}
            />
          )}
          {step === 3 && <StepActivity activity={activity} setActivity={setActivity} />}
          {step === 4 && plan && (
            <StepPlan plan={plan} goal={goal} weightLbs={parseFloat(weight) || 150} />
          )}

          {/* CTA */}
          {validationError ? (
            <Text style={styles.validationError}>{validationError}</Text>
          ) : null}
          <TouchableOpacity
            style={[styles.nextBtn, step === 4 && styles.finishBtn]}
            onPress={step === 4 ? finish : next}
            activeOpacity={0.85}
          >
            <Text style={styles.nextBtnText}>
              {step === 4 ? 'Start Tracking' : 'Continue'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

// ─── Step 1: Goal ─────────────────────────────────────────────────────────────

function StepGoal({ goal, setGoal }: { goal: Goal; setGoal: (g: Goal) => void }) {
  return (
    <View style={stepStyles.container}>
      <Text style={stepStyles.title}>What's your main goal?</Text>
      <Text style={stepStyles.sub}>This shapes your daily calorie and macro targets.</Text>
      <View style={{ gap: Spacing.sm }}>
        {GOAL_OPTIONS.map(({ key, label, tagline }) => (
          <TouchableOpacity
            key={key}
            style={[goalStyles.card, goal === key && goalStyles.cardActive]}
            onPress={() => setGoal(key)}
            activeOpacity={0.8}
          >
            <View style={[goalStyles.radio, goal === key && goalStyles.radioActive]}>
              {goal === key && <View style={goalStyles.radioDot} />}
            </View>
            <View>
              <Text style={[goalStyles.label, goal === key && { color: Colors.primary }]}>{label}</Text>
              <Text style={goalStyles.tagline}>{tagline}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const goalStyles = StyleSheet.create({
  card: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
    backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    padding: Spacing.md, borderWidth: 1.5, borderColor: Colors.border,
  },
  cardActive: { borderColor: Colors.primary, backgroundColor: Colors.primary + '08' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  radioActive: { borderColor: Colors.primary },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: Colors.primary },
  label: { fontSize: FontSize.md, fontWeight: '700', color: Colors.text },
  tagline: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 2 },
});

// ─── Step 2: Profile ──────────────────────────────────────────────────────────

function StepProfile({
  name, setName, sex, setSex, age, setAge,
  weight, setWeight, heightFt, setHeightFt, heightIn, setHeightIn,
}: {
  name: string;     setName:     (v: string) => void;
  sex: Sex;         setSex:      (v: Sex) => void;
  age: string;      setAge:      (v: string) => void;
  weight: string;   setWeight:   (v: string) => void;
  heightFt: string; setHeightFt: (v: string) => void;
  heightIn: string; setHeightIn: (v: string) => void;
}) {
  return (
    <View style={stepStyles.container}>
      <Text style={stepStyles.title}>About you</Text>
      <Text style={stepStyles.sub}>
        Used to calculate your BMR via the Mifflin-St Jeor equation — the most accurate formula for modern adults.
      </Text>

      <OField label="Name (optional)" value={name} onChange={setName} placeholder="Your name" />

      <Text style={profileStyles.fieldLabel}>Biological Sex</Text>
      <View style={profileStyles.sexRow}>
        {(['male', 'female'] as Sex[]).map((s) => (
          <TouchableOpacity
            key={s}
            style={[profileStyles.sexBtn, sex === s && profileStyles.sexBtnActive]}
            onPress={() => setSex(s)}
          >
            <Text style={[profileStyles.sexText, sex === s && profileStyles.sexTextActive]}>
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <OField label="Age" value={age} onChange={setAge} placeholder="25" keyboard="numeric" required />
      <OField label="Weight (lbs)" value={weight} onChange={setWeight} placeholder="160" keyboard="decimal-pad" required />

      <Text style={profileStyles.fieldLabel}>
        Height <Text style={{ color: Colors.error }}>*</Text>
      </Text>
      <View style={profileStyles.heightRow}>
        <View style={{ flex: 1 }}>
          <TextInput
            style={profileStyles.heightInput}
            value={heightFt}
            onChangeText={setHeightFt}
            placeholder="5"
            keyboardType="numeric"
            placeholderTextColor={Colors.textSecondary}
          />
          <Text style={profileStyles.heightUnit}>ft</Text>
        </View>
        <View style={{ flex: 1 }}>
          <TextInput
            style={profileStyles.heightInput}
            value={heightIn}
            onChangeText={setHeightIn}
            placeholder="10"
            keyboardType="numeric"
            placeholderTextColor={Colors.textSecondary}
          />
          <Text style={profileStyles.heightUnit}>in</Text>
        </View>
      </View>

      <Text style={profileStyles.note}>
        Women's BMR formula is −161 vs men's +5 (Mifflin-St Jeor 1990)
      </Text>
    </View>
  );
}

const profileStyles = StyleSheet.create({
  fieldLabel: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.textSecondary, marginBottom: 6, marginTop: Spacing.sm },
  sexRow: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.md },
  sexBtn: {
    flex: 1, paddingVertical: Spacing.sm, borderRadius: BorderRadius.sm,
    borderWidth: 1.5, borderColor: Colors.border, alignItems: 'center',
    backgroundColor: Colors.surface,
  },
  sexBtnActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  sexText: { fontSize: FontSize.md, fontWeight: '600', color: Colors.textSecondary },
  sexTextActive: { color: '#fff' },
  heightRow: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.sm },
  heightInput: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.sm,
    padding: Spacing.sm, fontSize: FontSize.md, color: Colors.text,
    borderWidth: 1.5, borderColor: Colors.border,
  },
  heightUnit: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 4, marginLeft: 2 },
  note: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: Spacing.sm, lineHeight: 16 },
});

// ─── Step 3: Activity ─────────────────────────────────────────────────────────

function StepActivity({ activity, setActivity }: { activity: ActivityLevel; setActivity: (a: ActivityLevel) => void }) {
  return (
    <View style={stepStyles.container}>
      <Text style={stepStyles.title}>How active are you?</Text>
      <Text style={stepStyles.sub}>
        This multiplies your BMR to estimate your Total Daily Energy Expenditure (TDEE).
      </Text>
      {ACTIVITY_OPTIONS.map(({ key, label, desc }) => (
        <TouchableOpacity
          key={key}
          style={[actStyles.row, activity === key && actStyles.rowActive]}
          onPress={() => setActivity(key)}
        >
          <View style={[actStyles.radio, activity === key && actStyles.radioActive]}>
            {activity === key && <View style={actStyles.radioDot} />}
          </View>
          <View>
            <Text style={[actStyles.label, activity === key && { color: Colors.primary }]}>{label}</Text>
            <Text style={actStyles.desc}>{desc}</Text>
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const actStyles = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
    backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    padding: Spacing.md, marginBottom: Spacing.sm,
    borderWidth: 1.5, borderColor: Colors.border,
  },
  rowActive: { borderColor: Colors.primary, backgroundColor: Colors.primary + '08' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  radioActive: { borderColor: Colors.primary },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: Colors.primary },
  label: { fontSize: FontSize.md, fontWeight: '700', color: Colors.text },
  desc: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 2 },
});

// ─── Step 4: Plan ─────────────────────────────────────────────────────────────

function StepPlan({ plan, goal, weightLbs }: { plan: DailyTargets; goal: Goal; weightLbs: number }) {
  const goalInfo = GOAL_OPTIONS.find((g) => g.key === goal)!;
  return (
    <View style={stepStyles.container}>
      <Text style={stepStyles.title}>Your personalised plan</Text>
      <Text style={stepStyles.sub}>
        Calculated using Mifflin-St Jeor BMR × activity multiplier, adjusted for your {goalInfo.adj}.
      </Text>

      <View style={planStyles.calCard}>
        <Text style={planStyles.calLabel}>Daily Calorie Target</Text>
        <Text style={planStyles.calValue}>{plan.calories.toLocaleString()}</Text>
        <Text style={planStyles.calUnit}>kcal / day</Text>
      </View>

      <View style={planStyles.macroRow}>
        <MacroTile label="Protein" value={plan.protein} color="#EF5350" unit="g" />
        <MacroTile label="Carbs"   value={plan.carbs}   color="#FFA726" unit="g" />
        <MacroTile label="Fat"     value={plan.fat}     color="#42A5F5" unit="g" />
      </View>

      <View style={planStyles.noteCard}>
        <Text style={planStyles.noteTitle}>Why these numbers?</Text>
        <PlanNote text={`Protein: ${PROTEIN_NOTE[goal]}`} />
        <PlanNote text="Fat: 25% of calories — preserves hormonal function (ACSM/AND)" />
        <PlanNote text="Carbs: remaining calories — fuels training and cognition" />
        <PlanNote text={`Water: ${plan.water} ml — 35 ml/kg body weight (WHO guideline)`} />
      </View>

      <Text style={planStyles.editHint}>
        You can adjust any of these in Settings at any time.
      </Text>
    </View>
  );
}

function MacroTile({ label, value, color, unit }: { label: string; value: number; color: string; unit: string }) {
  return (
    <View style={[tileStyles.tile, { borderTopColor: color, borderTopWidth: 3 }]}>
      <Text style={tileStyles.value}>{value}{unit}</Text>
      <Text style={tileStyles.label}>{label}</Text>
    </View>
  );
}

function PlanNote({ text }: { text: string }) {
  return (
    <View style={planStyles.noteRow}>
      <Text style={planStyles.noteIcon}>●</Text>
      <Text style={planStyles.noteText}>{text}</Text>
    </View>
  );
}

const planStyles = StyleSheet.create({
  calCard: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.lg,
    padding: Spacing.lg, alignItems: 'center', marginBottom: Spacing.md,
  },
  calLabel: { fontSize: FontSize.sm, color: 'rgba(255,255,255,0.8)', fontWeight: '600' },
  calValue: { fontSize: 52, fontWeight: '800', color: '#fff', lineHeight: 60 },
  calUnit:  { fontSize: FontSize.sm, color: 'rgba(255,255,255,0.75)' },
  macroRow: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.md },
  noteCard: { backgroundColor: Colors.surface, borderRadius: BorderRadius.md, padding: Spacing.md, marginBottom: Spacing.md },
  noteTitle: { fontSize: FontSize.sm, fontWeight: '700', color: Colors.text, marginBottom: Spacing.sm },
  noteRow: { flexDirection: 'row', gap: Spacing.xs, marginBottom: 6 },
  noteIcon: { fontSize: 8, color: Colors.primary, marginTop: 5 },
  noteText: { flex: 1, fontSize: FontSize.xs, color: Colors.textSecondary, lineHeight: 17 },
  editHint: { fontSize: FontSize.xs, color: Colors.textSecondary, textAlign: 'center' },
});

const tileStyles = StyleSheet.create({
  tile: { flex: 1, backgroundColor: Colors.surface, borderRadius: BorderRadius.sm, padding: Spacing.sm, alignItems: 'center' },
  value: { fontSize: FontSize.lg, fontWeight: '800', color: Colors.text },
  label: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 2 },
});

// ─── Shared field ─────────────────────────────────────────────────────────────

function OField({ label, value, onChange, placeholder, keyboard, required }: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; keyboard?: 'default' | 'numeric' | 'decimal-pad'; required?: boolean;
}) {
  return (
    <View style={{ marginBottom: Spacing.sm }}>
      <Text style={oFieldStyles.label}>
        {label}{required && <Text style={{ color: Colors.error }}> *</Text>}
      </Text>
      <TextInput
        style={oFieldStyles.input}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        keyboardType={keyboard ?? 'default'}
        placeholderTextColor={Colors.textSecondary}
      />
    </View>
  );
}

const oFieldStyles = StyleSheet.create({
  label: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.textSecondary, marginBottom: 4 },
  input: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.sm,
    padding: Spacing.sm, fontSize: FontSize.md, color: Colors.text,
    borderWidth: 1.5, borderColor: Colors.border,
  },
});

// ─── Shared step wrapper styles ───────────────────────────────────────────────

const stepStyles = StyleSheet.create({
  container: { marginBottom: Spacing.lg },
  title: { fontSize: FontSize.xxl, fontWeight: '800', color: Colors.text, marginBottom: Spacing.xs },
  sub: { fontSize: FontSize.md, color: Colors.textSecondary, lineHeight: 22, marginBottom: Spacing.lg },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: Spacing.md, paddingBottom: Spacing.sm,
  },
  backText: { fontSize: FontSize.md, color: Colors.primary, fontWeight: '600' },
  stepLabel: { fontSize: FontSize.sm, color: Colors.textSecondary, fontWeight: '600' },
  scroll: { paddingHorizontal: Spacing.md, paddingBottom: Spacing.xl },
  nextBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.md,
    padding: Spacing.md + 2, alignItems: 'center',
    marginTop: Spacing.md,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  finishBtn: { backgroundColor: Colors.primaryDark },
  nextBtnText: { color: '#fff', fontSize: FontSize.lg, fontWeight: '800' },
  validationError: { fontSize: FontSize.sm, color: '#EF5350', textAlign: 'center', marginTop: Spacing.sm },
});
