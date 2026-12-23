import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

const listeners=new Set<()=>void>();
let sub:ReturnType<typeof AppState.addEventListener>|undefined;
function subscribe(notify:()=>void){
  listeners.add(notify);
  sub??=AppState.addEventListener('change',()=>listeners.forEach(fn=>fn()));
  return ()=>{
    listeners.delete(notify);
    if(!listeners.size){sub?.remove();sub=undefined}
  };
}
const active=()=>AppState.currentState==='active'||AppState.currentState==null;
import { useReducedMotion } from 'react-native-reanimated';
import { animationsEnabled } from '../motion';
import { useReduceAnimationsPref } from '../motionPrefs';

/** True when animations should play: the phone's reduce-motion setting and the app's switch are both off. */
export function useAnimationsOn(): boolean {
  const osReduce = useReducedMotion();
  const appReduce = useReduceAnimationsPref();
  const foreground=useSyncExternalStore(subscribe,active,()=>true);
  return foreground && animationsEnabled(!!osReduce, appReduce);
}
