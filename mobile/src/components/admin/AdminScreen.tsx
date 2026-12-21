import { ReactNode, useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useWhoAmI } from '../../useRole';
import { useStyles, useTheme } from '../../themeMode';
import { fonts, type Palette } from '../../theme';
import PressableScale from '../../ui/PressableScale';
import { clearToken } from '../../api/client';

type Props = { title: string; children: ReactNode; right?: ReactNode; backTo?: '/home' | '/admin' };

/** Header + role guard shared by every admin screen: only SUPER_ADMIN gets in, everyone else is sent Home. */
export default function AdminScreen({ title, children, right, backTo = '/admin' }: Props) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const who = useWhoAmI();
  const insets = useSafeAreaInsets();
  const allowed = who.ready && who.role === 'SUPER_ADMIN';

  useEffect(() => {
    if (who.ready && who.role !== 'SUPER_ADMIN') router.replace('/home');
  }, [who.ready, who.role]);

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace(backTo))}
          style={styles.iconBtn}
        >
          <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
        </PressableScale>
        <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.rightSlot}>{allowed ? right : null}</View>
      </View>
      {allowed ? (
        <View style={styles.body}>{children}</View>
      ) : (
        <View style={styles.center}>
          {who.ready ? null : <ActivityIndicator color={colors.primary} />}
          <Text style={styles.muted}>{who.ready ? 'Not allowed' : 'Checking access...'}</Text>
        </View>
      )}
    </View>
  );
}

/** Inline error with an optional retry and, for a dead session, a way back to the login screen. */
export function ErrorNote({ message, onRetry, expired }: { message: string; onRetry?: () => void; expired?: boolean }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.error} accessibilityRole="alert">
      <Text style={styles.errorText}>{message}</Text>
      {expired ? (
        <PressableScale
          accessibilityRole="button"
          onPress={async () => {
            await clearToken();
            router.replace('/login');
          }}
          style={styles.errorBtn}
        >
          <Text style={styles.errorBtnText}>Log in again</Text>
        </PressableScale>
      ) : onRetry ? (
        <PressableScale accessibilityRole="button" onPress={onRetry} style={styles.errorBtn}>
          <Text style={styles.errorBtnText}>Retry</Text>
        </PressableScale>
      ) : null}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 8, gap: 12 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontFamily: fonts.semiBold, fontSize: 18, color: colors.textPrimary },
  rightSlot: { minWidth: 44, alignItems: 'flex-end' },
  body: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  muted: { fontFamily: fonts.regular, color: colors.textSecondary, fontSize: 15 },
  error: { marginHorizontal: 16, marginVertical: 8, padding: 16, borderRadius: 20, backgroundColor: colors.expensePale, gap: 8 },
  errorText: { fontFamily: fonts.regular, color: colors.expense, fontSize: 15 },
  errorBtn: { alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 16, borderRadius: 16, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  errorBtnText: { fontFamily: fonts.semiBold, color: colors.primaryDark, fontSize: 15 },
});
