import {protectAction} from './assistantJournal';
import {dates,extraRoute} from './assistantTools';
import {stageDirectory} from './assistantDirectory';
import {extra} from './assistantExtra';
import {syncNow} from './sync';
import {dayStartMs} from './collectionStats';
import {randomUUID} from 'expo-crypto';
import Constants from 'expo-constants';
import {Linking,Platform} from 'react-native';
import {router,type Href} from 'expo-router';
import {getToken,fetchMe} from './api/client';
import {updateProfileName} from './api/profile';
import {personal,refreshPersonal} from './api/personal';
import {request} from './shop';
import {listCategories,saveTransaction} from './db';
import {dayRange,monthRange,istDateKey} from './collectionStats';
import {ledgerStats} from './incomeStats';
import {incomeRows,writeIncome} from './incomeStore';
import {syncIncome} from './dailyCloudSync';
import {refreshWhoAmI,type WhoAmI} from './useRole';
import {canOpenRoute} from './menuItems';
import {type Friend,type Page} from './personal';
import {formatMoney} from './format';
import {COLOR_THEMES,type ColorThemeId} from './theme';
import {words,type Plan,type Lang} from './assistantPlan';

export type Review={summary:string;score:number;run:(repeated:boolean)=>Promise<string>;private?:boolean};
export async function prepare(p:Plan,lang:Lang,who:WhoAmI,setTheme:(id:ColorThemeId)=>void,remember?:(id:number)=>void,rememberTransfer?:(id:string,friendId:string)=>void):Promise<string|Review>{
 const w=(en:string,hi:string,kn:string)=>words(lang,en,hi,kn);
 const denied=w('This action is unavailable for your account.','आपको इसकी अनुमति नहीं है।','ನಿಮ್ಮ ಖಾತೆಗೆ ಅನುಮತಿ ಇಲ್ಲ.');
 const saved=w('Saved.','सहेजा गया।','ಉಳಿಸಲಾಗಿದೆ.');
 const opened=w('Opened.','खोल दिया।','ತೆರೆಯಲಾಗಿದೆ.');
 const today=istDateKey(Date.now());
 const role=who.role;
 if(p.kind==='ask')return {
  category:w('Which category should I use?','कौन सी श्रेणी चुनूं?','ಯಾವ ವರ್ಗ ಬಳಸಲಿ?'),
  staffRole:w('User management only creates general users.','यहां केवल सामान्य यूजर बन सकते हैं।','ಇಲ್ಲಿ ಸಾಮಾನ್ಯ ಬಳಕೆದಾರರನ್ನು ಮಾತ್ರ ರಚಿಸಬಹುದು.'),
  khataRole:w('Only a general user can add a Khata entry from Khata Book.','केवल सामान्य यूजर खाता जोड़ सकता है।','ಸಾಮಾನ್ಯ ಬಳಕೆದಾರರು ಮಾತ್ರ ಖಾತೆ ದಾಖಲಿಸಬಹುದು.'),
  details:w('Give one clear command. For a subuser, say “Create user”, full name, email and mobile number.','एक निर्देश दें। नया यूजर बनाने के लिए पूरा नाम, ईमेल और मोबाइल दें।','ಒಂದು ಸೂಚನೆ ನೀಡಿ. ಬಳಕೆದಾರರ ಪೂರ್ಣ ಹೆಸರು, ಇಮೇಲ್ ಮತ್ತು ಮೊಬೈಲ್ ನೀಡಿ.'),
  amount:w('Give one positive amount, for example 2000 or 2K.','एक सही राशि बताएं, जैसे 2000।','ಒಂದು ಮೊತ್ತ ನೀಡಿ, ಉದಾಹರಣೆಗೆ 2000.'),
  person:w('Include the friend’s name and amount.','दोस्त का नाम और राशि बताएं।','ಸ್ನೇಹಿತರ ಹೆಸರು ಮತ್ತು ಮೊತ್ತ ಹೇಳಿ.'),
  date:w('Use the entry form for other dates.','दूसरी तारीख के लिए फॉर्म खोलें।','ಬೇರೆ ದಿನಾಂಕಕ್ಕೆ ಫಾರ್ಮ್ ಬಳಸಿ.'),
  denied,secret:w('Do not share passwords or codes. Use User management for account details.','पासवर्ड या कोड साझा न करें।','ಪಾಸ್‌ವರ್ಡ್ ಅಥವಾ ಕೋಡ್ ಹಂಚಿಕೊಳ್ಳಬೇಡಿ.'),
  theme:w('Use the theme name from Settings.','सेटिंग्स से थीम का नाम बताएं।','ಸೆಟ್ಟಿಂಗ್‌ನಲ್ಲಿರುವ ಥೀಮ್ ಹೆಸರು ಹೇಳಿ.')
 }[p.reason];
 if(!role||role==='GENERAL_USER')return denied;
 const route=p.kind==='directory'?'/admin-users':p.kind==='open'?p.route:p.kind==='user'?'/users':p.kind==='rename'?'/profile':
  p.kind==='payment'?(p.book==='personal'?'/personal-transactions':p.book==='daily'?'/daily-income':'/add'):
  p.kind==='friend'?'/personal-transactions':p.kind==='balance'?'/daily-income':p.kind==='theme'||p.kind==='notifications'?'/settings':extraRoute(p);
 if(!canOpenRoute(role,route))return denied;
 const token=await getToken();
 if(!token)return denied;
 const check=async()=>{if(token!==await getToken()||today!==istDateKey(Date.now()))throw Error('Expired action');};
 const review=(summary:string,score:number,run:Review['run'],hidden=false):Review=>{
   let consumed=false;
   return {summary,score,private:hidden,run:async repeated=>{
     if(consumed)throw Error('Action already submitted');
     consumed=true;
     await check();
     return p.kind==='open'||p.kind==='report'?run(repeated):protectAction(p,token,()=>run(repeated));
   }};
 };
 if(p.kind==='directory'){
   if(role!=='SUPER_ADMIN')return denied;
   return review([p.add?w('Complete staff setup in the secure form','स्टाफ फॉर्म पूरा करें','ಸಿಬ್ಬಂದಿ ಫಾರ್ಮ್ ಪೂರ್ಣಗೊಳಿಸಿ'):w('Search All Users','सभी यूजर खोजें','ಬಳಕೆದಾರರನ್ನು ಹುಡುಕಿ'),p.name].join(' · '),92,async()=>{
     stageDirectory(p,token);router.push('/admin-users');return opened;
   },true);
 }
 if(p.kind!=='open'&&p.kind!=='notifications'&&p.kind!=='theme'&&p.kind!=='rename'&&p.kind!=='user'&&
    p.kind!=='balance'&&p.kind!=='friend'&&p.kind!=='payment')return extra(p,lang,today,token,review);
 if(p.kind==='open'){
   const labels:Record<string,string>={
     '/settings':w('Settings','सेटिंग्स','ಸೆಟ್ಟಿಂಗ್ಸ್'),'/khata':w('Khata book','खाता बुक','ಖಾತೆ ಪುಸ್ತಕ'),
     '/dashboard':w('Dashboard','डैशबोर्ड','ಡ್ಯಾಶ್‌ಬೋರ್ಡ್'),'/admin-users':w('All users','सभी यूजर','ಎಲ್ಲಾ ಬಳಕೆದಾರರು'),
     '/users':w('User management','यूजर प्रबंधन','ಬಳಕೆದಾರ ನಿರ್ವಹಣೆ'),'/notifications':w('Notifications','सूचनाएं','ಅಧಿಸೂಚನೆಗಳು'),
     '/personal-transactions':w('Personal transactions','निजी लेनदेन','ವೈಯಕ್ತಿಕ ವ್ಯವಹಾರಗಳು'),
     '/daily-income':w('Daily income','दैनिक आय','ದೈನಂದಿನ ಆದಾಯ')
   };
   return review(w('Open','खोलें','ತೆರೆಯಿರಿ')+' · '+(labels[route]??route.slice(1).replaceAll('-',' '))+(p.party?' · '+p.party:''),98,async()=>{
   if(route==='back'){if(router.canGoBack())router.back();return opened;}
   router.push(p.party?{pathname:'/khata',params:{party:p.party}}:route as Href);return opened;
 });
 }
 if(p.kind==='notifications')return review(w('Open notification permissions','सूचना अनुमति खोलें','ಅಧಿಸೂಚನೆ ಅನುಮತಿ ತೆರೆಯಿರಿ'),96,async()=>{
   if(Platform.OS==='android')await Linking.sendIntent('android.settings.APP_NOTIFICATION_SETTINGS',[
    {key:'android.provider.extra.APP_PACKAGE',value:Constants.expoConfig?.android?.package??''}
   ]).catch(()=>Linking.openSettings());
   else await Linking.openSettings();
   return opened;
 });
 if(p.kind==='theme')return review(w('Apply theme','थीम बदलें','ಥೀಮ್ ಬದಲಿಸಿ')+' · '+COLOR_THEMES.find(t=>t.id===p.id)?.name,95,async()=>{setTheme(p.id);return saved;});
 if(p.kind==='rename')return review(w('Change my name','मेरा नाम बदलें','ನನ್ನ ಹೆಸರು ಬದಲಿಸಿ')+' → '+p.name,90,async()=>{
   await updateProfileName(p.name);void refreshWhoAmI();return saved;
 });
 if(p.kind==='user'){
   const me=await fetchMe();
   if(me.role!=='ADMIN'&&me.role!=='SUPER_ADMIN')return denied;
   const {firstName,lastName,email,mobile}=p;
   const shopName=me.shopName||me.firstName+' Shop';
   return review([w('Create general user and email invitation','सामान्य यूजर बनाकर ईमेल भेजें','ಸಾಮಾನ್ಯ ಬಳಕೆದಾರ ರಚಿಸಿ ಇಮೇಲ್ ಕಳುಹಿಸಿ'),firstName+' '+lastName,email,mobile,shopName].join('\n'),90,async()=>{
     const result=await request<{sent?:boolean}>('users','POST',{firstName,lastName,email,mobile,shopName},token);
     return result.sent?saved:w('Account saved. Check invitation delivery in User management.','खाता बन गया। ईमेल की स्थिति जांचें।','ಖಾತೆ ರಚಿಸಲಾಗಿದೆ. ಇಮೇಲ್ ಸ್ಥಿತಿ ಪರಿಶೀಲಿಸಿ.');
   },true);
 }
 if(p.kind==='balance'){
   if(role==='STAFF'&&p.period==='month')return denied;
   const range=p.period==='month'?monthRange(today.slice(0,7)):dayRange(today);
   const stats=ledgerStats(await incomeRows(role,range.start,range.end,true));
   return (p.period==='month'?w('This month','इस महीने','ಈ ತಿಂಗಳು'):w('Today','आज','ಇಂದು'))+' · '+
     (p.side==='expense'?w('Expenses','खर्च','ಖರ್ಚು'):p.side==='income'?w('Income','आय','ಆದಾಯ'):w('Balance','शेष','ಉಳಿಕೆ'))+' · '+
     formatMoney((p.side==='net'?stats.net:p.side==='expense'?stats.expenses.total:stats.income.total)/100);
 }
 const id=randomUUID();
 const date=p.kind==='payment'&&p.period&&p.period!=='today'?dates(today,p.period)[0]:today;
 if(role==='STAFF'&&date!==today)return denied;
 const addFriend=w('Create friend','दोस्त जोड़ें','ಸ್ನೇಹಿತರನ್ನು ಸೇರಿಸಿ');
 const repeatNote=w('Request repeated','अनुरोध दोहराया','ವಿನಂತಿ ಪುನರಾವರ್ತನೆ');
 if(p.kind==='friend'||p.book==='personal'){
   const page=await personal<Page<Friend>>('/friends?active=true&size=50&q='+encodeURIComponent(p.name));
   const matches=page.items.filter(x=>x.name.trim().toLowerCase()===p.name.toLowerCase());
   if(matches.length>1||page.hasNext||(!matches.length&&page.items.length))
     return w('Select the exact friend in Personal Transactions.','निजी लेनदेन में सही दोस्त चुनें।','ವೈಯಕ್ತಿಕ ವ್ಯವಹಾರದಲ್ಲಿ ಸರಿಯಾದ ಸ್ನೇಹಿತರನ್ನು ಆರಿಸಿ.');
   const friend=matches[0];
   const create=()=>personal<{id:string}>('/friends','POST',{name:p.name,reminders:false,notes:''});
   if(p.kind==='friend'){
     if(friend)return w('Friend already exists.','दोस्त पहले से मौजूद है।','ಸ್ನೇಹಿತರು ಈಗಾಗಲೇ ಇದ್ದಾರೆ.');
     return review(addFriend+' · '+p.name,90,async()=>{await create();void refreshPersonal(true).catch(()=>{});return saved;});
   }
   if(!friend&&!p.expense)return w('Choose an existing friend for repayment.','भुगतान के लिए मौजूदा दोस्त चुनें।','ಮರುಪಾವತಿಗೆ ಇರುವ ಸ್ನೇಹಿತರನ್ನು ಆರಿಸಿ.');
   if(p.payment==='Card')return w('Choose Cash, UPI or Bank.','नकद, यूपीआई या बैंक चुनें।','ನಗದು, ಯುಪಿಐ ಅಥವಾ ಬ್ಯಾಂಕ್ ಆಯ್ಕೆಮಾಡಿ.');
   return review([!friend?addFriend:'',p.name,p.expense?w('Money given','दिए','ಕೊಟ್ಟ ಹಣ'):w('Money received','मिले','ಪಡೆದ ಹಣ'),formatMoney(p.amount),p.payment,date,p.note,p.details?w('Refresh balance and open history','शेष देखें और इतिहास खोलें','ಬಾಕಿ ಮತ್ತು ಇತಿಹಾಸ ನೋಡಿ'):''].filter(Boolean).join(' · '),friend?92:78,async repeated=>{
     const friendId=friend?.id??(await create()).id;
     await check();
     try{
       const transfer=await personal<{id:string}>('/transactions','POST',{clientId:id,friendId,transactionType:p.expense?'MONEY_GIVEN':'MONEY_RECEIVED',
        amount:String(p.amount),paymentMethod:p.payment==='Bank'?'BANK_TRANSFER':p.payment.toUpperCase(),transactionDate:date,
        notes:(p.note.match(/\bfor (?:his |her |their )?(.+?)(?: today|$)/i)?.[1]?.replace(/^./,c=>c.toUpperCase())??p.note)+(repeated?' · '+repeatNote:''),referenceNumber:'',expectedRepaymentDate:null});
       if(!transfer?.id)throw Error('No saved transfer id');
       rememberTransfer?.(transfer.id,friendId);
     }catch(e){
       if(friend)throw e;
       return w('Friend created. Verify the transfer in Personal Transactions before retrying.','दोस्त बन गया। फिर से प्रयास करने से पहले लेनदेन देखें।','ಸ್ನೇಹಿತರನ್ನು ಸೇರಿಸಲಾಗಿದೆ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸುವ ಮೊದಲು ವ್ಯವಹಾರ ಪರಿಶೀಲಿಸಿ.');
     }finally{void refreshPersonal(true).catch(()=>{});}
     try{
       const updated=await personal<Friend>('/friends/'+friendId);
       await check();
       if(p.details)router.push({pathname:'/personal-transactions',params:{friendId}});
       if(Number.isFinite(updated.outstandingBalance)){
         const amount=formatMoney(p.amount),balance=formatMoney(updated.outstandingBalance);
         return w('I recorded '+amount+(p.expense?' lent to ':' repaid by ')+updated.name+'. Outstanding balance is '+balance+'.',
           updated.name+' के लिए '+amount+' दर्ज किए। अब '+balance+' बाकी हैं।',
           updated.name+' ಅವರ '+amount+' ದಾಖಲಿಸಿದ್ದೇನೆ. ಈಗ ಬಾಕಿ '+balance+'.');
       }
     }catch{return saved+' '+w('Check the updated balance in Personal Transactions.','शेष निजी लेनदेन में देखें।','ಬಾಕಿಯನ್ನು ವೈಯಕ್ತಿಕ ವ್ಯವಹಾರಗಳಲ್ಲಿ ನೋಡಿ.');}
     return saved;
   });
 }
 const type=p.expense?'expense':'income';
 const kind=p.expense?w('Expense','खर्च','ಖರ್ಚು'):w('Income','आय','ಆದಾಯ');
 const categories=p.book==='regular'?await listCategories(type):[];
 const category=categories.find(c=>c.name.toLowerCase()===p.category.toLowerCase())??
   categories.find(c=>p.note.toLowerCase().split(/\s+/).includes(c.name.toLowerCase()))??
   categories.find(c=>c.name==='Other');
 if(p.book==='regular'&&(!category||(p.category&&category.name.toLowerCase()!==p.category.toLowerCase())))
   return w('I couldn’t match that category. Try one of these','श्रेणी नहीं मिली। इनमें से चुनें','ವರ್ಗ ಸಿಗಲಿಲ್ಲ. ಇವುಗಳಲ್ಲಿ ಒಂದನ್ನು ಆರಿಸಿ')+' — '+categories.slice(0,4).map(c=>c.name).join(', ');
 const summary=[p.book==='daily'?w('Daily','दैनिक','ದೈನಂದಿನ'):w('Home','होम','ಮುಖಪುಟ'),kind,formatMoney(p.amount),p.payment==='Cash'?w('Cash','नकद','ನಗದು'):p.payment,
   category?.name==='Other'?w('Other','अन्य','ಇತರೆ'):category?.name==='Medicine'?w('Medicine','दवा','ಔಷಧ'):category?.name,date].filter(Boolean).join(' · ');
 const score=Math.min(99,75+(p.direct?15:0)+(p.explicitMethod?5:0)+(p.category||p.book==='daily'?5:0));
 return review(summary,score,async repeated=>{
   const note=[p.note,repeated?repeatNote:''].filter(Boolean).join(' · ');
   if(p.book==='daily'){
     await writeIncome({clientId:id,amountPaise:Math.round(p.amount*100),expense:p.expense,customerName:'',note,
       sourceId:p.payment==='Bank'?'BANK_TRANSFER':p.payment.toUpperCase(),occurredAt:date===today?Date.now():dayStartMs(date)+12*3600000},role,who.name);
     void syncIncome();
   }else {
     const rowId=await saveTransaction({type,amount:p.amount,category:category!.name,note,payment:p.payment,date,receiptUri:null});
     remember?.(rowId);
     void syncNow().catch(()=>{});
   }
   const value=formatMoney(p.amount);
   if(p.book==='daily')return w('I added '+value+' to daily '+type+'.','दैनिक '+kind+' में '+value+' जोड़ दिए।','ದೈನಂದಿನ '+kind+'ಗೆ '+value+' ಸೇರಿಸಿದ್ದೇನೆ.');
   const label=category!.name;
   const local=label==='Tea & coffee'?w('tea and coffee','चाय','ಚಹಾ'):label==='Medicine'?w('medicine','दवा','ಔಷಧ'):label==='Other'?'':label;
   const when=date===today?w('today','आज','ಇಂದು'):date;
   return w('I recorded '+value+(local?' for '+local:'')+' as '+type+' for '+when+'.',
     when+' का '+value+(local?' ('+local+')':'')+' '+kind+' दर्ज किया।'+(p.payment==='Cash'?' भुगतान नकद में।':''),
     when+' '+kind+'ಗೆ '+(local?local+' ':'')+value+' ಸೇರಿಸಿದ್ದೇನೆ.');

 });
}

