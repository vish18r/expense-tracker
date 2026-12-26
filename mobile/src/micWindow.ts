// Android can end a recognizer after just a few seconds of initial silence.
// All retries share one deadline. Once speech begins, native endpointing takes over.
export class MicWindow {
  private deadline?:ReturnType<typeof setTimeout>;
  private retry?:ReturnType<typeof setTimeout>;
  private active=false;
  private waiting=false;
  private stopping=false;
  private open:()=>void;
  private abort:()=>void;
  private done:(failed:boolean)=>void;
  constructor(open:()=>void,abort:()=>void,done:(failed:boolean)=>void){
    this.open=open;
    this.abort=abort;
    this.done=done;
  }
  start(){
    this.active=this.waiting=true;
    this.deadline=setTimeout(()=>this.finish(true,true),15000);
    this.listen();
  }
  private listen(){
    this.retry=undefined;
    if(!this.active)return;
    try{this.open();}catch{this.finish(true);}
  }
  heard(){
    this.waiting=false;
    clearTimeout(this.deadline);
  }
  error(reason:string){
    if(this.waiting && ['no-speech','speech-timeout'].includes(reason))return;
    this.finish(!this.stopping);
  }
  end(){
    if(!this.active||this.retry)return;
    if(!this.waiting){this.finish(!this.stopping);return;}
    this.retry=setTimeout(()=>this.listen(),150);
  }
  stop(stopNative:()=>void){
    if(this.retry){this.finish(false);return;}
    this.stopping=true;
    this.heard();
    stopNative();
  }
  finish(failed=false,abort=false){
    if(!this.active)return;
    this.active=this.waiting=false;
    clearTimeout(this.deadline);
    clearTimeout(this.retry);
    this.done(failed);
    if(abort&&!this.retry)this.abort();
  }
}
