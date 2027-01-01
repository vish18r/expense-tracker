import { EmptyState } from '../ui/kit';
import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from '../ui/designTokens';
import { withScreen, ScreenHeader, HeaderTitle } from '../ui/Screen';
import { useCallback, useState } from 'react';
import { SectionList, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {defaults, type Channel} from '../components/IncomeSheet';
import {sourceKey} from '../collectionStats';
import { listCollectionBetween, shopSources } from '../db';
import { formatDateIST, formatTimeIST, istDateKey, summarizeDay, type CollectionRow } from '../collectionStats';
import { formatMoney } from '../format';
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';
import PressableScale from '../ui/PressableScale';

type Section = { dayKey: string; title: string; total: number; count: number; data: CollectionRow[] };

/** Every Daily collection payment, newest day first, with each day's total. Reversed entries are not listed. */
function groupByDay(rows: CollectionRow[]): Section[] {
  const byDay = new Map<string, CollectionRow[]>();
  for (const r of rows) {
    const key = istDateKey(r.occurredAt);
    byDay.set(key, [...(byDay.get(key) ?? []), r]);
  }
  return [...byDay.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([dayKey, dayRows]) => {
      const sorted = [...dayRows].sort((a, b) => b.occurredAt - a.occurredAt);
      const s = summarizeDay(sorted);
      return { dayKey, title: formatDateIST(sorted[0].occurredAt), total: s.total, count: s.count, data: sorted };
    });
}

function DailyCollectionAllScreen() {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const [channels,setChannels]=useState<Channel[]>(defaults);
  const [sections, setSections] = useState<Section[]>([]);
  const [loaded, setLoaded] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      shopSources().then(rows=>{if(active)setChannels([...defaults,...rows]);}).catch(()=>{});
      listCollectionBetween(0, Number.MAX_SAFE_INTEGER)
        .then((rows) => {
          if (active) setSections(groupByDay(rows as CollectionRow[]));
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoaded(true);
        });
      return () => {
        active = false;
      };
    }, []),
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScreenHeader style={styles.header}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.navBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </PressableScale>
        <HeaderTitle>All payments</HeaderTitle>
      </ScreenHeader>

      <SectionList
        sections={sections}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.content}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <View style={styles.dayHeader}>
            <Text style={styles.dayTitle}>{section.title}</Text>
            <Text style={styles.dayTotal}>
              {formatMoney(section.total)} · {section.count} {section.count === 1 ? 'payment' : 'payments'}
            </Text>
          </View>
        )}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Text style={styles.time}>{formatTimeIST(item.occurredAt)}</Text>
            <View style={{flex:1}}>
              <Text style={styles.payer} numberOfLines={1}>{item.payerName || item.note || 'Income'}</Text>
              {channels.filter(c=>c.clientId===sourceKey(item)).map(c=>
                <Text key={c.clientId} style={{color:c.color}}>{c.icon} {c.name}{c.clientId==='PAYTM'?' · Auto':''}</Text>)}
            </View>
            <Text style={styles.amount}>{formatMoney(item.amount)}</Text>
          </View>
        )}
        ListEmptyComponent={
          loaded ? <EmptyState icon="wallet-outline" title="No payments yet." body="All income sources appear here." /> : undefined
        }
      />
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: space.xs },
  navBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  title: { fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: colors.textPrimary, flexShrink: 1 },
  content: { paddingHorizontal: 20, paddingBottom: space.md },
  // Day group heading: date as a section title, the day's total beneath it.
  dayHeader: { marginTop: space.md, marginBottom: space.xs },
  dayTitle: { fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: colors.textPrimary },
  dayTotal: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, paddingHorizontal: 20, paddingVertical: 12, marginBottom: space.xs },
  time: { fontWeight: fonts.medium, fontSize: typeScale.caption, color: colors.textSecondary, width: 64 },
  payer: { fontWeight: fonts.medium, fontSize: typeScale.body, color: colors.textPrimary },
  amount: { fontWeight: fonts.semiBold, fontSize: typeScale.body, color: colors.income, fontVariant: ['tabular-nums'] },
  empty: { fontWeight: fonts.regular, color: colors.textSecondary, textAlign: 'center', paddingVertical: space.md },
});

export default withScreen(DailyCollectionAllScreen, { bottom:true });
