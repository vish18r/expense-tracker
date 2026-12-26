// Keep account details out of URLs, logs and navigation history.
export type DirectoryDraft={add:boolean;name:string;phone:string;email:string};
let handoff:{draft:DirectoryDraft;token:string;until:number}|undefined;
export function stageDirectory(draft:DirectoryDraft,token:string){
 handoff={draft,token,until:Date.now()+30000};
 const item=handoff;
 setTimeout(()=>{if(handoff===item)handoff=undefined;},30000);
}
export function takeDirectory(token:string|null){
 const item=handoff;
 handoff=undefined;
 if(item&&item.token===token&&Date.now()<item.until)return item.draft;
}

