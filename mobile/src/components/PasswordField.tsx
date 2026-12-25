import { useState } from 'react';
import PressableScale from '../ui/PressableScale';
import { Ionicons } from '@expo/vector-icons';
import TextField from './TextField';
import { useTheme } from '../themeMode';

type Props = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  error?: string | null;
  placeholder?: string;
  leftIcon?: React.ReactNode;
};

export default function PasswordField({ label, value, onChangeText, error, placeholder, leftIcon }: Props) {
  const colors = useTheme();
  const [visible, setVisible] = useState(false);

  return (
    <TextField
      label={label}
      value={value}
      onChangeText={onChangeText}
      error={error}
      placeholder={placeholder ?? 'Create a password'}
      secureTextEntry={!visible}
      autoCapitalize="none"
      autoCorrect={false}
      leftIcon={leftIcon}
      rightElement={
        <PressableScale
          onPress={() => setVisible((v) => !v)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={visible ? 'Hide password' : 'Show password'}
          accessibilityState={{ checked: visible }}
        >
          <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textSecondary} />
        </PressableScale>
      }
    />
  );
}
