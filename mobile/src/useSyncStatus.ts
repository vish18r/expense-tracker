import { useSyncExternalStore } from 'react';
import { getSyncSnapshot, subscribeSyncStatus, type SyncSnapshot } from './syncStatus';

export const useSyncStatus = (): SyncSnapshot => useSyncExternalStore(subscribeSyncStatus, getSyncSnapshot);
