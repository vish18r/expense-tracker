import {scale as typeScale} from '../../typography';
import { AppText as Text } from '../../ui/AppText';
import { space } from '../../ui/designTokens';
import { ScreenHeader, HeaderTitle } from '../../ui/Screen';
import { ReactNode, useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useWhoAmI } from '../../useRole';
import { useStyles, useTheme } from '../../themeMode';
import { fonts, type Palette } from '../../theme';
import PressableScale from '../../ui/PressableScale';
import { exitAccount } from '../confirmLogout';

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
      <ScreenHeader style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace(backTo))}
          style={styles.iconBtn}
        >
          <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
        </PressableScale>
        <HeaderTitle>
          {title}
        </HeaderTitle>
        <View style={styles.rightSlot}>{allowed ? right : null}</View>
      </ScreenHeader>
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
            await exitAccount();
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
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: space.xs, gap: 12 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: colors.textPrimary },
  rightSlot: { minWidth: 44, alignItems: 'flex-end' },
  body: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  muted: { fontWeight: fonts.regular, color: colors.textSecondary, fontSize: typeScale.body },
  error: { marginHorizontal: 20, marginVertical: space.xs, padding: space.sm, borderRadius: 20, backgroundColor: colors.expensePale, gap: space.xs },
  errorText: { fontWeight: fonts.regular, color: colors.expense, fontSize: typeScale.body },
  errorBtn: { alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 20, borderRadius: 16, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  errorBtnText: { fontWeight: fonts.semiBold, color: colors.primaryDark, fontSize: typeScale.body },
});
