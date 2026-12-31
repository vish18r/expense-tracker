import {scale as typeScale} from '../../typography';
import { AppText as Text } from '../../ui/AppText';
import { space } from '../../ui/designTokens';
import { SPRING } from '../../motion';
import { useAnimationsOn } from '../../ui/useMotionOn';
import {Highlight} from '../SearchBar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';
import CategoryGlyph from '../../ui/CategoryGlyph';
import { categoryStyle } from '../../categoryStyle';
import { formatMoney } from '../../format';
import { useStyles } from '../../themeMode';
import { fonts, type Palette } from '../../theme';
import PressableScale from '../../ui/PressableScale';
import { Amount } from '../../ui/kit';

type Props = { query?:string; category: string; amount: number; percent: number; index: number; onPress: () => void };

export default function CategoryBar({ query="",category, amount, percent, index, onPress }: Props) {
  const reduce = !useAnimationsOn();
  const styles = useStyles(makeStyles);
  const w = useSharedValue(0);
  useEffect(() => {
    const fillTarget = amount > 0 ? Math.min(Math.max(percent, 2), 100) : 0;
    w.value = reduce ? fillTarget : withDelay(index * 60, withSpring(fillTarget, SPRING.gentle));
  }, [percent, amount, index, reduce, w]);
  const fill = useAnimatedStyle(() => ({transform:[{scaleX:w.value/100}]}));
  const catStyle = categoryStyle(category);

  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${category}, ${formatMoney(amount)}, ${Math.round(percent)} percent. Show transactions`}
      style={styles.card}
    >
      <View style={[styles.iconWrap, { backgroundColor: catStyle.color }]}>
        <CategoryGlyph name={category} size={20} color={catStyle.onColor} />
      </View>
      <View style={styles.body}>
        <View style={styles.top}>
          <Text style={styles.name} numberOfLines={1}><Highlight text={category} query={query}/></Text>
          <Amount text={formatMoney(amount)} style={styles.amount} />
        </View>
        <View style={styles.track}>
          <Animated.View style={[styles.fill, {width:'100%',transformOrigin:'left'}, fill, { backgroundColor: catStyle.color }]} />
        </View>
        <Text style={styles.percent}>{Math.round(percent)}%</Text>
      </View>
    </PressableScale>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: space.sm, minHeight: 72 },
  iconWrap: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginRight: space.sm },
  body: { flex: 1 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.xs },
  name: { fontWeight: fonts.medium, fontSize: typeScale.body, color: colors.textPrimary, flexShrink: 1, marginRight: space.xs },
  amount: { fontVariant:['tabular-nums'], color: colors.textPrimary, fontSize: typeScale.body },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.primaryPale, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.primary },
  percent: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary, textAlign: 'right', marginTop: space.xxs },
});
