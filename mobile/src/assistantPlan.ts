import {MENU_ITEMS,canOpenRoute,type Role} from './menuItems';
import {COLOR_THEMES,type ColorThemeId} from './theme';

export type Lang='en-IN'|'hi-IN'|'kn-IN';
export const language=(s:string,fallback:Lang='en-IN'):Lang=>/[\u0c80-\u0cff]|\b(?:ivattu|kharchu maadide)\b/i.test(s)?'kn-IN':/[\u0900-\u097f]|\b(?:aaj|kharcha? kiya|rupaye|rupya)\b/i.test(s)?'hi-IN':fallback;
export function words(lang:Lang,en:string,hi:string,kn:string){
  return lang==='hi-IN'?hi:lang==='kn-IN'?kn:en;
}
type Payment='Cash'|'UPI'|'Card'|'Bank';
import {periodOf,type Extra,type Period} from './assistantTools';
export type Plan=Extra
 | {kind:'open';route:string;party?:string}
 | {kind:'directory';add:boolean;name:string;phone:string;email:string}
 | {kind:'notifications'}
 | {kind:'theme';id:ColorThemeId}
 | {kind:'rename';name:string}
 | {kind:'user';firstName:string;lastName:string;mobile:string;email:string}
 | {kind:'friend';name:string}
 | {kind:'balance';period:'day'|'month';side:'income'|'expense'|'net'}
 | {kind:'payment';book:'personal'|'daily'|'regular';amount:number;payment:Payment;expense:boolean;name:string;category:string;note:string;period?:Period;details?:boolean;direct?:boolean;explicitMethod?:boolean}
 | {kind:'ask';reason:'details'|'secret'|'denied'|'amount'|'person'|'date'|'theme'|'category'|'khataRole'|'staffRole'};

const routes:[string,RegExp][]=[
 ['/daily-collection-all',/all daily collections|daily collection history/],
 ['/capture-health',/capture health/],['/design-preview',/design preview/],
 ['/import-notifications',/import notifications/],
 ['/admin-users',/all users?|सभी (?:यूजर|उपयोगकर्ता)|ಎಲ್ಲಾ ಬಳಕೆದಾರ/],
 ['/users',/user management|subusers?|यूजर मैनेजमेंट|ಬಳಕೆದಾರ ನಿರ್ವಹಣೆ/],
 ['/personal-transactions',/personal transactions?|पर्सनल|निजी लेनदेन|ವೈಯಕ್ತಿಕ|ಪರ್ಸನಲ್/],
 ['/daily-income',/daily (?:income|expense)|दैनिक (?:आय|खर्च)|रोज की|ದೈನಂದಿನ (?:ಆದಾಯ|ಖರ್ಚು)|ದಿನದ/],
 ['/daily-collection',/daily collection|दैनिक संग्रह|ದೈನಂದಿನ ಸಂಗ್ರಹ/],
 ['/khata',/khata|khatabook|खाता|ಖಾತ/],
 ['/baki-tracker',/baki|बाकी|ಬಾಕಿ/],
 ['/notifications',/notification|सूचना|नोटिफिकेशन|ಅಧಿಸೂಚ|ನೋಟಿಫಿಕೇಶನ್/],
 ['/shop-dashboard',/shop dashboard|दुकान डैशबोर्ड|ಅಂಗಡಿ ಡ್ಯಾಶ್/],
 ['/shop-profile',/shop profile/],
 ['/dashboard',/dashboard|insights|डैशबोर्ड|ಡ್ಯಾಶ್/],
 ['/settings',/settings?|appearance|सेटिंग|ಸೆಟ್ಟಿಂಗ್/],
 ['/profile',/profile|प्रोफाइल|ಪ್ರೊಫೈಲ್/],
 ['/budget-planner',/budget|बजट|ಬಜೆಟ್/],
 ['/savings-goals',/saving|बचत|ಉಳಿತಾಯ/],
 ['/transactions',/transactions?|लेनदेन|ವಹಿವಾಟು/],
 ['/home',/home|होम|ಮುಖಪುಟ/],
 ['/categories',/categor|श्रेणी|ವರ್ಗ/],
 ['/import-sms',/messages|संदेश|ಸಂದೇಶ/],
 ['/scan-receipt',/scan receipt/],['/permissions',/permission/],['/add',/add (?:screen|transaction)/],
 ['/admin-income',/admin income/],['/admin-daily',/admin daily/],['/admin-summary',/admin summary/],
 ['/admin-audit',/admin audit/],['/admin-ledger',/admin ledger/],['/admin',/^open admin$/],
];
const numeric:Record<string,number>={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,twenty:20,fifty:50,
 एक:1,दो:2,तीन:3,चार:4,पांच:5,पाँच:5,छह:6,सात:7,आठ:8,नौ:9,दस:10,बीस:20,पचास:50,
 ಒಂದು:1,ಎರಡು:2,ಮೂರು:3,ನಾಲ್ಕು:4,ಐದು:5,ಆರು:6,ಏಳು:7,ಎಂಟು:8,ಒಂಬತ್ತು:9,ಹತ್ತು:10,ಇಪ್ಪತ್ತು:20,ಐವತ್ತು:50};
function normalized(s:string){
 return s.replace(/[०-९೦-೯]/g,d=>String(d.charCodeAt(0)-(d.charCodeAt(0)>=0xce6?0xce6:0x966)))
   .replace(/(\d),(?=\d{2,3}(?:,|\b))/g,'$1').replace(/\S+/gu,t=>Object.prototype.hasOwnProperty.call(numeric,t)?String(numeric[t]):t);
}
export const sensitive=(s:string)=>/@|\d[\d -]{8,}\d|password|passcode|\botp\b|पासवर्ड|ಪಾಸ್|गुप्त|ಪಿನ್/i.test(s);
// Speech engines often transliterate English "add" instead of translating it.
export function cleanChatText(text:string){
 return text.replace(/^(?:हिंदी में जवाब दें। |ಕನ್ನಡದಲ್ಲಿ ಉತ್ತರಿಸಿ\. )/u,'');
}
export function localizedAnswer(text:string,lang:Lang){
 if(lang==='en-IN'||!text.startsWith('I can answer questions about your spending, income, budgets, and savings.'))return text;
 return words(lang,text,'मैं समझ नहीं पाई। खर्च दर्ज करने के लिए कहें “आज का ₹10 ऐड करो”।',
   'ಅರ್ಥವಾಗಲಿಲ್ಲ. ಖರ್ಚು ದಾಖಲಿಸಲು “ಇಂದು ₹10 ಖರ್ಚು ಸೇರಿಸಿ” ಎಂದು ಹೇಳಿ.');
}
function commandText(raw:string){
 return cleanChatText(raw.trim()).normalize('NFC').replace(/[?!.।]+$/u,'').replace(/\s+/g,' ')
   .replace(/(^|[\s\d०-९೦-೯])(?:ऐड|एड|ऍड|एड्|ಆ್ಯಡ್|ಆಡ್|ಆಡಿಸಿ|ಆ್ಯಡ)(?=\s|$)/gu,'$1add')
   .replace(/(?:add|जोड़)\s+कर दो$/u,'add करो')
   .replace(/जोड़ दो$/u,'जोड़ो');
}
// Keep dictated notes intact. Otherwise save only a short purchase description.
export function itemNote(input:string,personal=false){
 const dictated=input.split(/(?:add a note|with (?:a )?note|note that|नोट में|ಟಿಪ್ಪಣಿ)(?: that)?\s+/i)[1];
 if(dictated)return dictated.split(/,? and open /i)[0].trim().slice(0,200);
 const source=personal?input.match(/\bfor (?:his |her |their )?(.+?)(?: today| and open|$)/i)?.[1]??'':input;
 const item=normalized(source.toLowerCase().replace(/\bpacha{1,2}s\b/gi,'50'))
   .replace(/\bcategory (?:is )?[\p{L}\p{M} &]+?(?=,|\.| and | like | today| with | using | by |$)/giu,' ')
   .replace(/\b(?:category|is|same|another|had|filled|recharged|create|transaction|like|some|do|it|that|amount|pay|payment|yday|weekly|ivattu|kar|ki|ka|ke|pe|par|se|maadi|jodo|meine|kharcha|kharchu)\b/gi,' ')
   .replace(/₹|[\d,.]+k?|[?!।:]/gu,' ')
   .replace(/\b(?:hi|hey|hello|ai|ayra|please|can|could|you|we|i|me|my|a|an|the|add|adding|record|log|spent|spend|paid|bought|buy|purchased|received|earned|income|expenses?|expensive|daily|today|yesterday|just|this|morning|evening|for|on|at|to|from|in|of|by|with|using|and|via|cash|card|upi|bank|rs|inr|rupees?|thousand|hundred|lakh|aaj|maine|main|mein|rupaye?|rupya|kharch|kiya|karo)\b/gi,' ')
   .replace(/(^|\s)(?:आज|कल|मैंने|मैने|मैं|ने|का|के|की|को|लिए|पर|से|में|और|रुपये|रुपए|रुपया|रूपये|खर्चा?|किया|किए|किये|खरीदा|खरीदी|दिए|नकद|कैश|यूपीआई|कार्ड|जोड़ो|जोड़ें|करो|करें|कर|दो|ಇಂದು|ಇವತ್ತು|ನಾನು|ನಿನ್ನೆ|ರೂಪಾಯಿ|ರೂ|ಖರ್ಚು|ವೆಚ್ಚ|ಮಾಡಿದೆ|ಮಾಡಿದ್ದೇನೆ|ಖರೀದಿಸಿದೆ|ನಗದು|ಕಾರ್ಡ್|ಯುಪಿಐ|ಸೇರಿಸಿ|ಮಾಡಿ)(?=\s|$)/gu,' ')
   .replace(/ಚಿಕನ್(?:ಗೆ|ಗಾಗಿ|‌ಗೆ)/gu,'ಚಿಕನ್').trim().replace(/\s+/g,' ');
 return item && item.split(' ').length<=4 && item.length<=60 && item!==input.toLowerCase() ? item : '';
}
export function plan(raw:string,role?:Role):Plan|undefined{
 const s=commandText(raw)
   .replace(/\bpacha{1,2}s\b/gi,'50')
   .replace(/\bkharch(?:a)? kiya\b/gi,'spent')
   .replace(/\b(?:expence|expns|expences|expenze)\b/gi,'expense')
   .replace(/\b(?:aaj ka|aaj|ivattu)\b/gi,'today')
   .replace(/\b(?:kharcha|kharch|kharchu|karchu)\b/gi,'expense')
   .replace(/\b(?:jodo|jod do|add karo|add maadi|serisi)\b/gi,'add');
 const t=s.toLowerCase();
 const payment=/upi|यूपीआई|ಯುಪಿಐ/.test(t)?'UPI':/card|कार्ड|ಕಾರ್ಡ್/.test(t)?'Card':/bank|बैंक|ಬ್ಯಾಂಕ್/.test(t)?'Bank':'Cash';
 const explicit=s.match(/category (?:is )?([\p{L}\p{M} &]+?)(?=,|\.| and | like | today| with | using | by |$)/iu)?.[1]?.trim();
 const candidates=([
   ['Medicine',/medical|medicin|medcal|tablets?|pharmacy|दवा|मेडिकल|ಔಷಧ|ಮೆಡಿಕಲ್/],
   ['Tea & coffee',/\btea\b|coffee|चाय|चहा|ಚಹಾ|ಕಾಫಿ/],
   ['Mobile recharge',/recharg|रिचार्ज|ರೀಚಾರ್ಜ್/],
   ['Food',/food|breakfast|lunch|dinner|खाना|ಊಟ|chicken|चिकन|ಚಿಕನ್/],['Groceries',/vegetable|सब्ज|ತರಕಾರಿ|grocer|groc(e)?ry|किराना|ದಿನಸಿ/],
   ['Salary',/salary|वेतन|सैलरी|ಸಂಬಳ/],['Fuel',/petrol|diesel|fuel|पेट्रोल|ಪೆಟ್ರೋಲ್/],
   ['Electricity',/electricity|बिजली|ವಿದ್ಯುತ್/],['Rent',/\brent\b|किराया|ಬಾಡಿಗೆ/],
 ] as const).filter(([,pattern])=>pattern.test(explicit?.toLowerCase()||t));
 const category=explicit?.toLowerCase()==='vegetables'?'Vegetables':candidates[0]?.[0]??explicit??'';
 const ask=(reason:Extract<Plan,{kind:'ask'}>['reason']):Plan=>({kind:'ask',reason});
 if(/password|passcode|\botp\b|पासवर्ड|ಪಾಸ್|गुप्त|ಪಿನ್/i.test(t))return ask('secret');
 if(sensitive(s)&&!/user|account|staff|यूजर|ಬಳಕೆದಾರ/.test(t))return ask('secret');
 if(/^(?:set|create|change|update) .*(?:budget|बजट|ಬಜೆಟ್)|^(?:बजट|ಬಜೆಟ್)/.test(t)){
   const match=normalized(t).match(/₹?(\d+(?:\.\d{1,2})?)\s*(k)?$/);
   if(!match||!Number(match[1])||/[-−]|\d.*\s+\D+\s+₹?\d/.test(t))return ask('amount');
   return category&&candidates.length<=1?{kind:'budget',category,limit:Number(match[1])*(match[2]?1000:1)}:ask('category');
 }
 if(/^(?:how much|check|what).*budget|am i spending too much/.test(t))return {kind:'budget',category};
 const goal=s.match(/^create (?:a )?savings? goal (?:for |named )?([\p{L}\p{M} ]+?) (?:for |of )?₹?([\d,]+(?:\.\d{1,2})?)(k)?$/iu);
 const contribution=s.match(/^(?:add|contribute) ₹?([\d,]+(?:\.\d{1,2})?)(k)? to (?:my )?([\p{L}\p{M} ]+) (?:savings? )?goal$/iu);
 if(goal||contribution){
   const amount=Number((goal?.[2]??contribution![1]).replaceAll(',',''))*((goal?.[3]??contribution?.[2])?1000:1);
   if(!(amount>0&&amount<=1e8))return ask('amount');
   return {kind:'goal',name:goal?.[1]??contribution![3],amount,operation:goal?'create':'add'};
 }
 if(/^(?:how much|check|show).*saved.*goal|^how much have i saved$/.test(t))return {kind:'goal',name:'',operation:'status'};
 if(/^(show|open|list) (?:my )?notes|मेरे नोट|ನನ್ನ ಟಿಪ್ಪಣಿ/.test(t))return {kind:'notes'};
 const note=s.match(/^(?:make a note|note|remember|remind me|नोट बनाओ|याद दिलाओ|ಟಿಪ್ಪಣಿ ಮಾಡಿ|ನೆನಪಿಸಿ)(?: that| to)?\s+(.+)$/iu);
 if(note)return {kind:'note',body:note[1],remind:/^remind|याद दिलाओ|ನೆನಪಿಸಿ/.test(t)};
 if(/disable .*reminder|turn off .*reminder|रिमाइंडर बंद|ಜ್ಞಾಪನೆ ನಿಲ್ಲಿಸಿ/.test(t))return {kind:'disableReminder'};
 if(/^(go back|back|वापस जाओ|ಹಿಂದೆ ಹೋಗಿ)$/.test(t))return {kind:'open',route:'back'};
 if(/where (?:is|does) my money|reduce my expenses|spending too much|which category.*highest|सबसे ज़्यादा खर्च|ಹೆಚ್ಚು ಖರ್ಚು/.test(t))return {kind:'report',metric:'top',period:periodOf(t)==='today'?'month':periodOf(t)};
 if(/compare.*(?:expense|spend)|खर्च.*तुलना|ಖರ್ಚು.*ಹೋಲಿಸಿ/.test(t))return {kind:'report',metric:'compare',period:'month'};
 if(/^(?:update|change) my (mobile|phone|email)/.test(t))return {kind:'open',route:'/profile'};
 const staffAdd=/(?:create|add).*staff (?:account|user)/.test(t);
 const directory=s.match(/^(?:show|find|open|edit|search|update) (?:all users for|staff|user details for|user) ([\p{L}\p{M} ]+)$/iu);
 if(staffAdd||(directory&&role==='SUPER_ADMIN'&&!/management|all user/i.test(directory[1]))){
   if(role!=='SUPER_ADMIN')return ask('denied');
   return {kind:'directory',add:staffAdd,name:directory?.[1]??s.match(/staff (?:account|user)(?: for| named)? (.+?)(?= with | email| mobile| phone|,|$)/i)?.[1]??'',
     email:s.match(/[^\s@]+@[^\s@]+\.[^\s@,]+/)?.[0]??'',phone:normalized(s).match(/\b\d{10}\b/)?.[0]??''};
 }
 if(/(?:create|add).*customer|(?:add|record).*outstanding|add.*(?:baki|khata)/.test(t))return ask('khataRole');
 const adminDetails=s.match(/^(?:open|show) admin dashboard for ([\p{L}\p{M} ]+)$/iu);
 if(adminDetails)return role==='SUPER_ADMIN'?{kind:'member',name:adminDetails[1],view:'admin'}:ask('denied');
 if(/^(?:open|show) (?:my )?(?:latest|last) transaction(?: details)?$/.test(t))return {kind:'latest'};
 const member=s.match(/^(enable|disable|activate|deactivate|find|show|open|search)(?: for)? (?:user|subuser|staff)(?: named)? ([\p{L}\p{M} ]+)$/iu);
 if(member&&!/^management/i.test(member[2]))return {kind:'member',name:member[2],view:/^open/i.test(t)?'user':undefined,state:/^(enable|activate)$/i.test(member[1])?'enable':/^(disable|deactivate)$/i.test(member[1])?'disable':undefined};
 if(/pending payments|pending from customers|pending.*khata|khata.*pending|ग्राहकों.*बाकी|ಗ್ರಾಹಕರ.*ಬಾಕಿ/.test(t))return {kind:'baki'};
 if(/who owes/.test(t))return {kind:'open',route:'/personal-transactions'};
 const khata=s.match(/^(?:open|show|display) ([\p{L}\p{M} ]+)['’]s khata/iu);
 if(khata)return {kind:'open',route:'/khata',party:khata[1]};
 const person=s.match(/^(?:show|open) ([\p{L}\p{M} ]+)['’]s (transactions|history|balance|outstanding)/iu);
 if(person&&!/^(today|yesterday|this month)$/i.test(person[1]))return {kind:'person',name:person[1],history:!/balance|outstanding/i.test(person[2])};
 const due=s.match(/^(?:balance for|how much (?:is )?(?:pending|outstanding) (?:from|for)|find friend) ([\p{L}\p{M} ]+)$/iu);
 if(due)return {kind:'person',name:due[1],history:/find friend/.test(t)};
 const change=t.match(/^(delete|remove|edit|change|update) (?:my |the )?(?:last|latest) (expense|income|transaction)(?: (?:to|amount to) ₹?(\d+(?:\.\d{1,2})?))?$/);
 if(change){
   const remove=/delete|remove/.test(change[1]);
   if(!remove&&!(Number(change[3])>0))return ask('amount');
   return {kind:'change',remove,amount:remove?undefined:Number(change[3]),type:change[2]==='transaction'?undefined:change[2] as 'expense'|'income'};
 }
 if(/^(delete|remove|edit|update).*transaction/.test(t))return ask('details');
 if(!/daily|shop|दैनिक|ದೈನಂದಿನ|collection|personal|खाता|ಖಾತ/.test(t)&&
   /^(how much|what|check|show|search|find|list|view|total|available|खर्च दिखाओ|कितना|इस महीने|आज का खर्च|ಇಂದು ಖರ್ಚು|ಎಷ್ಟು|ಈ ತಿಂಗಳ)/.test(t)&&
   /spen|expense|balance|income|save|transaction|खर्च|आय|बचत|ಖರ್ಚ|ಆದಾಯ|ಉಳಿಕೆ/.test(t)&&!/^show (?:personal )?transactions$/.test(t)){
   const history=/^(show|search|find|list|view)|दिखाओ|ತೋರಿಸಿ/.test(t)&&!/highest|total|income and expense/.test(t);
   const metric=history?'history':/highest/.test(t)?'top':/income and expense/.test(t)?'both':
    /balance|save|बचत|ಉಳಿಕೆ/.test(t)?'net':/income|आय|ಆದಾಯ/.test(t)?'income':'expense';
   return {kind:'report',period:/today|yesterday|week|monday|आज|कल|ಇಂದು|ನಿನ್ನೆ|ವಾರ/.test(t)?periodOf(t):periodOf(t)==='lastMonth'?'lastMonth':'month',
    metric,flow:/expenses?|spending|खर्च|ಖರ್ಚ/.test(t)?'expense':/income|आय|ಆದಾಯ/.test(t)?'income':undefined,category:category||undefined,payment:/cash|upi|card|bank|नकद|ನಗದು/.test(t)?payment:undefined,
    search:t.match(/transactions (?:for|matching) (.+)$/)?.[1]};
 }
 const add=/\b(add|adding|had|filled|recharged|purchased|returned|buy|bought|spent|paid|earned|create|record|gave|give|giving|received|lent|log)\b|जोड़|खरीद|दिए|दिया|बना|खर्च कि|खर्च हुई|ಮಾಡಿದೆ|ಮಾಡಿ|ಸೇರಿಸ|ಕೊಟ್ಟ|ಖರೀದಿ|ರಚಿಸ|ಪಡೆದ/.test(t);
 if(/don['’]?t|do not|cancel|मत |नहीं|ಬೇಡ/.test(t))return ask('details');
 if(add&&/user|sub.?user|account|यूजर|उपयोगकर्ता|ಬಳಕೆದಾರ/.test(t)){
   if(role!=='ADMIN'&&role!=='SUPER_ADMIN')return ask('denied');
   if(/super.?admin|\badmin\b/.test(t))return ask('denied');
   const email=s.match(/[^\s@]+@[^\s@]+\.[^\s@]+/)?.[0],mobile=normalized(s).match(/\b\d{10}\b/)?.[0];
   const names=s.match(/(?:user management account(?: for)?|named?|sub ?user|general user|user(?: account)?(?: for)?|account for|नाम|यूजर|ಬಳಕೆದಾರ|ಹೆಸರು)\s+([\p{L}\p{M}]+)\s+([\p{L}\p{M}]+)/iu);
   if(!email||!mobile||!names||/management|account|mobile|email/i.test(names[1]+names[2]))return ask('details');
   return {kind:'user',firstName:names[1],lastName:names[2],mobile,email};
 }
 if(sensitive(s))return ask('secret');
 if(/my name|profile name|मेरा नाम|ನನ್ನ ಹೆಸರು/.test(t)&&/change|rename|set|बदल|कर|ಬದಲ/.test(t)){
   const name=s.match(/(?:\bto |मेरा नाम |ನನ್ನ ಹೆಸರು )([\p{L}\p{M} .'-]+?)(?: कर दो| करो| ಎಂದು ಬದಲಿಸಿ| ಗೆ ಬದಲಿಸಿ| ಬದಲಿಸಿ)?$/iu)?.[1]?.trim();
   return name&&/change|rename|set|बदल|कर|ಬದಲ/.test(t)?{kind:'rename',name}:ask('details');
 }
 if(/notification settings|allow.*notification|notification.*(?:allow|enable)|enable.*notification|सूचना.*चालू|ಅಧಿಸೂಚ.*ಆನ್/.test(t))return {kind:'notifications'};
 if(/^apply |theme|colou?r|थीम|रंग|ಥೀಮ್|ಬಣ್ಣ/.test(t)&&!/open|खोल|ತೆರೆ/.test(t)){
   const target=t.split(' to ').pop()!;
   const id=COLOR_THEMES.find(x=>target.includes(x.name.toLowerCase()))?.id ??
     ([['midnight-slate',/midnight blue/],['original',/original|default|डिफॉल्ट|ಮೂಲ/],['royal-purple',/purple|बैंगनी|ನೇರಳೆ/],['royal-blue',/blue|नीला|ನೀಲಿ/],['forest-mist',/green|हरा|ಹಸಿರು/],['champagne-gold',/gold|सुनहरा|ಚಿನ್ನ/]] as const).find(x=>x[1].test(target))?.[0];
   return id?{kind:'theme',id}:ask('theme');
 }
 const daily=/daily|shop income|दैनिक|रोज की|ಡೈಲಿ|ದೈನಂದಿನ|ದಿನದ/.test(t);
 const expense=/expens|spent|buy|bought|paid|खर्च|खरीद|ಖರ್ಚ|ವೆಚ್ಚ|ಖರೀದಿ/.test(t);
 const personal=/personal transactions?|friend|gave|lent|returned|उधार|दोस्त|ವೈಯಕ್ತಿಕ|ಸ್ನೇಹಿತ|ಸಾಲ/.test(t)||!/ದಿನಸಿ|ಚಹಾ|मेडिकल|ಖರ್ಚ|खर्च|ವೆಚ್ಚ|कैश|ಕ್ಯಾಶ್/.test(t)&&/returned|वापस मिले|ಹಿಂತಿರುಗಿ|personal transaction|friend|create (?:one more |a )?guy|lent|gave|giving|give |received from|उधार|दोस्त|दिए|दिया|ವೈಯಕ್ತಿಕ|ಸ್ನೇಹಿತ|ಕೊಟ್ಟ|ಸಾಲ/.test(t);
 if(daily&&!/week|सप्ताह|ವಾರ/.test(t)&&/how much|total|balance|कितन|कुल|ಎಷ್ಟು|ಒಟ್ಟು/.test(t))
   return {kind:'balance',period:/month|मही|ತಿಂಗಳ/.test(t)?'month':'day',side:/net|balance|overall|बाकी|ಉಳಿಕೆ/.test(t)?'net':expense?'expense':'income'};
 if((!add||/open add/.test(t))&&/open|go to|navigate|display|show|खोल|दिखा|ತೆರೆ|ತೋರಿಸ/.test(t)){
   const route=routes.find(x=>x[1].test(t))?.[0]??MENU_ITEMS.find(x=>t.includes(x.label.toLowerCase()))?.href;
   const party=route==='/khata'?s.match(/(?:khata(?: ?book)?|खाता|ಖಾತೆ)\s+(?:for |of )?([\p{L}\p{M} ]+)$/iu)?.[1]?.trim():undefined;
   if(route)return role&&canOpenRoute(role,route)?{kind:'open',route,...(party&&!/खोल|ತೆರೆ|page|screen|^book$/i.test(party)?{party}:{})}:ask('denied');
 }
 if(add&&/budget|savings? goal|khata|baki|daily collection|बजट|ಬಜೆಟ್/.test(t))return ask('details');
 if(!add&&(!personal||!/\d/.test(normalized(t))))return;
 const instruction=t.replace(/जोड़ दो/g,'जोड़ो').split(/(?:add a note|with (?:a )?note|note that)/)[0];
 if(/tomorrow|ನಾಳೆ|month|week|महीने|ತಿಂಗಳ|last (?!monday)/.test(instruction))return ask('date');
 const cleaned=normalized(instruction.replace(/half lakh/g,'0.5 lakh').replace(/[,،](?=\s)/g,'').replace(/\bone (?:more |new )?(?=friend|guy|person|transaction|expense)/g,''));
 const amounts=[...cleaned.matchAll(/(\d+(?:\.\d+)?)\s*(k\b|thousand|hazaar|hazar|lakh|लाख|ಲಕ್ಷ|हजार|हज़ार|ಸಾವಿರ|hundred|सौ|ನೂರು)?/gu)];
 const name=(s.match(/(?:create|add)(?: a person named| a friend named)? ([\p{L}\p{M}]+) (?:to|in) personal transactions/iu)?.[1]??
   s.match(/^(?:I )?(?:gave|lent|give) ([\p{L}\p{M}]+)(?: another)?\s+₹?\d/iu)?.[1]??
   s.match(/^([\p{L}\p{M}]+) (?:returned|ಹಿಂತಿರುಗಿ|ने वापस)/iu)?.[1]??
   s.match(/(?:friend|guy|named?|दोस्त|ಸ್ನೇಹಿತ)\s*,?\s*(?:like\s+)?([\p{L}\p{M}]+(?: [\p{L}\p{M}]+)?)/iu)?.[1]??
   s.match(/(?:\bto|\bfrom)\s+(?!add\b|create\b|give\b)([\p{L}\p{M}]+(?: [\p{L}\p{M}]+)?)/iu)?.[1]??
   s.match(/([\p{L}\p{M}]+?)(?: को|ನಿಗೆ|ಗೆ)\s/u)?.[1]??
   s.match(/(?:give|gave|giving|lent|add) ([\p{L}\p{M}]+) \d/iu)?.[1]??'').replace(/\s+(?:i|today|and|को|ಗೆ)$/i,'');
 if(personal&&!amounts.length&&name&&/create|add|बना|ರಚಿಸ/.test(t))return {kind:'friend',name};
 if(!amounts.length&&!expense&&!daily&&!personal&&!category)return;
 if(personal&&amounts.length&&!/returned|ಹಿಂತಿರುಗಿ|give|giving|gave|lent|received|उधार|दिए|दिया|मिले|ಕೊಟ್ಟ|ಸಾಲ|ಪಡೆದ/.test(t))return ask('person');
 if(/(?:\d\s*(?:crore|million)|\d+\.\d+\.\d+|^\.\d+|\s\.\d+)/.test(cleaned))return ask('amount');
 if(amounts.length!==1||/[-−]\s*\d/.test(cleaned))return ask('amount');
 const [,value,unit]=amounts[0];
 const amount=Number(value)*(unit?(/hundred|सौ|ನೂರು/.test(unit)?100:/lakh|लाख|ಲಕ್ಷ/.test(unit)?100000:1000):1);
 if(!(amount>0&&amount<=1e8)||value.split('.')[1]?.length>2)return ask('amount');
 const payer=s.match(/^([\p{L}\p{M}]+) paid (?:₹|\d)/iu);
 if(payer&&!/^i$/i.test(payer[1]))return {kind:'baki',name:payer[1],amount,method:payment.toUpperCase()};
 if(personal&&(!name||/^(you|him|her|me|a|my|friend|personal|today|new|transaction|an? expense|expense|खर्च)$/i.test(name)))return ask('person');
 if(personal&&/received|मिले|ಪಡೆದ/.test(t)&&/give|gave|दिए|ಕೊಟ್ಟ/.test(t))return ask('details');
 if(candidates.length>1)return ask('category');
 const entry:Extract<Plan,{kind:'payment'}>={kind:'payment',book:personal?'personal':daily?'daily':'regular',amount,payment,name,category,
   period:periodOf(instruction),details:personal&&/open .*details/.test(t),
   expense:personal?!/returned|received|मिले|ಪಡೆದ|ಹಿಂತಿರುಗಿ/.test(t):expense||!/received|salary|income|earned|आय|कमाई|आमदनी|वेतन|ಆದಾಯ|ಸಂಬಳ/.test(t),
   note:itemNote(s,personal)};
 entry.direct=directEntry(entry,s);
 entry.explicitMethod=/cash|upi|card|bank|नकद|कैश|कार्ड|यूपीआई|बैंक|ನಗದು|ಕಾರ್ಡ್|ಯುಪಿಐ|ಬ್ಯಾಂಕ್/i.test(s);
 return entry;
}


// Only explicit requests to record a completed, local transaction can skip review.
export function directEntry(p:Plan,raw:string,confidence?:number){
 if(p.kind!=='payment'||(p.period&&p.period!=='today')||p.amount>=10000||p.book==='personal'||(confidence!==undefined&&confidence<75))return false;
 const s=commandText(raw).toLowerCase();
 if(/\b(if|would|should|how|why|what|when|not|never|no|did|already|edit|remove|delete|example|test|tomorrow|yesterday|last|next|instead|or|refund|loan|transfer|remind|repeat)\b|n't|n’t|मत |नहीं|अगर|हटाओ|क्या होगा|ಬೇಡ|ಅಳಿಸಿ|ಬದಲಿಸಿ|\/|\d[:\-]\d/.test(s))return false;
 // A short amount-only command defaults to today's regular cash expense.
 const short=normalized(s);
 if(p.book==='regular'&&p.expense&&/^(?:(?:आज(?: का| के| की)?|ಇಂದು|ಇವತ್ತು|ಇಂದಿನ|today)\s+)?(?:₹\s*\d+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?\s*(?:रुपये|रुपए|रुपया|रूपये|ರೂಪಾಯಿ|ರೂ|rupees?))\s*(?:add|जोड़ो|जोड़ दो|जोड़ें|ಸೇರಿಸಿ)(?:\s+(?:करो|कर दो|करें|करना|ಮಾಡಿ))?$/u.test(short))return true;
 const instruction=/^(?:(?:hi|hey|hello|ai|ayra|please|today|can (?:we|you))[,\s]+)*(?:add|record|log)\b/.test(s)
   ||/(?:जोड़ दो|जोड़ो|सहेजें|ಸೇರಿಸು|ಸೇರಿಸಿ)(?:,| |$)/.test(s)||/(?:\badd(?:\s+(?:करो|कर दो|करें|ಮಾಡಿ))?|जोड़ो|जोड़ें|जोड़ दो|दर्ज करो|ಸೇರಿಸಿ|ದಾಖಲಿಸಿ)[.!।? ]*$/.test(s);
 const ledger=/\b(?:expenses?|expensive|income|spending)\b|खर्च|आय|कमाई|ಖರ್ಚು|ವೆಚ್ಚ|ಆದಾಯ/.test(s);
 const statement=/^(?:(?:hey|hi|today)[, ]+)*(?:i (?:spent|paid|bought|had|received|purchased)|bought|paid|received|filled|recharged|had)\b|खर्च कि|ಖರ್ಚು ಮಾಡಿದೆ|ರೂಪಾಯಿ ಕೊಟ್ಟೆ|add karo|add maadi/i.test(s);
 if(instruction&&p.category&&/^(?:add|record|log)\s+(?:₹?\s*\d+(?:\.\d{1,2})?(?: rupees?)?)\s+for\s+/i.test(s))return true;
 if(statement&&p.category&&!/\?|could|can i|whether|unless|अगर|याद|ಬೇಡ/i.test(raw))return true;
 return instruction&&ledger&&!/income.*expens|expens.*income|आय.*खर्च|ಆದಾಯ.*ಖರ್ಚು/.test(s);
}
