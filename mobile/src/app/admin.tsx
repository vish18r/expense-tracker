import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from '../ui/designTokens';
import { withScreen } from '../ui/Screen';
import {Highlight} from '../components/SearchBar';
import {matcher} from '../search';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AdminScreen from '../components/admin/AdminScreen';
import PressableScale from '../ui/PressableScale';
import { haptic } from '../ui/motion';
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';
import { Card, SectionTitle } from '../ui/kit';

type Section = { icon: keyof typeof Ionicons.glyphMap; title: string; sub: string; href: string };

const GROUPS: { heading: string; items: Section[] }[] = [
  {
    heading: 'Records',
    items: [
      { icon: 'list-outline', title: 'Ledger', sub: 'All entries, filters, reverse an entry', href: '/admin-ledger' },
      { icon: 'bar-chart-outline', title: 'Summary', sub: 'Daily and monthly totals by type and staff', href: '/admin-summary' },
    ],
  },
  {
    heading: 'People and security',
    items: [
      { icon: 'people-outline', title: 'All Users', sub: 'Search, view and manage registered accounts', href: '/admin-users' },
      { icon: 'document-text-outline', title: 'Audit log', sub: 'Who did what, and when', href: '/admin-audit' },
    ],
  },
];

function AdminHub() {
  const query = '';
  const matches=matcher(query);
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((x) => matches(x.title)) })).filter((g) => g.items.length > 0);
  const anyMatch = groups.length > 0;
  return (
    <AdminScreen title="Admin" backTo="/home">
      <View style={styles.content}>
        {groups.map((g) => (
          <View key={g.heading}>
            <SectionTitle style={styles.sectionTitle}>{g.heading}</SectionTitle>
            <Card style={styles.group}>
              {g.items.map((s, i) => (
                <PressableScale
                  key={s.href}
                  accessibilityRole="button"
                  accessibilityLabel={`${s.title}. ${s.sub}`}
                  onPress={() => {
                    haptic.light();
                    router.push(s.href as '/admin-ledger');
                  }}
                  style={[styles.row, i > 0 && styles.rowDivider]}
                >
                  <View style={styles.icon}>
                    <Ionicons name={s.icon} size={20} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}><Highlight query={query} text={s.title}/></Text>
                    <Text style={styles.rowSub}>{s.sub}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
                </PressableScale>
              ))}
            </Card>
          </View>
        ))}
      </View>
    </AdminScreen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: space.xs, paddingBottom: space.lg },
  sectionTitle: { marginTop: space.md, marginBottom: space.xs },
  group: { padding: 0, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, paddingHorizontal: 20, paddingVertical: 12 },
  rowDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  icon: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontWeight: fonts.medium, fontSize: typeScale.body, color: colors.textPrimary },
  rowSub: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary, marginTop: 2 },
});

export default withScreen(AdminHub, { bottom:true });
