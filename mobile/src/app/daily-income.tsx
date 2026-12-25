import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { withScreen, ScreenHeader, HeaderTitle } from '../ui/Screen';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import { Alert, FlatList, Pressable, ScrollView, View } from 'react-native';
import {router,useFocusEffect,useLocalSearchParams} from 'expo-router';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Ionicons} from '@expo/vector-icons';
import Animated,{FadeInUp,FadeOut} from 'react-native-reanimated';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import {IncomeSheet,incomeDefaults} from '../components/IncomeSheet';
import {IncomeSources} from '../components/IncomeSources';
import {Highlight} from '../components/SearchBar';
import HamburgerButton from '../components/HamburgerButton';
import Button from '../components/Button';
import Skeleton from '../ui/Skeleton';
import AnimatedNumber from '../ui/AnimatedNumber';
import {useTheme} from '../themeMode';
import {fonts} from '../theme';
import {useWhoAmI} from '../useRole';
import {formatMoney} from '../format';
import {dayRange,dayStartMs,formatDateIST,formatTimeIST,istDateKey,monthRange,shiftDay} from '../collectionStats';
import {incomeRows,incomeSources,writeIncome,incomePendingCount,type IncomeEntry,type IncomeSource} from '../incomeStore';
import {incomeStats,matchIncome} from '../incomeStats';
import {syncIncome} from '../dailyCloudSync';
import {haptic} from '../ui/motion';

const money=(paise:number)=>formatMoney(paise/100);
const sheetRow=(r:IncomeEntry)=>({id:0,source:r.sourceId,amount:r.amountPaise/100,payerName:r.customerName,note:r.note,occurredAt:r.occurredAt});

function DailyIncome(){
  const c=useTheme(), insets=useSafeAreaInsets(), who=useWhoAmI();
  const params=useLocalSearchParams<{day?:string;entry?:string}>();
  const staff=who.role==='STAFF';
  const [today,setToday]=useState(()=>istDateKey(Date.now()));
  const [chosen,setDay]=useState(params.day&&/^\d{4}-\d{2}-\d{2}$/.test(params.day)?params.day:today);
  const day=staff?today:chosen;
  const [rows,setRows]=useState<IncomeEntry[]>([]);
  const [custom,setCustom]=useState<IncomeSource[]>([]);
  const query = '';
  const [filter,setFilter]=useState('');
  const [loaded,setLoaded]=useState(false);
  const [refreshing,setRefreshing]=useState(false);
  const [pending,setPending]=useState(0);
  const [offline,setOffline]=useState(false);
  const [manager,manage]=useState(false);
  const [open,setOpen]=useState(false);
  const [editing,edit]=useState<IncomeEntry>();
  const [tick,setTick]=useState(0);
  const [focus,setFocus]=useState(params.entry);
  const generation=useRef(0);

  const months=useMemo(()=>monthRange(day.slice(0,7)),[day]);
  const load=useCallback(async()=>{
    const request=++generation.current;
    try{
      const [entries,sources,count]=await Promise.all([
        query?incomeRows(who.role):incomeRows(who.role,months.start,months.end),incomeSources(),incomePendingCount()
      ]);
      if(request!==generation.current)return;
      setRows(entries);setCustom(sources);setPending(count);setLoaded(true);
    }catch{if(request===generation.current){setLoaded(true);setOffline(true);}}
  },[who.role,months,query]);
  const latestLoad=useRef(load);
  latestLoad.current=load;
  const refresh=useCallback(async()=>{
    setRefreshing(true);
    const success=await syncIncome();
    setOffline(!success);
    await latestLoad.current();
    setRefreshing(false);
  },[]);
  useFocusEffect(useCallback(()=>{
    void load();
    return ()=>{generation.current++;};
  },[load]));
  useFocusEffect(useCallback(()=>{
    void refresh();
    function checkDate(){
      const key=istDateKey(Date.now());
      if(key!==today){setRows([]);setToday(key);setDay(key);setOpen(false);}
    }
    checkDate();
    const timer=setInterval(checkDate,15000);
    return ()=>clearInterval(timer);
  },[refresh,today]));
  useEffect(()=>{setFilter('');},[day]);
  useEffect(()=>{
    if(!tick)return;
    const id=setTimeout(()=>setTick(0),1400);
    return ()=>clearTimeout(id);
  },[tick]);

  const channels=[...incomeDefaults,...custom];
  const source=(id:string)=>channels.find(x=>x.clientId===id)??incomeDefaults[5];
  const range=dayRange(day);
  const daily=rows.filter(r=>r.occurredAt>=range.start&&r.occurredAt<range.end);
  const stats=incomeStats(daily);
  const month=incomeStats(rows.filter(r=>r.occurredAt>=months.start&&r.occurredAt<months.end));
  const results=(query?rows.filter(matchIncome(query,channels)):daily).filter(r=>!filter||r.sourceId===filter);
  const visible=focus?results.filter(r=>r.clientId===focus):results;
  const available=channels.filter(x=>!('deletedAt' in x)||!x.deletedAt||editing?.sourceId===x.clientId);
  const last=rows.find(r=>available.some(x=>x.clientId===r.sourceId));
  const title={fontSize: typeScale.heading,fontWeight:fonts.semiBold,color:c.textPrimary};
  const sub={color:c.textSecondary,fontSize: typeScale.caption,fontWeight:fonts.regular};
  const line={flexDirection:'row' as const,alignItems:'center' as const,gap:10};
  const card={backgroundColor:c.card,padding:16,borderRadius:20,borderWidth:1,borderColor:c.cardBorder,gap:12};
  const touch={minHeight:44,minWidth:44,justifyContent:'center' as const,alignItems:'center' as const};
  function saved(key:string){
    setDay(key);setFocus(undefined);setFilter('');setTick(Date.now());haptic.success();
    void latestLoad.current().then(refresh);
  }
  function begin(row?:IncomeEntry){edit(row);setOpen(true);}
  function confirm(row:IncomeEntry,remove:boolean){
    Alert.alert(remove?'Delete income?':'Edit income?',remove?'This removes the entry from totals and keeps its history.':'Open this payment for changes?',[
      {text:'Cancel',style:'cancel'},
      {text:remove?'Delete':'Edit',style:remove?'destructive':'default',onPress:()=>{
        if(!remove)return begin(row);
        void writeIncome(row,who.role,who.name,row,true).then(()=>saved(day)).catch(()=>Alert.alert('Could not change this entry.'));
      }}
    ]);
  }
  const add=<Button label="Add income" onPress={()=>begin()} disabled={!who.role}/>;
  return <View style={{flex:1,paddingTop:insets.top,backgroundColor:c.background}}>
    <ScreenHeader>
      <HamburgerButton/><HeaderTitle>Daily income</HeaderTitle>
      {who.role==='SUPER_ADMIN'&&<Pressable style={touch} onPress={()=>router.push('/admin-income')}>
        <Text style={{...title,color:c.income}}>Admin</Text></Pressable>}
    </ScreenHeader>
    <View style={{...line,justifyContent:'space-between',paddingHorizontal:12}}>
      <Pressable accessibilityLabel="Previous day" disabled={staff} style={touch} onPress={()=>{setFocus(undefined);setDay(shiftDay(day,-1));}}>
        {!staff&&<Ionicons name="chevron-back" size={21} color={c.textPrimary}/>}</Pressable>
      <Pressable style={touch} onPress={()=>{setDay(today);setFocus(undefined);}}>
        <Text style={title}>{today===day?'Today, ':''}{formatDateIST(dayStartMs(day))}</Text>
      </Pressable>
      <Pressable accessibilityLabel="Next day" disabled={staff||day>=today} style={touch} onPress={()=>{setFocus(undefined);setDay(shiftDay(day,1));}}>
        {!staff&&<Ionicons name="chevron-forward" size={21} color={day>=today?c.textSecondary:c.textPrimary}/>}</Pressable>
    </View>
    {!loaded?<View style={{padding:16,gap:12}}><Skeleton height={180} radius={20}/><Skeleton height={70} radius={14}/></View>:
    <FlatList data={visible} keyExtractor={r=>r.clientId} refreshing={refreshing} onRefresh={refresh}
      contentContainerStyle={{padding:20,paddingBottom:insets.bottom+90,gap:16}} keyboardShouldPersistTaps="handled"
      ListHeaderComponent={<View style={{gap:12}}>
        {!query&&<>
          <View style={{...card,backgroundColor:c.ink,borderColor:c.ink,padding:24,gap:4}}>
            <Text style={{...sub,color:c.onInkMuted}}>Daily income · {stats.count} entries</Text>
            <AnimatedNumber value={stats.total} format={money} style={{fontWeight:fonts.bold,fontSize: typeScale.display,lineHeight:42,color:c.onInk,fontVariant:['tabular-nums']}}/>
            <View style={{...line,justifyContent:'space-between',marginTop:16}}>
              {[['Average',stats.average,`${stats.count} entries`],['This month',month.total,`${month.count} entries`],['Best day',month.best?.[1]??0,month.best?formatDateIST(dayStartMs(month.best[0])):'No sales yet']].map(([label,n,detail])=>
                <View key={label} style={{flex:1,gap:4}}><Text style={{...sub,color:c.onInkMuted}}>{label}</Text>
                  <AnimatedNumber value={Number(n)} format={money} style={{fontWeight:fonts.semiBold,fontSize: typeScale.body,color:c.onInk,textAlign:'left',fontVariant:['tabular-nums']}}/>
                  <Text style={{...sub,color:c.onInkMuted}} numberOfLines={1}>{String(detail)}</Text>
                </View>)}
            </View>
          </View>
          <View style={{...line,justifyContent:'space-between'}}><Text style={title}>By source</Text>
            {who.role&&!staff&&<Pressable style={touch} onPress={()=>manage(true)}><Text style={{color:c.primary}}>Manage sources</Text></Pressable>}
          </View>
          {!!stats.count&&<ScrollView horizontal contentContainerStyle={{gap:10}}>
            {[...stats.sources].map(([id,g])=>{
              const x=source(id);
              return <Pressable key={id} onPress={()=>setFilter(id===filter?'':id)}
                style={{...card,padding:12,borderRadius:16,gap:6,borderWidth:filter===id?2:1,borderColor:filter===id?x.color:c.cardBorder,minWidth:136}}>
                <Text style={{color:c.textPrimary}}>{x.icon} {x.name} · {g.count}</Text>
                <Text style={title}>{money(g.paise)}</Text>
                <View style={{backgroundColor:c.inputBackground}}><View style={{height:4,backgroundColor:x.color,width:`${100*g.paise/stats.total}%`}}/></View>
              </Pressable>;
            })}
          </ScrollView>}
        </>}
        {visible.length>0&&add}
        {!!(offline||pending)&&<Pressable onPress={refresh} style={touch}><Text style={sub}>{offline?'Offline · ':''}{pending} waiting to sync · Retry</Text></Pressable>}
        {!!(focus||filter)&&<Pressable style={touch} onPress={()=>{setFilter('');setFocus(undefined);}}><Text style={{color:c.primary}}>Show all entries</Text></Pressable>}
        <Text style={title}>{query?'Search results':'Entries'}</Text>
      </View>}
      ListEmptyComponent={<View style={card}>{!query&&<Text style={sub}>No income recorded for this day.</Text>}{add}</View>}
      renderItem={({item:r})=>{
        const channel=source(r.sourceId);
        return <Swipeable renderRightActions={()=><View style={{...line,padding:10}}>
          <Pressable style={touch} onPress={()=>confirm(r,false)}><Text style={{color:c.primary}}>Edit</Text></Pressable>
          <Pressable style={touch} onPress={()=>confirm(r,true)}><Text style={{color:c.expense}}>Delete</Text></Pressable>
        </View>}>
          <Pressable style={{...card,...line}} onPress={()=>confirm(r,false)} onLongPress={()=>confirm(r,true)}>
            <View style={{width:40,height:40,borderRadius:14,backgroundColor:c.primaryPale,alignItems:'center',justifyContent:'center'}}><Text style={{color:channel.color,fontSize: typeScale.heading}}>{channel.icon}</Text></View>
            <View style={{flex:1,gap:4}}>
              <Text style={title}><Highlight query={query} text={r.customerName||r.note||channel.name}/></Text>
              {!!r.customerName&&!!r.note&&<Text style={sub}><Highlight text={r.note} query={query}/></Text>}
              <Text style={sub}><Highlight text={channel.name+' · '+(r.authorName||r.addedBy)} query={query}/></Text>
              <Text style={sub}>{query?formatDateIST(r.occurredAt)+' · ':''}{formatTimeIST(r.occurredAt)}</Text>
            </View>
            <Text style={{...title,color:c.income}}><Highlight text={money(r.amountPaise)} query={query}/></Text>
          </Pressable>
        </Swipeable>;
      }}/>
    }
    {!!tick&&!open&&<Animated.View key={tick} entering={FadeInUp} exiting={FadeOut} pointerEvents="none" style={{position:'absolute',bottom:insets.bottom+22,alignSelf:'center',backgroundColor:c.incomePale,borderRadius:24,padding:12}}>
      <Text style={{...title,color:c.income}}>✓ Saved</Text></Animated.View>}
    {manager&&<IncomeSources items={custom} role={who.role} close={()=>manage(false)} refresh={()=>{void load().then(refresh);}}/>}
    {open&&<IncomeSheet channels={available} owner={false} day={day} todayOnly={staff}
      editing={editing?sheetRow(editing):null} last={last?sheetRow(last):undefined} close={()=>setOpen(false)} saved={saved}
      onEntry={input=>writeIncome({...input,clientId:editing?.clientId??input.clientId},who.role,who.name,editing)}/>}
  </View>;
}

export default withScreen(DailyIncome, { keyboard:true });
