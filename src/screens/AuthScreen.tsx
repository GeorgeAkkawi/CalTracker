import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator, ScrollView, Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';
import { FontSize, Spacing } from '../constants/theme';

type Mode = 'signin' | 'signup';

export default function AuthScreen() {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    const trimEmail = email.trim().toLowerCase();
    if (!trimEmail || !password) { setError('Please enter your email and password.'); return; }
    if (password.length < 6) { setError('Password must be at least 6 characters.'); return; }

    setLoading(true);
    try {
      if (mode === 'signup') {
        const { error: err } = await supabase.auth.signUp({ email: trimEmail, password });
        if (err) throw err;
        setMode('signin');
        setError(null);
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email: trimEmail, password });
        if (err) throw err;
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Something went wrong.';
      setError(msg.replace('AuthApiError: ', ''));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + Spacing.xl }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Icon */}
        <View style={styles.iconWrap}>
          <Ionicons name="log-in-outline" size={28} color="#1A1A1C" />
        </View>

        {/* Title */}
        <Text style={styles.title}>
          {mode === 'signin' ? 'Sign in with email' : 'Create your account'}
        </Text>
        <Text style={styles.subtitle}>
          {mode === 'signin'
            ? 'Welcome back. Sign in to continue.'
            : 'Start tracking your nutrition today.'}
        </Text>

        {/* Error */}
        {error && (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={15} color="#EF5350" />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {/* Email field */}
        <View style={styles.inputWrap}>
          <Ionicons name="mail-outline" size={18} color="#9898A0" style={styles.inputIcon} />
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="Email"
            placeholderTextColor="#9898A0"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
          />
        </View>

        {/* Password field */}
        <View style={styles.inputWrap}>
          <Ionicons name="lock-closed-outline" size={18} color="#9898A0" style={styles.inputIcon} />
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="Password"
            placeholderTextColor="#9898A0"
            secureTextEntry={!showPassword}
            returnKeyType="done"
            onSubmitEditing={submit}
          />
          <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn} activeOpacity={0.7}>
            <Ionicons name={showPassword ? 'eye-outline' : 'eye-off-outline'} size={18} color="#9898A0" />
          </TouchableOpacity>
        </View>

        {/* Forgot password */}
        {mode === 'signin' && (
          <TouchableOpacity
            style={styles.forgotRow}
            onPress={async () => {
              if (!email.trim()) { setError('Enter your email above first.'); return; }
              await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase());
              Alert.alert('Check your email', 'If an account exists, a reset link has been sent.');
            }}
          >
            <Text style={styles.forgotText}>Forgot password?</Text>
          </TouchableOpacity>
        )}

        {/* Submit */}
        <TouchableOpacity
          style={[styles.btn, loading && styles.btnDisabled]}
          onPress={submit}
          activeOpacity={0.88}
          disabled={loading}
        >
          {loading
            ? <ActivityIndicator color="#fff" />
            : <Text style={styles.btnText}>{mode === 'signin' ? 'Get Started' : 'Create Account'}</Text>}
        </TouchableOpacity>

        {/* Toggle mode */}
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>
            {mode === 'signin' ? "Don't have an account?" : 'Already have an account?'}
          </Text>
          <TouchableOpacity
            onPress={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(null); }}
            activeOpacity={0.7}
          >
            <Text style={styles.switchLink}>
              {mode === 'signin' ? ' Sign Up' : ' Sign In'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#EEF4FB' },
  scroll: { flexGrow: 1, paddingHorizontal: Spacing.lg, alignItems: 'center' },

  iconWrap: {
    width: 60, height: 60, borderRadius: 16,
    backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
    marginBottom: Spacing.lg,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08, shadowRadius: 8, elevation: 3,
  },

  title: {
    fontSize: FontSize.xxl, fontWeight: '700', color: '#1A1A1C',
    textAlign: 'center', marginBottom: Spacing.xs,
  },
  subtitle: {
    fontSize: FontSize.sm, color: '#6E6E76',
    textAlign: 'center', marginBottom: Spacing.xl,
    lineHeight: 20,
  },

  errorBox: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#FDECEA', borderRadius: 10,
    paddingHorizontal: Spacing.md, paddingVertical: 10,
    marginBottom: Spacing.md, width: '100%',
  },
  errorText: { fontSize: FontSize.sm, color: '#EF5350', flex: 1, lineHeight: 18 },

  inputWrap: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    marginBottom: Spacing.sm,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04, shadowRadius: 4, elevation: 1,
  },
  inputIcon: { marginLeft: 14 },
  input: {
    flex: 1, paddingVertical: 15, paddingHorizontal: 10,
    fontSize: FontSize.md, color: '#1A1A1C',
  },
  eyeBtn: { padding: 14 },

  forgotRow: { alignSelf: 'flex-end', marginBottom: Spacing.lg, marginTop: 2 },
  forgotText: { fontSize: FontSize.sm, color: '#6E6E76', fontWeight: '500' },

  btn: {
    width: '100%', backgroundColor: '#1A1A1C',
    borderRadius: 999, paddingVertical: 16,
    alignItems: 'center', marginTop: Spacing.sm,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18, shadowRadius: 10, elevation: 5,
  },
  btnDisabled: { opacity: 0.55 },
  btnText: { color: '#fff', fontSize: FontSize.md, fontWeight: '700', letterSpacing: 0.2 },

  switchRow: { flexDirection: 'row', alignItems: 'center', marginTop: Spacing.xs },
  switchLabel: { fontSize: FontSize.sm, color: '#6E6E76' },
  switchLink: { fontSize: FontSize.sm, fontWeight: '700', color: '#1A1A1C' },
});
