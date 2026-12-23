import { withScreen } from '../ui/Screen';
import AdminScreen from '../components/admin/AdminScreen';
import {Report} from '../components/ShopReport';

function AdminReport(){
  return <AdminScreen title="Daily collection · Admin" backTo="/home"><Report/></AdminScreen>;
}

export default withScreen(AdminReport, { bottom:true, keyboard:true });
