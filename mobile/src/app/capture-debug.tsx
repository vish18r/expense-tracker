import { EmptyState } from '../ui/kit';
import {scale as typeScale} from '../typography';
import AppSwitch from '../ui/AppSwitch';
import { space } from '../ui/designTokens';
import { AppText as Text } from '../ui/AppText';
import { withScreen, ScreenHeader, HeaderTitle } from '../ui/Screen';
import {Highlight} from '../components/SearchBar';
import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getCaptureDebug, isCaptureDebugOn, setCaptureDebug, subscribeCaptureDebug, type DebugItem } from '../captureDebug';
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';
import PressableScale from '../ui/PressableScale';

/** Temporary tool: shows the last 20 Paytm for Business notifications on screen, from memory only. */
function CaptureDebugScreen() {
  const query = '';
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const [on, setOn] = useState(isCaptureDebugOn());
  const [items, setItems] = useState<DebugItem[]>(getCaptureDebug());

  useEffect(() => {
    const sync = () => {
      setOn(isCaptureDebugOn());
      setItems(getCaptureDebug());
    };
    sync();
    return subscribeCaptureDebug(sync);
  }, []);

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <ScreenHeader style={styles.header}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.navBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </PressableScale>
        <HeaderTitle>Capture debug</HeaderTitle>
        <View style={styles.navBtn} />
      </ScreenHeader>
      <View style={styles.warn}>
        <Text style={styles.warnTitle}>Temporary tool, off by default</Text>
        <Text style={styles.warnText}>
          When on, the title and text of the last 20 Paytm for Business notifications are shown here. They stay in the phone's memory
          only: never saved, logged or uploaded. It turns off by itself after 24 hours or when the app is closed.
        </Text>
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Show captured notifications</Text>
          <AppSwitch
            value={on}
            onValueChange={(v) => {
              setCaptureDebug(v);
              setOn(v);
            }}
            trackColor={{ true: colors.primary }}
            accessibilityLabel="Capture debug"
          />
        </View>
      </View>
      <FlatList
        data={items}
        keyExtractor={(i) => String(i.at) + i.title}
        contentContainerStyle={{ padding: 20, gap: 10, paddingBottom: insets.bottom + 24 }}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.cardTime}><Highlight text={item.app} query={query}/> · {new Date(item.at).toLocaleTimeString()}</Text>
            <Text selectable style={styles.cardTitle}>{item.title}</Text>
            <Text selectable style={styles.cardText}>{item.text}</Text>
            {item.titleBig ? <Text selectable style={styles.cardText}>Title (big): {item.titleBig}</Text> : null}
            {item.bigText ? <Text selectable style={styles.cardText}>Big text: {item.bigText}</Text> : null}
            {item.subText ? <Text selectable style={styles.cardText}>Sub text: {item.subText}</Text> : null}
          </View>
        )}
        ListEmptyComponent={<EmptyState icon="notifications-outline" title={on ? 'Waiting for a Paytm for Business notification...' : 'Turn the switch on, then receive a payment.'} />}
      />
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 },
  title: { fontSize: typeScale.heading, fontWeight: fonts.semiBold, color: colors.textPrimary },
  navBtn: { width: 44, height: 44, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder },
  warn: { marginHorizontal: 20, marginVertical: space.xs, padding: space.sm, borderRadius: 20, backgroundColor: colors.primaryPale, gap: space.xs },
  warnTitle: { fontWeight: fonts.semiBold, color: colors.primary, fontSize: typeScale.body },
  warnText: { color: colors.textPrimary, fontSize: typeScale.caption, lineHeight: 20 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  switchLabel: { fontWeight: fonts.semiBold, color: colors.textPrimary },
  card: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: space.sm, gap: space.xxs },
  cardTime: { fontSize: typeScale.caption, color: colors.textSecondary },
  cardTitle: { fontSize: typeScale.body, fontWeight: fonts.semiBold, color: colors.textPrimary },
  cardText: { fontSize: typeScale.caption, color: colors.textPrimary, lineHeight: 20 },
  empty: { textAlign: 'center', color: colors.textSecondary, marginTop: space.md },
});

export default withScreen(CaptureDebugScreen);
