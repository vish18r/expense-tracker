import {istDateKey,shiftDay,dayLabel} from './collectionStats';
import type {Row} from './shop';

export function memberDestination(path:string,role?:string){
 return role==='GENERAL_USER'&&path!=='/khata'?'/khata' as const:null;
}
export function groupBaki(rows:Row[],query='',date='',now=Date.now()){
 const today=istDateKey(now),yesterday=shiftDay(today,-1);
 const groups=new Map<string,{key:string;title:string;total:number;data:Row[]}>();
 const needle=query.trim().toLowerCase();
 let todayTotal=0,monthTotal=0,count=0;
 for(const row of rows){
  if(row.deleted_at)continue;
  const key=istDateKey(Date.parse(row.occurred_at));
  if(key===today){todayTotal+=row.amount_paise;count++}
  if(key.slice(0,7)===today.slice(0,7))monthTotal+=row.amount_paise;
  if(date&&date!==key)continue;
  const title=key===today?'Today':key===yesterday?'Yesterday':dayLabel(key);
  if(needle && !(needle==='today'||needle==='yesterday'?title.toLowerCase()===needle:
    [row.party_name,row.item_name,(row.amount_paise/100).toFixed(2),key,dayLabel(key)].join(' ').toLowerCase().includes(needle)))continue;
  const group=groups.get(key)??{key,title,total:0,data:[] as Row[]};
  group.total+=row.amount_paise;
  group.data.push(row);
  groups.set(key,group);
 }
 const sections=[...groups.values()].sort((a,b)=>b.key.localeCompare(a.key));
 for(const section of sections)section.data.sort((a,b)=>Date.parse(b.occurred_at)-Date.parse(a.occurred_at));
 return {sections,todayTotal,monthTotal,count};
}
