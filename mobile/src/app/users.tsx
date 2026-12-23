import { withScreen } from '../ui/Screen';
import {useCallback,useEffect,useState,useRef} from 'react';
import { Alert, View } from 'react-native';
import {router} from 'expo-router';
import {useTheme} from '../themeMode';
import {dashboardRoute} from '../viewRoutes';
import Skeleton from '../ui/Skeleton';
import {useRole} from '../useRole';
import {request} from '../shop';
import {fetchMe} from '../api/client';
import Button from '../components/Button';
import FadeSlideIn from '../components/FadeSlideIn';
import {Page,Card,Label,Link,Sheet,Field,Bars} from '../components/ShopUI';
import {istDateKey} from '../collectionStats';

type User={id:string;first_name:string;last_name:string;role:string;shop_name:string;phone_number:string;email:string;
 enabled:boolean;must_change_password:boolean;entries:number;members:number;last_login_at:string};
type Overview={total:number;active:number;admins:number;members:number;disabled:number;registrations:number;days:{day_key:string;registrations:number}[]};
const blank={firstName:'',lastName:'',email:'',mobile:'',shopName:''};
function Users(){ return <UserList key={useRole()}/> }
function UserList(){
 const c=useTheme();
 const role=useRole(),root=role==='SUPER_ADMIN';
 const [rows,setRows]=useState<User[]>([]),[owner,setOwner]=useState<User>(),[admins,showAdmins]=useState(false);
 const [stats,setStats]=useState<Overview>(),[page,setPage]=useState(0),[busy,working]=useState(false);
 const [form,edit]=useState(blank),[open,toggle]=useState(false),[shop,setShop]=useState('');
 const [audit,setAudit]=useState<string[]>([]);
 const generation=useRef(0);
 const load=useCallback(async()=>{
  if(!root&&role!=='ADMIN')return;
  const version=++generation.current;
  working(true);
  try{
   const me=await fetchMe();setShop(me.shopName||me.firstName+' Shop');
   const path=admins?'admin/admins':'users';
   const result=await request<User[]>(path+'?general='+(!admins)+'&page='+page+(owner?'&parent='+owner.id:''));
   if(version!==generation.current)return;
   setRows(result);
   if(root)setStats(await request<Overview>('admin/overview'));
  }catch{Alert.alert('Could not load users')}finally{if(version===generation.current)working(false)}
 },[role,root,page,owner,admins]);
 useEffect(()=>{void load()},[load]);
 async function save(path:string,body?:unknown){
  if(busy)return;
  working(true);
  try{
   const result=await request<{sent?:boolean;id:string;emailError?:string;passwordUnchanged?:boolean}>(path,'POST',body);
   toggle(false);edit(blank);
   if(result.sent===false){
    const status=result.passwordUnchanged?'The password was not changed.':
     path==='users'?'The account was saved.':'Check the account before retrying.';
    if(result.emailError==='NOT_CONFIGURED'){
     Alert.alert('Email setup required',status+' Ask the service administrator to configure email, then use Resend.');
    }else{
     Alert.alert('Email could not be sent',status+' Check the email address and mail service before trying again.',[
      {text:'Later'},{text:'Resend',onPress:()=>void save('users/'+result.id+'/reset-password')}]);
    }
   }
   if(result.sent)Alert.alert('Email sent','The temporary password expires in 72 hours.');
   await load();
  }catch(e){Alert.alert('Could not save',String(e))}finally{working(false)}
 }

 if(!root&&role!=='ADMIN')return null;
 const days:Record<string,number>={};
 for(let i=29;i>=0;i--)days[istDateKey(Date.now()-i*86400000)]=0;
 stats?.days.forEach(d=>{days[d.day_key]=d.registrations});
 return <Page title="User management" refresh={load} busy={busy}>
  {stats&&<FadeSlideIn><Card><Label big>{stats.total} registered</Label>
   <Label>{stats.admins} admins · {stats.members} general users</Label>
   <Label>{stats.active} active in 7 days · {stats.registrations} new this week · {stats.disabled} disabled</Label>
   <Label>Registrations · 30 days</Label>
   <View style={{flexDirection:'row',alignItems:'flex-end',height:64,gap:3}}>{Object.entries(days).map(([day,v])=>
    <View key={day} accessibilityLabel={day+' '+v} style={{flex:1,borderRadius:4,height:2+60*v/Math.max(1,...Object.values(days)),backgroundColor:c.primary}}/>)}</View>
  </Card></FadeSlideIn>}
  <Button label="Create general user" onPress={()=>{edit({...blank,shopName:owner?.shop_name||shop});toggle(true)}}/>
  {root?<View style={{flexDirection:'row'}}>
   {['Admins','General users'].map((tab,i)=><Link key={tab} text={(admins===(i===0)?'✓ ':'')+tab}
    press={()=>{showAdmins(i===0);setOwner(undefined);setPage(0);setRows([])}}/>)}
  </View>:<Label big>My users</Label>}
  {busy&&!rows.length&&<Skeleton height={120}/>}
  {owner&&<Label big>{owner.shop_name||owner.first_name}</Label>}
  {audit.length>0&&<Card>{audit.map((line,i)=><Label key={i}>{line}</Label>)}<Link text="Close activity" press={()=>setAudit([])}/></Card>}
  {!rows.length&&!busy&&<Label>No users found</Label>}
  {rows.map(u=><Card key={u.id}><Label big>{u.first_name} {u.last_name}</Label>
   <Label>{u.shop_name} · {u.role.replace('_',' ')}</Label><Label>{u.email} · {u.phone_number}</Label>
   <Label>{!u.enabled?'Disabled':u.must_change_password?'Password not changed yet':'Active'} · {u.entries} entries</Label>
   <Label>Last login · {u.last_login_at?new Date(u.last_login_at).toLocaleString():'Never'}</Label>
   {u.role==='ADMIN'&&<Link text={'View '+u.members+' general users'} press={()=>{setOwner(u);showAdmins(false);setPage(0);setRows([])}}/>}
   <Link text="View" press={()=>router.push(dashboardRoute(u.id,u.role==='ADMIN'))}/>
   <View style={{flexDirection:'row',flexWrap:'wrap'}}>
   {u.role!=='SUPER_ADMIN'&&['reset-password',u.enabled?'disable':'enable'].map(action=>{
    const text=action==='reset-password'?(u.must_change_password?'Resend':'Reset password'):u.enabled?'Disable':'Enable';
    return <Link key={action} text={text} press={()=>Alert.alert(text+'?',u.first_name,[{text:'Cancel'},{text:'Confirm',onPress:()=>void save('users/'+u.id+'/'+action)}])}/>
   })}
   <Link text="Activity" press={async()=>{try{
     const list=await request<{action:string;occurred_at:string;actor_id:string}[]>('users/'+u.id+'/audit');
     setAudit(list.length?list.map(e=>e.action+' · '+new Date(e.occurred_at).toLocaleString()+' · '+e.actor_id):['No activity']);
    }catch{Alert.alert('Could not load activity')}}}/>
   </View>
  </Card>)}
  {page>0&&<Link text="Previous" press={()=>setPage(page-1)}/>}
  {rows.length===100&&<Link text="Next" press={()=>setPage(page+1)}/>}
  {open&&<Sheet close={()=>toggle(false)}><Label big>Create general user</Label>
   {(['firstName','lastName','email','mobile','shopName'] as const).map((key,i)=><Field key={key}
    label={['First name','Last name','Email','Mobile','Shop name'][i]} value={form[key]} numeric={key==='mobile'}
    locked={key==='shopName'&&(!root||!!owner)} set={v=>edit({...form,[key]:v})}/>)}
   <Button label="Create and email password" disabled={busy||Object.values(form).some(v=>!v.trim())} onPress={()=>save('users',{...form,parentAdminId:owner?.id})}/>
  </Sheet>}
 </Page>
}

export default withScreen(Users, { keyboard:true });
