import { pickPhoto } from '../photo/pickPhoto';

/**
 * Takes a photo of a can's front for a quick-add (#14), saved without Exif or location (D-20).
 * It stays on the phone until photo upload for review is wired; nothing is sent yet. Null when
 * the user cancels or the camera isn't allowed.
 */
export async function takeFrontPhoto(): Promise<string | null> {
  const result = await pickPhoto('camera');
  return result.kind === 'picked' ? result.photo.uri : null;
}
