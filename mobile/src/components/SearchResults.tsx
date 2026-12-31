import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from '../ui/designTokens';
import {incomeRows,incomeSources,type IncomeEntry} from '../incomeStore';
import {incomeHit} from '../incomeStats';
import {incomeDefaults} from './IncomeSheet';
import {useEffect,useState} from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {router} from 'expo-router';
import {apiFetch} from '../api/client';
import {searchLocal} from '../db';
import {useStyles} from '../themeMode';
import {fonts, type Palette} from '../theme';
import {useRole} from '../useRole';
import {istDay,matcher,mergeHits,settings,settingText,type Hit} from '../search';
import {formatMoney, todayISO} from '../format';
import {Highlight} from './SearchBar';
import Button from './Button';
import {Card, EmptyState} from '../ui/kit';

const all=['Transactions','Categories','Payees','Messages','Settings','Shop','Daily income'];
export default function SearchResults({scope,active,browse=false}:{browse?:boolean;scope?:string;active?:(value:boolean)=>void}){
  const styles=useStyles(makeStyles);
  const role=useRole();
  const [query,setQuery]=useState('');
  const [local,setLocal]=useState<Hit[]>([]);
  const [remote,setRemote]=useState<Hit[]>([]);
  const [limit,setLimit]=useState(50);
  useEffect(()=>setLimit(50),[query]);
  const [more,setMore]=useState(false);
  const [loaded,setLoaded]=useState(false);
  useEffect(()=>{
    let alive=true;
    active?.(!!query);
    setLocal([]);setRemote([]);setLoaded(false);setMore(false);
    if(!query&&!browse)return;
    const scopes=scope?[scope]:role==='STAFF'||!role?['Shop','Daily income']:all;
    const match=matcher(query);
    async function run(){
      const results=await Promise.all(scopes.map(async group=>{
        if(group==='Daily income'){
          const [rows,sources]=await Promise.all([incomeRows(role),incomeSources()]);
          const channels=new Map([...incomeDefaults,...sources].map(x=>[x.clientId,x]));
          return rows.map(row=>({...incomeHit(row,channels.get(row.sourceId)),author:row.addedBy}));
        }
        if(group==='Settings')return settings.map(title=>({scope:group,title,id:title,detail:settingText(title).slice(title.length).trim()} as Hit));
        return searchLocal(group).catch(()=>[]);
      }));
      if(!alive)return;
      setLocal(results.flat().filter(x=>match(x.title+' '+(x.detail??'')+(x.scope==='Daily income'?' income '+('author' in x?x.author:''):''),x.amount,x.date)));
      setLoaded(true);
      await Promise.all(scopes.filter(s=>s!=='Settings').map(async group=>{
        for(let page=0;alive&&page<Math.ceil(limit/50);page++){
          const rows=group==='Daily income'
            ?(await apiFetch<(Omit<IncomeEntry,'occurredAt'>&{occurredAt:string;channel:string})[]>('/api/daily-income?page='+page+'&q='+encodeURIComponent(query)))
              .map(r=>({scope:group,id:r.clientId,title:r.channel,detail:[r.customerName,r.note,r.authorName].filter(Boolean).join(' · '),
                amount:r.amountPaise/100,date:istDay(Date.parse(r.occurredAt))}))
            :await apiFetch<Hit[]>('/api/search?scope='+group+'&page='+page+'&q='+encodeURIComponent(query));
          if(!alive)return;
          setRemote(prev=>[...prev,...rows]);
          if(rows.length<50)break;
          if(page===Math.ceil(limit/50)-1)setMore(true);
        }
      }));
    }
    void run().catch(()=>{});
    return ()=>{alive=false;};
  },[query,scope,role,active,limit,browse]);
  const groups=mergeHits(local,remote).sort((a,b)=>all.indexOf(a.title)-all.indexOf(b.title));
  function open(x:Hit){
    if(x.scope==='Transactions'&&x.localId)return router.push({pathname:'/transaction-details',params:{id:x.localId}});
    if(x.scope==='Settings')return router.push({pathname:'/settings',params:{setting:x.title}});
    if(x.scope==='Categories')return router.push({pathname:'/transactions',params:{category:x.title,from:'1900-01-01',to:todayISO(),label:'All time'}});
    if(x.scope==='Daily income')return router.push({pathname:'/daily-income',params:{entry:x.id,day:x.date}});
    if(x.scope==='Shop'&&x.localId)return router.push({pathname:'/daily-collection',params:{entry:String(x.localId),day:x.date}});
    Alert.alert(x.title,[x.detail,x.date,x.amount!=null?formatMoney(x.amount):''].filter(Boolean).join('\n'));
  }
  return <View style={query||browse?styles.fill:undefined}>
    {browse&&loaded&&!query&&!groups.length&&<EmptyState icon="person-circle-outline" title="No saved payees yet." />}
    {(!!query||browse)&&<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.results} showsVerticalScrollIndicator={false}>
      {groups.map(group=><View key={group.title} style={styles.group}>
        <Text style={styles.groupTitle} accessibilityRole="header">{group.title}</Text>
        <Card style={styles.groupCard}>
          {group.data.slice(0,limit).map((x,i)=><Pressable key={x.id} onPress={()=>open(x)} accessibilityRole="button" style={({pressed})=>[styles.row,i>0&&styles.rowDivider,pressed&&styles.rowPressed]}>
            <Text style={styles.rowTitle}><Highlight query={query} text={x.title+(x.amount!=null?' · '+formatMoney(x.amount):'')}/></Text>
            <Text style={styles.rowDetail}><Highlight query={query} text={[x.detail,x.date].filter(Boolean).join(' · ')}/></Text>
          </Pressable>)}
        </Card>
      </View>)}
      {(more||groups.some(g=>g.data.length>limit))&&<Button variant="ghost" label="Show more" onPress={()=>setLimit(n=>n+50)} />}
    </ScrollView>}
  </View>;
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.background },
  results: { paddingHorizontal: space.sm, paddingTop: space.xs, paddingBottom: 120, gap: space.sm },
  group: { gap: space.xs },
  groupTitle: { fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: colors.textPrimary },
  groupCard: { padding: 0, overflow: 'hidden' },
  row: { paddingHorizontal: space.sm, paddingVertical: 14, gap: space.xxs, backgroundColor: colors.card },
  rowDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  rowPressed: { opacity: 0.7 },
  rowTitle: { fontWeight: fonts.medium, fontSize: typeScale.body, color: colors.textPrimary },
  rowDetail: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary },
});
