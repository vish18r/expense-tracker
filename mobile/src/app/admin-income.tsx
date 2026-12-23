import { withScreen } from '../ui/Screen';
import AdminScreen from '../components/admin/AdminScreen';
import {Report} from '../components/ShopReport';

function AdminReport(){
  return <AdminScreen title="Daily income · Admin" backTo="/home"><Report income/></AdminScreen>;
}

export default withScreen(AdminReport, { bottom:true, keyboard:true });
