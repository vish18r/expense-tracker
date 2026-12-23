import { withScreen } from '../ui/Screen';
import {confirmLogout} from '../components/confirmLogout';
import {router} from 'expo-router';
import {clearWhoAmI,useWhoAmI} from '../useRole';
import {clearToken} from '../api/client';
import {request} from '../shop';
import {Page,Card,Label,Link} from '../components/ShopUI';
function ShopProfile(){
 const me=useWhoAmI();
 return <Page title="Profile"><Card><Label big>{me.name}</Label><Label>{me.email}</Label>
  <Link text="Change password" press={()=>router.push('/set-password?voluntary=1')}/>
  <Link text="Log out" press={()=>confirmLogout()}/>
 </Card></Page>
}

export default withScreen(ShopProfile);
