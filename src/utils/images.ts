import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Platform, type ImageSourcePropType } from 'react-native';
import { newId } from './id';

// Product photos are copied into the app's document folder and referenced as "local:<file>",
// because the absolute document path can change between app updates on iOS.
const PREFIX = 'local:';
const DIR = 'product-images';

/** Image source for a product picture: stored photo or URL. */
export function imageSource(ref: string | null): ImageSourcePropType | null {
  if (ref?.startsWith('preset:')) return null; // pictures of the removed ready-made list
  const uri = resolveImage(ref);
  return uri ? { uri } : null;
}

function resolveImage(ref: string | null): string | null {
  if (!ref) return null;
  if (!ref.startsWith(PREFIX)) return ref;
  try {
    return new File(Paths.document, DIR, ref.slice(PREFIX.length)).uri;
  } catch {
    return null;
  }
}

async function persist(uri: string): Promise<string> {
  if (Platform.OS === 'web') return uri;
  const dir = new Directory(Paths.document, DIR);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const ext = uri.split('?')[0].split('.').pop()?.toLowerCase();
  const name = `${newId()}.${ext && ext.length <= 4 ? ext : 'jpg'}`;
  await new File(uri).copy(new File(dir, name));
  return PREFIX + name;
}

export function deleteImage(ref: string | null) {
  if (!ref?.startsWith(PREFIX) || Platform.OS === 'web') return;
  try {
    const f = new File(Paths.document, DIR, ref.slice(PREFIX.length));
    if (f.exists) f.delete();
  } catch {
    // ignore: the file is already gone
  }
}

/** Returns a stored image reference, null if cancelled, or throws 'permission'. */
export async function pickImage(source: 'library' | 'camera'): Promise<string | null> {
  const perm =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error('permission');
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6 };
  const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets?.[0]) return null;
  return persist(res.assets[0].uri);
}

/** Removes every stored product photo (used by "reset everything"). */
export function deleteAllImages() {
  if (Platform.OS === 'web') return;
  try {
    const dir = new Directory(Paths.document, DIR);
    if (dir.exists) dir.delete();
  } catch {
    // nothing to delete
  }
}
