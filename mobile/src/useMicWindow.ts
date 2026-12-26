import {useCallback,useRef} from 'react';
import {AppState} from 'react-native';
import {useFocusEffect} from 'expo-router';
import {ExpoSpeechRecognitionModule as speech,useSpeechRecognitionEvent} from 'expo-speech-recognition';
import {MicWindow} from './micWindow';

export function useMicWindow(setListening:(on:boolean)=>void,failed:()=>void){
  const session=useRef<MicWindow|undefined>(undefined);
  const active=useRef(false);
  const focused=useRef(false);
  const cancel=useCallback(()=>session.current?.finish(false,true),[]);
  useFocusEffect(useCallback(()=>{
    focused.current=true;
    const sub=AppState.addEventListener('change',state=>{if(state==='background')cancel();});
    return ()=>{focused.current=false;sub.remove();cancel();};
  },[cancel]));
  useSpeechRecognitionEvent('speechstart',()=>session.current?.heard());
  useSpeechRecognitionEvent('error',event=>session.current?.error(event.error));
  useSpeechRecognitionEvent('end',()=>session.current?.end());
  return {
    active,cancel,
    start(open:()=>void){
      if(!focused.current||active.current||AppState.currentState==='background')return;
      active.current=true;
      setListening(true);
      session.current=new MicWindow(open,()=>speech.abort(),error=>{
        session.current=undefined;
        active.current=false;
        setListening(false);
        if(error)failed();
      });
      session.current.start();
    },
    result(final:boolean){
      session.current?.heard();
      if(final)session.current?.finish();
    },
    stop:()=>session.current?.stop(()=>speech.stop()),
  };
}
