import { ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import PressableScale from '../ui/PressableScale';
import { haptic } from '../ui/motion';
import Bubble from '../components/chat/Bubble';
import ThinkingDots from '../components/chat/ThinkingDots';
import HeaderGradient from '../ui/HeaderGradient';
import { fetchHistory, newMessageId, sendChat, type ChatMessage } from '../api/ai';
import { AuthError } from '../api/client';

const SUGGESTIONS = ['Create a budget', 'How can I save more?', 'Analyze spending'];
const OFFLINE_TEXT = "I couldn't reach the server. Check your connection and try again.";
const SESSION_TEXT = 'Your session has expired. Please log in again.';

export default function AiChatScreen() {
  const insets = useSafeAreaInsets();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [animateId, setAnimateId] = useState<string | null>(null);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  // The latest assistant reply decides the bottom chips. A clarify reply shows its chips inline instead.
  const lastReply = [...messages].reverse().find((m) => m.role === 'assistant' && !m.error);
  const bottomChips =
    lastReply?.replyType === 'CLARIFY'
      ? []
      : lastReply?.suggestions && lastReply.suggestions.length > 0
        ? lastReply.suggestions
        : SUGGESTIONS;

  useEffect(() => {
    fetchHistory(50).then(setMessages).catch(() => {});
  }, []);

  const scrollEnd = useCallback(() => setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50), []);

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || thinking) return;
      haptic.light();
      // Tapping the send button takes focus away from the text box; take it back so the keyboard stays open.
      inputRef.current?.focus();
      setInput('');
      setMessages((m) => [...m, { id: newMessageId(), role: 'user', text }]);
      setThinking(true);
      scrollEnd();
      try {
        const reply = await sendChat(text);
        const id = newMessageId();
        setAnimateId(id);
        setMessages((m) => [
          ...m,
          {
            id,
            role: 'assistant',
            text: reply.text || "I don't have an answer for that yet.",
            replyType: reply.replyType,
            suggestions: reply.suggestions,
            cards: reply.cards,
          },
        ]);
      } catch (e) {
        const text = e instanceof AuthError ? SESSION_TEXT : OFFLINE_TEXT;
        setMessages((m) => [...m, { id: newMessageId(), role: 'assistant', text, error: true }]);
      } finally {
        setThinking(false);
        scrollEnd();
      }
    },
    [thinking, scrollEnd],
  );

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <HeaderGradient />
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Close chat" onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="close" size={22} color={colors.textPrimary} />
        </PressableScale>
        <Text style={styles.title} accessibilityRole="header">Expense Tracker AI</Text>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Chat menu"
          onPress={() => Alert.alert('Chat', 'Your conversation is saved on the server so you can pick it up later.')}
          style={styles.iconBtn}
        >
          <Ionicons name="ellipsis-horizontal" size={22} color={colors.textPrimary} />
        </PressableScale>
      </View>

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.list}
        onContentSizeChange={scrollEnd}
        ListHeaderComponent={
          <View style={styles.divider}>
            <Text style={styles.dividerTitle}>TODAY</Text>
            <Text style={styles.dividerSub}>Your personal finance conversation</Text>
          </View>
        }
        renderItem={({ item }) => <Bubble message={item} animate={item.id === animateId} onSuggestion={send} />}
        ListFooterComponent={thinking ? <ThinkingDots /> : undefined}
        keyboardShouldPersistTaps="handled"
      />

      <View style={styles.chipRow}>
        {bottomChips.map((s) => (
          <PressableScale key={s} accessibilityRole="button" onPress={() => send(s)} style={styles.chip}>
            <Text style={styles.chipText}>{s}</Text>
          </PressableScale>
        ))}
      </View>

      <View style={[styles.inputBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Attach"
          onPress={() => Alert.alert('Coming soon', 'Attachments are not available yet.')}
          style={styles.plusBtn}
        >
          <Ionicons name="add" size={22} color={colors.textSecondary} />
        </PressableScale>
        <TextInput
          ref={inputRef}
          style={styles.input}
          placeholder="Write here..."
          placeholderTextColor={colors.textSecondary}
          value={input}
          onChangeText={setInput}
          onSubmitEditing={() => send(input)}
          returnKeyType="send"
          blurOnSubmit={false}
          multiline={false}
          accessibilityLabel="Message"
        />
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Send"
          disabled={!input.trim() || thinking}
          onPress={() => send(input)}
          style={[styles.sendBtn, (!input.trim() || thinking) && { opacity: 0.5 }]}
        >
          <Ionicons name="arrow-up" size={20} color={colors.white} />
        </PressableScale>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.screenBg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingBottom: 8 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  list: { paddingHorizontal: 16, paddingBottom: 12 },
  divider: { alignItems: 'center', marginVertical: 12 },
  dividerTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 1.5, color: colors.textPrimary },
  dividerSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  chip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: colors.white, justifyContent: 'center', borderWidth: 1, borderColor: colors.primaryStrongTint },
  chipText: { fontSize: 13, color: colors.primaryDark, fontWeight: '600' },
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 8, backgroundColor: colors.white },
  plusBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.screenBg, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minHeight: 44, borderRadius: 22, backgroundColor: colors.screenBg, paddingHorizontal: 16, color: colors.textPrimary, fontSize: 14 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
});
