export type Target={type:'PERSONAL'|'CHAT'|'TRANSACTION'|'LEDGER'|'BUDGET'|'ADD'|'INBOX';id:string;conversationId?:string};
export type Notice={
 id:string;type:string;title:string;body:string;actionType?:string|null;target?:Target;
 createdAt:string;readAt?:string|null;isRead:boolean;read?:boolean;ids?:string[];
};
export type Change={ids:string[];kind:'read'|'dismiss'|'all'};
export function targetOf(n:Notice):Target {
 const [action,id,thread]=n.actionType?.split(':')??[];
 if(n.target)return n.target;
 if(n.type==='AI_INSIGHT')return {type:'CHAT',id:id||n.id,conversationId:thread||'personal'};
 const type=action==='OPEN_TRANSACTION'?'TRANSACTION':action==='OPEN_BUDGET'?'BUDGET':
  action==='KHATA'||n.type==='PAYMENT'?'LEDGER':action==='REMINDER'||action==='OPEN_ADD'?'ADD':'INBOX';
 return {type,id:id||n.id};
}
export function applyChange(rows:Notice[],op:Change){
 const ids=new Set(op.ids);
 return op.kind==='dismiss'?rows.filter(n=>!ids.has(n.id)):rows.map(n=>ids.has(n.id)?{...n,isRead:true}:n);
}
export function grouped(rows:Notice[]){
 const result:Notice[]=[],threads=new Map<string,Notice>(),seen=new Set<string>();
 for(const n of rows){
  if(seen.has(n.id))continue;
  seen.add(n.id);
  const target=targetOf(n),key=target.conversationId||'personal';
  if(target.type!=='CHAT'){result.push(n);continue}
  const existing=threads.get(key);
  if(existing){existing.ids!.push(n.id);existing.isRead=existing.isRead&&n.isRead;continue}
  const row={...n,ids:[n.id]};
  threads.set(key,row);result.push(row);
 }
 return result;
}
export function routeFor(target:Target,member=false){
 if(member)return '/khata';
 switch(target.type){
  case 'PERSONAL':return '/personal-transactions';
  case 'CHAT':return '/ai-chat';
  case 'TRANSACTION':return '/transactions';
  case 'LEDGER':return '/khata';
  case 'BUDGET':return '/budget-planner';
  case 'ADD':return '/add';
  default:return '/notifications';
 }
}
