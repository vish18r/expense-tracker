import * as FileSystem from 'expo-file-system/legacy';
import * as SecureStore from 'expo-secure-store';
import { apiFetch, getServerAddress, getToken, readLocalDataOwner } from './api/client';

/**
 * The profile photo is stored on the server (per account). This phone keeps a copy per account and version,
 * so it shows instantly, and logging out never deletes it. The server copy is the source of truth.
 */
const VERSION_KEY = 'avatar_version';
const FILE_PREFIX = 'profile-photo-';

function safeOwner(owner: string): string {
  return owner.replace(/[^a-z0-9]/gi, (c) => '_' + c.charCodeAt(0).toString(16));
}

function photoPath(owner: string, version: number): string {
  return FileSystem.documentDirectory + FILE_PREFIX + safeOwner(owner) + '-' + version + '.jpg';
}

async function ownerFiles(owner: string): Promise<string[]> {
  const dir = FileSystem.documentDirectory;
  if (!dir) return [];
  const prefix = FILE_PREFIX + safeOwner(owner) + '-';
  const names = await FileSystem.readDirectoryAsync(dir);
  return names.filter((n) => n.startsWith(prefix)).map((n) => dir + n);
}

/** Deletes this account's local photo copies, except the one for the given version (if any). */
async function removeOtherCopies(owner: string, keepVersion: number | null): Promise<void> {
  const keep = keepVersion === null ? null : photoPath(owner, keepVersion);
  for (const file of await ownerFiles(owner)) {
    if (file !== keep) await FileSystem.deleteAsync(file, { idempotent: true });
  }
}

async function rememberVersion(owner: string, version: number | null): Promise<void> {
  await SecureStore.setItemAsync(VERSION_KEY, JSON.stringify({ owner, version }));
}

/** The last version this account's photo was known to have, or null. */
async function knownVersion(owner: string): Promise<number | null> {
  const raw = await SecureStore.getItemAsync(VERSION_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { owner?: string; version?: number | null };
    return parsed.owner === owner && typeof parsed.version === 'number' ? parsed.version : null;
  } catch {
    return null;
  }
}

/** Downloads the photo for a version into the local copy. Returns false when the server has no photo. */
async function download(owner: string, version: number): Promise<boolean> {
  const [server, token] = await Promise.all([getServerAddress(), getToken()]);
  if (!token) return false;
  const path = photoPath(owner, version);
  const result = await FileSystem.downloadAsync(`${server}/api/me/avatar`, path, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (result.status !== 200) {
    await FileSystem.deleteAsync(path, { idempotent: true });
    return false;
  }
  return true;
}

/**
 * Asks the server for this account's photo version and returns the local file to show, or null when the
 * account has no photo. When the phone is offline, the last known local copy is shown.
 */
export async function syncProfilePhoto(): Promise<string | null> {
  const owner = await readLocalDataOwner();
  if (!owner) return null;
  let version: number | null;
  try {
    const profile = await apiFetch<{ avatarVersion?: number | null }>('/api/me/profile');
    version = typeof profile.avatarVersion === 'number' ? profile.avatarVersion : null;
  } catch {
    version = await knownVersion(owner);
    if (version === null) return null;
    const path = photoPath(owner, version);
    const info = await FileSystem.getInfoAsync(path);
    return info.exists ? path : null;
  }
  if (version === null) {
    await removeOtherCopies(owner, null);
    await rememberVersion(owner, null);
    return null;
  }
  const path = photoPath(owner, version);
  const info = await FileSystem.getInfoAsync(path);
  if (!info.exists && !(await download(owner, version))) return null;
  await removeOtherCopies(owner, version);
  await rememberVersion(owner, version);
  return path;
}

/** The photo to show right now for the signed-in account (local copy only, no network). */
export async function currentProfilePhoto(): Promise<string | null> {
  const owner = await readLocalDataOwner();
  if (!owner) return null;
  const version = await knownVersion(owner);
  if (version === null) return null;
  const path = photoPath(owner, version);
  const info = await FileSystem.getInfoAsync(path);
  return info.exists ? path : null;
}

/** Uploads a cropped photo to the server and keeps a local copy of it. Returns the file to show. */
export async function setProfilePhotoFromUri(sourceUri: string, owner: string): Promise<string> {
  const base64 = await FileSystem.readAsStringAsync(sourceUri, { encoding: FileSystem.EncodingType.Base64 });
  const { avatarVersion } = await apiFetch<{ avatarVersion: number }>('/api/me/avatar', {
    method: 'PUT',
    body: JSON.stringify({ image: base64 }),
  });
  const path = photoPath(owner, avatarVersion);
  await FileSystem.copyAsync({ from: sourceUri, to: path });
  await removeOtherCopies(owner, avatarVersion);
  await rememberVersion(owner, avatarVersion);
  return path;
}

/** Removes the photo from the server and from this phone. */
export async function removeProfilePhoto(owner: string): Promise<void> {
  await apiFetch('/api/me/avatar', { method: 'DELETE' });
  await removeOtherCopies(owner, null);
  await rememberVersion(owner, null);
}

/** Deletes every local photo copy on this phone. Used when an account is deleted. */
export async function deleteAllProfilePhotos(): Promise<void> {
  const dir = FileSystem.documentDirectory;
  if (!dir) return;
  for (const name of await FileSystem.readDirectoryAsync(dir)) {
    if (name.startsWith(FILE_PREFIX)) await FileSystem.deleteAsync(dir + name, { idempotent: true });
  }
  await SecureStore.deleteItemAsync(VERSION_KEY).catch(() => {});
}
