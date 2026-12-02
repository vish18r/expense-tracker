import * as FileSystem from 'expo-file-system/legacy';

const RECEIPTS_DIR = FileSystem.documentDirectory + 'receipts/';

async function ensureReceiptsDir() {
  const info = await FileSystem.getInfoAsync(RECEIPTS_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(RECEIPTS_DIR, { intermediates: true });
  }
}

/** Copies a picked image/PDF into app storage so it survives beyond the picker's cache. */
export async function persistReceiptFile(sourceUri: string): Promise<string> {
  await ensureReceiptsDir();
  const extension = sourceUri.split('.').pop()?.split('?')[0] || 'jpg';
  const destUri = `${RECEIPTS_DIR}${Date.now()}.${extension}`;
  await FileSystem.copyAsync({ from: sourceUri, to: destUri });
  return destUri;
}

const EXTENSION_BY_MIME: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
};

/** Guesses a file's MIME type from its extension, for uploading an existing local receipt file. */
export function guessMimeTypeFromUri(uri: string): string {
  const ext = uri.split('.').pop()?.split('?')[0]?.toLowerCase();
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'png') return 'image/png';
  return 'image/jpeg';
}

/** Reads a local receipt file's content as base64, for including it in a sync push. */
export async function readReceiptFileAsBase64(uri: string): Promise<string> {
  return FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
}

/** Writes base64 receipt content (pulled from the server) to a new local file, returning its uri. */
export async function writeReceiptFileFromBase64(base64: string, mimeType: string | null): Promise<string> {
  await ensureReceiptsDir();
  const extension = (mimeType && EXTENSION_BY_MIME[mimeType]) || 'jpg';
  const destUri = `${RECEIPTS_DIR}${Date.now()}-${Math.round(Math.random() * 1e6)}.${extension}`;
  await FileSystem.writeAsStringAsync(destUri, base64, { encoding: FileSystem.EncodingType.Base64 });
  return destUri;
}
