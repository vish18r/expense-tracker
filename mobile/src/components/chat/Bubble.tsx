import { memo, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useAnimationsOn } from '../../ui/useMotionOn';
import { MOTION } from '../../motion';
import { useStyles } from '../../themeMode';
import { fonts, type Palette } from '../../theme';
import { CoinMark } from '../../ui/Logo';
import PressableScale from '../../ui/PressableScale';
import type { ChatMessage } from '../../api/ai';
import ReplyCards from './ReplyCards';

export const DEFAULT_CLARIFY_CHIPS = ['Remaining balance this month', 'Total spent this month', 'Help'];

function TypedText({ text, animate, style }: { text: string; animate: boolean; style: object }) {
  const reduce = !useAnimationsOn();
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

/** Suggestion chips under a Munshi reply. Each chip fades in 120 ms after the previous one. */
function Chips({ items, onPress }: { items: string[]; onPress: (text: string) => void }) {
  const styles = useStyles(makeStyles);
  const on = useAnimationsOn();
  return (
    <View style={styles.chipRow}>
      {items.map((s, i) => (
        <Animated.View key={s} entering={on ? FadeIn.delay(i * 120).duration(MOTION.base) : undefined}>
        <PressableScale key={s} accessibilityRole="button" accessibilityLabel={s} onPress={() => onPress(s)} style={styles.chip}>
          <Text style={styles.chipText}>{s}</Text>
        </PressableScale>
        </Animated.View>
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
      <CoinMark size={28} style={styles.avatar} />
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
  // User messages: primary fill, the tail sits bottom-right.
  userRow: { alignItems: 'flex-end', marginVertical: 8 },
  userBubble: { maxWidth: '80%', backgroundColor: colors.primary, borderRadius: 20, borderBottomRightRadius: 4, paddingHorizontal: 16, paddingVertical: 12 },
  userText: { fontFamily: fonts.regular, color: colors.onPrimary, fontSize: 15, lineHeight: 22 },
  // Munshi messages: card surface with a border, the tail sits top-left, avatar on the left.
  aiRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginVertical: 8, paddingRight: 32 },
  avatar: { marginTop: 2 },
  aiCol: { flexShrink: 1 },
  aiBubble: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 20, borderTopLeftRadius: 4, paddingHorizontal: 16, paddingVertical: 12 },
  neutralBubble: { backgroundColor: colors.primaryPale, borderColor: colors.primaryStrongTint },
  aiText: { fontFamily: fonts.regular, color: colors.textPrimary, fontSize: 15, lineHeight: 22 },
  didYouMean: { fontFamily: fonts.semiBold, color: colors.primaryPressed, fontSize: 12, marginBottom: 4 },
  didYouMeanLine: { fontFamily: fonts.regular, color: colors.textSecondary, fontSize: 12, marginTop: 8, marginLeft: 4 },
  errorBubble: { backgroundColor: colors.expensePale, borderColor: colors.expensePale },
  errorText: { color: colors.textPrimary },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 999, backgroundColor: colors.background, justifyContent: 'center', borderWidth: 1, borderColor: colors.primaryStrongTint },
  chipText: { fontFamily: fonts.medium, fontSize: 13, color: colors.primaryPressed },
  notMeantBtn: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: 4 },
  notMeantText: { fontFamily: fonts.regular, fontSize: 12, color: colors.primaryPressed, textDecorationLine: 'underline' },
});
