import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from '../ui/designTokens';
import {Redirect} from 'expo-router';
import { withScreen } from '../ui/Screen';
// Hidden design preview (Settings → About, tap the version 7 times). Shows both palettes in light and dark.
// It reads colours from explicit palette objects, so it looks the same whichever palette is active.
import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {useTheme} from '../themeMode';
import { designPalettes, fonts, type Palette } from '../theme';

type Panel = { title: string; palette: Palette };

const PANELS: Panel[] = [
  { title: 'A · Emerald · Light', palette: designPalettes.emerald.light },
  { title: 'A · Emerald · Dark', palette: designPalettes.emerald.dark },
  { title: 'B · Indigo · Light', palette: designPalettes.indigo.light },
  { title: 'B · Indigo · Dark', palette: designPalettes.indigo.dark },
];

function DesignPreview() {
  if(!__DEV__)return <Redirect href="/home"/>;
  const Gallery=require('../ui/Gallery').default;
  return <Gallery/>;
}

export function PaletteSamples() {
  const active = useTheme();
  const panels = active.blackTheme ? [{title:'Selected theme',palette:active}] : PANELS;
  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: space.md, backgroundColor: active.blackTheme ? active.background : designPalettes.emerald.dark.surface }}>
      {panels.map((p) => (
        <Sample key={p.title} title={p.title} palette={p.palette} />
      ))}
    </ScrollView>
  );
}

function Sample({ title, palette: p }: Panel) {
  const s = useMemo(() => makeStyles(p), [p]);
  const bars = [0.45, 0.7, 0.35, 0.9, 0.6, 0.8, 0.5];
  const barColors = [p.primary, p.incomeFill, p.accent, p.info, p.expenseFill, p.primary, p.incomeFill];
  return (
    <View style={s.frame}>
      <Text style={s.frameTitle}>{title}</Text>

      <View style={s.header}>
        <View>
          <Text style={s.greeting}>Good evening</Text>
          <Text style={s.name}>Home</Text>
        </View>
        <View style={s.avatar}><Text style={s.avatarText}>VR</Text></View>
      </View>

      {/* Hero card in Ink */}
      <View style={s.hero}>
        <Text style={s.heroLabel}>Balance this month</Text>
        <Text style={s.heroAmount}>₹ 1,24,500</Text>
        <View style={s.heroRow}>
          <View>
            <Text style={s.heroLabel}>Income</Text>
            <Text style={[s.heroSmall, { color: p.incomeFill }]}>+ ₹ 2,40,000</Text>
          </View>
          <View>
            <Text style={s.heroLabel}>Expense</Text>
            <Text style={[s.heroSmall, { color: p.expenseFill }]}>− ₹ 1,15,500</Text>
          </View>
        </View>
      </View>

      {/* Chips */}
      <View style={s.chips}>
        <View style={[s.chip, s.chipOn]}><Text style={s.chipOnText}>This month</Text></View>
        <View style={s.chip}><Text style={s.chipText}>3 months</Text></View>
        <View style={s.chip}><Text style={s.chipText}>Groceries</Text></View>
      </View>

      {/* Card with rows */}
      <View style={s.card}>
        <Row s={s} name="Groceries" note="Cash · Today" amount="− ₹ 1,850" color={p.expense} />
        <View style={s.divider} />
        <Row s={s} name="Salary" note="Bank · Yesterday" amount="+ ₹ 90,000" color={p.income} />
      </View>

      {/* Buttons */}
      <View style={s.buttons}>
        <View style={s.btnPrimary}><Text style={s.btnPrimaryText}>Save entry</Text></View>
        <View style={s.btnOutline}><Text style={s.btnOutlineText}>Cancel</Text></View>
        <View style={s.btnGhost}><Text style={s.btnGhostText}>Later</Text></View>
      </View>

      {/* Chart */}
      <View style={s.card}>
        <Text style={s.cardTitle}>Last 7 days</Text>
        <View style={s.bars}>
          {bars.map((h, i) => (
            <View key={i} style={s.barWrap}>
              <View style={[s.bar, { height: 110 * h, backgroundColor: barColors[i] }]} />
            </View>
          ))}
        </View>
      </View>

      {/* Floating add button in the accent colour */}
      <View style={s.fab}><Text style={s.fabText}>+</Text></View>
    </View>
  );
}

function Row({ s, name, note, amount, color }: { s: ReturnType<typeof makeStyles>; name: string; note: string; amount: string; color: string }) {
  return (
    <View style={s.row}>
      <View style={s.rowAvatar} />
      <View style={{ flex: 1 }}>
        <Text style={s.rowName}>{name}</Text>
        <Text style={s.rowNote}>{note}</Text>
      </View>
      <Text style={[s.rowAmount, { color }]}>{amount}</Text>
    </View>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    frame: { backgroundColor: p.background, borderRadius: 20, padding: space.sm, gap: 14 },
    frameTitle: { fontWeight: fonts.semiBold, fontSize: typeScale.caption, color: p.textSecondary, letterSpacing: 0.4 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    greeting: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: p.textSecondary },
    name: { fontWeight: fonts.bold, fontSize: typeScale.title, color: p.textPrimary },
    avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: p.primaryPale, alignItems: 'center', justifyContent: 'center' },
    avatarText: { fontWeight: fonts.semiBold, color: p.primary },
    hero: { backgroundColor: p.ink, borderRadius: 20, padding: 18, gap: 6 },
    heroLabel: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: p.onInkMuted },
    heroAmount: { fontWeight: fonts.bold, fontSize: typeScale.display, color: p.onInk, fontVariant: ['tabular-nums'] },
    heroRow: { flexDirection: 'row', gap: space.lg, marginTop: 6 },
    heroSmall: { fontWeight: fonts.semiBold, fontSize: typeScale.body, fontVariant: ['tabular-nums'] },
    chips: { flexDirection: 'row', gap: space.xs, flexWrap: 'wrap' },
    chip: { paddingHorizontal: 14, paddingVertical: space.xs, borderRadius: 999, backgroundColor: p.surface, borderWidth: 1, borderColor: p.border },
    chipOn: { backgroundColor: p.primaryPale, borderColor: p.primaryPale },
    chipText: { fontWeight: fonts.medium, fontSize: typeScale.caption, color: p.textSecondary },
    chipOnText: { fontWeight: fonts.semiBold, fontSize: typeScale.caption, color: p.primary },
    card: { backgroundColor: p.card, borderRadius: 20, borderWidth: 1, borderColor: p.cardBorder, padding: 14, gap: 12 },
    cardTitle: { fontWeight: fonts.semiBold, fontSize: typeScale.body, color: p.textPrimary },
    divider: { height: 1, backgroundColor: p.border },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    rowAvatar: { width: 36, height: 36, borderRadius: 12, backgroundColor: p.surface },
    rowName: { fontWeight: fonts.medium, fontSize: typeScale.body, color: p.textPrimary },
    rowNote: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: p.textSecondary, marginTop: 2 },
    rowAmount: { fontWeight: fonts.semiBold, fontSize: typeScale.body, fontVariant: ['tabular-nums'] },
    buttons: { gap: 10 },
    btnPrimary: { minHeight: 52, borderRadius: 16, backgroundColor: p.primary, alignItems: 'center', justifyContent: 'center' },
    btnPrimaryText: { fontWeight: fonts.semiBold, fontSize: typeScale.body, color: p.onButton },
    btnOutline: { minHeight: 52, borderRadius: 16, borderWidth: 1.5, borderColor: p.primary, alignItems: 'center', justifyContent: 'center' },
    btnOutlineText: { fontWeight: fonts.semiBold, fontSize: typeScale.body, color: p.primary },
    btnGhost: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    btnGhostText: { fontWeight: fonts.medium, fontSize: typeScale.body, color: p.primary },
    bars: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xs, height: 120 },
    barWrap: { flex: 1, justifyContent: 'flex-end' },
    bar: { borderRadius: 8 },
    fab: { alignSelf: 'flex-end', width: 56, height: 56, borderRadius: 28, backgroundColor: p.accent, alignItems: 'center', justifyContent: 'center' },
    fabText: { fontWeight: fonts.bold, fontSize: typeScale.title, color: p.onAccent, marginTop: -2 },
  });
}

export default withScreen(DesignPreview, { bottom:true });
