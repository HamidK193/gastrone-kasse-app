// Logo des Cafés: das ganze Bild ohne Beschnitt, als PNG oder JPEG mit höchstens 300 KB.
// Im Browser verkleinert ein Canvas. Am Gerät gibt es das ohne neue Abhängigkeit nicht, dort muss die Datei schon klein genug sein.
import { Platform } from 'react-native';
import { pickImage } from './pick-image';

/** Grenze des Servers für die Bilddatei. */
export const logoBytes = 300 * 1024;
export const logoMessages = {
  tooLarge: 'Das Bild ist zu groß. Wähl eine Datei mit höchstens 300 KB oder lade das Logo im Kassen-Web hoch, dort wird es verkleinert.',
  notImage: 'Dieses Bild lässt sich nicht verwenden. Wähl ein Logo im Format PNG oder JPEG.',
} as const;
export type LogoImage = { status: 'picked'; image: string } | { status: 'canceled' } | { status: 'failed'; message: string };

const sizes = [512, 384, 256];
/** Ganz im Rahmen, kleine Bilder werden nicht vergrößert. */
export function contain(width: number, height: number, edge: number) {
  const scale = Math.min(1, edge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
/** Bytes einer Daten-URL, ohne sie auszupacken. */
export function imageBytes(url: string) {
  const data = url.slice(url.indexOf(',') + 1);
  return data.length / 4 * 3 - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0);
}
/** Daten-URL nach dem Anfang der Datei, nicht nach ihrem Namen. */
export const logoUrl = (base64: string) =>
  base64.startsWith('/9j/') ? `data:image/jpeg;base64,${base64}` : base64.startsWith('iVBORw0KGgo') ? `data:image/png;base64,${base64}` : '';

async function drawn(uri: string) {
  const image = document.createElement('img');
  image.src = uri;
  await image.decode();
  let logo = '';
  for (const edge of sizes) {
    const canvas = document.createElement('canvas');
    Object.assign(canvas, contain(image.naturalWidth, image.naturalHeight, edge));
    const context = canvas.getContext('2d');
    if (!context) return '';
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    // PNG hält Kanten scharf und Flächen durchsichtig. Nur was so zu groß wird, wird kleiner gezeichnet.
    logo = canvas.toDataURL('image/png');
    if (imageBytes(logo) <= logoBytes) break;
  }
  return logo;
}

export async function pickLogo(): Promise<LogoImage> {
  const browser = Platform.OS === 'web';
  const result = await pickImage('library', 'logo', !browser);
  if (result.status === 'canceled') return result;
  if (result.status !== 'picked') return { status: 'failed', message: result.message };
  let image = logoUrl(result.base64 ?? '');
  if (browser) {
    image = await drawn(result.uri).catch(() => '');
    URL.revokeObjectURL(result.uri);
  }
  if (!image) return { status: 'failed', message: logoMessages.notImage };
  return imageBytes(image) > logoBytes ? { status: 'failed', message: logoMessages.tooLarge } : { status: 'picked', image };
}
