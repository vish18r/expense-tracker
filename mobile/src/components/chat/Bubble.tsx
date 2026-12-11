import { memo, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { colors } from '../../theme/colors';
import { CoinMark } from '../../ui/Logo';
import type { ChatMessage } from '../../api/ai';

function TypedText({ text, animate, style }: { text: string; animate: boolean; style: object }) {
  const reduce = useReducedMotion();
  const [count, setCount] = useState(animate && !reduce ? 0 : text.length);

  useEffect(() => {
    if (!animate || reduce) {
      setCount(text.length);
      return;
    }
    const step = Math.max(1, Math.ceil(text.length / 80));
    const id = setInterval(() => {
      setCount((c) => {
        if (c + step >= text.length) {
          clearInterval(id);
          return text.length;
        }
        return c + step;
      });
    }, 20);
    return () => clearInterval(id);
  }, [text, animate, reduce]);

  return <Text style={style} accessibilityLabel={text}>{text.slice(0, count)}</Text>;
}

function Bubble({ message, animate }: { message: ChatMessage; animate: boolean }) {
  if (message.role === 'user') {
    return (
      <View style={styles.userRow}>
        <View style={styles.userBubble}>
          <Text style={styles.userText}>{message.text}</Text>
        </View>
      </View>
    );
  }
  return (
    <View style={styles.aiRow}>
      <CoinMark size={24} style={styles.avatar} />
      <View style={[styles.aiBubble, message.error && styles.errorBubble]}>
        <TypedText text={message.text} animate={animate} style={[styles.aiText, message.error && styles.errorText]} />
      </View>
    </View>
  );
}

export default memo(Bubble);

const styles = StyleSheet.create({
  userRow: { alignItems: 'flex-end', marginVertical: 6 },
  userBubble: { maxWidth: '80%', backgroundColor: colors.primary, borderRadius: 18, borderBottomRightRadius: 4, paddingHorizontal: 14, paddingVertical: 10 },
  userText: { color: '#fff', fontSize: 14, lineHeight: 20 },
  aiRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginVertical: 6, paddingRight: 32 },
  avatar: { marginTop: 4 },
  aiBubble: { flexShrink: 1, backgroundColor: '#fff', borderRadius: 18, borderTopLeftRadius: 4, paddingHorizontal: 14, paddingVertical: 10 },
  aiText: { color: colors.textPrimary, fontSize: 14, lineHeight: 20 },
  errorBubble: { backgroundColor: '#FEE2E2' },
  errorText: { color: '#991B1B' },
});
