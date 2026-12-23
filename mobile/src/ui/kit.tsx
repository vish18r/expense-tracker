import {useContext} from 'react';
import {PreviewSize} from './Screen';
import Overlay from './Overlay';
// Shared building blocks for the redesign. Every colour and size comes from the theme tokens.
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleProp, StyleSheet, Text, View, ViewStyle, type TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';
import { fonts } from '../theme';
import Button from '../components/Button';

/** Surface card: 20 px radius, a soft border in light mode, a border with no shadow in dark mode. */
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles(makeKitStyles);
  return <View style={[styles.card, style]}>{children}</View>;
}

/** Section heading, 18 px (heading scale). */
export function SectionTitle({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const styles = useStyles(makeKitStyles);
  return <Text style={[styles.sectionTitle, style]} accessibilityRole="header">{children}</Text>;
}

/** Money text with tabular figures. Income and expense use the text-safe tokens. */
export function Amount({ text, kind = 'neutral', style }: { text: string; kind?: 'neutral' | 'income' | 'expense'; style?: StyleProp<TextStyle> }) {
  const colors = useTheme();
  const color = kind === 'income' ? colors.income : kind === 'expense' ? colors.expense : colors.textPrimary;
  return <Text style={[{ color, fontFamily: fonts.semiBold, fontSize: 15, textAlign:'right', fontVariant: ['tabular-nums'] }, style]}>{text}</Text>;
}

/** Empty state: an icon, a title, a short line and one action. */
export function EmptyState({ icon, title, body, actionLabel, onAction }: { icon: keyof typeof Ionicons.glyphMap; title: string; body?: string; actionLabel?: string; onAction?: () => void }) {
  const colors = useTheme();
  const styles = useStyles(makeKitStyles);
  return (
    <View style={styles.empty} accessibilityLabel={title}>
      <View style={[styles.emptyBadge, { backgroundColor: colors.primaryPale }]}>
        <Ionicons name={icon} size={28} color={colors.primary} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {body ? <Text style={styles.emptyBody}>{body}</Text> : null}
      {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} style={{ marginTop: 16, alignSelf: 'stretch' }} /> : null}
    </View>
  );
}

const makeKitStyles = (c: Palette) => StyleSheet.create({
  card: { backgroundColor: c.card, borderRadius: 20, borderWidth: 1, borderColor: c.cardBorder, padding: 16 },
  sectionTitle: { fontFamily: fonts.semiBold, fontSize: 18, color: c.textPrimary, marginTop: 24, marginBottom: 8 },
  empty: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 20 },
  emptyBadge: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptyTitle: { fontFamily: fonts.semiBold, fontSize: 18, color: c.textPrimary, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 },
  rowIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: fonts.medium, fontSize: 15, color: c.textPrimary },
  rowSubtitle: { fontFamily: fonts.regular, fontSize: 12, color: c.textSecondary, marginTop: 2 },
  sheet: { flexGrow:0, backgroundColor: c.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingBottom: 32, paddingTop: 8, gap: 12 },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginBottom: 4 },
  sheetTitle: { fontFamily: fonts.semiBold, fontSize: 18, color: c.textPrimary },
  emptyBody: { fontFamily: fonts.regular, fontSize: 15, color: c.textSecondary, textAlign: 'center', marginTop: 6 },
});

/** Page wrapper: theme background, 20 px side padding (8 pt grid), safe-area bottom padding. */
export function Screen({ children, scroll = true, style, refreshControl }: { children: ReactNode; scroll?: boolean; style?: StyleProp<ViewStyle>; refreshControl?: React.ReactElement }) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const pad = { paddingHorizontal: 20, paddingBottom: insets.bottom + 24 };
  if (!scroll) return <View style={[{ flex: 1, backgroundColor: colors.background, ...pad }, style]}>{children}</View>;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={[pad, style]} refreshControl={refreshControl} showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  );
}

/** List row: leading icon or avatar, title and subtitle, optional trailing content. 56 px minimum height. */
export function ListRow({ icon, title, subtitle, trailing, onPress, accessibilityLabel, style }: { icon?: keyof typeof Ionicons.glyphMap; title: string; subtitle?: string; trailing?: ReactNode; onPress?: () => void; accessibilityLabel?: string; style?: StyleProp<ViewStyle> }) {
  const colors = useTheme();
  const styles = useStyles(makeKitStyles);
  const {scale}=useContext(PreviewSize);
  const body = (
    <>
      {icon ? (
        <View style={[styles.rowIcon, { backgroundColor: colors.primaryPale }]}>
          <Ionicons name={icon} size={20} color={colors.primary} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle,{fontSize:15*scale}]} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={[styles.rowSubtitle,{fontSize:13*scale}]} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      {trailing}
    </>
  );
  if (!onPress) return <View style={[styles.row, style]} accessibilityLabel={accessibilityLabel}>{body}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title} style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }, style]}>
      {body}
    </Pressable>
  );
}

/** Bottom sheet: a card that slides up over a dimmed backdrop. Tap the backdrop to close. */
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  const colors = useTheme();
  const styles = useStyles(makeKitStyles);
  return (
    <Overlay visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} onPress={onClose} accessibilityLabel="Close" />
      <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':'height'} style={{flex:1,justifyContent:'flex-end'}} pointerEvents="box-none">
      <ScrollView keyboardShouldPersistTaps="handled" style={[styles.sheet,{maxHeight:'90%'}]}>
        <View style={[styles.handle, { backgroundColor: colors.border }]} />
        {title ? <Text style={styles.sheetTitle}>{title}</Text> : null}
        {children}
      </ScrollView>
      </KeyboardAvoidingView>
    </Overlay>
  );
}
