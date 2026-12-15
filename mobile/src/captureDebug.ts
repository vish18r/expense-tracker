export type DebugItem = {
  at: number;
  app: string;
  title: string;
  text: string;
  titleBig?: string;
  bigText?: string;
  subText?: string;
};

const MAX_ITEMS = 20;
export const DEBUG_TTL_MS = 24 * 60 * 60 * 1000;

let enabledAt: number | null = Date.now();
let items: DebugItem[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** In-memory only: never saved, logged or uploaded. Gone when the app process ends. */
export function setCaptureDebug(on: boolean, now: number = Date.now()): void {
  enabledAt = on ? now : null;
  if (!on) items = [];
  emit();
}

export function isCaptureDebugOn(now: number = Date.now()): boolean {
  if (enabledAt === null) return false;
  if (now - enabledAt >= DEBUG_TTL_MS) {
    enabledAt = null;
    items = [];
    emit();
    return false;
  }
  return true;
}

export function pushCaptureDebug(item: DebugItem, now: number = Date.now()): void {
  if (!isCaptureDebugOn(now)) return;
  items = [item, ...items].slice(0, MAX_ITEMS);
  emit();
}

export function getCaptureDebug(): DebugItem[] {
  return items;
}

export function subscribeCaptureDebug(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
