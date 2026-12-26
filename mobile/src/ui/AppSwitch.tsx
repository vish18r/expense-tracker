import { Switch, type SwitchProps } from 'react-native';
import { useTheme } from '../themeMode';

/** The one toggle for every screen: track, thumb and off state all come from the active theme. */
export default function AppSwitch(props: SwitchProps) {
  const colors = useTheme();
  return (
    <Switch
      {...props}
      trackColor={{ false: colors.border, true: colors.primary }}
      thumbColor={props.value ? colors.onPrimary : colors.textSecondary}
      ios_backgroundColor={colors.border}
    />
  );
}
