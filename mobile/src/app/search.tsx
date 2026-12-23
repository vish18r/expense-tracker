import { withScreen } from '../ui/Screen';
import { Redirect } from 'expo-router';
import { useRole } from '../useRole';

function LegacySearch() {
  const role = useRole();
  return <Redirect href={role === 'GENERAL_USER' ? '/khata' : role === 'STAFF' ? '/home' : '/categories'} />;
}

export default withScreen(LegacySearch);
