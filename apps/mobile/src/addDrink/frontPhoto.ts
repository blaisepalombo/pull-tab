import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/** Longest side of the saved photo: enough for review, small to keep on the phone. */
const MAX_SIDE_PX = 1600;

/**
 * Takes a photo of a can's front for a quick-add (#14). The photo is re-encoded as a fresh JPEG,
 * which drops all EXIF, including any location (D-20). It stays on the phone until photo upload
 * is wired (R2); nothing is sent yet. Null when the user cancels or the camera isn't allowed.
 */
export async function takeFrontPhoto(): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) return null;
  const shot = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], exif: false, quality: 0.8 });
  const asset = shot.canceled ? undefined : shot.assets[0];
  if (!asset) return null;
  const context = ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width, asset.height) > MAX_SIDE_PX) {
    context.resize(asset.width >= asset.height ? { width: MAX_SIDE_PX } : { height: MAX_SIDE_PX });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  return saved.uri;
}
