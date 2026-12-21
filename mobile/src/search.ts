export type Hit = {scope:string; id:string; title:string; detail?:string; date?:string; amount?:number; localId?:number};
export const settings = ['Profile photo','Appearance','Cloud backup','Auto-capture PhonePe/UPI payments','Reminders','Sync','Server','Account','About','Danger zone'];
export function settingText(title:string){
  const aliases:Record<string,string>={
    Appearance:'light dark system theme', 'Profile photo':'change remove picture',
    'Cloud backup':'verify cloud backup', Reminders:'daily reminder time email',
    Server:'server address', Account:'log out login', 'Danger zone':'delete account',
    Sync:'sync now', 'Auto-capture PhonePe/UPI payments':'notification access capture health debug'
  };
  return title+' '+(aliases[title]??'');
}
export const fold=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/_/g,' ');
export const istDay=(ms=Date.now())=>new Date(ms+19800000).toISOString().slice(0,10);
const months='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
export function matcher(query:string,now=Date.now()){
  const today=istDay(now);
  const shift=(n:number)=>istDay(now+n*86400000);
  const monday=shift(-((new Date(today).getUTCDay()+6)%7));
  const words=fold(query.trim()).replace(/\bthis\s+week\b/g,'thisweek').split(/\s+/);
  return (text:string, amount?:number,date?:string)=>{
    const hay=fold(text+' '+(date??''));
    return words.every((word,i)=>{
      if(!word)return true;
      if(word==='today'||word==='yesterday')return date===(word==='today'?today:shift(-1));
      if(word==='thisweek')return !!date&&date>=monday&&date<=today;
      const month=months.indexOf(word.slice(0,3));
      if(month>=0 && date && /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|jun(e)?|jul(y)?|aug(ust)?|sep(tember)?|oct(ober)?|nov(ember)?|dec(ember)?)$/.test(word))
        return +date.slice(5,7)===month+1;
      if(/^\d+$/.test(word)&&date&&[words[i-1],words[i+1]].some(x=>x&&months.includes(x.slice(0,3))))
        return +word===+(word.length===4?date.slice(0,4):date.slice(8,10));
      const range=word.match(/^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/);
      if(range)return amount!=null&&amount>=+range[1]&&amount<=+range[2];
      if(/^[<>]\d+(\.\d+)?$/.test(word))return amount!=null&&(word[0]==='>'?amount>+word.slice(1):amount<+word.slice(1));
      if(amount!=null&&/^\d+(\.\d+)?$/.test(word))return amount===+word;
      return hay.includes(word);
    });
  };
}

export function mergeHits(local:Hit[],remote:Hit[]){
  const groups=new Map<string,Map<string,Hit>>();
  for(const row of [...local,...remote]){
    const group=groups.get(row.scope)??new Map<string,Hit>();
    if(!group.has(row.id))group.set(row.id,row);
    groups.set(row.scope,group);
  }
  return [...groups].map(([title,items])=>({title,data:[...items.values()]}));
}
