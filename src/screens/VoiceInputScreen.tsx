import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  ActivityIndicator, Alert, TextInput, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useCalStore } from '../store/useCalStore';
import { analyzeVoice } from '../services/claudeVoice';
import { Colors, MacroColors, FontSize, Spacing, BorderRadius } from '../constants/theme';
import type { FoodEntry, ScanResult, RootStackParamList } from '../types';
import { generateId } from '../utils/id';

type Phase = 'input' | 'processing' | 'results';
type Route = RouteProp<RootStackParamList, 'VoiceInput'>;

export default function VoiceInputScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation();
  const route = useRoute<Route>();
  const targetDate = route.params?.date;
  const { apiKey, addEntry } = useCalStore();

  const [phase, setPhase] = useState<Phase>('input');
  const [transcript, setTranscript] = useState('');
  const [edits, setEdits] = useState<ScanResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showMealName, setShowMealName] = useState(false);
  const [mealName, setMealName] = useState('');
  const inputRef = useRef<TextInput>(null);
  const mealNameRef = useRef<TextInput>(null);

  useEffect(() => {
    setTimeout(() => inputRef.current?.focus(), 80);
  }, []);

  const analyze = async () => {
    const text = transcript.trim();
    if (!text) { setError('Describe what you ate first.'); return; }
    if (!apiKey) { Alert.alert('API Key Required', 'Add your Claude API key in Settings.'); return; }
    setPhase('processing');
    setError(null);
    try {
      const items = await analyzeVoice(text, '', apiKey);
      if (items.length === 0) {
        setError('No food detected. Try something like "grilled chicken with rice".');
        setPhase('input');
      } else {
        setEdits(items.map((i) => ({ ...i })));
        setPhase('results');
        setShowMealName(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Analysis failed.');
      setPhase('input');
    }
  };

  const updateEdit = (index: number, field: keyof ScanResult, value: string) => {
    setEdits((prev) => prev.map((item, i) =>
      i !== index ? item : {
        ...item,
        [field]: ['calories', 'protein', 'carbs', 'fat'].includes(field as string)
          ? (parseInt(value, 10) || 0) : value,
      }
    ));
  };

  const buildEntries = (): FoodEntry[] =>
    edits.map((item) => ({
      id: generateId(),
      name: item.name,
      calories: item.calories,
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat,
      servingSize: 1,
      servingUnit: item.servingDescription,
      mealType: 'snack' as const,
      timestamp: new Date().toISOString(),
    }));

  const addAll = () => {
    buildEntries().forEach((entry) => addEntry(entry, targetDate));
    Alert.alert(
      'Added',
      `${edits.length} item${edits.length !== 1 ? 's' : ''} added to log.`,
      [{ text: 'Done', onPress: () => nav.goBack() }],
    );
  };

  const saveMeal = () => {
    const name = mealName.trim() || 'Meal';
    const ingredients = buildEntries();
    const totals = ingredients.reduce(
      (acc, e) => ({
        calories: acc.calories + e.calories,
        protein: acc.protein + e.protein,
        carbs: acc.carbs + e.carbs,
        fat: acc.fat + e.fat,
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 },
    );
    const meal: FoodEntry = {
      id: generateId(),
      name,
      ...totals,
      servingSize: 1,
      servingUnit: '1 serving',
      mealType: 'snack',
      timestamp: new Date().toISOString(),
      ingredients,
    };
    addEntry(meal, targetDate);
    Alert.alert('Saved', `"${name}" saved as one meal.`, [{ text: 'Done', onPress: () => nav.goBack() }]);
  };

  const openMealName = () => {
    setMealName('');
    setShowMealName(true);
    setTimeout(() => mealNameRef.current?.focus(), 80);
  };

  const reset = () => {
    setPhase('input');
    setEdits([]);
    setError(null);
    setShowMealName(false);
    setTimeout(() => inputRef.current?.focus(), 80);
  };

  const totalCals = edits.reduce((s, e) => s + e.calories, 0);

  return (
    <KeyboardAvoidingView
      style={[styles.root, { paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => nav.goBack()} style={styles.closeBtn}>
          <Ionicons name="chevron-down" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.title}>Voice</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {phase === 'input' && (
          <View style={styles.inputArea}>
            <TextInput
              ref={inputRef}
              style={styles.textBox}
              value={transcript}
              onChangeText={setTranscript}
              placeholder="Describe what you ate..."
              placeholderTextColor={Colors.textSecondary}
              multiline
              textAlignVertical="top"
              autoCorrect
              spellCheck
            />
            {error && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}
            <TouchableOpacity
              style={[styles.analyzeBtn, !transcript.trim() && styles.analyzeBtnDisabled]}
              onPress={analyze}
              activeOpacity={0.85}
              disabled={!transcript.trim()}
            >
              <Ionicons name="sparkles-outline" size={18} color="#fff" />
              <Text style={styles.analyzeBtnText}>Analyze</Text>
            </TouchableOpacity>
          </View>
        )}

        {phase === 'processing' && (
          <View style={styles.processingArea}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.processingText}>Analyzing...</Text>
          </View>
        )}

        {phase === 'results' && (
          <View>
            <View style={styles.resultsHeader}>
              <Text style={styles.resultsTitle}>
                {edits.length} item{edits.length !== 1 ? 's' : ''} · {totalCals} kcal
              </Text>
              <TouchableOpacity onPress={reset}>
                <Text style={styles.retryText}>Try again</Text>
              </TouchableOpacity>
            </View>

            {edits.map((item, index) => (
              <View key={index} style={styles.resultCard}>
                <TextInput
                  style={styles.itemName}
                  value={item.name}
                  onChangeText={(v) => updateEdit(index, 'name', v)}
                  placeholderTextColor={Colors.textSecondary}
                />
                <Text style={styles.serving}>{item.servingDescription}</Text>
                <View style={styles.macroRow}>
                  <MacroField label="Cal"  unit="kcal" value={String(item.calories)} color={Colors.primary}       onChange={(v) => updateEdit(index, 'calories', v)} />
                  <MacroField label="Pro"  unit="g"    value={String(item.protein)}  color={MacroColors.protein}  onChange={(v) => updateEdit(index, 'protein',  v)} />
                  <MacroField label="Carb" unit="g"    value={String(item.carbs)}    color={MacroColors.carbs}    onChange={(v) => updateEdit(index, 'carbs',    v)} />
                  <MacroField label="Fat"  unit="g"    value={String(item.fat)}      color={MacroColors.fat}      onChange={(v) => updateEdit(index, 'fat',      v)} />
                </View>
                <View style={styles.confidenceRow}>
                  <View style={[styles.confidenceDot, {
                    backgroundColor:
                      item.confidence === 'high'   ? Colors.primary :
                      item.confidence === 'medium' ? Colors.warning  : Colors.error,
                  }]} />
                  <Text style={styles.confidenceText}>{item.confidence} confidence</Text>
                </View>
              </View>
            ))}

            {/* Compact into meal name input */}
            {showMealName && (
              <View style={styles.mealNameCard}>
                <Text style={styles.mealNameLabel}>Meal name</Text>
                <TextInput
                  ref={mealNameRef}
                  style={styles.mealNameInput}
                  value={mealName}
                  onChangeText={setMealName}
                  placeholder="e.g. Yogurt Bowl"
                  placeholderTextColor={Colors.textSecondary}
                  returnKeyType="done"
                  onSubmitEditing={saveMeal}
                />
                <View style={styles.mealNameActions}>
                  <TouchableOpacity style={styles.mealNameCancel} onPress={() => setShowMealName(false)} activeOpacity={0.7}>
                    <Text style={styles.mealNameCancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.mealNameSave} onPress={saveMeal} activeOpacity={0.85}>
                    <Text style={styles.mealNameSaveText}>Save Meal</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {!showMealName && (
              <>
                <TouchableOpacity style={styles.addAllBtn} onPress={addAll}>
                  <Text style={styles.addAllText}>Add All Separately</Text>
                </TouchableOpacity>
                {edits.length > 1 && (
                  <TouchableOpacity style={styles.compactBtn} onPress={openMealName} activeOpacity={0.85}>
                    <Ionicons name="layers-outline" size={16} color={Colors.primary} />
                    <Text style={styles.compactText}>Save as One Meal</Text>
                  </TouchableOpacity>
                )}
              </>
            )}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function MacroField({ label, unit, value, onChange, color }: {
  label: string; unit: string; value: string; onChange: (v: string) => void; color: string;
}) {
  return (
    <View style={mf.wrap}>
      <Text style={mf.label}>{label}</Text>
      <TextInput
        style={[mf.input, { borderColor: color + '99' }]}
        value={value}
        onChangeText={onChange}
        keyboardType="numeric"
        selectTextOnFocus
        textAlign="center"
        placeholderTextColor={Colors.textSecondary}
      />
      <Text style={mf.unit}>{unit}</Text>
    </View>
  );
}

const mf = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center' },
  label: { fontSize: 10, fontWeight: '600', color: Colors.textSecondary, marginBottom: 3 },
  input: {
    fontSize: FontSize.md, fontWeight: '700', color: Colors.text,
    borderWidth: 1.5, borderRadius: BorderRadius.sm,
    paddingVertical: 6, width: '90%', textAlign: 'center',
  },
  unit: { fontSize: 10, color: Colors.textSecondary, marginTop: 2 },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border,
  },
  closeBtn: { padding: Spacing.xs },
  title: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.text },
  scroll: { paddingHorizontal: Spacing.md, paddingTop: Spacing.xxl },

  inputArea: { gap: Spacing.md },
  textBox: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    borderWidth: 1.5, borderColor: Colors.border,
    padding: Spacing.md,
    fontSize: FontSize.md, color: Colors.text, lineHeight: 24,
    minHeight: 140,
  },
  analyzeBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: Spacing.sm, backgroundColor: Colors.primary,
    borderRadius: BorderRadius.md, padding: Spacing.md,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4, shadowRadius: 10, elevation: 6,
  },
  analyzeBtnDisabled: { opacity: 0.45 },
  analyzeBtnText: { fontSize: FontSize.lg, fontWeight: '700', color: '#fff' },
  processingArea: { alignItems: 'center', paddingVertical: Spacing.xxl, gap: Spacing.md },
  processingText: { fontSize: FontSize.md, color: Colors.textSecondary },

  errorBox: {
    backgroundColor: Colors.error + '1A', borderRadius: BorderRadius.sm,
    padding: Spacing.md,
  },
  errorText: { fontSize: FontSize.sm, color: Colors.error, lineHeight: 18 },

  resultsHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: Spacing.md,
  },
  resultsTitle: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.text },
  retryText: { fontSize: FontSize.sm, color: Colors.primary, fontWeight: '600' },

  resultCard: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    padding: Spacing.md, marginBottom: Spacing.sm,
  },
  itemName: {
    fontSize: FontSize.md, fontWeight: '700', color: Colors.text,
    borderBottomWidth: 1, borderBottomColor: Colors.border,
    paddingBottom: 4, marginBottom: 4,
  },
  serving: { fontSize: FontSize.xs, color: Colors.textSecondary, marginBottom: Spacing.sm },
  macroRow: { flexDirection: 'row', gap: 4, marginBottom: Spacing.sm },
  confidenceRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  confidenceDot: { width: 7, height: 7, borderRadius: 4 },
  confidenceText: { fontSize: FontSize.xs, color: Colors.textSecondary },

  addAllBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.md,
    padding: Spacing.md, alignItems: 'center', marginTop: Spacing.sm,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 6,
  },
  addAllText: { color: '#fff', fontSize: FontSize.lg, fontWeight: '700' },

  compactBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: Spacing.sm, marginTop: Spacing.sm,
    borderWidth: 1.5, borderColor: Colors.primary,
    borderRadius: BorderRadius.md, padding: Spacing.md,
  },
  compactText: { fontSize: FontSize.md, fontWeight: '700', color: Colors.primary },

  mealNameCard: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    padding: Spacing.md, marginTop: Spacing.sm,
    borderWidth: 1.5, borderColor: Colors.primary + '55',
  },
  mealNameLabel: {
    fontSize: FontSize.xs, fontWeight: '700', color: Colors.textSecondary,
    letterSpacing: 0.5, marginBottom: 8,
  },
  mealNameInput: {
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.sm, borderWidth: 1.5, borderColor: Colors.border,
    paddingHorizontal: Spacing.md, paddingVertical: 11,
    fontSize: FontSize.md, color: Colors.text,
    marginBottom: Spacing.md,
  },
  mealNameActions: { flexDirection: 'row', gap: Spacing.sm },
  mealNameCancel: {
    flex: 1, paddingVertical: 11, alignItems: 'center',
    borderRadius: BorderRadius.sm, borderWidth: 1.5, borderColor: Colors.border,
  },
  mealNameCancelText: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.textSecondary },
  mealNameSave: {
    flex: 2, paddingVertical: 11, alignItems: 'center',
    borderRadius: BorderRadius.sm, backgroundColor: Colors.primary,
  },
  mealNameSaveText: { fontSize: FontSize.sm, fontWeight: '700', color: '#fff' },
});
