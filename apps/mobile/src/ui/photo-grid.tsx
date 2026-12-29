import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View, useWindowDimensions } from 'react-native';

import type { Intent } from '@/lib/api';
import { myPhotos, removePhoto, uploadPhoto, type MyPhoto } from '@/lib/onboarding';
import { C, ErrorText } from './hop';

/** Six photo slots for one profile. Tap an empty slot to add, tap a photo to replace or remove it. */
export function PhotoGrid({ intent, slots = 6, onChange }: { intent: Intent; slots?: number; onChange?: (count: number) => void }) {
  const [photos, setPhotos] = useState<MyPhoto[]>([]);
  const [busyAt, setBusyAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Three tiles per row inside the 20 px screen padding, 10 px apart, in the kit's 4:5 portrait shape.
  const { width } = useWindowDimensions();
  const tileW = Math.floor((width - 40 - 20) / 3);

  const load = useCallback(async () => {
    try {
      const p = await myPhotos(intent);
      setPhotos(p);
      onChange?.(p.length);
    } catch (e) { setError((e as Error).message); }
  }, [intent, onChange]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function pick(position: number) {
    setError(null);
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 5], quality: 1, exif: false });
    if (res.canceled || !res.assets[0]) return;
    setBusyAt(position);
    try { await uploadPhoto(intent, res.assets[0].uri, position); await load(); } catch (e) { setError((e as Error).message); }
    setBusyAt(null);
  }

  function edit(photo: MyPhoto) {
    Alert.alert('This photo', undefined, [
      { text: 'Replace', onPress: () => void pick(photo.position) },
      { text: 'Remove', style: 'destructive', onPress: async () => { await removePhoto(photo.id); await load(); } },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  // Fill the first free position, so photos stay in order with no gaps.
  const used = new Set(photos.map((p) => p.position));
  const firstFree = [...Array(slots).keys()].find((i) => !used.has(i)) ?? null;

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {[...Array(slots).keys()].map((i) => {
          const photo = photos.find((p) => p.position === i);
          const label = photo ? `Photo ${i + 1}${i === 0 ? ', main' : ''}. Tap to replace or remove.` : `Add photo ${i + 1}`;
          return (
            <Pressable key={i} accessibilityRole="button" accessibilityLabel={label} disabled={busyAt !== null || (!photo && i !== firstFree)}
              onPress={() => (photo ? edit(photo) : pick(i))}
              style={{ width: tileW, height: Math.round(tileW * 1.25), borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderStyle: photo ? 'solid' : 'dashed',
                       borderColor: i === firstFree && !photo ? C.line3 : C.line2, backgroundColor: C.glass1, alignItems: 'center', justifyContent: 'center' }}>
              {photo?.url ? <Image source={{ uri: photo.url }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
              {busyAt === i ? <ActivityIndicator color="#fff" /> : !photo ? <Text style={{ color: i === firstFree ? C.text : C.text3, fontSize: 28 }}>+</Text> : null}
              {i === 0 && photo ? <Text style={{ position: 'absolute', left: 8, bottom: 8, color: '#000', backgroundColor: '#fff', fontSize: 11, fontWeight: '600', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' }}>Main</Text> : null}
            </Pressable>
          );
        })}
      </View>
      {error ? <ErrorText>{error}</ErrorText> : null}
    </View>
  );
}
