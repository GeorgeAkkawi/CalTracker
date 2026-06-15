import React, { useCallback, useState, useMemo, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert,
  Modal, TextInput, KeyboardAvoidingView, Platform, Animated, PanResponder, ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { useCalStore } from '../store/useCalStore';
import { analyzeVoice } from '../services/claudeVoice';
import { sumMacros } from '../utils/macros';
import { localDateStr } from '../utils/date';
import { Colors, MacroColors, FontSize, Spacing, BorderRadius, DisplayFont } from '../constants/theme';
import type { FoodEntry, RootStackParamList } from '../types';
import { generateId } from '../utils/id';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function buildWeekDays(weekOffset: number, selectedDate: string) {
  const now = new Date();
  const todayDow = now.getDay();
  const mondayOffset = todayDow === 0 ? -6 : 1 - todayDow;
  const monday = new Date(now);
  monday.setDate(now.getDate() + mondayOffset + weekOffset * 7);
  return DAY_LABELS.map((label, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const dateStr = localDateStr(d);
    const isFuture = dateStr > localDateStr();
    return {
      label,
      dayNum: d.getDate(),
      isToday: dateStr === localDateStr(),
      isSelected: dateStr === selectedDate,
      isFuture,
      dateStr,
    };
  });
}

function MacroRing({ label, consumed, target, color }: {
  label: string; consumed: number; target: number; color: string;
}) {
  const size = 84;
  const strokeWidth = 6;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = target > 0 ? Math.min(consumed / target, 1) : 0;
  const dashOffset = circumference * (1 - progress);
  const center = size / 2;

  return (
    <View style={ringStyles.wrap}>
      <View style={ringStyles.svgWrap}>
        <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
          <Circle cx={center} cy={center} r={radius} stroke={Colors.border} strokeWidth={strokeWidth} fill="none" />
          <Circle
            cx={center} cy={center} r={radius}
            stroke={color} strokeWidth={strokeWidth} fill="none"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            transform={`rotate(-90 ${center} ${center})`}
          />
        </Svg>
        <Text style={ringStyles.value}>{Math.round(consumed)}</Text>
        <Text style={ringStyles.target}>/{target}g</Text>
      </View>
      <Text style={ringStyles.label}>{label}</Text>
    </View>
  );
}

const ringStyles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center' },
  svgWrap: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center' },
  value: { fontSize: FontSize.md, fontWeight: '700', color: Colors.text },
  target: { fontSize: 9, color: Colors.textSecondary, marginTop: 1 },
  label: { fontSize: FontSize.xs, color: Colors.textSecondary, fontWeight: '600', marginTop: 8 },
});

function MacroTag({ label, value, unit, color }: {
  label: string; value: number; unit: string; color: string;
}) {
  return (
    <View style={[tagStyles.tag, { backgroundColor: color + '22' }]}>
      <Text style={[tagStyles.text, { color }]}>{label} {value}{unit}</Text>
    </View>
  );
}

const tagStyles = StyleSheet.create({
  tag: { borderRadius: BorderRadius.full, paddingHorizontal: 10, paddingVertical: 4, marginRight: 6 },
  text: { fontSize: FontSize.xs, fontWeight: '700' },
});

// ─── Edit Entry Modal ─────────────────────────────────────────────────────────

interface EditDraft {
  name: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
}

function EditEntryModal({
  entry,
  onSave,
  onClose,
  onDelete,
}: {
  entry: FoodEntry;
  onSave: (draft: EditDraft) => void;
  onClose: () => void;
  onDelete: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<EditDraft>({
    name: entry.name,
    calories: String(entry.calories),
    protein: String(entry.protein),
    carbs: String(entry.carbs),
    fat: String(entry.fat),
  });

  const set = (field: keyof EditDraft) => (val: string) =>
    setDraft((d) => ({ ...d, [field]: val }));

  return (
    <Modal visible animationType="slide" transparent={false}>
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: Colors.surface }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Header */}
        <View style={[modalStyles.header, { paddingTop: insets.top + Spacing.sm }]}>
          <TouchableOpacity onPress={onClose} style={modalStyles.headerBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close" size={22} color={Colors.text} />
          </TouchableOpacity>
          <Text style={modalStyles.headerTitle}>Edit Entry</Text>
          <View style={[modalStyles.headerBtn, { flexDirection: 'row', gap: 14, alignItems: 'center', justifyContent: 'flex-end' }]}>
            <TouchableOpacity onPress={onDelete} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="trash-outline" size={20} color={Colors.error} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => onSave(draft)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Text style={modalStyles.headerSave}>Save</Text>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={[modalStyles.content, { paddingBottom: insets.bottom + Spacing.xl }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={modalStyles.fieldLabel}>Name</Text>
          <TextInput
            style={modalStyles.nameInput}
            value={draft.name}
            onChangeText={set('name')}
            placeholderTextColor={Colors.textSecondary}
            returnKeyType="done"
          />

          <View style={modalStyles.macroGrid}>
            <View style={modalStyles.macroRow}>
              <MacroEditField label="Calories" unit="kcal" value={draft.calories} color={Colors.primary}      onChange={set('calories')} />
              <MacroEditField label="Protein"  unit="g"    value={draft.protein}  color={MacroColors.protein} onChange={set('protein')}  />
            </View>
            <View style={modalStyles.macroRow}>
              <MacroEditField label="Carbs" unit="g" value={draft.carbs} color={MacroColors.carbs} onChange={set('carbs')} />
              <MacroEditField label="Fat"   unit="g" value={draft.fat}   color={MacroColors.fat}   onChange={set('fat')}   />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function MacroEditField({
  label, unit, value, color, onChange,
}: {
  label: string; unit: string; value: string; color: string; onChange: (v: string) => void;
}) {
  return (
    <View style={mef.wrap}>
      <Text style={mef.label}>{label}</Text>
      <TextInput
        style={[mef.input, { borderColor: color + '99' }]}
        value={value}
        onChangeText={onChange}
        keyboardType="numeric"
        selectTextOnFocus
        textAlign="center"
        placeholderTextColor={Colors.textSecondary}
      />
      <Text style={mef.unit}>{unit}</Text>
    </View>
  );
}

const mef = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center' },
  label: { fontSize: FontSize.xs, fontWeight: '600', color: Colors.textSecondary, marginBottom: 8 },
  input: {
    fontSize: FontSize.xl, fontWeight: '700', color: Colors.text,
    borderWidth: 1.5, borderRadius: BorderRadius.sm,
    paddingVertical: 12, width: '100%', textAlign: 'center',
    backgroundColor: Colors.surfaceHigh,
  },
  unit: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 4 },
});

const modalStyles = StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.md, paddingBottom: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border,
  },
  headerBtn: { minWidth: 56, alignItems: 'flex-start' },
  headerTitle: {
    flex: 1, textAlign: 'center',
    fontSize: FontSize.md, fontWeight: '700', color: Colors.text, fontFamily: DisplayFont,
  },
  headerSave: { fontSize: FontSize.md, fontWeight: '700', color: Colors.primary },
  content: { padding: Spacing.lg },
  fieldLabel: { fontSize: FontSize.xs, fontWeight: '600', color: Colors.textSecondary, marginBottom: 6 },
  nameInput: {
    backgroundColor: Colors.surfaceHigh,
    borderRadius: BorderRadius.sm, borderWidth: 1.5, borderColor: Colors.border,
    paddingHorizontal: Spacing.md, paddingVertical: 14,
    fontSize: FontSize.lg, fontWeight: '600', color: Colors.text,
    marginBottom: Spacing.xl,
  },
  macroGrid: { gap: Spacing.lg },
  macroRow: { flexDirection: 'row', gap: Spacing.md },
});

// ─── Meal card (grouped entry) ────────────────────────────────────────────────

function MealCard({ entry, canDelete, onDelete, onEdit }: {
  entry: FoodEntry;
  canDelete: boolean;
  onDelete: () => void;
  onEdit: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={mealStyles.card}>
      <TouchableOpacity
        style={mealStyles.header}
        onPress={() => setExpanded((v) => !v)}
        activeOpacity={0.7}
      >
        <View style={mealStyles.headerLeft}>
          <Ionicons name="layers-outline" size={14} color={Colors.primary} style={{ marginRight: 5 }} />
          <Text style={mealStyles.name}>{entry.name}</Text>
        </View>
        <View style={mealStyles.headerRight}>
          <Text style={mealStyles.cal}>{entry.calories} kcal</Text>
          {canDelete && (
            <>
              <TouchableOpacity onPress={onEdit} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={{ marginLeft: 10 }}>
                <Ionicons name="pencil-outline" size={15} color={Colors.textSecondary} />
              </TouchableOpacity>
              <TouchableOpacity onPress={onDelete} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={{ marginLeft: 8 }}>
                <Ionicons name="trash-outline" size={15} color={Colors.error} />
              </TouchableOpacity>
            </>
          )}
          <Ionicons
            name={expanded ? 'chevron-up' : 'chevron-down'}
            size={15} color={Colors.textSecondary} style={{ marginLeft: 8 }}
          />
        </View>
      </TouchableOpacity>

      <View style={styles.entryTagRow}>
        <MacroTag label="P" value={entry.protein} unit="g" color={MacroColors.protein} />
        <MacroTag label="C" value={entry.carbs}   unit="g" color={MacroColors.carbs}   />
        <MacroTag label="F" value={entry.fat}     unit="g" color={MacroColors.fat}     />
      </View>

      {expanded && (
        <View style={mealStyles.ingredients}>
          {entry.ingredients!.map((ing, i) => (
            <View key={ing.id ?? i} style={mealStyles.ingredientRow}>
              <Text style={mealStyles.ingName}>{ing.name}</Text>
              <Text style={mealStyles.ingCal}>{ing.calories} kcal</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const mealStyles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    padding: Spacing.md, marginBottom: Spacing.sm,
    borderLeftWidth: 3, borderLeftColor: Colors.primary + '66',
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  headerLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  name: { fontSize: FontSize.md, fontWeight: '700', color: Colors.text, flex: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center' },
  cal: { fontSize: FontSize.md, fontWeight: '700', color: Colors.primary },
  ingredients: {
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
    gap: 6,
  },
  ingredientRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ingName: { fontSize: FontSize.sm, color: Colors.textSecondary, flex: 1 },
  ingCal: { fontSize: FontSize.sm, color: Colors.textSecondary, fontWeight: '600' },
});

// ─── Swipeable entry row ──────────────────────────────────────────────────────

const DELETE_W = 80;

function SwipeableEntry({
  canDelete, onPress, onDelete, children,
}: {
  canDelete: boolean;
  onPress: () => void;
  onDelete: () => void;
  children: React.ReactNode;
}) {
  const translateX = useRef(new Animated.Value(0)).current;
  const openRef = useRef(false);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        canDelete && Math.abs(g.dx) > Math.abs(g.dy) * 1.5 && Math.abs(g.dx) > 8,
      onPanResponderMove: (_, g) => {
        const base = openRef.current ? -DELETE_W : 0;
        translateX.setValue(Math.min(0, Math.max(base + g.dx, -DELETE_W)));
      },
      onPanResponderRelease: (_, g) => {
        const base = openRef.current ? -DELETE_W : 0;
        if (base + g.dx < -DELETE_W / 2) {
          Animated.spring(translateX, { toValue: -DELETE_W, useNativeDriver: true, bounciness: 4 }).start();
          openRef.current = true;
        } else {
          Animated.spring(translateX, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
          openRef.current = false;
        }
      },
    })
  ).current;

  const close = (cb?: () => void) => {
    Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start(cb ? () => cb() : undefined);
    openRef.current = false;
  };

  return (
    <View style={swipeStyles.container}>
      <View style={swipeStyles.backdrop}>
        <TouchableOpacity style={swipeStyles.deleteBtn} onPress={() => close(onDelete)} activeOpacity={0.85}>
          <Ionicons name="trash-outline" size={20} color="#fff" />
          <Text style={swipeStyles.deleteLabel}>Delete</Text>
        </TouchableOpacity>
      </View>
      <Animated.View style={{ transform: [{ translateX }] }} {...panResponder.panHandlers}>
        <TouchableOpacity
          style={[styles.entryCard, { marginBottom: 0 }]}
          onPress={() => { if (openRef.current) { close(); } else { onPress(); } }}
          activeOpacity={0.7}
        >
          {children}
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

const swipeStyles = StyleSheet.create({
  container: {
    marginBottom: Spacing.sm,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.error,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  deleteBtn: {
    width: DELETE_W,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: '100%' as unknown as number,
  },
  deleteLabel: { color: '#fff', fontSize: FontSize.xs, fontWeight: '700' },
});

// ─── Quick Add Edit Modal ─────────────────────────────────────────────────────

interface IngDraft {
  id: string;
  name: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
  servingSize: number;
  servingUnit: string;
  mealType: FoodEntry['mealType'];
}

function QuickAddEditModal({
  entry,
  date,
  onClose,
  isEdit = false,
  entryId,
}: {
  entry: FoodEntry;
  date: string;
  onClose: () => void;
  isEdit?: boolean;
  entryId?: string;
}) {
  const insets = useSafeAreaInsets();
  const { addEntry, updateEntry, apiKey } = useCalStore();
  const isMeal = (entry.ingredients?.length ?? 0) > 0;

  const [name, setName] = useState(entry.name);
  const [simpleFields, setSimpleFields] = useState({
    calories: String(entry.calories),
    protein: String(entry.protein),
    carbs: String(entry.carbs),
    fat: String(entry.fat),
  });
  const [ings, setIngs] = useState<IngDraft[]>(
    (entry.ingredients ?? []).map((i) => ({
      id: i.id,
      name: i.name,
      calories: String(i.calories),
      protein: String(i.protein),
      carbs: String(i.carbs),
      fat: String(i.fat),
      servingSize: i.servingSize,
      servingUnit: i.servingUnit,
      mealType: i.mealType,
    }))
  );

  const updateIng = (idx: number, field: keyof IngDraft, val: string) =>
    setIngs((prev) => prev.map((it, i) => (i === idx ? { ...it, [field]: val } : it)));

  const removeIng = (idx: number) =>
    setIngs((prev) => prev.filter((_, i) => i !== idx));

  const [newIngText, setNewIngText] = useState('');
  const [analyzingIng, setAnalyzingIng] = useState(false);
  const [ingInputVisible, setIngInputVisible] = useState(false);
  const newIngRef = useRef<TextInput>(null);

  const openIngInput = () => {
    setIngInputVisible(true);
    setTimeout(() => newIngRef.current?.focus(), 80);
  };

  const lookupIng = async () => {
    const text = newIngText.trim();
    if (!text || !apiKey) return;
    setAnalyzingIng(true);
    try {
      const items = await analyzeVoice(text, '', apiKey);
      setIngs((prev) => [
        ...prev,
        ...items.map((item) => ({
          id: generateId(),
          name: item.name,
          calories: String(item.calories),
          protein: String(item.protein),
          carbs: String(item.carbs),
          fat: String(item.fat),
          servingSize: 1,
          servingUnit: item.servingDescription,
          mealType: 'snack' as const,
        })),
      ]);
      setNewIngText('');
    } catch {
      // silently fail — user can try again
    } finally {
      setAnalyzingIng(false);
    }
  };

  const totalCals = isMeal
    ? ings.reduce((s, i) => s + (parseInt(i.calories, 10) || 0), 0)
    : parseInt(simpleFields.calories, 10) || 0;

  const log = () => {
    if (isMeal || ings.length > 0) {
      const parsedIngs: FoodEntry[] = ings.map((i) => ({
        id: i.id || generateId(),
        name: i.name || 'Ingredient',
        calories: parseInt(i.calories, 10) || 0,
        protein: parseFloat(i.protein) || 0,
        carbs: parseFloat(i.carbs) || 0,
        fat: parseFloat(i.fat) || 0,
        servingSize: i.servingSize,
        servingUnit: i.servingUnit,
        mealType: i.mealType,
        timestamp: new Date().toISOString(),
      }));
      const totals = parsedIngs.reduce(
        (acc, i) => ({
          calories: acc.calories + i.calories,
          protein: acc.protein + i.protein,
          carbs: acc.carbs + i.carbs,
          fat: acc.fat + i.fat,
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0 },
      );
      if (isEdit && entryId) {
        updateEntry(entryId, { name: name.trim() || entry.name, ...totals, ingredients: parsedIngs }, date);
      } else {
        addEntry(
          { id: generateId(), name: name.trim() || entry.name, ...totals, servingSize: 1, servingUnit: '1 serving', mealType: 'snack', timestamp: new Date().toISOString(), ingredients: parsedIngs },
          date,
        );
      }
    } else {
      const updates = {
        name: name.trim() || entry.name,
        calories: parseInt(simpleFields.calories, 10) || 0,
        protein: parseFloat(simpleFields.protein) || 0,
        carbs: parseFloat(simpleFields.carbs) || 0,
        fat: parseFloat(simpleFields.fat) || 0,
      };
      if (isEdit && entryId) {
        updateEntry(entryId, updates, date);
      } else {
        addEntry(
          { id: generateId(), ...updates, servingSize: entry.servingSize, servingUnit: entry.servingUnit, mealType: entry.mealType, timestamp: new Date().toISOString() },
          date,
        );
      }
    }
    onClose();
  };

  return (
    <Modal visible animationType="slide" transparent={false}>
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: Colors.surface }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={[qaStyles.header, { paddingTop: insets.top + Spacing.sm }]}>
          <TouchableOpacity onPress={onClose} style={qaStyles.headerBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close" size={22} color={Colors.text} />
          </TouchableOpacity>
          <Text style={qaStyles.headerTitle}>{isEdit ? 'Edit Entry' : (name || entry.name)}</Text>
          <TouchableOpacity onPress={log} style={[qaStyles.headerBtn, { alignItems: 'flex-end' }]} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={qaStyles.headerLog}>{isEdit ? 'Save' : `Log  ${totalCals} kcal`}</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={[qaStyles.content, { paddingBottom: insets.bottom + Spacing.xl }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Name */}
          <Text style={qaStyles.fieldLabel}>Name</Text>
          <TextInput
            style={qaStyles.nameInput}
            value={name}
            onChangeText={setName}
            placeholderTextColor={Colors.textSecondary}
            returnKeyType="done"
          />

          {isMeal ? (
            <>
              <Text style={qaStyles.fieldLabel}>Ingredients</Text>
              {ings.map((ing, idx) => (
                <View key={ing.id} style={qaStyles.ingCard}>
                  <View style={qaStyles.ingHeader}>
                    <TextInput
                      style={qaStyles.ingNameInput}
                      value={ing.name}
                      onChangeText={(v) => updateIng(idx, 'name', v)}
                      placeholder="Ingredient name"
                      placeholderTextColor={Colors.textSecondary}
                      returnKeyType="done"
                    />
                    <TouchableOpacity onPress={() => removeIng(idx)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                      <Ionicons name="close-circle-outline" size={18} color={Colors.textSecondary} />
                    </TouchableOpacity>
                  </View>
                  <View style={qaStyles.ingMacroRow}>
                    <IngMacroField label="Cal" unit="kcal" value={ing.calories} color={Colors.primary}     onChange={(v) => updateIng(idx, 'calories', v)} />
                    <IngMacroField label="Pro" unit="g"    value={ing.protein}  color={MacroColors.protein} onChange={(v) => updateIng(idx, 'protein',  v)} />
                    <IngMacroField label="Carb" unit="g"   value={ing.carbs}    color={MacroColors.carbs}   onChange={(v) => updateIng(idx, 'carbs',    v)} />
                    <IngMacroField label="Fat" unit="g"    value={ing.fat}      color={MacroColors.fat}     onChange={(v) => updateIng(idx, 'fat',      v)} />
                  </View>
                </View>
              ))}
              {ingInputVisible ? (
                <View style={qaStyles.newIngRow}>
                  <TextInput
                    ref={newIngRef}
                    style={qaStyles.newIngInput}
                    value={newIngText}
                    onChangeText={setNewIngText}
                    placeholder="e.g. 1 banana, 30g granola"
                    placeholderTextColor={Colors.textSecondary}
                    returnKeyType="done"
                    onSubmitEditing={lookupIng}
                    editable={!analyzingIng}
                  />
                  {analyzingIng ? (
                    <ActivityIndicator size="small" color={Colors.primary} style={{ marginLeft: 8 }} />
                  ) : (
                    <TouchableOpacity onPress={lookupIng} disabled={!newIngText.trim()} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={{ marginLeft: 8 }}>
                      <Ionicons name="arrow-up-circle" size={26} color={newIngText.trim() ? Colors.primary : Colors.border} />
                    </TouchableOpacity>
                  )}
                </View>
              ) : (
                <TouchableOpacity style={qaStyles.addIngBtn} onPress={openIngInput} activeOpacity={0.7}>
                  <Ionicons name="add-circle-outline" size={16} color={Colors.primary} />
                  <Text style={qaStyles.addIngText}>Add Ingredient</Text>
                </TouchableOpacity>
              )}
              <View style={qaStyles.totalRow}>
                <Text style={qaStyles.totalLabel}>Total</Text>
                <Text style={qaStyles.totalValue}>{totalCals} kcal</Text>
              </View>
            </>
          ) : (
            <View style={modalStyles.macroGrid}>
              <View style={modalStyles.macroRow}>
                <MacroEditField label="Calories" unit="kcal" value={simpleFields.calories} color={Colors.primary}      onChange={(v) => setSimpleFields((s) => ({ ...s, calories: v }))} />
                <MacroEditField label="Protein"  unit="g"    value={simpleFields.protein}  color={MacroColors.protein} onChange={(v) => setSimpleFields((s) => ({ ...s, protein:  v }))} />
              </View>
              <View style={modalStyles.macroRow}>
                <MacroEditField label="Carbs" unit="g" value={simpleFields.carbs} color={MacroColors.carbs} onChange={(v) => setSimpleFields((s) => ({ ...s, carbs: v }))} />
                <MacroEditField label="Fat"   unit="g" value={simpleFields.fat}   color={MacroColors.fat}   onChange={(v) => setSimpleFields((s) => ({ ...s, fat:   v }))} />
              </View>
            </View>
          )}

          <TouchableOpacity style={qaStyles.logBtn} onPress={log} activeOpacity={0.85}>
            <Text style={qaStyles.logBtnText}>{isEdit ? `Save Changes  ·  ${totalCals} kcal` : `Log  ·  ${totalCals} kcal`}</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function IngMacroField({ label, unit, value, color, onChange }: {
  label: string; unit: string; value: string; color: string; onChange: (v: string) => void;
}) {
  return (
    <View style={imf.wrap}>
      <Text style={imf.label}>{label}</Text>
      <TextInput
        style={[imf.input, { borderColor: color + '99' }]}
        value={value}
        onChangeText={onChange}
        keyboardType="numeric"
        selectTextOnFocus
        textAlign="center"
        placeholderTextColor={Colors.textSecondary}
      />
      <Text style={imf.unit}>{unit}</Text>
    </View>
  );
}

const imf = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center' },
  label: { fontSize: 9, fontWeight: '600', color: Colors.textSecondary, marginBottom: 3 },
  input: {
    fontSize: FontSize.sm, fontWeight: '700', color: Colors.text,
    borderWidth: 1.5, borderRadius: BorderRadius.sm,
    paddingVertical: 5, width: '90%', textAlign: 'center',
  },
  unit: { fontSize: 9, color: Colors.textSecondary, marginTop: 2 },
});

const qaStyles = StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.md, paddingBottom: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border,
  },
  headerBtn: { minWidth: 72, alignItems: 'flex-start' },
  headerTitle: {
    flex: 1, textAlign: 'center',
    fontSize: FontSize.md, fontWeight: '700', color: Colors.text, fontFamily: DisplayFont,
  },
  headerLog: { fontSize: FontSize.sm, fontWeight: '700', color: Colors.primary },
  content: { padding: Spacing.lg, gap: Spacing.sm },
  fieldLabel: { fontSize: FontSize.xs, fontWeight: '600', color: Colors.textSecondary, marginBottom: 2 },
  nameInput: {
    backgroundColor: Colors.surfaceHigh,
    borderRadius: BorderRadius.sm, borderWidth: 1.5, borderColor: Colors.border,
    paddingHorizontal: Spacing.md, paddingVertical: 14,
    fontSize: FontSize.lg, fontWeight: '600', color: Colors.text,
    marginBottom: Spacing.sm,
  },
  ingCard: {
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.sm,
    padding: Spacing.sm,
    marginBottom: Spacing.xs,
    borderWidth: 1, borderColor: Colors.border,
  },
  ingHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.xs },
  ingNameInput: {
    flex: 1, fontSize: FontSize.sm, fontWeight: '600', color: Colors.text,
    paddingVertical: 0, marginRight: 6,
  },
  ingMacroRow: { flexDirection: 'row', gap: 4 },
  addIngBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingVertical: Spacing.sm, marginBottom: Spacing.xs,
  },
  addIngText: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.primary },
  newIngRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.sm, borderWidth: 1.5, borderColor: Colors.primary + '66',
    paddingHorizontal: Spacing.sm, paddingVertical: 6,
    marginBottom: Spacing.xs,
  },
  newIngInput: {
    flex: 1, fontSize: FontSize.sm, color: Colors.text, paddingVertical: 4,
  },
  totalRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingTop: Spacing.sm, marginTop: Spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border,
  },
  totalLabel: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.textSecondary },
  totalValue: { fontSize: FontSize.md, fontWeight: '700', color: Colors.primary },
  logBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.md,
    padding: Spacing.md, alignItems: 'center', marginTop: Spacing.lg,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35, shadowRadius: 10, elevation: 6,
  },
  logBtnText: { color: '#fff', fontSize: FontSize.lg, fontWeight: '700' },
});

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const { getLog, targets, addEntry, removeEntry, updateEntry, logs, weightLogs, addWeightLog } = useCalStore();

  const todayStr = localDateStr();
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [editingEntry, setEditingEntry] = useState<FoodEntry | null>(null);
  const [quickAddEntry, setQuickAddEntry] = useState<FoodEntry | null>(null);
  const [editingLogEntry, setEditingLogEntry] = useState<FoodEntry | null>(null);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showWeightModal, setShowWeightModal] = useState(false);
  const [weightDraft, setWeightDraft] = useState('');

  const [, forceUpdate] = React.useReducer((x: number) => x + 1, 0);
  useFocusEffect(useCallback(() => { forceUpdate(); }, []));

  const weekDays = useMemo(() => buildWeekDays(weekOffset, selectedDate), [weekOffset, selectedDate]);
  const canGoForward = weekOffset < 0;

  const frequentEntries = useMemo(() => {
    const freq: Record<string, { count: number; entry: FoodEntry; lastDate: string }> = {};
    for (const [date, log] of Object.entries(logs)) {
      for (const entry of log.entries) {
        const key = entry.name.toLowerCase();
        const existing = freq[key];
        if (!existing) {
          freq[key] = { count: 1, entry, lastDate: date };
        } else {
          freq[key].count += 1;
          if (date > existing.lastDate) {
            freq[key].entry = entry;
            freq[key].lastDate = date;
          }
        }
      }
    }
    return Object.values(freq)
      .filter((v) => v.count >= 2)
      .sort((a, b) => b.count - a.count || b.lastDate.localeCompare(a.lastDate))
      .slice(0, 8)
      .map((v) => v.entry);
  }, [logs]);

  const selectedLog = selectedDate === todayStr
    ? getLog()
    : (logs[selectedDate] ?? { entries: [] as FoodEntry[], date: selectedDate });
  const consumed = sumMacros(selectedLog.entries);
  const overBudget = consumed.calories > targets.calories;
  const remaining = Math.max(targets.calories - consumed.calories, 0);
  const viewingToday = selectedDate === todayStr;
  const canAddFood = selectedDate <= todayStr;

  const handleDayPress = (day: ReturnType<typeof buildWeekDays>[0]) => {
    if (day.isFuture) return;
    setSelectedDate(day.dateStr);
  };

  const handleDelete = (entry: FoodEntry) => {
    Alert.alert('Remove entry', `Remove "${entry.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => removeEntry(entry.id, selectedDate) },
    ]);
  };

  const selectedWeight = weightLogs[selectedDate] ?? null;

  const openWeightModal = () => {
    setWeightDraft(selectedWeight ? String(selectedWeight) : '');
    setShowWeightModal(true);
  };

  const saveWeight = () => {
    const val = parseFloat(weightDraft);
    if (!val || val <= 0) return;
    addWeightLog(val, selectedDate);
    setShowWeightModal(false);
    setWeightDraft('');
  };

  const handleSaveEdit = (draft: EditDraft) => {
    if (!editingEntry) return;
    updateEntry(editingEntry.id, {
      name: draft.name.trim() || editingEntry.name,
      calories: parseInt(draft.calories, 10) || 0,
      protein: parseFloat(draft.protein) || 0,
      carbs: parseFloat(draft.carbs) || 0,
      fat: parseFloat(draft.fat) || 0,
    }, selectedDate);
    setEditingEntry(null);
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>

        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.appName}>Mizan AI</Text>
          {!viewingToday ? (
            <TouchableOpacity
              style={styles.todayPill}
              onPress={() => { setSelectedDate(todayStr); setWeekOffset(0); }}
            >
              <Text style={styles.todayPillText}>Today</Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.dateText}>
              {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
            </Text>
          )}
        </View>

        {!viewingToday && (
          <Text style={styles.viewingLabel}>
            {new Date(selectedDate + 'T12:00:00').toLocaleDateString('en-US', {
              weekday: 'long', month: 'long', day: 'numeric',
            })}
          </Text>
        )}

        {/* Week strip with navigation */}
        <View style={styles.weekStrip}>
          <TouchableOpacity onPress={() => setWeekOffset(o => o - 1)} style={styles.weekArrow}>
            <Ionicons name="chevron-back" size={16} color={Colors.primary} />
          </TouchableOpacity>

          {weekDays.map((day) => (
            <TouchableOpacity
              key={day.label}
              style={[
                styles.dayCell,
                day.isSelected && styles.dayCellSelected,
                day.isToday && !day.isSelected && styles.dayCellToday,
                day.isFuture && styles.dayCellFuture,
              ]}
              onPress={() => handleDayPress(day)}
              activeOpacity={day.isFuture ? 1 : 0.7}
              disabled={day.isFuture}
            >
              <Text style={[
                styles.dayLabel,
                day.isSelected && styles.dayLabelSelected,
                day.isToday && !day.isSelected && { color: Colors.primary },
              ]}>
                {day.label}
              </Text>
              <Text style={[
                styles.dayNum,
                day.isSelected && styles.dayNumSelected,
                day.isToday && !day.isSelected && { color: Colors.primary },
                day.isFuture && { color: Colors.border },
              ]}>
                {day.dayNum}
              </Text>
              {(logs[day.dateStr]?.entries.length ?? 0) > 0 && !day.isSelected && (
                <View style={styles.dataDot} />
              )}
            </TouchableOpacity>
          ))}

          <TouchableOpacity
            onPress={() => canGoForward && setWeekOffset(o => Math.min(o + 1, 0))}
            style={styles.weekArrow}
            disabled={!canGoForward}
          >
            <Ionicons name="chevron-forward" size={16} color={canGoForward ? Colors.primary : Colors.border} />
          </TouchableOpacity>
        </View>

        {/* Calorie display */}
        <View style={styles.calorieSection}>
          <View style={styles.calorieRow}>
            <Ionicons name="flame-outline" size={28} color={Colors.primary} />
            <Text style={styles.calorieNumber}>{consumed.calories.toLocaleString()}</Text>
          </View>
          <Text style={styles.calorieLabel}>cal eaten</Text>
          <Text style={[styles.calorieSub, overBudget && styles.calorieSubOver]}>
            {overBudget
              ? `${(consumed.calories - targets.calories).toLocaleString()} cal over budget`
              : `${remaining.toLocaleString()} cal remaining`}
          </Text>
          <Text style={styles.calorieGoal}>Goal: {targets.calories.toLocaleString()} cal</Text>
        </View>

        {/* Macro rings */}
        <View style={styles.macroCard}>
          <MacroRing label="Protein" consumed={consumed.protein} target={targets.protein} color={MacroColors.protein} />
          <MacroRing label="Carbs"   consumed={consumed.carbs}   target={targets.carbs}   color={MacroColors.carbs}   />
          <MacroRing label="Fat"     consumed={consumed.fat}     target={targets.fat}     color={MacroColors.fat}     />
        </View>

        {/* Weight for selected day */}
        <TouchableOpacity style={styles.weightRow} onPress={openWeightModal} activeOpacity={0.8}>
          <View style={styles.weightLeft}>
            <Text style={styles.weightLabel}>WEIGHT LOG</Text>
            {selectedWeight ? (
              <Text style={styles.weightValue}>
                {selectedWeight} <Text style={styles.weightUnit}>lbs</Text>
              </Text>
            ) : (
              <Text style={styles.weightNone}>No weight logged</Text>
            )}
          </View>
          <Text style={styles.weightAction}>{selectedWeight ? 'Update' : 'Log Weight'}</Text>
        </TouchableOpacity>

        {/* Quick Add — frequent entries */}
        {canAddFood && frequentEntries.length > 0 && (
          <View style={styles.frequentSection}>
            <Text style={styles.sectionTitle}>Quick Add</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.frequentScroll}
            >
              {frequentEntries.map((entry) => (
                <TouchableOpacity
                  key={entry.id}
                  style={styles.frequentChip}
                  onPress={() => setQuickAddEntry(entry)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.frequentName} numberOfLines={1}>{entry.name}</Text>
                  <Text style={styles.frequentCal}>{entry.calories} kcal</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Food entries */}
        {selectedLog.entries.length > 0 ? (
          <View style={styles.entriesSection}>
            <Text style={styles.sectionTitle}>
              {viewingToday ? "Today's log" : 'Logged meals'}
            </Text>
            {[...selectedLog.entries].reverse().map((entry) =>
              entry.ingredients?.length ? (
                <MealCard
                  key={entry.id}
                  entry={entry}
                  canDelete={canAddFood}
                  onDelete={() => handleDelete(entry)}
                  onEdit={() => setEditingLogEntry(entry)}
                />
              ) : (
                <SwipeableEntry
                  key={entry.id}
                  canDelete={canAddFood}
                  onPress={() => setEditingEntry(entry)}
                  onDelete={() => handleDelete(entry)}
                >
                  <View style={styles.entryTop}>
                    <Text style={styles.entryName}>{entry.name}</Text>
                    <View style={styles.entryRight}>
                      <Text style={styles.entryCal}>{entry.calories} kcal</Text>
                      <Ionicons name="pencil-outline" size={13} color={Colors.textSecondary} style={{ marginLeft: 6 }} />
                      {canAddFood && (
                        <TouchableOpacity
                          onPress={() => handleDelete(entry)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          style={{ marginLeft: 10 }}
                        >
                          <Ionicons name="trash-outline" size={15} color={Colors.error} />
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                  <View style={styles.entryTagRow}>
                    <MacroTag label="P" value={entry.protein} unit="g" color={MacroColors.protein} />
                    <MacroTag label="C" value={entry.carbs}   unit="g" color={MacroColors.carbs}   />
                    <MacroTag label="F" value={entry.fat}     unit="g" color={MacroColors.fat}     />
                  </View>
                </SwipeableEntry>
              )
            )}
          </View>
        ) : (
          <View style={styles.emptyState}>
            <Ionicons name="restaurant-outline" size={44} color={Colors.border} />
            <Text style={styles.emptyText}>
              {viewingToday ? 'No food logged yet' : 'Nothing logged this day'}
            </Text>
            <Text style={styles.emptySub}>
              {canAddFood ? 'Tap + to scan food or add by voice' : 'No entries for this day'}
            </Text>
          </View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Plus FAB + speed dial */}
      {canAddFood && (
        <>
          {showAddMenu && (
            <TouchableOpacity
              style={StyleSheet.absoluteFillObject as object}
              activeOpacity={1}
              onPress={() => setShowAddMenu(false)}
            />
          )}
          {showAddMenu && (
            <View style={[styles.addMenu, { bottom: insets.bottom + 88 }]}>
              <TouchableOpacity
                style={styles.addMenuItem}
                onPress={() => { setShowAddMenu(false); nav.navigate('VoiceInput', { date: selectedDate }); }}
              >
                <Ionicons name="mic-outline" size={18} color={Colors.primary} />
                <Text style={styles.addMenuText}>Voice</Text>
              </TouchableOpacity>
              <View style={styles.addMenuDivider} />
              <TouchableOpacity
                style={styles.addMenuItem}
                onPress={() => { setShowAddMenu(false); nav.navigate('Camera', { date: selectedDate }); }}
              >
                <Ionicons name="camera-outline" size={18} color={Colors.primary} />
                <Text style={styles.addMenuText}>Scan Food</Text>
              </TouchableOpacity>
            </View>
          )}
          <TouchableOpacity
            style={[styles.plusFab, { bottom: insets.bottom + 20 }]}
            onPress={() => setShowAddMenu((v) => !v)}
            activeOpacity={0.85}
          >
            <Ionicons name={showAddMenu ? 'close' : 'add'} size={30} color="#fff" />
          </TouchableOpacity>
        </>
      )}

      {/* Quick Add edit modal */}
      {quickAddEntry && (
        <QuickAddEditModal
          entry={quickAddEntry}
          date={selectedDate}
          onClose={() => setQuickAddEntry(null)}
        />
      )}

      {/* Edit existing logged meal modal */}
      {editingLogEntry && (
        <QuickAddEditModal
          entry={editingLogEntry}
          date={selectedDate}
          isEdit
          entryId={editingLogEntry.id}
          onClose={() => setEditingLogEntry(null)}
        />
      )}

      {/* Edit modal */}
      {editingEntry && (
        <EditEntryModal
          entry={editingEntry}
          onSave={handleSaveEdit}
          onClose={() => setEditingEntry(null)}
          onDelete={() => {
            const entry = editingEntry;
            setEditingEntry(null);
            Alert.alert('Remove entry', `Remove "${entry.name}"?`, [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Remove', style: 'destructive', onPress: () => removeEntry(entry.id, selectedDate) },
            ]);
          }}
        />
      )}

      {/* Weight log modal */}
      <Modal visible={showWeightModal} transparent animationType="fade" onRequestClose={() => setShowWeightModal(false)}>
        <View style={wm.overlay}>
          <TouchableOpacity style={StyleSheet.absoluteFillObject as object} activeOpacity={1} onPress={() => setShowWeightModal(false)} />
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={wm.kav}>
            <ScrollView scrollEnabled={false} keyboardShouldPersistTaps="always">
              <View style={wm.card}>
                <Text style={wm.eyebrow}>WEIGHT</Text>
                <Text style={wm.dateLabel}>
                  {selectedDate === todayStr ? 'Today' :
                    new Date(selectedDate + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
                </Text>
                <View style={wm.valueRow}>
                  <TextInput
                    style={wm.input}
                    value={weightDraft}
                    onChangeText={setWeightDraft}
                    keyboardType="decimal-pad"
                    placeholder="—"
                    placeholderTextColor={Colors.border}
                    autoFocus
                    selectionColor={Colors.primary}
                    returnKeyType="done"
                    onSubmitEditing={saveWeight}
                  />
                  <Text style={wm.unit}>lbs</Text>
                </View>
                <View style={wm.divider} />
                <TouchableOpacity style={wm.saveBtn} onPress={saveWeight} activeOpacity={0.85}>
                  <Text style={wm.saveBtnText}>Save</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setShowWeightModal(false)} activeOpacity={0.6} style={wm.cancelLink}>
                  <Text style={wm.cancelText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  scroll: { paddingHorizontal: Spacing.md },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xs,
  },
  appName: {
    fontSize: FontSize.xxl,
    fontWeight: '700',
    color: Colors.text,
    letterSpacing: 0.5,
    fontFamily: DisplayFont,
  },
  dateText: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  todayPill: {
    backgroundColor: Colors.primary + '20',
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: Colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  todayPillText: { fontSize: FontSize.xs, fontWeight: '700', color: Colors.primary },
  viewingLabel: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
  },

  weekStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.xs,
    paddingHorizontal: 2,
    marginBottom: Spacing.lg,
  },
  weekArrow: { paddingHorizontal: 6, paddingVertical: 8 },
  dayCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: BorderRadius.sm,
  },
  dayCellSelected: { backgroundColor: Colors.primary },
  dayCellToday: { borderWidth: 1, borderColor: Colors.primary },
  dayCellFuture: { opacity: 0.3 },
  dayLabel: {
    fontSize: 9,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  dayLabelSelected: { color: 'rgba(243,248,252,0.7)' },
  dayNum: { fontSize: FontSize.sm, fontWeight: '700', color: Colors.text },
  dayNumSelected: { color: '#fff' },
  dataDot: {
    width: 4, height: 4,
    borderRadius: 2,
    backgroundColor: Colors.primary,
    marginTop: 3,
  },

  calorieSection: {
    alignItems: 'center',
    paddingVertical: Spacing.lg,
  },
  calorieRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  calorieNumber: {
    fontSize: 58,
    fontWeight: '700',
    color: Colors.text,
    letterSpacing: -2,
    lineHeight: 64,
    fontFamily: DisplayFont,
  },
  calorieLabel: {
    fontSize: FontSize.lg,
    color: Colors.textSecondary,
    fontWeight: '400',
    marginTop: 2,
  },
  calorieSub: {
    fontSize: FontSize.md,
    color: Colors.primary,
    fontWeight: '600',
    marginTop: 8,
  },
  calorieSubOver: { color: Colors.error },
  calorieGoal: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    marginTop: 4,
  },

  macroCard: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.lg,
  },

  frequentSection: { marginBottom: Spacing.md },
  frequentScroll: { paddingBottom: 2 },
  frequentChip: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    marginRight: Spacing.sm,
    minWidth: 90,
    maxWidth: 160,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  frequentName: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.text, marginBottom: 2 },
  frequentCal: { fontSize: FontSize.xs, color: Colors.primary, fontWeight: '700' },

  entriesSection: { marginBottom: Spacing.sm },
  sectionTitle: {
    fontSize: FontSize.md,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
    letterSpacing: 0.3,
  },
  entryCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  entryTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  entryRight: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  entryName: {
    flex: 1,
    fontSize: FontSize.md,
    fontWeight: '600',
    color: Colors.text,
    marginRight: Spacing.sm,
    flexWrap: 'wrap',
  },
  entryCal: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.primary,
  },
  entryTagRow: { flexDirection: 'row' },

  emptyState: {
    alignItems: 'center',
    paddingVertical: Spacing.xxl,
    gap: Spacing.sm,
  },
  emptyText: {
    fontSize: FontSize.lg,
    fontWeight: '600',
    color: Colors.textSecondary,
    fontFamily: DisplayFont,
  },
  emptySub: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
  },

  weightRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm + 2,
    marginBottom: Spacing.md,
  },
  weightLeft: { flex: 1 },
  weightLabel: { fontSize: 9, fontWeight: '800', letterSpacing: 1.5, color: Colors.textSecondary, marginBottom: 2 },
  weightValue: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.text },
  weightUnit: { fontSize: FontSize.sm, fontWeight: '400', color: Colors.textSecondary },
  weightNone: { fontSize: FontSize.sm, color: Colors.textSecondary, fontStyle: 'italic' },
  weightAction: { fontSize: FontSize.sm, fontWeight: '700', color: Colors.primary },

  plusFab: {
    position: 'absolute', alignSelf: 'center', left: '50%', marginLeft: -28,
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: Colors.primary,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4, shadowRadius: 14, elevation: 10,
  },
  addMenu: {
    position: 'absolute', alignSelf: 'center', left: '50%',
    width: 160, marginLeft: -80,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12, shadowRadius: 16, elevation: 12,
    overflow: 'hidden',
  },
  addMenuItem: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: Spacing.md, paddingVertical: 14, gap: Spacing.sm,
  },
  addMenuText: { fontSize: FontSize.md, fontWeight: '600', color: Colors.text },
  addMenuDivider: { height: StyleSheet.hairlineWidth, backgroundColor: Colors.border, marginHorizontal: Spacing.sm },
});

const wm = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.35)' },
  kav: { width: '100%', paddingHorizontal: Spacing.xl },
  card: {
    backgroundColor: Colors.surface, borderRadius: 20,
    paddingHorizontal: Spacing.xl, paddingTop: Spacing.xl, paddingBottom: Spacing.lg,
    shadowColor: '#000', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.18, shadowRadius: 24, elevation: 16,
  },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 2, color: Colors.primary, textAlign: 'center', marginBottom: 4 },
  dateLabel: { fontSize: FontSize.sm, color: Colors.textSecondary, textAlign: 'center', marginBottom: Spacing.lg },
  valueRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 6 },
  input: { fontSize: 52, fontWeight: '300', color: Colors.text, fontFamily: DisplayFont, minWidth: 120, textAlign: 'right', padding: 0 },
  unit: { fontSize: FontSize.lg, fontWeight: '300', color: Colors.textSecondary, paddingBottom: 8 },
  divider: { height: 1, backgroundColor: Colors.border, marginVertical: Spacing.lg },
  saveBtn: { paddingVertical: Spacing.md, borderRadius: BorderRadius.md, alignItems: 'center', backgroundColor: Colors.primary, marginBottom: Spacing.sm },
  saveBtnText: { fontSize: FontSize.md, fontWeight: '700', color: '#fff', letterSpacing: 0.3 },
  cancelLink: { alignItems: 'center', paddingVertical: Spacing.sm },
  cancelText: { fontSize: FontSize.sm, color: Colors.textSecondary },
});
