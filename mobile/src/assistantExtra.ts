import {fetchBudgetStatus,createBudget,updateBudget,mostAtRisk} from './api/budgets';
import {fetchGoals,createGoal,contributeToGoal} from './api/goals';
import {router} from 'expo-router';
import {randomUUID} from 'expo-crypto';
import * as Notifications from 'expo-notifications';
import {words,type Lang} from './assistantPlan';
import {dates,dueTime,summarize,type Extra} from './assistantTools';
import type {Review} from './assistantActions';
import {listTransactionsBetween,listRecentTransactions,listCategories,getTransaction,deleteTransaction,saveTransaction,getSyncMeta,setSyncMeta} from './db';
import {collectionViewer} from './api/client';
import {request} from './shop';
import {personal,refreshPersonal} from './api/personal';
import type {Friend,Page,Transfer} from './personal';
import {formatMoney} from './format';
import {requestPermission,getReminderSettings,cancelDailyReminder,saveReminderSettings} from './reminders';
import {syncNow} from './sync';
import type {Balance} from './baki';

export async function extra(p:Extra,lang:Lang,today:string,token:string,
 review:(summary:string,score:number,run:Review['run'],hidden?:boolean)=>Review):Promise<Review|string>{
 const w=(en:string,hi:string,kn:string)=>words(lang,en,hi,kn);
 const unique=w('Choose one exact match in the app.','ऐप में सही नाम चुनें।','ಆ್ಯಪ್‌ನಲ್ಲಿ ಸರಿಯಾದ ಹೆಸರನ್ನು ಆಯ್ಕೆ ಮಾಡಿ.');
 const saved=w('Saved.','सहेजा गया।','ಉಳಿಸಲಾಗಿದೆ.');
 const opened=w('Opened.','खोल दिया।','ತೆರೆಯಲಾಗಿದೆ.');
 if(p.kind==='budget'){
   const month=today.slice(0,7);
   const rows=await fetchBudgetStatus(month);
   const existing=p.category?rows.find(r=>r.category.toLowerCase()===p.category.toLowerCase()):mostAtRisk(rows);
   if(!p.limit){
     if(!existing)return w('I couldn’t find a budget for that.','यह बजट नहीं मिला।','ಈ ಬಜೆಟ್ ಸಿಗಲಿಲ್ಲ.');
     return existing.category+' · '+w('Spent','खर्च','ಖರ್ಚು')+' '+formatMoney(existing.spent)+' / '+formatMoney(existing.monthlyLimit);
   }
   const category=(await listCategories('expense')).find(c=>c.name.toLowerCase()===p.category.toLowerCase());
   if(!category)return unique;
   const limit=p.limit;
   return review(w('Set the monthly budget for ','मासिक बजट तय करें ','ಮಾಸಿಕ ಬಜೆಟ್ ನಿಗದಿಸಿ ')+category.name+' · '+formatMoney(limit),85,async()=>{
     if(existing)await updateBudget(existing.id,category.name,limit);
     else await createBudget(category.name,limit);
     return saved+' '+category.name+' · '+formatMoney(limit);
   });
 }
 if(p.kind==='goal'){
   const data=await fetchGoals();
   if(p.operation==='status')return w('Saved across your goals','लक्ष्यों में बचत','ಗುರಿಗಳಿಗಾಗಿ ಉಳಿಸಿದ್ದು')+' '+formatMoney(data.totalSaved);
   const matches=data.goals.filter(g=>g.name.toLowerCase()===p.name.toLowerCase());
   if(p.operation==='create'&&matches.length)return w('That goal already exists.','यह लक्ष्य पहले से है।','ಈ ಗುರಿ ಈಗಾಗಲೇ ಇದೆ.');
   if(p.operation==='add'&&matches.length!==1)return unique;
   const creating=p.operation==='create';
   return review((creating?w('Create savings goal','बचत लक्ष्य बनाएं','ಉಳಿತಾಯ ಗುರಿ ರಚಿಸಿ'):w('Add savings to','बचत जोड़ें','ಉಳಿತಾಯ ಸೇರಿಸಿ'))+' '+p.name+' · '+formatMoney(p.amount!),88,async()=>{
     const goal=creating?await createGoal({name:p.name,targetAmount:p.amount!,icon:'shield'}):await contributeToGoal(matches[0].id,p.amount!);
     return goal.name+' · '+formatMoney(goal.savedAmount)+' / '+formatMoney(goal.targetAmount);
   });
 }
 if(p.kind==='report'){
  const [from,to]=dates(today,p.period);
  const type=p.metric==='history'?p.flow:p.metric==='income'||p.metric==='expense'?p.metric:undefined;
  const filter={from,to,category:p.category,payment:p.payment,query:p.search,type};
  const rows=(await listTransactionsBetween(from,to)).filter(r=>
    (!p.category||r.category.toLowerCase()===p.category.toLowerCase())&&(!p.payment||r.payment===p.payment)
    &&(!p.search||(r.category+' '+r.note).toLowerCase().includes(p.search)));
  const values=summarize(rows);
  const label=from===to?from:from+' – '+to;
  if(p.metric==='history')return review(label+' · '+w('Transactions','लेनदेन','ವಹಿವಾಟು'),96,async()=>{
    router.push({pathname:'/transactions',params:{...filter,label}});return opened;
  });
  if(p.metric==='compare'){
    const [start,end]=dates(today,'lastMonth');
    const prior=summarize(await listTransactionsBetween(start,end)).expense;
    const current=formatMoney(values.expense),last=formatMoney(prior);
    return w('You spent '+current+' this month so far and '+last+' last month.',
      'इस महीने अब तक '+current+' और पिछले महीने '+last+' खर्च हुए।',
      'ಈ ತಿಂಗಳು ಇದುವರೆಗೆ '+current+' ಮತ್ತು ಕಳೆದ ತಿಂಗಳು '+last+' ಖರ್ಚಾಗಿದೆ.');
  }
  if(p.metric==='top'&&values.top){
    const [category,paise]=values.top,amount=formatMoney(paise/100);
    return w('Your biggest expense category was '+category+' at '+amount+'.','सबसे अधिक खर्च '+category+' पर हुआ, '+amount+'।',category+' ಮೇಲೆ ಹೆಚ್ಚು ಖರ್ಚಾಗಿದೆ, '+amount+'.');
  }
  if(p.metric==='top')return w('No expenses.','कोई खर्च नहीं।','ಖರ್ಚು ಇಲ್ಲ.');
  const lines={income:w('Income','आय','ಆದಾಯ')+' '+formatMoney(values.income),
   expense:w('Expenses','खर्च','ಖರ್ಚು')+' '+formatMoney(values.expense),
   net:w('Net','शेष','ಉಳಿಕೆ')+' '+formatMoney(values.net)};
  return label+'\n'+(p.metric==='both'?Object.values(lines).join('\n'):lines[p.metric]);
 }
 if(p.kind==='latest'){
   const [last]=await listRecentTransactions(1);
   if(!last)return w('No entries.','कोई एंट्री नहीं।','ದಾಖಲೆ ಇಲ್ಲ.');
   return review(last.date+' · '+last.category,95,async()=>{
     router.push({pathname:'/transaction-details',params:{id:String(last.id)}});return opened;
   });
 }
 if(p.kind==='change'){
   const row=p.id?await getTransaction(p.id):(await listRecentTransactions(100)).find(r=>!p.type||r.type===p.type);
   if(!row||('deleted' in row&&row.deleted))return w('No matching entry.','कोई एंट्री नहीं।','ದಾಖಲೆ ಇಲ್ಲ.');
   const category=p.category?(await listCategories(row.type)).find(c=>c.name.toLowerCase()===p.category!.toLowerCase())?.name:row.category;
   if(!category)return w('Which saved category should I use?','कौन सी श्रेणी चुनूं?','ಯಾವ ವರ್ಗ ಬಳಸಲಿ?');
   const date=p.yesterday?dates(today,'yesterday')[0]:row.date;
   const action=p.remove?w('Delete','हटाएं','ಅಳಿಸಿ'):w('Edit','बदलें','ಬದಲಿಸಿ');
   return review([action,row.date,row.category,formatMoney(row.amount),p.amount?'→ '+formatMoney(p.amount):p.category||p.payment||(p.yesterday?date:'')].join(' · '),85,async()=>{
     const current=await getTransaction(row.id);
     if(!current||('deleted' in current&&current.deleted)||current.amount!==row.amount||current.date!==row.date||current.category!==row.category||
       current.type!==row.type||current.note!==row.note||current.payment!==row.payment)throw Error('Entry changed');
     if(p.remove)await deleteTransaction(row.id);
     else await saveTransaction({...current,date,category,payment:p.payment??row.payment,amount:p.amount??row.amount});
     void syncNow().catch(()=>{});
     return p.remove?w('I removed that entry.','मैंने वह एंट्री हटा दी।','ಆ ದಾಖಲೆ ತೆಗೆದಿದ್ದೇನೆ.'):
       w('I updated that entry.','मैंने उस एंट्री को बदल दिया।','ದಾಖಲೆ ಬದಲಿಸಿದ್ದೇನೆ.')+' '+[category,formatMoney(p.amount??row.amount),p.payment??row.payment,date].join(' · ');
   });
 }
 if(p.kind==='transferNote'){
   const path='/transactions/'+p.id;
   const row=await personal<Transfer>(path);
   if(row.id!==p.id||row.friendId!==p.friendId||!row.active||row.transactionType!=='MONEY_GIVEN')return unique;
   const notes=[row.notes,p.body].filter(Boolean).join('\n');
   if(row.notes?.split('\n').includes(p.body))return w('That note is already there.','यह नोट पहले से है।','ಈ ಟಿಪ್ಪಣಿ ಈಗಾಗಲೇ ಇದೆ.');
   if(notes.length>1000)return w('Please shorten the note.','नोट छोटा करें।','ಟಿಪ್ಪಣಿ ಚಿಕ್ಕದಾಗಿಸಿ.');
   return review(w('Add this to the loan note?','उधार के नोट में जोड़ें?','ಸಾಲದ ಟಿಪ್ಪಣಿಗೆ ಸೇರಿಸಲೇ?')+' '+p.body,85,async()=>{
     const current=await personal<Transfer>(path);
     if(current.friendId!==row.friendId||!current.active||current.amount!==row.amount||
      current.notes!==row.notes||current.transactionDate!==row.transactionDate||current.paymentMethod!==row.paymentMethod||
      current.expectedRepaymentDate!==row.expectedRepaymentDate||current.referenceNumber!==row.referenceNumber||
      current.transactionType!==row.transactionType)throw Error('Transfer changed');
     const result=await personal<{id:string}>(path,'PUT',{friendId:row.friendId,transactionType:row.transactionType,
       amount:row.amount,transactionDate:row.transactionDate,paymentMethod:row.paymentMethod,
       expectedRepaymentDate:row.expectedRepaymentDate??null,notes,referenceNumber:row.referenceNumber??''});
     if(result.id!==row.id)throw Error('Transfer update not verified');
     void refreshPersonal(true).catch(()=>{});
     return w('I updated the loan note. You can ask me to set a reminder.','उधार का नोट बदल दिया। आप रिमाइंडर भी लगा सकते हैं।','ಸಾಲದ ಟಿಪ್ಪಣಿ ಬದಲಿಸಿದೆ. ಜ್ಞಾಪನೆ ಕೂಡ ಇಡಬಹುದು.');
   });
 }
 if(p.kind==='person'){
   const page=await personal<Page<Friend>>('/friends?active=true&size=50&q='+encodeURIComponent(p.name));
   const found=page.items.filter(f=>f.name.toLowerCase()===p.name.toLowerCase());
   if(page.hasNext||found.length!==1)return unique;
   const friend=found[0];
   const detail=friend.name+' · '+w('Outstanding','बकाया','ಬಾಕಿ')+' '+formatMoney(friend.outstandingBalance);
   if(!p.history)return detail;
   return review(detail,95,async()=>{router.push({pathname:'/personal-transactions',params:{friendId:friend.id}});return opened;});
 }
 if(p.kind==='baki'){
   const report=await request<{summary:{due:number};rows:Balance[]}>('khata/tracker?page=0&q='+encodeURIComponent(p.name??''),'GET',undefined,token);
   if(!p.name)return w('Pending','बकाया','ಬಾಕಿ')+' '+formatMoney(report.summary.due/100);
   const matches=report.rows.filter(r=>r.name.toLowerCase()===p.name!.toLowerCase());
   if(matches.length!==1||report.rows.length>=500)return unique;
   const b=matches[0],amountPaise=Math.round(p.amount!*100),clientId=randomUUID();
   if(!(amountPaise>0&&amountPaise<=b.due))return w('Check the amount due.','बकाया देखें।','ಬಾಕಿ ಪರಿಶೀಲಿಸಿ.');
   return review([w('Record Baki payment','बकाया भुगतान','ಬಾಕಿ ಪಾವತಿ'),b.name,b.shop_name,formatMoney(amountPaise/100),p.method].join(' · '),84,async()=>{
     await request('khata/payments','POST',{userId:b.id,clientId,amountPaise,method:p.method,type:'PAYMENT',note:'',reason:''},token);
     return saved;
   });
 }
 if(p.kind==='member'){
   type Member={id:string;first_name:string;last_name:string;role:string;enabled:boolean;shop_name:string};
   const admin=p.view==='admin';
   const list=await request<Member[]>(admin?'admin/admins?page=0':'users?general=true&page=0','GET',undefined,token);
   const matches=list.filter(u=>u.role===(admin?'ADMIN':'GENERAL_USER')&&[u.first_name,u.first_name+' '+u.last_name].some(v=>v.toLowerCase()===p.name.toLowerCase()));
   if(matches.length!==1||list.length>=500)return unique;
   const u=matches[0],label=[u.first_name,u.last_name,u.shop_name,u.role].join(' ');
   if(p.view)return review(label,94,async()=>{
     router.push({pathname:admin?'/admins/[id]':'/users/[id]',params:{id:u.id}});return opened;
   },true);
   if(!p.state)return label+' · '+(u.enabled?w('Active','सक्रिय','ಸಕ್ರಿಯ'):w('Disabled','बंद','ನಿಷ್ಕ್ರಿಯ'));
   return review((p.state==='enable'?w('Enable','चालू करें','ಸಕ್ರಿಯಗೊಳಿಸಿ'):w('Disable','बंद करें','ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಿ'))+' · '+label,86,async()=>{
    await request('users/'+u.id+'/'+p.state,'POST',undefined,token);return saved;
   },true);
 }
 if(p.kind==='disableReminder'){
   return review(w('Disable daily reminder','दैनिक रिमाइंडर बंद करें','ದೈನಂದಿನ ಜ್ಞಾಪನೆ ನಿಲ್ಲಿಸಿ'),96,async()=>{
     const settings=await getReminderSettings();
     await cancelDailyReminder();await saveReminderSettings({...settings,enabled:false});
     return saved;
   });
 }
 const key='ayra-notes:'+await collectionViewer();
 type Note={body:string;due?:number};
 const read=async():Promise<Note[]>=>JSON.parse(await getSyncMeta(key)??'[]');
 if(p.kind==='notes')return (await read()).slice(-10).map(n=>n.body).join('\n')||w('No notes.','कोई नोट नहीं।','ಟಿಪ್ಪಣಿಗಳಿಲ್ಲ.');
 const due=p.remind?dueTime(today,p.body.toLowerCase()):undefined;
 if(p.remind&&(!due||due<=Date.now()))return w('Specify a future time or weekday.','आने वाला समय या दिन बताएं।','ಮುಂದಿನ ಸಮಯ ಅಥವಾ ದಿನ ಹೇಳಿ.');
 const when=due?new Date(due).toLocaleString(lang,{timeZone:'Asia/Kolkata'}):'';
 return review([w('Save on device','फोन पर सहेजें','ಫೋನ್‌ನಲ್ಲಿ ಉಳಿಸಿ'),p.body,when].join('\n'),85,async()=>{
   const notes=await read();
   if(notes.some(n=>n.body.toLowerCase()===p.body.toLowerCase()&&n.due===due))return w('Note already saved.','नोट पहले से है।','ಟಿಪ್ಪಣಿ ಈಗಾಗಲೇ ಇದೆ.');
   let notification:string|undefined;
   if(due){
     if(!await requestPermission())return w('Notification permission required.','सूचना अनुमति चाहिए।','ಅಧಿಸೂಚನೆ ಅನುಮತಿ ಬೇಕು.');
     notification=await Notifications.scheduleNotificationAsync({content:{title:'MoneyLife',body:w('Check your saved note.','अपना नोट देखें।','ಟಿಪ್ಪಣಿ ಪರಿಶೀಲಿಸಿ.')},
       trigger:{type:Notifications.SchedulableTriggerInputTypes.DATE,date:new Date(due)}});
   }
   try{await setSyncMeta(key,JSON.stringify([...notes,{body:p.body,due}]));}
   catch(e){if(notification)await Notifications.cancelScheduledNotificationAsync(notification);throw e;}
   return saved+' '+when;
 },true);
}

