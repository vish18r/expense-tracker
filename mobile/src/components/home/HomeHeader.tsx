import {useContext} from 'react';
import { ScreenHeader,PreviewSize } from '../../ui/Screen';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStyles, useTheme } from '../../themeMode';
import type { Palette } from '../../theme';
import AccountMenu from './AccountMenu';
import PressableScale from '../../ui/PressableScale';

type Props = { unread: number; pending?: number; onMenu?: () => void };

export default function HomeHeader({ unread, pending = 0, onMenu }: Props) {
  const colors = useTheme();
  const preview=useContext(PreviewSize);
  const styles = useStyles(makeStyles);
  return (
    <ScreenHeader style={styles.row}>
      <View style={styles.brand}>
        {onMenu ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Open menu"
            onPress={onMenu}
            style={styles.iconBtn}
          >
            <Ionicons name="menu" size={24} color={colors.textPrimary} />
          </PressableScale>
        ) : null}
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Scan a receipt"
          onPress={() => router.push('/scan-receipt')}
          style={styles.iconBtn}
        >
          <Ionicons name="scan-outline" size={22} color={colors.textPrimary} />
        </PressableScale>
      </View>
      <Text style={[styles.name,{fontSize:18*preview.scale}]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.72} accessibilityRole="header">Expense Tracker</Text>
      <View style={styles.actions}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={pending > 0 && !unread ? `${pending} captured payments to review` : unread ? 'Notifications, unread' : 'Notifications'}
          onPress={() => router.push(pending > 0 && !unread ? '/import-notifications' : '/notifications')}
          style={styles.iconBtn}
        >
          <Ionicons name="notifications-outline" size={22} color={colors.textPrimary} />
          {pending + unread > 0 ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{(unread||pending) > 9 ? '9+' : unread||pending}</Text>
            </View>
          ) : null}
        </PressableScale>
        {preview.width?<View style={styles.iconBtn}><Text style={{color:colors.primary}}>AB</Text></View>:<AccountMenu />}
      </View>
    </ScreenHeader>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal:0,marginHorizontal: -8, gap: 4 },
  brand: { width: 92, flexDirection: 'row', alignItems: 'center', gap: 4 },
  name: { flex: 1, minWidth: 0, textAlign: 'center', color: colors.textPrimary, fontSize: 18, fontWeight: '700', includeFontPadding: false },
  actions: { width: 92, flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 11, right: 12, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.expense, borderWidth: 1.5, borderColor: colors.primary },
  badge: { position: 'absolute', top: 4, right: 4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: colors.expense, borderWidth: 1.5, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: colors.white, fontSize: 10, fontWeight: '800' },
});
