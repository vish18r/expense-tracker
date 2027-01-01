import {scale as typeScale} from '../typography';
import AppSwitch from '../ui/AppSwitch';
import { space } from '../ui/designTokens';
import { AppText as Text, AppTextInput as TextInput } from '../ui/AppText';
import {useEffect,useState} from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import {router} from 'expo-router';
import {File,Paths} from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {Highlight} from './SearchBar';
import {defaults} from './IncomeSheet';
import {apiFetch,fetchText, getServerAddress,getToken} from '../api/client';
import {readThroughCache as cachedRead} from '../api/offlineReads';
import {formatMoney} from '../format';
import {istDateKey,shiftDay,formatTimeIST} from '../collectionStats';
import {isDateKey} from '../adminQuery';
import {useTheme} from '../themeMode';
import {fonts} from '../theme';
import {syncIncome,syncDailyCloudBestEffort} from '../dailyCloudSync';
import {notifyCollectionChanged} from '../collectionEvents';
import Chip from '../ui/Chip';
import Button from './Button';


type Rank={key:string;label:string;paise:number;count:number;color?:string};
type Summary={total:number;count:number;cash:number;online:number;staff:Rank[];sources:Rank[];days:Rank[];
  differences:Record<string,number>;shareTotal:boolean};
type Entry={id:string;name:string;staff:string;channel:string;source:string;time:string;paise:number;
  note?:string;payer?:string;voided:boolean;edited:boolean};
type Event={actor:string;reason?:string;action:string;time:string};
const money=(paise:number)=>formatMoney(paise/100);


export function Report({income=false}:{income?:boolean}){
  const base=income?'/api/admin/daily-income':'/api/admin/daily-collection';
  const post=(path:string,data:unknown)=>apiFetch(base+path,{method:'POST',body:JSON.stringify(data)});
  const c=useTheme();
  const today=istDateKey(Date.now());
  const [from,setFrom]=useState(today);
  const [to,setTo]=useState(today);
  const [preset,setPreset]=useState('Today');
  const q = '';
  const [staff,setStaff]=useState('');
  const [source,setSource]=useState('');
  const [type,setType]=useState('');
  const [min,setMin]=useState('');
  const [max,setMax]=useState('');
  const [closing,setClosing]=useState('');
  const [rows,setRows]=useState<Entry[]>([]);
  const [summary,setSummary]=useState<Summary>();
  const [options,setOptions]=useState<Summary>();
  const [selected,select]=useState('');
  const [reason,setReason]=useState('');
  const [events,setEvents]=useState<Event[]>([]);
  const [refresh,reload]=useState(0);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [more,setMore]=useState(false);
  const [filterOpen,showFilters]=useState(false);
  const range='?from='+encodeURIComponent(from)+'&to='+encodeURIComponent(to);
  const params=range+Object.entries({staff,source,min,max,type,q}).filter(([,v])=>v)
    .map(([k,v])=>'&'+k+'='+encodeURIComponent(v)).join('');
  const filtered=range!==params;
  const valid=isDateKey(from)&&isDateKey(to)&&from<=to&&[min,max].every(v=>!v||/^\d+(\.\d{1,2})?$/.test(v))
    &&(!min||!max||+min<=+max);
  const title={color:c.textPrimary,fontSize: typeScale.heading,fontWeight:fonts.semiBold};
  const text={color:c.textPrimary,fontWeight:fonts.regular};
  const sub={color:c.textSecondary,fontSize: typeScale.caption,fontWeight:fonts.regular};
  const card={borderRadius:20,backgroundColor:c.card,borderWidth:1,borderColor:c.cardBorder,padding:space.sm,gap:12};
  const hero={...card,backgroundColor:c.ink,borderColor:c.blackTheme ? c.cardBorder : c.ink,padding:space.md,gap:space.xs};
  const line={flexDirection:'row' as const,alignItems:'center' as const,justifyContent:'space-between' as const,gap:space.xs};
  const chips={flexDirection:'row' as const,flexWrap:'wrap' as const,gap:6};
  const fail=()=>Alert.alert('Could not complete the action','Check your connection and refresh the report.');
  useEffect(()=>{
    let live=true;
    setRows([]);setSummary(undefined);select('');setMore(false);setError('');
    if(!valid){setError('Check the dates and amount range.');return;}
    if(!filtered)setOptions(undefined);
    const timer=setTimeout(()=>{
      Promise.all([cachedRead(base+params,()=>apiFetch<Entry[]>(base+params)),cachedRead(base+'/summary'+params,()=>apiFetch<Summary>(base+'/summary'+params)),
        filtered?cachedRead(base+'/summary'+range,()=>apiFetch<Summary>(base+'/summary'+range)):Promise.resolve(null)])
        .then(([entries,totals,all])=>{
          if(!live)return;
          setRows(entries);setMore(entries.length===50);setSummary(totals);setOptions(all??totals);
        }).catch(()=>{if(live)setError('Report unavailable. Connect to the server and retry.');});
    },100);
    return ()=>{live=false;clearTimeout(timer);};
  },[params,refresh,valid]);
  useEffect(()=>{
    let live=true;
    setEvents([]);setReason('');
    if(selected)void cachedRead(base+'/'+selected+'/audit',()=>apiFetch<Event[]>(base+'/'+selected+'/audit')).then(data=>{if(live)setEvents(data);}).catch(fail);
    return ()=>{live=false;};
  },[selected]);
  function choose(label:string){
    setPreset(label);
    if(label==='Custom')return;
    setFrom(shiftDay(today,label==='Yesterday'?-1:label==='7D'?-6:label==='1M'?-29:0));
    setTo(label==='Yesterday'?shiftDay(today,-1):today);
  }
  function field(label:string,value:string,set:(s:string)=>void,numeric=false){
    return <TextInput accessibilityLabel={label} style={{...text,flexGrow:1,minHeight:46,borderRadius:12,padding:10,backgroundColor:c.inputBackground}}
      maxLength={numeric?12:200} value={value} onChangeText={set} keyboardType={numeric?'decimal-pad':'default'}
      placeholder={label} placeholderTextColor={c.textSecondary}/>;
  }
  async function action(path:string,body:unknown){
    if(busy)return;
    setBusy(true);
    try{
      await post(path,body);
      setClosing('');reload(n=>n+1);
      if(income)void syncIncome();
      else void syncDailyCloudBestEffort().then(notifyCollectionChanged);
    }catch{fail();}finally{setBusy(false);}
  }
  async function share(){
    try{
      const res=await fetchText(await getServerAddress()+base+'/export.csv'+params,{headers:{Authorization:'Bearer '+await getToken()}});
      if(!res.ok)throw new Error();
      const file=new File(Paths.cache,(income?'daily-income-':'collection-')+Date.now()+'.csv');
      file.create();file.write(await res.text());
      await Sharing.shareAsync(file.uri,{mimeType:'text/csv',dialogTitle:income?'Share income CSV':'Share collection CSV'});
    }catch{fail();}
  }
  function ranking(label:string,items:Rank[]){
    return <View style={card}><Text style={title}>{label}</Text>
      {items.map(r=><View key={r.key} style={{gap:6}}>
        <View style={line}><Text style={[text,{flex:1}]}>{r.label||r.key}</Text><Text style={sub}>{r.count} · {money(r.paise)}</Text></View>
        <View style={{backgroundColor:c.inputBackground,borderRadius:5}}>
          <View style={{height:6,borderRadius:5,width:`${100*r.paise/Math.max(1,summary?.total??0)}%`,
            backgroundColor:r.color??defaults.find(d=>d.clientId===r.key)?.color??c.primary}}/>
        </View>
      </View>)}
    </View>;
  }
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:20,gap:space.sm,paddingBottom:space.md}}>
    <View style={line}>
      <Pressable onPress={()=>router.push('/admin')} style={{paddingVertical:13}}><Text style={{color:c.primary}}>All admin tools ›</Text></Pressable>
      <Chip label="Refresh" selected={false} onPress={()=>reload(n=>n+1)}/>
    </View>
    <View style={chips}>{['Today','Yesterday','7D','1M','Custom'].map(x=><Chip key={x} label={x} selected={preset===x} onPress={()=>choose(x)}/>)}</View>
    {preset==='Custom'?<View style={line}>{field('From YYYY-MM-DD',from,setFrom)}{field('To YYYY-MM-DD',to,setTo)}</View>
      :<Text style={sub}>{from} — {to} · IST</Text>}
    <View style={line}>
      <Chip label={filterOpen?'Hide filters':'Filters'} selected={filterOpen} onPress={()=>showFilters(!filterOpen)}/>
      <Chip label="Reset filters" selected={false} onPress={()=>{setStaff('');setSource('');setMin('');setMax('');setType('');}}/>
    </View>
    {filterOpen&&<View style={card}>
      <Text style={sub}>Staff</Text><View style={chips}>{options?.staff.map(r=><Chip key={r.key} label={r.label||r.key} selected={staff===r.key}
        onPress={()=>setStaff(staff===r.key?'':r.key)}/>)}</View>
      <Text style={sub}>Source</Text><View style={chips}>{options?.sources.map(r=><Chip key={r.key} label={r.label} selected={source===r.key}
        onPress={()=>setSource(source===r.key?'':r.key)}/>)}</View>
      {!income&&<View style={chips}>{['Auto','Manual'].map(x=><Chip key={x} label={x} selected={type===x} onPress={()=>setType(x===type?'':x)}/>)}</View>}
      <View style={line}>{field('Min ₹',min,setMin,true)}{field('Max ₹',max,setMax,true)}</View>
    </View>}
    {!!error&&<Text style={{color:c.expense}}>{error}</Text>}
    {!summary&&!error&&<Text style={sub}>Loading report…</Text>}
    {summary&&<>
      <View style={hero}>
        <Text style={{...sub,color:c.onInkMuted}}>{income?'Daily income':'Collection'} · {summary.count} active payments</Text>
        <Text style={{color:c.onInk,fontWeight:fonts.bold,fontSize: typeScale.display,lineHeight:42,fontVariant:['tabular-nums']}}>{money(summary.total)}</Text>
        <View style={line}><Text style={{...text,color:c.onInk}}>Cash {money(summary.cash)}</Text><Text style={{...text,color:c.onInk}}>Online {money(summary.online)}</Text></View>
        <Button label="Share filtered CSV" onPress={()=>void share()} variant="outline"/>
      </View>
      {ranking('By staff',summary.staff)}
      {ranking('By source',summary.sources)}
      {ranking('By day',summary.days)}
      {income?<Months days={summary.days}/>:<>
      <View style={card}>
        <Text style={title}>Differences</Text>
        {filtered?<Text style={sub}>Clear filters to compare the whole shop.</Text>:<>
          {!Object.keys(summary.differences).length&&<Text style={sub}>No differences in recorded closings.</Text>}
          {Object.entries(summary.differences).map(([day,value])=><Text style={text} key={day}>{day} · {money(value)}</Text>)}
          <Text style={sub}>Closing cash for {to} · optional</Text>
          {field('Cash counted ₹',closing,setClosing,true)}
          <Button label="Save closing cash" disabled={busy||!/^\d+(\.\d{1,2})?$/.test(closing)}
            onPress={()=>void action('/closing',{day:to,paise:Math.round(+closing*100)})}/>
        </>}
      </View>
      <View style={card}><Text style={title}>Shop settings</Text>
        <View style={line}><Text style={{...text,flex:1}}>Let staff see today's shop total</Text>
          <AppSwitch disabled={busy} value={summary.shareTotal} onValueChange={v=>void action('/share-total',v)}/></View>
      </View>
      </>}
      <Text style={title}>Entries · including voids</Text>
      {rows.map(r=><View key={r.id} style={card}>
        <Pressable onPress={()=>select(selected===r.id?'':r.id)} style={{gap:6}}>
          <View style={line}>
            <Text style={{...title,flex:1}}><Highlight query={q} text={r.payer||r.note||r.channel}/></Text>
            <Text style={{...title,textDecorationLine:r.voided?'line-through':'none'}}>{money(r.paise)}</Text>
          </View>
          <Text style={text}><Highlight query={q} text={[r.channel,r.name||r.staff,r.payer&&r.note].filter(Boolean).join(' · ')}/></Text>
          <Text style={sub}>{istDateKey(Date.parse(r.time))} · {formatTimeIST(Date.parse(r.time))}{r.edited?' · Edited':''}{r.voided?' · Voided':''}</Text>
          <Text style={{color:c.primary}}>Audit & actions {selected===r.id?'−':'+'}</Text>
        </Pressable>
        {selected===r.id&&<>
          {events.map((e,i)=><Text style={sub} key={i}>{e.action} · {options?.staff.find(x=>x.key===e.actor)?.label||e.actor} · {istDateKey(Date.parse(e.time))} {formatTimeIST(Date.parse(e.time))} {e.reason}</Text>)}
          {field('Reason required · no personal details',reason,setReason)}
          <Button label={r.voided?'Restore payment':'Void payment'} disabled={busy||!reason.trim()}
            onPress={()=>Alert.alert(r.voided?'Restore payment?':'Void payment?', 'This action is audited.',[
              {text:'Cancel'},{text:'Confirm',onPress:()=>void action('/'+r.id+(r.voided?'/restore':'/void'),{reason:reason.trim()})}])}/>
        </>}
      </View>)}
      {more&&<Button label="More entries" disabled={busy} onPress={async()=>{
        setBusy(true);
        try{
          const next=await apiFetch<Entry[]>(base+params+'&page='+rows.length/50);
          setRows([...rows,...next]);setMore(next.length===50);
        }catch{fail();}finally{setBusy(false);}
      }}/>}
    </>}
  </ScrollView>;
}

function Months({days}:{days:Rank[]}){
  const c=useTheme();
  const months=new Map<string,number>();
  for(const r of days){
    const month=r.key.slice(0,7);
    months.set(month,(months.get(month)??0)+r.paise);
  }
  const peak=Math.max(1,...months.values());
  return <View style={{backgroundColor:c.card,borderRadius:18,padding:space.sm,gap:14}}>
    <Text style={{fontWeight:'700',fontSize: typeScale.heading,color:c.textPrimary}}>By month</Text>
    <ScrollView horizontal contentContainerStyle={{gap:space.sm,alignItems:'flex-end'}}>
      {[...months].map(([key,total])=><View key={key} style={{alignItems:'center',gap:space.xs}}>
        <Text style={{color:c.textPrimary}}>{money(total)}</Text>
        <View style={{width:38,height:Math.max(3,130*total/peak),backgroundColor:c.income,borderRadius:8}}/>
        <Text style={{color:c.textSecondary}}>{key}</Text>
      </View>)}
    </ScrollView>
  </View>;
}
