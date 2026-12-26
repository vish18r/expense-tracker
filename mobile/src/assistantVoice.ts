export type DeviceVoice={identifier:string;language:string;quality:string};

export function replyOptions(language:string, voices:DeviceVoice[]){
 const hindi=language==='hi-IN', kannada=language==='kn-IN';
 if(!hindi&&!kannada)return {language,rate:0.95,pitch:1.05};
 const local=voices.filter(v=>v.language.replace('_','-').toLowerCase()===language.toLowerCase()
   && !/network|online|not.installed/i.test(v.identifier));
 const best=local.find(v=>v.quality.toLowerCase()==='enhanced')??
   local.find(v=>/local/i.test(v.identifier))??local[0];
 return {language,rate:hindi?0.91:0.88,pitch:1,...(best?{voice:best.identifier}:{})};
}
