import {itemNote,plan,sensitive,words,type Plan,type Lang} from './assistantPlan';
import {followUp} from './assistantTools';
import {formatMoney} from './format';
import type {Role} from './menuItems';

type Entry=Extract<Plan,{kind:'payment'}>;
type Draft={step:'flow'|'category'|'amount';entry:Entry};
export type Conversation={draft?:Draft;previous?:Entry;transfer?:{id:string;friendId:string};id?:number;person?:string;page?:Extract<Plan,{kind:'open'}>;pending?:Entry};
export type Turn={action?:Plan;question?:string;draft?:Draft;confirmedFields?:boolean};
function categoryFrom(text:string){
 const parsed=plan('add expense 1 for '+text,'USER');
 return parsed?.kind==='payment'?parsed.category:'';
}

export function interpret(raw:string,lang:Lang,role:Role|undefined,context:Conversation):Turn{
 const w=(en:string,hi:string,kn:string)=>words(lang,en,hi,kn);
 const text=raw.trim().replace(/[.?!।]+$/,'');
 const t=text.toLowerCase();
 if(sensitive(text))return {action:plan(raw,role)};
 if(/^(how (do|can|would|to)|what happens|explain|teach me|can you explain)|कैसे|ಹೇಗೆ/.test(t)&&
    /add|record|create|change|delete|जोड़|बना|ಸೇರಿಸ|ಮಾಡ/.test(t)){
   return {question:w('You can tell me what happened, for example “I spent ₹50 on tea.” I haven’t changed anything.',
    'आप कह सकते हैं “मैंने चाय पर 50 रुपये खर्च किए।” अभी कुछ नहीं बदला है।',
    '“ಚಹಾಕ್ಕೆ 50 ರೂಪಾಯಿ ಖರ್ಚು ಮಾಡಿದೆ” ಎಂದು ಹೇಳಿ. ಈಗ ಏನೂ ಬದಲಿಸಿಲ್ಲ.')};
 }
 if(/^(open that page|open it|go there|वही खोलो|ಅದೇ ತೆರೆಯಿರಿ)$/.test(t)&&context.page)return {action:context.page};
 if(/^(hi|hello|hey|hi ayra|नमस्ते|ನಮಸ್ಕಾರ)$/.test(t))return {question:w('Hi! What would you like to do?','नमस्ते! क्या करना है?','ನಮಸ್ಕಾರ! ಏನು ಮಾಡೋಣ?')};
 const prev=context.pending??context.previous;
 const correction=t.replace(/^(sorry|actually|oops)[, ]+/,'');
 const amount=correction.match(/^(?:make it|change (?:that |the )?amount to|change it to|इसे|ಮೊತ್ತ)\s*₹?\s*(\d+(?:\.\d{1,2})?)\s*(k|rupees|कर दो|ಮಾಡಿ)?$/);
 const category=correction.match(/^(?:change (?:the )?category to|category is|श्रेणी|ವರ್ಗ) (.+)$/);
 const method=correction.match(/^(?:i paid (?:through|by|with|in)|change (?:the )?payment (?:method )?to) (cash|upi|bank|card)$/);
 const yesterday=/^change (?:the )?date to yesterday$/.test(correction);
 const undo=/^(undo (?:my )?(?:last transaction|last one|that)|remove that|पिछला हटाओ|ಹಿಂದಿನದು ಅಳಿಸಿ)$/.test(t);
 if(amount||category||method||yesterday||undo){
   if(!prev||prev.book!=='regular'||(!context.pending&&!context.id))return {question:w('Which entry? Open Transactions to choose it.','कौन सी एंट्री? लेनदेन में चुनें।','ಯಾವ ದಾಖಲೆ? ವ್ಯವಹಾರಗಳಲ್ಲಿ ಆಯ್ಕೆಮಾಡಿ.')};
   const nextAmount=amount?Number(amount[1])*(amount[2]==='k'?1000:1):undefined;
   if(nextAmount!==undefined&&(!(nextAmount>0)||nextAmount>1e8))return {action:{kind:'ask',reason:'amount'}};
   const nextCategory=category?categoryFrom(category[1])||category[1]:undefined;
   const payment=method?({cash:'Cash',upi:'UPI',bank:'Bank',card:'Card'} as const)[method[1] as 'upi'|'bank'|'card'|'cash']:undefined;
   if(context.pending){
     if(undo)return {question:w('Cancelled.','रद्द किया।','ರದ್ದುಮಾಡಿದೆ.')};
     return {action:{...prev,amount:nextAmount??prev.amount,category:nextCategory??prev.category,
       payment:payment??prev.payment,period:yesterday?'yesterday':prev.period}};
   }
   return {action:{kind:'change',id:context.id,remove:undo,amount:nextAmount,category:nextCategory,payment,yesterday}};
 }
 const draft=context.draft;
 const askCategory=(entry:Entry):Turn=>({draft:{step:'category',entry},question:entry.expense?
   w('What did you spend it on?','किस चीज़ पर खर्च किया?','ಯಾವುದಕ್ಕೆ ಖರ್ಚು ಮಾಡಿದ್ದೀರಿ?'):
   w('Where did the income come from?','पैसे कहाँ से आए?','ಆದಾಯ ಎಲ್ಲಿಂದ ಬಂತು?')});
 if(draft&&!/\d/.test(t)&&!(/open |show |delete |go to |खोल|ತೆರೆ/.test(t))){
   const category=categoryFrom(text);
   if(draft.step==='flow'){
     const income=/income|earned|salary|आय|कमाई|ಆದಾಯ|ಸಂಬಳ/.test(t);
     if(income||category||/expense|spent|खर्च|ಖರ್ಚ|ವೆಚ್ಚ/.test(t)){
       const entry={...draft.entry,expense:!income,category,note:itemNote('add '+text)};
       return category?{action:entry,confirmedFields:true}:askCategory(entry);
     }
   }
   if(draft.step==='category'&&text.length<=50&&/^[\p{L}\p{M} &'’-]+$/u.test(text)){
     return {action:{...draft.entry,category:category||text,note:itemNote('add '+text)},confirmedFields:true};
   }
 }
 if(draft?.step==='amount'){
   const value=plan('add '+text,role);
   if(value?.kind==='payment'&&/^(?:₹?\d|ten|five|two|एक|दो|दस|ಹತ್ತು|ಎರಡು)/i.test(text)){
     const entry={...draft.entry,amount:value.amount};
     return entry.category?{action:entry,confirmedFields:true}:askCategory(entry);
   }
 }
 if(context.person&&/^(he|she|they) will return/.test(t)){
   if(context.transfer)return {action:{kind:'transferNote',...context.transfer,body:context.person+' '+text.replace(/^\S+\s+/,'')}};
   return {action:{kind:'note',body:context.person+' '+text.replace(/^\S+\s+/,''),remind:false}};
 }
 if(context.person&&/^remind me (next |on |tomorrow)/.test(t)){
   return {action:{kind:'note',body:'Collect from '+context.person+' '+text.slice(10),remind:true}};
 }
 if(context.person&&/^(?:उसी को|उसे|ಅವನಿಗೆ|ಅವಳಿಗೆ) /.test(t)){
   const next=text.replace(/^\S+/,context.person+(/^(?:उसी|उसे)/.test(t)?' को':'ಗೆ'));
   return {action:plan(next,role)};
 }
 const same=prev?.book==='regular'&&/same (?:category|payment)|^add another|^another /.test(t);
 const instruction=same?'add '+(prev.expense?'expense ':'income ')+t.replace(/same category|same payment method|another|^add /g,''):
   followUp(text.replace(/^(take me to|bring me to) /i,'open '),context.person);
 const action=plan(instruction,role);
 if(action?.kind==='ask'&&action.reason==='amount'&&!/\d|[०-९೦-೯]/.test(t)&&!context.person){
   const probe=plan(instruction+' 1',role);
   if(probe?.kind==='payment'&&probe.book==='regular')return {draft:{step:'amount',entry:probe},
     question:w('How much was it?','कितने रुपये?','ಎಷ್ಟು ರೂಪಾಯಿ?')};
 }
 if(action?.kind!=='payment'||action.book!=='regular')return {action};
 if(!action.category&&/^(?:add|record) (?:₹?\d+(?:\.\d+)?(?: rupees?)? )?for /.test(t))return askCategory(action);
 if(same&&prev)return {action:{...action,category:action.category||prev.category,payment:/cash|bank|card|upi/.test(t)?action.payment:prev.payment}};
 if(!action.category&&/^(?:please )?(?:add|record|log|जोड़ो|ಸೇರಿಸಿ)\s*(?:₹\s*)?[\d.,०-९೦-೯]+(?:k|\s*(?:rs|rupees?|रुपये|ರೂಪಾಯಿ))?$/i.test(t)){
   const money=formatMoney(action.amount);
   return {draft:{entry:action,step:'flow'},question:w('Was that '+money+' an expense or income?',money+' खर्च था या आय?',money+' ಖರ್ಚು ಅಥವಾ ಆದಾಯವೇ?')};
 }
 if(!action.category&&/^(?:i )?(?:paid|spent|received|bought|purchased) /.test(t))return askCategory(action);
 return {action};
}

