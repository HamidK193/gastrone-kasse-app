// One helper for every photo in the app: article photos in the administration and profile photos.
// Opens the system photo picker or the camera, crops to the shape of the place the photo is shown
// and returns a local address. Cancel is not an error. Nothing is uploaded or stored on disk here.
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

export type PhotoSource = 'library' | 'camera';
/** `square` for profile photos (round avatar), `article` for product tiles (4:3), `logo` keeps the whole picture. */
export type PhotoShape = 'square' | 'article' | 'logo';
export type PickResult =
  | { status: 'picked'; uri: string; base64?: string }
  | { status: 'canceled' }
  | { status: 'denied' | 'failed'; message: string };

const aspects: Record<Exclude<PhotoShape, 'logo'>, [number, number]> = { square: [1, 1], article: [4, 3] };

/** The browser preview has no camera flow worth offering: only the file dialog. */
export function cameraAvailable() {
  return Platform.OS === 'ios' || Platform.OS === 'android';
}

export const pickMessages = {
  cameraDenied:
    'Kein Zugriff auf die Kamera. Erlaube ihn in den Einstellungen unter GastrOne oder wähl ein vorhandenes Foto.',
  cameraFailed: 'Die Kamera ist gerade nicht verfügbar. Wähl ein vorhandenes Foto.',
  libraryFailed: 'Das Foto ließ sich nicht laden. Versuch es noch einmal oder wähl ein anderes.',
  notImage: 'Bitte ein Foto wählen, kein Video.',
} as const;

/** `withData` also returns the picture as base64, a little smaller, for a photo that is sent to the venue. */
export async function pickImage(source: PhotoSource, shape: PhotoShape, withData = false): Promise<PickResult> {
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    ...(shape === 'logo' ? { allowsEditing: false } : { allowsEditing: true, aspect: aspects[shape] }),
    quality: 0.7,
    exif: false,
    ...(withData ? { base64: true, quality: 0.5 } : null),
  };
  try {
    if (source === 'camera') {
      // The camera needs an explicit permission. The photo library uses the system picker, which
      // only hands over the chosen photo and needs no library-wide access.
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) return { status: 'denied', message: pickMessages.cameraDenied };
    }
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled || !result.assets?.length) return { status: 'canceled' };
    const asset = result.assets[0];
    if (asset.type && asset.type !== 'image') return { status: 'failed', message: pickMessages.notImage };
    return { status: 'picked', uri: asset.uri, ...(asset.base64 ? { base64: asset.base64 } : null) };
  } catch {
    return {
      status: 'failed',
      message: source === 'camera' ? pickMessages.cameraFailed : pickMessages.libraryFailed,
    };
  }
}
