import {useMicWindow} from '../useMicWindow';
import {actionSurface} from '../theme';
import { space } from '../ui/designTokens';
import {scale as typeScale} from '../typography';
import { AppText as Text, AppTextInput as TextInput } from '../ui/AppText';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { isLoggedIn, quickParseOnServer } from '../api/client';
import { parseQuickEntry } from '../quickEntry';
import { itemNote } from '../assistantPlan';
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';

export default function QuickEntryBar() {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const mic=useMicWindow(setListening,()=>{});
  const dictated=useRef(false);
  const [submitting, setSubmitting] = useState(false);

  useSpeechRecognitionEvent('result', (event) => {
    if(!mic.active.current)return;
    const transcript = event.results[0]?.transcript;
    if (transcript?.trim()) {mic.result(event.isFinal);dictated.current=true;setText(transcript);}
  });
  const startListening = async () => {
    const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission needed', 'Allow microphone access to add expenses by voice.');
      return;
    }
    mic.start(()=>ExpoSpeechRecognitionModule.start({ lang: 'en-IN', interimResults: false }));
  };

  const stopListening = mic.stop;

  const handleAdd = async () => {
    if (!text.trim()) return;
    setSubmitting(true);
    try {
      let parsed:
        | { amount: number; category: string; payment: string; date: string; note: string; type: 'expense' | 'income' }
        | null = null;

      const online = await isLoggedIn();
      if (online) {
        try {
          parsed = await quickParseOnServer(text);
        } catch {
          // Fall through to offline parsing if the server call fails (e.g. no network).
        }
      }

      if (!parsed) {
        const local = parseQuickEntry(text);
        if (!local.ok) {
          Alert.alert("Couldn't understand that", local.error);
          return;
        }
        parsed = local;
      }

      setText('');
      router.push({
        pathname: '/add',
        params: {
          prefillAmount: String(parsed.amount),
          prefillNote: dictated.current?itemNote(text):parsed.note,
          prefillCategory: parsed.category,
          prefillPayment: parsed.payment,
          prefillDate: parsed.date,
          prefillType: parsed.type,
        },
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.bar}>
      <TextInput
        value={text}
        onChangeText={value=>{dictated.current=false;setText(value);}}
        placeholder="Quick add, e.g. lunch 250 cash"
        placeholderTextColor={colors.textSecondary}
        style={styles.input}
      />
      <Pressable onPress={listening ? stopListening : startListening} style={styles.iconButton} hitSlop={8}>
        <Ionicons name={listening ? 'mic' : 'mic-outline'} size={20} color={listening ? colors.expense : colors.primary} />
      </Pressable>
      <Pressable
        onPress={handleAdd}
        disabled={!text.trim() || submitting}
        style={[styles.addButton, (!text.trim() || submitting) && styles.addButtonDisabled]}
      >
        {submitting ? <ActivityIndicator size="small" color={colors.blackTheme ? colors.primary : colors.onPrimary} /> : <Text style={styles.addButtonText}>Add</Text>}
      </Pressable>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingHorizontal: 12,
    minHeight: 52,
    marginBottom: space.sm,
    gap: space.xs,
  },
  input: { flex: 1, paddingVertical: 10, fontWeight: fonts.regular, fontSize: typeScale.body, color: colors.textPrimary },
  iconButton: { padding: space.xs },
  addButton: {
    ...actionSurface(colors),
    borderRadius: 12,
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: space.sm,
  },
  addButtonDisabled: { backgroundColor: colors.disabled },
  addButtonText: { color: colors.blackTheme ? colors.textPrimary : colors.onPrimary, fontWeight: fonts.semiBold, fontSize: typeScale.body },
});
