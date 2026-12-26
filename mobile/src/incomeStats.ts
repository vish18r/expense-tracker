import {dayRange,istDateKey,shiftDay} from './collectionStats';
import type {IncomeEntry} from './incomeStore';
import {matcher,type Hit} from './search';

export type ChannelInfo={clientId:string;name:string;icon:string;color:string};
export type Bucket={count:number;paise:number};
export function ledgerStats(rows:IncomeEntry[]){
  const income=incomeStats(rows);
  const expenses=incomeStats(rows,true);
  return {income,expenses,net:income.total-expenses.total,count:income.count+expenses.count};
}

export function incomeStats(rows:IncomeEntry[],expense=false){
  const sources=new Map<string,Bucket>();
  const days=new Map<string,number>();
  let total=0,count=0;
  for(const row of rows){
    if(row.deletedAt!=null || !!row.expense!==expense)continue;
    count++;
    total+=row.amountPaise;
    const day=istDateKey(row.occurredAt);
    days.set(day,(days.get(day)??0)+row.amountPaise);
    const group=sources.get(row.sourceId)??{count:0,paise:0};
    group.count++;
    group.paise+=row.amountPaise;
    sources.set(row.sourceId,group);
  }
  const best=[...days.entries()].sort((a,b)=>b[1]-a[1])[0];
  return {total,count,average:count?Math.round(total/count):0,best,sources};
}

export function incomeHit(row:IncomeEntry,source?:ChannelInfo):Hit{
  return {scope:'Daily income',id:row.clientId,title:source?.name??row.sourceId,
    detail:[row.customerName,row.note,row.authorName||row.addedBy].filter(Boolean).join(' · '),
    date:istDateKey(row.occurredAt),amount:row.amountPaise/100};
}

export function matchIncome(query:string,channels:ChannelInfo[]){
  const match=matcher(query);
  const names=new Map(channels.map(c=>[c.clientId,c]));
  return (r:IncomeEntry)=>{
    const x=incomeHit(r,names.get(r.sourceId));
    return match([x.title,x.detail,r.addedBy,'income'].join(' '),x.amount,x.date);
  };
}

// A personal income question needs an explicit shop or module marker before we read shop data.
export function incomeQuestion(text:string,now=Date.now()){
  const q=text.trim().toLowerCase().replace(/[?!\.]+$/,'').replace(/\s+/g,' ');
  if(!/\b(shop|daily income)\b/.test(q)||!/\bincome\b/.test(q)||/\b(personal|expense|balance|collection)\b/.test(q))return null;
  const today=istDateKey(now);
  const week=/\bthis week\b/.test(q);
  if(!week&&!/\btoday\b/.test(q))return null;
  const first=week?shiftDay(today,-((new Date(today).getUTCDay()+6)%7)):today;
  return {start:dayRange(first).start,end:dayRange(today).end,cash:/\bcash\b/.test(q),week};
}
