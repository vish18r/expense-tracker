import { readThroughCache as cachedPersonalRead } from '../api/offlineReads';
import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Alert,FlatList,Pressable,View,RefreshControl,ActivityIndicator} from 'react-native';
import { space } from '../ui/designTokens';
import {router,useFocusEffect,useLocalSearchParams,Redirect} from 'expo-router';
import {Ionicons} from '@expo/vector-icons';
import {AppText as Text} from '../ui/AppText';
import {ScreenHeader,HeaderTitle,withScreen} from '../ui/Screen';
import {Card,SectionTitle,EmptyState} from '../ui/kit';
import Skeleton from '../ui/Skeleton';
import Chip from '../ui/Chip';
import Button from '../components/Button';
import HamburgerButton from '../components/HamburgerButton';
import {Sheet} from '../components/ShopUI';
import {LoanSummary,Quick,FriendCard,TransferCard,Action,row} from '../components/PersonalCards';
import PersonalForm,{Field,DateField,type Editor} from '../components/PersonalForm';
import PersonalNoticeHost from '../components/PersonalNoticeHost';
import SuccessBurstHost from '../ui/SuccessBurstHost';
import {showPersonalNotice} from '../personalNotice';
import {personal,exportPersonal,refreshPersonal,usePersonalSummary,failure} from '../api/personal';
import {label,methods,query,readable,type Friend,type Transfer,type Page,type Monthly} from '../personal';
import {useTheme} from '../themeMode';
import {useRole} from '../useRole';
import {formatMoney} from '../format';
import {fetchGoals,type GoalsResponse} from '../api/goals';
import {ApiError} from '../api/client';
import {exitAccount} from '../components/confirmLogout';

const path='/personal-transactions';
const initial={type:'',method:'',start:'',end:'',status:'',sort:'latest',settled:'',overdue:'',active:''};
type Item=Friend|Transfer;
function PersonalScreen(){
 const role=useRole();
 if(!role)return <Skeleton height={120}/>;
 if(role==='GENERAL_USER')return <Redirect href="/khata"/>;
 if(role==='STAFF')return <Redirect href="/home"/>;
 return <Book/>;
}
function SavingsCard({revision}:{revision:number}){
 const c=useTheme();
 const [goals,setGoals]=useState<GoalsResponse|null>();
 useFocusEffect(useCallback(()=>{
  let active=true;
  void fetchGoals().then(data=>{if(active)setGoals(data)})
   .catch(()=>{if(active)setGoals(null)});
  return ()=>{active=false};
 },[revision]));
 return <Pressable accessibilityRole="button" accessibilityLabel="View savings goals"
  onPress={()=>router.push('/savings-goals')}
  style={({pressed})=>({opacity:pressed?0.7:1})}>
  <Card style={{gap:6}}>
  <View style={row}>
   <SectionTitle style={{flex:1,marginTop:0,marginBottom:0}}>Savings goals</SectionTitle>
   <Ionicons name="chevron-forward" size={20} color={c.primary}/>
  </View>
  {goals===undefined?<Skeleton height={24}/>:goals===null?
   <Text style={{color:c.primary}}>Savings unavailable. Tap to view goals.</Text>:
   <Text style={{color:c.textPrimary,fontWeight:'700'}}>{formatMoney(goals.totalSaved)} saved of {formatMoney(goals.totalTarget)}</Text>}
  </Card>
 </Pressable>;
}
function Book(){
 const {friendId,history}=useLocalSearchParams<{friendId?:string;history?:string}>();
 const tx=!!friendId||history==='all',c=useTheme();
 const summary=usePersonalSummary(false);
 const summaryFresh=useRef(false);
 const [friend,setFriend]=useState<Friend>(),[editor,edit]=useState<Editor>(),[selected,select]=useState<Transfer>();
 const [rows,setRows]=useState<Item[]>([]),[months,setMonths]=useState<Monthly[]>([]);
 const [filters,filter]=useState(initial),[open,toggle]=useState(false),[search,find]=useState(''),[q,apply]=useState('');
 const [showSearch,show]=useState(!tx);
 const [focusSearch,focus]=useState(false);

 const [loading,load]=useState(true),[refreshing,pull]=useState(false),[busy,work]=useState(false);
 const [error,fail]=useState(''),[revision,reload]=useState(0),[expired,expire]=useState(false);
 const next=useRef<number|null>(null),serial=useRef(0),pending=useRef(false);
 const list=useRef<FlatList<Item>>(null);
 const controller=useRef<AbortController|null>(null);
 const params=query({...filters,q,friendId});
 useEffect(()=>{const timer=setTimeout(()=>apply(search.trim()),280);return ()=>clearTimeout(timer)},[search]);
 const refresh=()=>{summaryFresh.current=false;pull(true);reload(n=>n+1)};
 useFocusEffect(useCallback(()=>()=>{summaryFresh.current=false},[]));
 const fetchPage=useCallback(async(page:number)=>{
  if(page&&pending.current)return;
  const id=++serial.current;
  controller.current?.abort();
  const {signal}=controller.current=new AbortController();
  pending.current=true;fail('');work(true);
  if(!page)next.current=null;
  try{
   const [result,who,report]=await Promise.all([
    cachedPersonalRead('personal:list:'+(tx?'tx':'friends')+':'+params+':'+page,()=>personal<Page<Item>>((tx?'/transactions?':'/friends?')+params+'&page='+page,'GET',undefined,signal)),
    !page&&friendId?personal<Friend>('/friends/'+friendId,'GET',undefined,signal):undefined,
    !page&&tx?cachedPersonalRead('personal:reports:'+params,()=>personal<Monthly[]>('/reports?'+params,'GET',undefined,signal)):undefined,
    !page&&!tx&&!summaryFresh.current?refreshPersonal():undefined
   ]);
   if(serial.current!==id)return;
   if(!page){summaryFresh.current=true;setFriend(who);setMonths(report??[])}
   setRows(old=>page?[...old,...result.items]:result.items);
   next.current=result.hasNext?page+1:null;
  }catch(e){
   if(serial.current===id&&e instanceof ApiError&&e.status===404&&friendId){
    void refreshPersonal(true).catch(()=>{});
    showPersonalNotice('Friend not found','This friend is no longer available. The list has been refreshed.',()=>{if(router.canGoBack())router.back()});
   }else if(serial.current===id){fail(failure(e));expire(e instanceof ApiError&&e.status===401)}
  }finally{
   if(serial.current===id){work(false);load(false);pull(false);pending.current=false}
  }
 },[params,tx,friendId]);
 useFocusEffect(useCallback(()=>{
  void fetchPage(0);
  return ()=>{serial.current++;controller.current?.abort();pending.current=false};
 },[fetchPage,revision]));
 const more=()=>{if(next.current!==null&&!pending.current&&!error)void fetchPage(next.current)};
 const changed=()=>{
  void refreshPersonal(true).catch(()=>{});
  refresh();
 };
 async function mutate(url:string,method:string,message:string){
  try{await personal(url,method);changed();showPersonalNotice(message)}catch(e){showPersonalNotice('Unable to save',failure(e))}
 }
 // Render a temporary status overlay without overwriting confirmed page data.
 const updating=useRef(new Set<string>());
 const [pendingStatus,setPendingStatus]=useState<Record<string,boolean>>({});
 async function changeStatus(f:Friend){
  if(updating.current.has(f.id))return;
  updating.current.add(f.id);
  setPendingStatus(old=>({...old,[f.id]:!f.active}));
  try{
   await personal('/friends/'+f.id+(f.active?'':'/restore'),f.active?'DELETE':'POST');
   setRows(old=>old.map(item=>item.id===f.id&&'active' in item?{...item,active:!f.active}:item));
   setFriend(old=>old?.id===f.id?{...old,active:!f.active}:old);
   changed();
   showPersonalNotice('Friend updated');
  }catch(e){showPersonalNotice('Unable to save',failure(e))}
  finally{
   updating.current.delete(f.id);
   setPendingStatus(old=>{const next={...old};delete next[f.id];return next});
  }
 }
 function archive(f:Friend){
  Alert.alert(f.active?'Archive friend?':'Restore friend?','All entries and balances will be kept.',[
   {text:'Cancel',style:'cancel'},{text:f.active?'Archive':'Restore',onPress:()=>void changeStatus(f)}]);
 }
 function remove(t:Transfer){
  select(undefined);
  Alert.alert('Delete transaction?','Are you sure you want to delete this transaction? Your outstanding balance will be recalculated.',[
   {text:'Cancel',style:'cancel'},{text:'Delete',style:'destructive',onPress:()=>void mutate('/transactions/'+t.id,'DELETE','Transaction deleted')}]);
 }
 function eraseFriend(f:Friend){
  Alert.alert('Delete friend?',`${f.name} and all their transactions will be permanently deleted. This cannot be undone.`,[
   {text:'Cancel',style:'cancel'},{text:'Delete',style:'destructive',onPress:()=>void mutate('/friends/'+f.id+'/permanent','DELETE','Friend deleted')}]);
 }
 function card(f:Friend,detail=false){
  const pending=pendingStatus[f.id];
  return <FriendCard friend={pending===undefined?f:{...f,active:pending}} saving={pending!==undefined} choose={kind=>edit({friend:f,kind})} edit={()=>edit({friend:f})} archive={()=>archive(f)} erase={()=>eraseFriend(f)}
   open={detail?undefined:()=>router.push({pathname:path,params:{friendId:f.id}})}/>;
 }
 const change=(key:keyof typeof initial,value:string)=>filter(old=>({...old,[key]:value,
  ...(key==='type'&&value==='MONEY_RECEIVED'?{settled:'',overdue:''}:{})}));
 function chips(key:keyof typeof initial,options:readonly string[]){
  return <View style={row}>{options.map(option=><Chip key={option} selected={filters[key]===option} label={option?label(option):'All'}
   onPress={()=>change(key,option)}/>)}</View>;
 }
 function icon(name:keyof typeof Ionicons.glyphMap,title:string,press:()=>void){
  return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={press}
    style={{borderRadius:22,backgroundColor:c.card,borderWidth:1,borderColor:c.cardBorder,minHeight:44,minWidth:44,alignItems:'center',justifyContent:'center'}}><Ionicons name={name} size={23} color={c.primary}/></Pressable>;
 }
 const back=()=>router.canGoBack()?router.back():router.replace(path);
 const monthly=React.useMemo(()=>new Map(months.map(m=>[m.month,m])),[months]);
 const filtered=!!q||Object.entries(filters).some(([k,v])=>v&&k!=='sort');
 const historyPage=()=>router.push({pathname:path,params:{history:'all'}});
 const header=<View style={{gap:12}}>
  {!tx&&summary&&<>
   <LoanSummary data={summary} history={historyPage}/>
   {summary.outstandingBalance===0&&<Text style={{color:c.income}}>{summary.totalFriends?'All friends settled':'No outstanding balances'}</Text>}
   <Quick choose={kind=>edit({kind})}/>
  </>}
  {!tx&&!summary&&<Action title="All transactions ?" press={historyPage}/>}
  {!tx&&<SavingsCard revision={revision}/>}
  {friend&&card(friend,true)}
  <View style={[row,{justifyContent:'space-between'}]}>
   <SectionTitle style={{marginTop:0,marginBottom:0,flexShrink:1}}>{tx?'Transaction history':'My Friends'}</SectionTitle>
   {!tx?<Action title="+ Add Friend" press={()=>edit({})}/>:<Action title="Export CSV" press={()=>void exportPersonal(params).catch(e=>showPersonalNotice('Export failed',failure(e)))}/>}
  </View>
  {showSearch&&<Field key={String(focusSearch)} autoFocus={focusSearch} onBlur={()=>focus(false)} title="Friend name or mobile number" value={search} onChangeText={find}/>}
  <View style={row}>
   {!friendId&&['','PENDING','PARTIALLY_PAID','SETTLED'].map(v=>
    <Chip key={v} selected={filters.status===v&&!filters.overdue&&!filters.settled} label={v?label(v):'All'} onPress={()=>filter({...filters,status:v,overdue:'',settled:''})}/>)}
   <Chip label="Overdue" selected={!!filters.overdue} onPress={()=>filter({...filters,type:'',status:'',settled:'',overdue:filters.overdue?'':'true'})}/>
   {tx&&<Chip label="Repaid loans" selected={!!filters.settled}
    onPress={()=>filter({...filters,type:'',status:'',overdue:'',settled:filters.settled?'':'true'})}/>}
   <Action title={open?'Hide filters':'Filters & sort'} press={()=>toggle(!open)}/>
  </View>
  {open&&<View style={{gap:space.xs}}>
   {tx?<>
    <Text style={{color:c.textSecondary}}>Transaction type</Text>{chips('type',['','MONEY_GIVEN','MONEY_RECEIVED'])}
    <Text style={{color:c.textSecondary}}>Payment method</Text>{chips('method',['',...methods])}
    <DateField title="Start date" optional value={filters.start} set={v=>change('start',v)}/>
    <DateField title="End date" optional value={filters.end} set={v=>change('end',v)}/>
   </>:<View style={row}>{['All friends','Active','Archived'].map((title,i)=>
    <Chip key={title} label={title} selected={filters.active===['','true','false'][i]} onPress={()=>change('active',['','true','false'][i])}/>)}</View>}
   <Text style={{color:c.textSecondary}}>Sort by</Text>
   {chips('sort',['latest','balance','name'])}
   <Action title="Clear filters" press={()=>{filter(initial);find('')}}/>
  </View>}
  {!!error&&<><Text accessibilityRole="alert" style={{color:c.expense}}>{error}</Text>
    <Button label={expired?'Sign in again':'Retry'} onPress={()=>expired?void exitAccount():refresh()}/></>}
  {busy&&!loading&&!refreshing&&<ActivityIndicator color={c.primary}/>}
 </View>;
 return <View style={{flex:1,maxWidth:840,width:'100%',alignSelf:'center'}}>
  <ScreenHeader>
   {tx?icon('arrow-back','Back',back):<HamburgerButton/>}
   <HeaderTitle>{friendId?'Friend Details':tx?'All Transactions':'Personal Transactions'}</HeaderTitle>
   {!friendId&&icon('search-outline','Search',()=>{list.current?.scrollToOffset({offset:0});show(true);focus(true)})}
   {!!friendId&&<View style={{width:44}}/>}
  </ScreenHeader>
  <FlatList ref={list} data={rows} keyExtractor={item=>item.id} ListHeaderComponent={header}
   contentContainerStyle={{padding:20,gap:space.sm,paddingBottom:space.xl}} keyboardShouldPersistTaps="handled"
   refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh}/>}
   onEndReached={more} onEndReachedThreshold={0.3}
   ListFooterComponent={next.current!==null&&!busy?<Action title="Load more" press={more}/>:undefined}
   ListEmptyComponent={loading?<Skeleton height={176}/>:error?undefined:<EmptyState icon="wallet-outline"
    title={filtered?'No search results':tx?'No transactions available':'No friends added'}
    body={filtered?'Try another search or clear filters.':tx?'Your history will appear here.':'Add a friend to record your first loan.'}/>}
   renderItem={({item,index})=>{
    if(!('transactionType' in item))return card(item);
    const month=item.transactionDate.slice(0,7);
    const previous=rows[index-1] as Transfer|undefined;
    const group=filters.sort==='latest'&&previous?.transactionDate.slice(0,7)!==month;
    return <TransferCard item={item} month={group?monthly.get(month):undefined} actions={()=>select(item)} remove={()=>remove(item)}/>;
   }}/>
  {editor&&<PersonalForm editor={editor} close={()=>edit(undefined)} refresh={changed}/>}
  <PersonalNoticeHost/>
  <SuccessBurstHost/>
  {selected&&<Sheet close={()=>select(undefined)}>
   <SectionTitle>Transaction details</SectionTitle>
   <Text selectable style={{color:c.textPrimary}}>{[selected.name,label(selected.transactionType),formatMoney(selected.amount),
    readable(selected.transactionDate),label(selected.paymentMethod),selected.referenceNumber,selected.notes,
    'Balance '+formatMoney(selected.runningBalance),selected.id].filter(Boolean).join('\n')}</Text>
   <Action title="View Details" press={()=>{select(undefined);if(!friendId)router.push({pathname:path,params:{friendId:selected.friendId}});else list.current?.scrollToOffset({offset:0})}}/>
   {selected.active&&<>
    <Action title="Edit Transaction" press={async()=>{
      try{const f=friend??await personal<Friend>('/friends/'+selected.friendId);
       edit({friend:f,entry:selected,kind:selected.transactionType});select(undefined)}
      catch(e){showPersonalNotice('Unable to load',failure(e))}
    }}/>
    <Action title="Delete Transaction" danger press={()=>remove(selected)}/>
   </>}
  </Sheet>}
 </View>;
}
export default withScreen(PersonalScreen,{top:true,bottom:true});
