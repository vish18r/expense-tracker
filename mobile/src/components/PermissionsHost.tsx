import { useEffect } from 'react';
import { router } from 'expo-router';
import { hasBeenPromptedForPermissions } from '../permissionsSetup';

/** Opens the one-time permissions screen the first time a logged-in user reaches the main tabs. */
export default function PermissionsHost() {
  useEffect(() => {
    hasBeenPromptedForPermissions()
      .then((done) => {
        if (!done) router.push('/permissions');
      })
      .catch(() => {});
  }, []);
  return null;
}
