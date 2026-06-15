import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, Image, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import { useCalStore } from '../store/useCalStore';
import CelebrationOverlay from '../components/CelebrationOverlay';
import { Colors, MacroColors, FontSize, Spacing, BorderRadius, DisplayFont } from '../constants/theme';
import type { FoodEntry, MealType, RootStackParamList } from '../types';
import { generateId } from '../utils/id';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Route = RouteProp<RootStackParamList, 'ScanResult'>;

const MEALS: { key: MealType; label: string }[] = [
  { key: 'breakfast', label: 'Breakfast' },
  { key: 'lunch',     label: 'Lunch'     },
  { key: 'dinner',    label: 'Dinner'    },
  { key: 'snack',     label: 'Snack'     },
];

function guessCurrentMeal(): MealType {
  const h = new Date().getHours();
  if (h < 10) return 'breakfast';
  if (h < 14) return 'lunch';
  if (h < 20) return 'dinner';
  return 'snack';
}

export default function ScanResultScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const { result, imageUri, date: targetDate } = useRoute<Route>().params;
  const addEntry = useCalStore((s) => s.addEntry);

  // Editable fields
  const [name, setName] = useState(result.name);
  const [calories, setCalories] = useState(String(result.calories));
  const [protein, setProtein] = useState(String(result.protein));
  const [carbs, setCarbs] = useState(String(result.carbs));
  const [fat, setFat] = useState(String(result.fat));
  const [servings, setServings] = useState(1);
  const [mealType, setMealType] = useState<MealType>(guessCurrentMeal());
  const [celebrating, setCelebrating] = useState(false);

  const multiplied = (val: string) => Math.round((parseFloat(val) || 0) * servings);

  const handleAdd = async () => {
    const entry: FoodEntry = {
      id: generateId(),
      name,
      calories: multiplied(calories),
      protein: multiplied(protein),
      carbs: multiplied(carbs),
      fat: multiplied(fat),
      servingSize: servings,
      servingUnit: 'serving',
      mealType,
      timestamp: new Date().toISOString(),
      imageUri,
    };

    addEntry(entry, targetDate);
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCelebrating(true);
  };

  const handleCelebrationDone = () => {
    setCelebrating(false);
    // Navigate back to Home
    nav.navigate('Tabs');
  };

  const confidenceColor =
    result.confidence === 'high' ? Colors.success
    : result.confidence === 'medium' ? Colors.warning
    : Colors.error;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.root, { paddingTop: insets.top }]}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => nav.goBack()} style={styles.backBtn}>
            <Text style={styles.backText}>‹ Rescan</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Scan Result</Text>
          <View style={{ width: 70 }} />
        </View>

        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {/* Food image */}
          <Image source={{ uri: imageUri }} style={styles.image} resizeMode="cover" />

          {/* Confidence badge */}
          <View style={styles.confidenceRow}>
            <View style={[styles.confidenceBadge, { backgroundColor: confidenceColor + '22' }]}>
              <View style={[styles.confidenceDot, { backgroundColor: confidenceColor }]} />
              <Text style={[styles.confidenceText, { color: confidenceColor }]}>
                {result.confidence.charAt(0).toUpperCase() + result.confidence.slice(1)} confidence
              </Text>
            </View>
            <Text style={styles.editHint}>Tap any field to adjust</Text>
          </View>

          <View style={styles.content}>
            {/* Food name */}
            <TextInput
              style={styles.nameInput}
              value={name}
              onChangeText={setName}
              placeholder="Food name"
              placeholderTextColor={Colors.textSecondary}
            />

            {/* Calorie display */}
            <View style={styles.calCard}>
              <View>
                <Text style={styles.calLabel}>Calories</Text>
                <Text style={styles.calSub}>per serving · × {servings}</Text>
              </View>
              <View style={styles.calRight}>
                <TextInput
                  style={styles.calInput}
                  value={calories}
                  onChangeText={setCalories}
                  keyboardType="numeric"
                  selectTextOnFocus
                />
                <Text style={styles.calUnit}>kcal</Text>
              </View>
            </View>

            {/* Macros */}
            <View style={styles.macroGrid}>
              <MacroField label="Protein" value={protein} onChange={setProtein} color={MacroColors.protein} />
              <MacroField label="Carbs"   value={carbs}   onChange={setCarbs}   color={MacroColors.carbs}   />
              <MacroField label="Fat"     value={fat}     onChange={setFat}     color={MacroColors.fat}     />
            </View>

            {/* Serving stepper */}
            <View style={styles.row}>
              <Text style={styles.fieldLabel}>Servings</Text>
              <View style={styles.stepper}>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => setServings((s) => Math.max(0.5, parseFloat((s - 0.5).toFixed(1))))}
                >
                  <Text style={styles.stepBtnText}>−</Text>
                </TouchableOpacity>
                <Text style={styles.stepValue}>{servings}</Text>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => setServings((s) => parseFloat((s + 0.5).toFixed(1)))}
                >
                  <Text style={styles.stepBtnText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Meal selector */}
            <View style={styles.mealRow}>
              {MEALS.map(({ key, label }) => (
                <TouchableOpacity
                  key={key}
                  style={[styles.mealChip, mealType === key && styles.mealChipActive]}
                  onPress={() => setMealType(key)}
                >
                  <Text style={[styles.mealChipText, mealType === key && styles.mealChipTextActive]}>
                    {label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Totals preview */}
            <View style={styles.totalCard}>
              <Text style={styles.totalTitle}>Adding to log</Text>
              <View style={styles.totalRow}>
                <TotalItem label="Calories" value={`${multiplied(calories)} kcal`} primary />
                <TotalItem label="Protein"  value={`${multiplied(protein)}g`} />
                <TotalItem label="Carbs"    value={`${multiplied(carbs)}g`} />
                <TotalItem label="Fat"      value={`${multiplied(fat)}g`} />
              </View>
            </View>

            {/* Add button */}
            <TouchableOpacity style={styles.addBtn} onPress={handleAdd} activeOpacity={0.85}>
              <Text style={styles.addBtnText}>Add to Log</Text>
            </TouchableOpacity>

            <View style={{ height: insets.bottom + 24 }} />
          </View>
        </ScrollView>

        <CelebrationOverlay visible={celebrating} onComplete={handleCelebrationDone} />
      </View>
    </KeyboardAvoidingView>
  );
}

function MacroField({ label, value, onChange, color }: {
  label: string; value: string; onChange: (v: string) => void; color: string;
}) {
  return (
    <View style={[macroStyles.card, { borderTopColor: color, borderTopWidth: 3 }]}>
      <Text style={macroStyles.label}>{label}</Text>
      <TextInput
        style={macroStyles.input}
        value={value}
        onChangeText={onChange}
        keyboardType="numeric"
        selectTextOnFocus
      />
      <Text style={macroStyles.unit}>g</Text>
    </View>
  );
}

function TotalItem({ label, value, primary }: { label: string; value: string; primary?: boolean }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <Text style={[totalStyles.value, primary && totalStyles.valuePrimary]}>{value}</Text>
      <Text style={totalStyles.label}>{label}</Text>
    </View>
  );
}

const macroStyles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.sm,
    padding: Spacing.sm,
    alignItems: 'center',
  },
  label: { fontSize: FontSize.xs, color: Colors.textSecondary, fontWeight: '600', marginBottom: 4 },
  input: { fontSize: FontSize.xl, fontWeight: '700', color: Colors.text, textAlign: 'center' },
  unit: { fontSize: FontSize.xs, color: Colors.textSecondary },
});

const totalStyles = StyleSheet.create({
  value: { fontSize: FontSize.md, fontWeight: '700', color: Colors.text },
  valuePrimary: { fontSize: FontSize.lg, color: Colors.primary },
  label: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 2 },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  backBtn: { paddingVertical: 8 },
  backText: { fontSize: FontSize.md, color: Colors.primary, fontWeight: '600' },
  headerTitle: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.text },
  image: { width: '100%', height: 240 },
  confidenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  confidenceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  confidenceDot: { width: 8, height: 8, borderRadius: 4 },
  confidenceText: { fontSize: FontSize.sm, fontWeight: '600' },
  editHint: { fontSize: FontSize.xs, color: Colors.textSecondary },
  content: { padding: Spacing.md },
  nameInput: {
    fontSize: FontSize.xl,
    fontWeight: '700',
    color: Colors.text,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.sm,
    padding: Spacing.sm,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    fontFamily: DisplayFont,
  },
  calCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.primary + '15',
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1.5,
    borderColor: Colors.primary + '40',
  },
  calLabel: { fontSize: FontSize.md, fontWeight: '700', color: Colors.text },
  calSub: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 2 },
  calRight: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  calInput: {
    fontSize: 36,
    fontWeight: '800',
    color: Colors.primary,
    textAlign: 'right',
    minWidth: 80,
  },
  calUnit: { fontSize: FontSize.md, color: Colors.textSecondary },
  macroGrid: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.md },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  fieldLabel: { fontSize: FontSize.md, fontWeight: '600', color: Colors.text },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: { fontSize: 20, color: '#fff', fontWeight: '700', lineHeight: 24 },
  stepValue: { fontSize: FontSize.xl, fontWeight: '700', color: Colors.text, minWidth: 32, textAlign: 'center' },
  mealRow: { flexDirection: 'row', gap: Spacing.xs, marginBottom: Spacing.md, flexWrap: 'wrap' },
  mealChip: {
    flex: 1,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  mealChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  mealChipText: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.textSecondary },
  mealChipTextActive: { color: '#fff' },
  totalCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  totalTitle: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.textSecondary, marginBottom: Spacing.sm },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between' },
  addBtn: {
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.md,
    padding: Spacing.md + 2,
    alignItems: 'center',
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
  },
  addBtnText: { fontSize: FontSize.lg, fontWeight: '800', color: '#fff' },
});
