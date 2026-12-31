import * as ImagePicker from 'expo-image-picker';
import { invalidLogoMessage, receiptLogoUri } from './model';

/** The existing Expo system picker supplies an image without cropping the logo to a fixed shape. */
export async function pickReceiptLogo(): Promise<string | undefined> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    base64: true,
    quality: 0.6,
    exif: false,
  });
  if (result.canceled) return undefined;
  const asset = result.assets[0];
  if (asset?.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri);
  const logo = asset?.base64 && receiptLogoUri(asset.base64);
  if (!logo) throw new Error(invalidLogoMessage);
  return logo;
}
