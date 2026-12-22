import { Redirect } from 'expo-router';
import { useRole } from '../useRole';

export default function LegacySearch() {
  const role = useRole();
  return <Redirect href={role === 'GENERAL_USER' ? '/khata' : role === 'STAFF' ? '/home' : '/categories'} />;
}
