import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/** Longest side of a saved photo: sharp in the feed, small enough to upload quickly. */
const MAX_SIDE_PX = 1600;

export interface PickedPhoto {
  uri: string;
  width: number;
  height: number;
}

export type PhotoSource = 'camera' | 'library';

/** Why no photo came back: the person cancelled, or the camera isn't allowed. */
export type PickResult = { kind: 'picked'; photo: PickedPhoto } | { kind: 'cancelled' } | { kind: 'noCamera' };

/**
 * Takes or chooses a photo and saves it as a fresh JPEG. Re-encoding drops all Exif, including
 * any location, and applies the orientation to the pixels (D-20). The server strips metadata
 * again before storing a feed photo (D-39).
 */
export async function pickPhoto(source: PhotoSource): Promise<PickResult> {
  if (Platform.OS === 'web') return { kind: 'cancelled' };
  let shot: ImagePicker.ImagePickerResult;
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return { kind: 'noCamera' };
    shot = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], exif: false, quality: 0.8 });
  } else {
    // The system photo picker needs no library permission: only the chosen photo is shared.
    shot = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], exif: false, quality: 0.8 });
  }
  const asset = shot.canceled ? undefined : shot.assets[0];
  if (!asset) return { kind: 'cancelled' };
  const context = ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width, asset.height) > MAX_SIDE_PX) {
    context.resize(asset.width >= asset.height ? { width: MAX_SIDE_PX } : { height: MAX_SIDE_PX });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  return { kind: 'picked', photo: { uri: saved.uri, width: saved.width, height: saved.height } };
}
