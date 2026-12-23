import { withScreen } from '../../ui/Screen';
import {useLocalSearchParams} from 'expo-router';
import {useWhoAmI} from '../../useRole';
import {canView} from '../../viewRoutes';
import {Blocked,Waiting} from '../../components/ViewedDashboard';
import {Book} from '../khata';
function UserDashboard(){
 const {id}=useLocalSearchParams<{id:string}>(),who=useWhoAmI();
 if(!who.ready)return <Waiting/>;
 if(!canView(who.role,false)||!id)return <Blocked/>;
 return <Book key={who.role+id} target={id}/>;
}

export default withScreen(UserDashboard, { keyboard:true });
