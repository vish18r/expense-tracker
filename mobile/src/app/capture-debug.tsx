import SearchBar,{Highlight} from '../components/SearchBar';
import {matcher} from '../search';
import {useState as useQueryState} from 'react';
import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getCaptureDebug, isCaptureDebugOn, setCaptureDebug, subscribeCaptureDebug, type DebugItem } from '../captureDebug';
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';
import PressableScale from '../ui/PressableScale';

/** Temporary tool: shows the last 20 Paytm for Business notifications on screen, from memory only. */
export default function CaptureDebugScreen() {
  const [query,setQuery]=useQueryState('');
  const matches=matcher(query);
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
      <View style={styles.header}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.navBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </PressableScale>
        <Text style={styles.title} accessibilityRole="header">Capture debug</Text>
        <View style={styles.navBtn} />
      </View>
      <View style={styles.warn}>
        <Text style={styles.warnTitle}>Temporary tool, off by default</Text>
        <Text style={styles.warnText}>
          When on, the title and text of the last 20 Paytm for Business notifications are shown here. They stay in the phone's memory
          only: never saved, logged or uploaded. It turns off by itself after 24 hours or when the app is closed.
        </Text>
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Show captured notifications</Text>
          <Switch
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
      <SearchBar onChange={setQuery} empty={!items.filter(x=>matches(x.app)).length}/>
      <FlatList
        data={items.filter(x=>matches(x.app))}
        keyExtractor={(i) => String(i.at) + i.title}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 24 }}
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
        ListEmptyComponent={<Text style={styles.empty}>{on ? 'Waiting for a Paytm for Business notification...' : 'Turn the switch on, then receive a payment.'}</Text>}
      />
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  title: { fontSize: 18, fontFamily: fonts.semiBold, color: colors.textPrimary },
  navBtn: { width: 44, height: 44, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder },
  warn: { marginHorizontal: 16, marginVertical: 8, padding: 16, borderRadius: 20, backgroundColor: colors.primaryPale, gap: 8 },
  warnTitle: { fontFamily: fonts.semiBold, color: colors.primary, fontSize: 15 },
  warnText: { color: colors.textPrimary, fontSize: 13, lineHeight: 20 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  switchLabel: { fontFamily: fonts.semiBold, color: colors.textPrimary },
  card: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: 16, gap: 4 },
  cardTime: { fontSize: 12, color: colors.textSecondary },
  cardTitle: { fontSize: 15, fontFamily: fonts.semiBold, color: colors.textPrimary },
  cardText: { fontSize: 13, color: colors.textPrimary, lineHeight: 20 },
  empty: { textAlign: 'center', color: colors.textSecondary, marginTop: 24 },
});
