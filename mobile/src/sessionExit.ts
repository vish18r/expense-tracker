export interface LogoutSteps {
 prepare:()=>Promise<boolean>;
 stop:()=>Promise<void>;
 cancel:()=>Promise<void>;
 revoke:()=>Promise<void>;
 clear:()=>Promise<void>;
 close:()=>void;
 reset:()=>void;
}
export async function leaveSession(steps:LogoutSteps){
 if(!await steps.prepare())return false;
 await steps.stop();
 await steps.cancel();
 await steps.revoke();
 await steps.clear();
 steps.close();
 steps.reset();
 return true;
}
let exiting=false;
export function isExiting(){return exiting}
export function setExiting(next:boolean){exiting=next}

let authenticated=false;
const watchers=new Set<()=>void>();
export const signedIn=()=>authenticated;
export function watchSession(fn:()=>void){watchers.add(fn);return ()=>{watchers.delete(fn)}}
export function sessionChanged(next:boolean){
 authenticated=next;
 watchers.forEach(notify=>notify());
}
