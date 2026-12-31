import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import {useContext} from 'react';
import {PreviewSize} from './Screen';
import Overlay from './Overlay';
// Shared building blocks for the redesign. Every colour and size comes from the theme tokens.
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleProp, StyleSheet, View, ViewStyle, type TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';
import { fonts } from '../theme';
import Button from '../components/Button';
import Animated from 'react-native-reanimated';
import { useEntrance } from './screenMotion';
import { SheetHandle, useSheetDrag } from './sheetDrag';
import { space, glass } from './designTokens';
import { glassShadow } from './glass';
import { withAlpha } from '../theme';
import AmbientBackground from './AmbientBackground';

/** Surface card: 20 px radius, a soft border in light mode, a border with no shadow in dark mode. Staggers in when its screen opens. */
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const colors = useTheme();
  const styles = useStyles(makeKitStyles);
  const entering = useEntrance();
  // Layered glass: translucent surface fill, soft 1px border, soft shadow (light mode only). No blur.
  const glassFill = { backgroundColor: withAlpha(colors.card, glass.fillAlpha), ...glassShadow(colors.isDark, colors.black) };
  return <Animated.View style={[styles.card, glassFill, style]} entering={entering}>{children}</Animated.View>;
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
  return <Text style={[{ color, fontWeight: fonts.semiBold, fontSize: typeScale.body, textAlign:'right', fontVariant: ['tabular-nums'] }, style]}>{text}</Text>;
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
      {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} style={{ marginTop: space.sm, alignSelf: 'stretch' }} /> : null}
    </View>
  );
}

const makeKitStyles = (c: Palette) => StyleSheet.create({
  card: { borderRadius: 20, borderWidth: 1, padding: space.sm, borderColor: c.cardBorder },
  sectionTitle: { fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: c.textPrimary, marginTop: space.md, marginBottom: space.xs },
  empty: { alignItems: 'center', paddingVertical: space.lg, paddingHorizontal: space.sm },
  emptyBadge: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  emptyTitle: { fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: c.textPrimary, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 56, paddingVertical: space.xs },
  rowIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontWeight: fonts.medium, fontSize: typeScale.body, color: c.textPrimary },
  rowSubtitle: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: c.textSecondary, marginTop: space.xxs },
  sheet: { flexGrow:0, ...(c.blackTheme && {borderWidth:1,borderColor:c.cardBorder}), backgroundColor: c.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: space.sm, paddingBottom: space.lg, paddingTop: space.xs, gap: space.xs+4 },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginBottom: space.xxs },
  sheetTitle: { fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: c.textPrimary },
  emptyBody: { fontWeight: fonts.regular, fontSize: typeScale.body, color: c.textSecondary, textAlign: 'center', marginTop: space.xs },
});

/** Page wrapper: theme background, 20 px side padding (8 pt grid), safe-area bottom padding. */
export function Screen({ children, scroll = true, style, refreshControl }: { children: ReactNode; scroll?: boolean; style?: StyleProp<ViewStyle>; refreshControl?: React.ReactElement }) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const pad = { paddingHorizontal: 20, paddingBottom: insets.bottom + space.md };
  if (!scroll) return <View style={[{ flex: 1, backgroundColor: colors.background }, style]}><AmbientBackground /><View style={{ flex: 1, ...pad }}>{children}</View></View>;
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <AmbientBackground />
      <ScrollView style={{ flex: 1, backgroundColor: 'transparent' }} contentContainerStyle={[pad, style]} refreshControl={refreshControl} showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
    </View>
  );
}

/** List row: leading icon or avatar, title and subtitle, optional trailing content. 56 px minimum height. */
export function ListRow({ icon, title, subtitle, trailing, onPress, accessibilityLabel, style }: { icon?: keyof typeof Ionicons.glyphMap; title: string; subtitle?: string; trailing?: ReactNode; onPress?: () => void; accessibilityLabel?: string; style?: StyleProp<ViewStyle> }) {
  const colors = useTheme();
  const styles = useStyles(makeKitStyles);
  const {scale}=useContext(PreviewSize);
  const entering = useEntrance();
  const body = (
    <>
      {icon ? (
        <View style={[styles.rowIcon, { backgroundColor: colors.primaryPale }]}>
          <Ionicons name={icon} size={20} color={colors.primary} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle,{fontSize: typeScale.body*scale}]} numberOfLines={2}>{title}</Text>
        {subtitle ? <Text style={[styles.rowSubtitle,{fontSize: typeScale.caption*scale}]} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      {trailing}
    </>
  );
  if (!onPress) return <Animated.View style={[styles.row, style]} accessibilityLabel={accessibilityLabel} entering={entering}>{body}</Animated.View>;
  return (
    <Animated.View entering={entering}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title} style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }, style]}>
        {body}
      </Pressable>
    </Animated.View>
  );
}

/** Bottom sheet: a card that slides up over a dimmed backdrop. Tap the backdrop to close. */
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  const colors = useTheme();
  const styles = useStyles(makeKitStyles);
  // Drag the grab handle down to close. Scrolling and inputs in the body are unaffected.
  const { gesture: sheetPan, style: sheetDrag } = useSheetDrag(onClose);
  return (
    <Overlay visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} onPress={onClose} accessibilityLabel="Close" />
      <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':'height'} style={{flex:1,justifyContent:'flex-end'}} pointerEvents="box-none">
      <Animated.ScrollView keyboardShouldPersistTaps="handled" style={[styles.sheet,{maxHeight:'90%'},sheetDrag]}>
        <SheetHandle gesture={sheetPan} color={colors.border} />
        {title ? <Text style={styles.sheetTitle}>{title}</Text> : null}
        {children}
      </Animated.ScrollView>
      </KeyboardAvoidingView>
    </Overlay>
  );
}
