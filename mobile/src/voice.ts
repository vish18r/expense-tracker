import * as SecureStore from 'expo-secure-store';
import { requireOptionalNativeModule } from 'expo-modules-core';

type SpeechModule = {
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

export function speakText(text: string): void {
  const module = speech();
  const clean = cleanForSpeech(text);
  if (!module || !clean) return;
  try {
    void module.stop();
    module.speak(clean, { language: 'en-IN', rate: 0.95, pitch: 1.05 });
  } catch {
    // Speaking is optional; never break the chat over it.
  }
}

export function stopSpeaking(): void {
  try {
    void speech()?.stop();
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
