// Artikelbild für den Standort: immer JPEG als Daten-URL und klein genug für den Server.
// Am Gerät schneidet und komprimiert die Bildauswahl. Im Browser liefert sie die Datei unverändert, dort übernimmt das ein Canvas.
import { Platform } from 'react-native';
import { pickImage, type PhotoSource } from './pick-image';

/** Grenze des Servers für die ganze Daten-URL, in Zeichen. */
export const photoLimit = 1_300_000;
const jpeg = 'data:image/jpeg;base64,';
export const imageMessages = {
  tooLarge: 'Das Foto ist zu groß. Zoom beim Zuschneiden näher heran oder wähl ein anderes.',
  notJpeg: 'Dieses Bild lässt sich nicht verwenden. Wähl ein Foto im Format JPEG oder PNG.',
} as const;

export type ArticleImage = { status: 'picked'; photo: string } | { status: 'canceled' } | { status: 'failed'; message: string };

const frame = { width: 1200, height: 900 } as const;
/** Mittiger Ausschnitt im Format 4:3. Kleine Bilder werden nicht vergrößert. */
export function crop(width: number, height: number) {
  const cutWidth = Math.min(width, Math.floor(height * frame.width / frame.height));
  const cutHeight = Math.min(height, Math.floor(width * frame.height / frame.width));
  const scale = Math.min(1, frame.width / cutWidth);
  return {
    x: Math.floor((width - cutWidth) / 2), y: Math.floor((height - cutHeight) / 2), cutWidth, cutHeight,
    width: Math.max(1, Math.round(cutWidth * scale)), height: Math.max(1, Math.round(cutHeight * scale)),
  };
}

async function drawn(uri: string): Promise<string> {
  const image = document.createElement('img');
  image.src = uri;
  await image.decode();
  const cut = crop(image.naturalWidth, image.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = cut.width;
  canvas.height = cut.height;
  const context = canvas.getContext('2d');
  if (!context) return '';
  // Durchsichtige Stellen eines PNG würden in JPEG sonst schwarz.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, cut.width, cut.height);
  context.drawImage(image, cut.x, cut.y, cut.cutWidth, cut.cutHeight, 0, 0, cut.width, cut.height);
  let photo = '';
  for (const quality of [0.8, 0.6, 0.4]) {
    photo = canvas.toDataURL('image/jpeg', quality);
    if (photo.length <= photoLimit) break;
  }
  return photo;
}

export async function pickArticleImage(source: PhotoSource): Promise<ArticleImage> {
  const browser = Platform.OS === 'web';
  const result = await pickImage(source, 'article', !browser);
  if (result.status === 'canceled') return result;
  if (result.status !== 'picked') return { status: 'failed', message: result.message };
  let photo = result.base64 ? jpeg + result.base64 : '';
  if (browser) {
    photo = await drawn(result.uri).catch(() => '');
    URL.revokeObjectURL(result.uri);
  }
  if (!photo.startsWith(jpeg + '/9j/')) return { status: 'failed', message: imageMessages.notJpeg };
  if (photo.length > photoLimit) return { status: 'failed', message: imageMessages.tooLarge };
  return { status: 'picked', photo };
}
