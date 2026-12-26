import * as SecureStore from 'expo-secure-store';
import {replyOptions,type DeviceVoice} from './assistantVoice';
import { requireOptionalNativeModule } from 'expo-modules-core';

type SpeechModule = {
  getAvailableVoicesAsync:()=>Promise<DeviceVoice[]>;
  speak: (text: string, options?: Record<string, unknown>) => void;
  stop: () => Promise<void> | void;
};

const VOICE_KEY = 'ai_voice_replies';
let cached: SpeechModule | null | undefined;

/**
 * expo-speech is a native module. An app build made before it was added does not have it, and merely loading
 * the JS side would raise a fatal error. So the native side is checked first; without it, voice replies are off.
 */
function speech(): SpeechModule | null {
  if (cached !== undefined) return cached;
  cached = null;
  try {
    if (requireOptionalNativeModule('ExpoSpeech')) {
      cached = require('expo-speech') as SpeechModule;
    }
  } catch {
    cached = null;
  }
  return cached;
}

export function isSpeechAvailable(): boolean {
  return speech() !== null;
}

/** Plain, speakable text: no markdown or emoji, rupee amounts read as "1,519 rupees". */
export function cleanForSpeech(text: string): string {
  const plain = text
    .replace(/[*_`#>~]/g, '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/₹\s?([\d,]+(?:\.\d+)?)/g, '$1 rupees')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= 500) return plain;
  const cut = plain.slice(0, 500);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
  return end > 120 ? cut.slice(0, end + 1) : cut;
}

let generation=0;
let voices:DeviceVoice[]=[];
export function speakText(text: string, language = 'en-IN'): void {
  const module = speech();
  const clean = cleanForSpeech(text).replace(/ rupees/g,language==='hi-IN'?' रुपये':language==='kn-IN'?' ರೂಪಾಯಿ':' rupees');
  if (!module || !clean) return;
  const turn=++generation;
  void (async()=>{
    await module.stop();
    if(!voices.length && /^(hi|kn)-IN$/.test(language)){
      try {voices=await module.getAvailableVoicesAsync();} catch { /* use device default */ }
    }
    if(turn!==generation)return;
    const options=replyOptions(language,voices);
    module.speak(clean,{...options,onError:()=>{
      if(turn===generation && 'voice' in options){
        voices=[];
        try {module.speak(clean,replyOptions(language,[]));} catch { /* optional */ }
      }
    }});
  })().catch(()=>{ /* Speech failures must not interrupt chat. */ });
}

export function stopSpeaking(): void {
  ++generation;
  try {
    void Promise.resolve(speech()?.stop()).catch(()=>{});
  } catch {
    // ignore
  }
}

/** Spoken replies are on unless the user switched them off. */
export async function loadVoiceReplies(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(VOICE_KEY)) !== '0';
  } catch {
    return true;
  }
}

export async function saveVoiceReplies(on: boolean): Promise<void> {
  try {
    await SecureStore.setItemAsync(VOICE_KEY, on ? '1' : '0');
  } catch {
    // ignore
  }
}
