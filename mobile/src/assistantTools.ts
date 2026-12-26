import {dayStartMs,shiftDay} from './collectionStats';
import type {Transaction} from './db';

export const thresholds={confirm:70,execute:90};
export function decision(score:number,sensitive:boolean,limits=thresholds){
 if(!Number.isFinite(score)||score<limits.confirm)return 'clarify';
 return sensitive||score<limits.execute?'confirm':'execute';
}
export type Period='today'|'yesterday'|'week'|'lastWeek'|'month'|'lastMonth'|'monday';
export function periodOf(t:string):Period{
 if(/yesterday|(?:^|\s)कल(?:\s|$)|ನಿನ್ನೆ/.test(t))return 'yesterday';
 if(/last monday|पिछले सोमवार|ಕಳೆದ ಸೋಮವಾರ/.test(t))return 'monday';
 if(/last week|previous week|पिछले सप्ताह|ಕಳೆದ ವಾರ/.test(t))return 'lastWeek';
 if(/week|सप्ताह|हफ्त|ವಾರ/.test(t))return 'week';
 if(/(?:last|previous) month|पिछले महीने|ಕಳೆದ ತಿಂಗಳ/.test(t))return 'lastMonth';
 if(/month|मही|ತಿಂಗಳ/.test(t))return 'month';
 return 'today';
}
export function dates(today:string,period:Period){
 const monday=shiftDay(today,-((new Date(today+'T00:00:00Z').getUTCDay()+6)%7));
 const first=today.slice(0,7)+'-01';
 const prior=shiftDay(first,-1);
 if(period==='lastMonth')return [prior.slice(0,7)+'-01',prior];
 if(period==='month')return [first,today];
 if(period==='lastWeek')return [shiftDay(monday,-7),shiftDay(monday,-1)];
 if(period==='week')return [monday,today];
 const day=period==='monday'?(monday===today?shiftDay(today,-7):monday):period==='yesterday'?shiftDay(today,-1):today;
 return [day,day];
}
export function dueTime(today:string,t:string){
 const days=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
 const weekday=days.findIndex(d=>t.includes(d));
 const ahead=weekday>=0?(weekday-new Date(today+'T00:00:00Z').getUTCDay()+7)%7||7:
   /tomorrow|(?:^|\s)कल(?:\s|$)|ನಾಳೆ/.test(t)?1:/next week|अगले हफ्ते|ಮುಂದಿನ ವಾರ/.test(t)?7:0;
 const time=t.match(/\bat (\d{1,2})(?::(\d\d))?\s*(am|pm)?\b/);
 if(!ahead&&!time)return;
 let hour=Number(time?.[1]??9);
 const minute=Number(time?.[2]??0);
 if(hour>23||minute>=60||time?.[3]&&(hour>12||hour<1))return;
 if(time?.[3])hour=hour%12+(time[3]==='pm'?12:0);
 return dayStartMs(shiftDay(today,ahead))+(hour*60+minute)*60000;
}
export function summarize(rows:Transaction[]){
 let income=0,expense=0;
 const categories=new Map<string,number>();
 for(const row of rows){
   const paise=Math.round(row.amount*100);
   if(row.type==='income')income+=paise;
   else {expense+=paise;categories.set(row.category,(categories.get(row.category)??0)+paise);}
 }
 return {income:income/100,expense:expense/100,net:(income-expense)/100,top:[...categories].sort((a,b)=>b[1]-a[1])[0]};
}
export type Extra=
 | {kind:'report';period:Period;metric:'compare'|'income'|'expense'|'net'|'both'|'top'|'history';flow?:'income'|'expense';category?:string;payment?:string;search?:string}
 | {kind:'change';id?:number;payment?:string;category?:string;yesterday?:boolean;remove:boolean;amount?:number;type?:'expense'|'income'}
 | {kind:'person';name:string;history:boolean}
 | {kind:'baki';name?:string;amount?:number;method?:string}
 | {kind:'transferNote';id:string;friendId:string;body:string}
 | {kind:'budget';category:string;limit?:number}
 | {kind:'goal';name:string;operation:'create'|'add'|'status';amount?:number}
 | {kind:'latest'}
 | {kind:'member';name:string;view?:'user'|'admin';state?:'enable'|'disable'}
 | {kind:'note';body:string;remind:boolean}
 | {kind:'notes'}|{kind:'disableReminder'};
export function extraRoute(p:Extra){
 switch(p.kind){
  case 'report':case 'latest':case 'change':return '/transactions';
  case 'transferNote':case 'person':return '/personal-transactions';
  case 'budget':return '/budget-planner';
  case 'goal':return '/savings-goals';
  case 'baki':return '/baki-tracker';
  case 'member':return p.view==='admin'?'/admin-users':'/users';
  default:return '/settings';
 }
}
export function followUp(text:string,name?:string){
 if(!name)return text;
 const pronoun=text.match(/^(?:i )?(gave|lent|give) (?:that person|him|her|them) (.+)$/i);
 if(pronoun)return 'I gave '+name+' '+pronoun[2];
 if(/^(?:add another|another)\s/i.test(text))return 'I gave '+name+' '+text.replace(/^add /i,'');
 if(/^(how much is pending|कितना बाकी है|ಎಷ್ಟು ಬಾಕಿ)[?।! ]*$/i.test(text))return 'balance for '+name;
 return text.replace(/^(I (?:gave|lent) |received from )(him|her|them)\b/i,(_,prefix)=>prefix+name)
  .replace(/^(?:he|she|they) returned\b/i,name+' returned');
}

