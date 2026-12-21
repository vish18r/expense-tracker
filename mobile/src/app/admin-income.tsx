import AdminScreen from '../components/admin/AdminScreen';
import {Report} from '../components/ShopReport';

export default function AdminReport(){
  return <AdminScreen title="Daily income · Admin" backTo="/home"><Report income/></AdminScreen>;
}
