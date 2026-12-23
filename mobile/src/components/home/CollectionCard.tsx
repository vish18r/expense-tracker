import {scale as typeScale} from '../../typography';
import { AppText as Text } from '../../ui/AppText';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { listCollectionBetween } from '../../db';
import { formatMoney } from '../../format';
import { dayRange, istDateKey, summarizeDay } from '../../collectionStats';
import { subscribeCollectionChanged } from '../../collectionEvents';
import { useStyles, useTheme } from '../../themeMode';
import type { Palette } from '../../theme';
import PressableScale from '../../ui/PressableScale';

/** Home card: today's shop collection (from Paytm for Business and cash sales), separate from personal money. */
export default function CollectionCard() {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const [today, setToday] = useState({ total: 0, count: 0 });

  const load = useCallback(() => {
    const { start, end } = dayRange(istDateKey(Date.now()));
    listCollectionBetween(start, end)
      .then((rows) => {
        const s = summarizeDay(rows);
        setToday({ total: s.total, count: s.count });
      })
      .catch(() => {});
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      return subscribeCollectionChanged(load);
    }, [load]),
  );

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Daily collection today ${formatMoney(today.total)}, ${today.count} payments. Open`}
      onPress={() => router.push('/daily-collection')}
      style={styles.card}
    >
      <View style={styles.iconWrap}>
        <Ionicons name="storefront-outline" size={22} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.label}>Today's collection</Text>
        <Text style={styles.sub}>{today.count} {today.count === 1 ? 'payment' : 'payments'}</Text>
      </View>
      <Text style={styles.amount}>{formatMoney(today.total)}</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
    </PressableScale>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 14,
    backgroundColor: colors.card,
    borderRadius: 18,
  },
  iconWrap: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: typeScale.body, fontWeight: '700', color: colors.textPrimary },
  sub: { fontSize: typeScale.caption, color: colors.textSecondary, marginTop: 1 },
  amount: { fontVariant:['tabular-nums'], fontSize: typeScale.heading, fontWeight: '800', color: colors.textPrimary },
});
