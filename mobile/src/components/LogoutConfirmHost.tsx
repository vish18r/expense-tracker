import React from 'react';
import {View} from 'react-native';
import {AppText as Text} from '../ui/AppText';
import {Sheet} from '../ui/kit';
import Button from './Button';
import PressableScale from '../ui/PressableScale';
import {useTheme} from '../themeMode';
import {scale as typeScale} from '../typography';
import {closeLogoutPrompt, confirmPendingLogout, useLogoutPrompt} from '../logoutPrompt';

/**
 * The app's standard "Do you want to log out?" sheet. Mounted once at the root so every
 * Log out button (profile, side menu, shop, admin, set-password) shows the same popup.
 */
export default function LogoutConfirmHost() {
  const c = useTheme();
  const pending = useLogoutPrompt();
  return (
    <Sheet visible={!!pending} onClose={closeLogoutPrompt} title="Log out?">
      <Text style={{color: c.textSecondary, fontSize: typeScale.body, marginBottom: 20}}>
        Do you want to log out?
      </Text>
      <View style={{gap: 12}}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Log out"
          onPress={confirmPendingLogout}
          style={{
            minHeight: 52,
            borderRadius: 12,
            borderWidth: 1.5,
            borderColor: c.expense,
            backgroundColor: c.expensePale,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text numberOfLines={1} style={{color: c.expense, fontSize: typeScale.body, fontWeight: '600'}}>Log out</Text>
        </PressableScale>
        <Button label="Stay signed in" variant="outline" onPress={closeLogoutPrompt} />
      </View>
    </Sheet>
  );
}
