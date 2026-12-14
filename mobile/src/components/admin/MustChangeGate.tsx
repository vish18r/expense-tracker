import { useEffect } from 'react';
import { router } from 'expo-router';
import { getMustChangePassword } from '../../api/client';

/** On the main screens: if the server asked for a new password (first login), go there before anything else. */
export default function MustChangeGate() {
  useEffect(() => {
    getMustChangePassword()
      .then((must) => {
        if (must) router.replace('/set-password');
      })
      .catch(() => {});
  }, []);
  return null;
}
