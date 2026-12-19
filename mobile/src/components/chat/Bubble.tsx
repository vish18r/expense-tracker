import { memo, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useStyles } from '../../themeMode';
import type { Palette } from '../../theme';
import { CoinMark } from '../../ui/Logo';
import PressableScale from '../../ui/PressableScale';
import type { ChatMessage } from '../../api/ai';
import ReplyCards from './ReplyCards';

export const DEFAULT_CLARIFY_CHIPS = ['Remaining balance this month', 'Total spent this month', 'Help'];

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

function Chips({ items, onPress }: { items: string[]; onPress: (text: string) => void }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.chipRow}>
      {items.map((s) => (
        <PressableScale key={s} accessibilityRole="button" accessibilityLabel={s} onPress={() => onPress(s)} style={styles.chip}>
          <Text style={styles.chipText}>{s}</Text>
        </PressableScale>
      ))}
    </View>
  );
}

type Props = { message: ChatMessage; animate: boolean; onSuggestion?: (text: string) => void };

function Bubble({ message, animate, onSuggestion }: Props) {
  const [showAlternatives, setShowAlternatives] = useState(false);
  const styles = useStyles(makeStyles);

  if (message.role === 'user') {
    return (
      <View style={styles.userRow}>
        <View style={styles.userBubble}>
          <Text style={styles.userText}>{message.text}</Text>
        </View>
      </View>
    );
  }

  const type = message.replyType;
  const neutral = type === 'CLARIFY' || type === 'HELP';
  const isAnswer = type === 'ANSWER' || (!type && !message.error);
  const typed = !message.error && !neutral;
  const chips = message.suggestions && message.suggestions.length > 0 ? message.suggestions : DEFAULT_CLARIFY_CHIPS;

  return (
    <View style={styles.aiRow}>
      <CoinMark size={24} style={styles.avatar} />
      <View style={styles.aiCol}>
        <View style={[styles.aiBubble, neutral && styles.neutralBubble, message.error && styles.errorBubble]}>
          {type === 'CLARIFY' ? <Text style={styles.didYouMean}>Did you mean…?</Text> : null}
          <TypedText text={message.text} animate={animate && typed} style={[styles.aiText, message.error && styles.errorText]} />
          {isAnswer && message.cards && message.cards.length > 0 ? <ReplyCards cards={message.cards} /> : null}
        </View>

        {type === 'CLARIFY' && onSuggestion ? <Chips items={chips} onPress={onSuggestion} /> : null}

        {isAnswer && onSuggestion ? (
          showAlternatives ? (
            <>
              <Text style={styles.didYouMeanLine}>Did you mean…?</Text>
              <Chips items={chips} onPress={onSuggestion} />
            </>
          ) : (
            <PressableScale accessibilityRole="button" onPress={() => setShowAlternatives(true)} style={styles.notMeantBtn}>
              <Text style={styles.notMeantText}>Not what I meant?</Text>
            </PressableScale>
          )
        ) : null}
      </View>
    </View>
  );
}

export default memo(Bubble);

const makeStyles = (colors: Palette) => StyleSheet.create({
  userRow: { alignItems: 'flex-end', marginVertical: 6 },
  userBubble: { maxWidth: '80%', backgroundColor: colors.primary, borderRadius: 18, borderBottomRightRadius: 4, paddingHorizontal: 14, paddingVertical: 10 },
  userText: { color: colors.onPrimary, fontSize: 14, lineHeight: 20 },
  aiRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginVertical: 6, paddingRight: 32 },
  avatar: { marginTop: 4 },
  aiCol: { flexShrink: 1 },
  aiBubble: { backgroundColor: colors.card, borderRadius: 18, borderTopLeftRadius: 4, paddingHorizontal: 14, paddingVertical: 10 },
  neutralBubble: { backgroundColor: colors.primaryPale, borderWidth: 1, borderColor: colors.primaryStrongTint },
  aiText: { color: colors.textPrimary, fontSize: 14, lineHeight: 20 },
  didYouMean: { color: colors.primaryDark, fontSize: 12, fontWeight: '700', marginBottom: 4 },
  didYouMeanLine: { color: colors.textSecondary, fontSize: 12, marginTop: 6, marginLeft: 4 },
  errorBubble: { backgroundColor: colors.expensePale },
  errorText: { color: colors.textPrimary },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: colors.background, justifyContent: 'center', borderWidth: 1, borderColor: colors.primaryStrongTint },
  chipText: { fontSize: 13, color: colors.primaryDark, fontWeight: '600' },
  notMeantBtn: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: 4 },
  notMeantText: { fontSize: 12, color: colors.primaryDark, textDecorationLine: 'underline' },
});
