import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  Alert, ActivityIndicator, Image, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { analyzeFood } from '../services/claudeVision';
import { useCalStore } from '../store/useCalStore';
import { Colors, FontSize, Spacing, BorderRadius } from '../constants/theme';
import type { RootStackParamList } from '../types';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Route = RouteProp<RootStackParamList, 'Camera'>;

// ─── Web version ─────────────────────────────────────────────────────────────
// Uses a plain HTML <label> wrapping <input type="file">.
// Clicking a <label> opens its file input natively in the browser — no JS
// .click() call, no user-activation window to lose.
function CameraScreenWeb() {
  const nav = useNavigation<Nav>();
  const route = useRoute<Route>();
  const targetDate = route.params?.date;
  const apiKey = useCalStore((s) => s.apiKey);
  const [scanning, setScanning] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastScanRef = React.useRef(0);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (Date.now() - lastScanRef.current < 5000) return;

    if (!apiKey) {
      setError('No API key — go to Settings and enter your Claude API key.');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = async () => {
      const dataUrl = reader.result as string;
      const base64 = dataUrl.split(',')[1];
      setPreview(dataUrl);
      setScanning(true);
      setError(null);
      lastScanRef.current = Date.now();
      try {
        const result = await analyzeFood(base64, file.type || 'image/jpeg', apiKey);
        (nav as Nav).replace('ScanResult', { result, imageUri: dataUrl, date: targetDate });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Scan failed — please try again.');
        setScanning(false);
        setPreview(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const G = '#3F93B8';
  const root: React.CSSProperties   = { display:'flex', flexDirection:'column', minHeight:'100vh', backgroundColor:'#0D0D0D', fontFamily:'system-ui,sans-serif' };
  const hdr: React.CSSProperties    = { display:'flex', alignItems:'center', justifyContent:'space-between', padding:'16px 20px', borderBottom:'1px solid #2A2A2A' };
  const closeBtn: React.CSSProperties = { width:40, height:40, border:'none', background:'none', fontSize:20, cursor:'pointer', color:'#7A7A7A' };
  const body: React.CSSProperties   = { flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'space-between', padding:'40px 24px 48px' };
  const circle: React.CSSProperties = { width:96, height:96, borderRadius:48, backgroundColor:G+'22', display:'flex', alignItems:'center', justifyContent:'center', marginBottom:16, fontSize:42 };
  const headline: React.CSSProperties = { fontSize:26, fontWeight:800, color:'#FFFFFF', margin:'0 0 10px', textAlign:'center' };
  const sub: React.CSSProperties    = { fontSize:15, color:'#7A7A7A', lineHeight:'1.6', maxWidth:340, margin:0, textAlign:'center' };
  const errBox: React.CSSProperties = { background:'rgba(239,83,80,0.15)', color:'#EF5350', borderRadius:10, padding:'12px 16px', fontSize:14, maxWidth:360, textAlign:'center', width:'100%', boxSizing:'border-box' };
  const pickBtn: React.CSSProperties = {
    display:'flex', alignItems:'center', justifyContent:'center', gap:10,
    padding:'18px 32px', borderRadius:14, cursor:'pointer',
    backgroundColor:'#1A1A1A', border:'2px solid #2A2A2A',
    fontSize:16, fontWeight:600, color:'#FFFFFF',
    width:'100%', maxWidth:380, boxSizing:'border-box', userSelect:'none',
  };
  const tip: React.CSSProperties    = { fontSize:13, color:'#7A7A7A', textAlign:'center', margin:0 };
  const scanWrap: React.CSSProperties = { flex:1, position:'relative', display:'flex', flexDirection:'column', width:'100%' };
  const imgStyle: React.CSSProperties = { width:'100%', flex:1, objectFit:'cover' };
  const overlay: React.CSSProperties = { position:'absolute', inset:0, backgroundColor:'rgba(0,0,0,0.55)', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:16 };
  const scanTxt: React.CSSProperties = { fontSize:22, fontWeight:700, color:'#fff' };
  const scanSub2: React.CSSProperties = { fontSize:14, color:'rgba(255,255,255,0.8)' };

  if (scanning) {
    return (
      <div style={root}>
        <div style={hdr}>
          <button style={closeBtn} onClick={() => nav.goBack()}>✕</button>
          <span style={{ fontSize:18, fontWeight:700, color:'#FFFFFF' }}>Scan Food</span>
          <div style={{ width:40 }} />
        </div>
        <div style={scanWrap}>
          {preview && <img src={preview} alt="food" style={imgStyle} />}
          <div style={overlay}>
            <ActivityIndicator size="large" color="#fff" />
            <span style={scanTxt}>Analyzing your food...</span>
            <span style={scanSub2}>Claude is identifying calories and macros</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={root}>
      <div style={hdr}>
        <button style={closeBtn} onClick={() => nav.goBack()}>✕</button>
        <span style={{ fontSize:18, fontWeight:700, color:'#FFFFFF' }}>Scan Food</span>
        <div style={{ width:40 }} />
      </div>

      <div style={body}>
        <div style={{ display:'flex', flexDirection:'column', alignItems:'center', textAlign:'center' }}>
          <div style={circle}>📷</div>
          <h2 style={headline}>What are you eating?</h2>
          <p style={sub}>Choose a photo from your computer — Claude will identify the calories and macros instantly.</p>
        </div>

        {error && <div style={errBox}>{error}</div>}

        <label style={pickBtn}>
          <input type="file" accept="image/*" style={{ display:'none' }} onChange={handleFile} />
          🖼 Choose Photo from Library
        </label>

        <p style={tip}>Use a well-lit, close-up photo for best accuracy.</p>
      </div>
    </div>
  );
}

// ─── Native version ───────────────────────────────────────────────────────────
function CameraScreenNative() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const route = useRoute<Route>();
  const targetDate = route.params?.date;
  const apiKey = useCalStore((s) => s.apiKey);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const lastScanRef = React.useRef(0);

  const run = async (fromCamera: boolean) => {
    if (Date.now() - lastScanRef.current < 5000) return;
    // No base64:true here — asking the picker to encode a full-res photo before
    // returning causes it to freeze on device. We read the file after it dismisses.
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.5 };
    let result: ImagePicker.ImagePickerResult;
    if (fromCamera) {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') { Alert.alert('Permission needed', 'Allow camera access to take photos.'); return; }
      result = await ImagePicker.launchCameraAsync(opts);
    } else {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status === 'denied') { Alert.alert('Permission needed', 'Allow photo library access in Settings.'); return; }
      result = await ImagePicker.launchImageLibraryAsync(opts);
    }
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    if (!apiKey) { Alert.alert('No API Key', 'Add your Claude API key in Settings.'); return; }

    setPreviewUri(asset.uri);
    setScanning(true);
    lastScanRef.current = Date.now();
    try {
      // Convert to JPEG at max 1280px wide — handles HEIC, PNG, WebP, etc.
      // This runs after the picker dismisses so it never blocks the UI.
      const jpeg = await ImageManipulator.manipulateAsync(
        asset.uri,
        [{ resize: { width: 1280 } }],
        { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG },
      );
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const FS = require('expo-file-system/legacy');
      const base64: string = await FS.readAsStringAsync(jpeg.uri, {
        encoding: FS.EncodingType.Base64,
      });
      const food = await analyzeFood(base64, 'image/jpeg', apiKey);
      nav.replace('ScanResult', { result: food, imageUri: asset.uri, date: targetDate });
    } catch (e) {
      Alert.alert('Scan failed', e instanceof Error ? e.message : 'Unknown error');
      setPreviewUri(null);
      setScanning(false);
    }
  };

  return (
    <View style={[ns.root, { paddingTop: insets.top }]}>
      <View style={ns.header}>
        <TouchableOpacity onPress={() => nav.goBack()} style={ns.backBtn}>
          <Ionicons name="close" size={22} color={Colors.textSecondary} />
        </TouchableOpacity>
        <Text style={ns.title}>Scan Food</Text>
        <View style={{ width: 40 }} />
      </View>

      {scanning ? (
        <View style={ns.scanWrap}>
          {previewUri && <Image source={{ uri: previewUri }} style={ns.preview} />}
          <View style={ns.overlay}>
            <ActivityIndicator size="large" color="#fff" />
            <Text style={ns.scanText}>Analyzing your food...</Text>
          </View>
        </View>
      ) : (
        <View style={ns.body}>
          <View style={ns.hero}>
            <View style={ns.circle}>
              <Ionicons name="camera" size={48} color={Colors.primary} />
            </View>
            <Text style={ns.headline}>What are you eating?</Text>
            <Text style={ns.sub}>Take or choose a photo — Claude identifies the calories and macros.</Text>
          </View>
          <View style={ns.btns}>
            <TouchableOpacity style={[ns.btn, ns.btnPrimary]} onPress={() => run(true)} activeOpacity={0.85}>
              <Ionicons name="camera" size={26} color="#fff" />
              <View>
                <Text style={ns.btnLabel}>Take Photo</Text>
                <Text style={ns.btnSub}>Use your camera</Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity style={[ns.btn, ns.btnSecondary]} onPress={() => run(false)} activeOpacity={0.85}>
              <Ionicons name="image-outline" size={26} color={Colors.text} />
              <View>
                <Text style={[ns.btnLabel, { color: Colors.text }]}>Choose from Library</Text>
                <Text style={[ns.btnSub, { color: Colors.textSecondary }]}>Pick an existing photo</Text>
              </View>
            </TouchableOpacity>
          </View>
          <Text style={ns.tip}>Get close to the food and use good lighting for best results.</Text>
        </View>
      )}
    </View>
  );
}

// ─── Entry point ──────────────────────────────────────────────────────────────
export default function CameraScreen() {
  if (Platform.OS === 'web') return <CameraScreenWeb />;
  return <CameraScreenNative />;
}

const ns = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.md, paddingBottom: Spacing.md },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.text },
  body: { flex: 1, paddingHorizontal: Spacing.lg, justifyContent: 'space-between', paddingBottom: Spacing.xl },
  hero: { alignItems: 'center', paddingTop: Spacing.xxl },
  circle: { width: 100, height: 100, borderRadius: 50, backgroundColor: Colors.primary + '15', alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.md },
  headline: { fontSize: FontSize.xxl, fontWeight: '800', color: Colors.text, textAlign: 'center' },
  sub: { fontSize: FontSize.md, color: Colors.textSecondary, textAlign: 'center', lineHeight: 22, marginTop: Spacing.sm, paddingHorizontal: Spacing.md },
  btns: { gap: Spacing.md },
  btn: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.lg, borderRadius: BorderRadius.lg },
  btnPrimary: { backgroundColor: Colors.primary },
  btnSecondary: { backgroundColor: Colors.surface, borderWidth: 1.5, borderColor: Colors.border },
  btnLabel: { fontSize: FontSize.lg, fontWeight: '700', color: '#fff' },
  btnSub: { fontSize: FontSize.sm, color: 'rgba(255,255,255,0.8)', marginTop: 2 },
  tip: { fontSize: FontSize.sm, color: Colors.textSecondary, textAlign: 'center' },
  scanWrap: { flex: 1, position: 'relative' },
  preview: { width: '100%', flex: 1 },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', gap: Spacing.md },
  scanText: { fontSize: FontSize.xl, fontWeight: '700', color: '#fff' },
});
