import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, View, useWindowDimensions } from 'react-native';

import type { Intent } from '@/lib/api';
import { myPhotos, removePhoto, uploadPhoto, type MyPhoto } from '@/lib/onboarding';
import { reorderPhotos } from '@/lib/profile';
import { C, Chip, ErrorText, Icon } from './kit';

/** Kit "Photos" grid: 3 columns, 3:4 tiles, main photo ringed; empty slots dashed with a glass plus. */
export function PhotoGrid({ intent, slots = 6, onChange }: { intent: Intent; slots?: number; onChange?: (count: number) => void }) {
  const [photos, setPhotos] = useState<MyPhoto[]>([]);
  const [busyAt, setBusyAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { width } = useWindowDimensions();
  const tileW = Math.floor((width - 40 - 20) / 3);
  const tileH = Math.round((tileW * 4) / 3);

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
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [3, 4], quality: 1, exif: false });
    if (res.canceled || !res.assets[0]) return;
    setBusyAt(position);
    try { await uploadPhoto(intent, res.assets[0].uri, position); await load(); } catch (e) { setError((e as Error).message); }
    setBusyAt(null);
  }

  async function run(job: () => Promise<unknown>) {
    setError(null);
    try { await job(); await load(); } catch (e) { setError((e as Error).message); }
  }

  function edit(photo: MyPhoto) {
    Alert.alert('This photo', undefined, [
      ...(photo.position > 0 ? [{ text: 'Make main photo', onPress: () => void run(() =>
        reorderPhotos(intent, [photo.id, ...photos.filter((p) => p.id !== photo.id).map((p) => p.id)])) }] : []),
      { text: 'Replace', onPress: () => void pick(photo.position) },
      { text: 'Remove', style: 'destructive', onPress: () => void run(() => removePhoto(photo.id)) },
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
          const main = i === 0 && !!photo;
          const label = photo ? `Photo ${i + 1}${i === 0 ? ', main' : ''}. Tap to change, replace or remove.` : `Add photo ${i + 1}`;
          return (
            <Pressable key={i} accessibilityRole="button" accessibilityLabel={label} disabled={busyAt !== null || (!photo && i !== firstFree)}
              onPress={() => (photo ? edit(photo) : pick(i))}
              style={({ pressed }) => [{
                width: tileW, height: tileH, borderRadius: 18, overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
                backgroundColor: photo ? C.glass2 : C.glass1,
                borderWidth: photo ? 1 : 1.5, borderStyle: photo ? 'solid' : 'dashed',
                borderColor: main ? 'rgba(255,255,255,0.5)' : photo ? C.line2 : 'rgba(255,255,255,0.32)',
                shadowColor: '#fff', shadowOpacity: main ? 0.14 : 0, shadowRadius: 14, shadowOffset: { width: 0, height: 0 },
              }, pressed && { transform: [{ scale: 0.96 }] }]}>
              {photo?.url ? <Image source={{ uri: photo.url }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" contentPosition="top" /> : null}
              {busyAt === i ? <ActivityIndicator color="#fff" /> : !photo ? (
                <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: C.glass2, borderWidth: 1, borderColor: C.line2, opacity: i === firstFree ? 1 : 0.6 }}>
                  <Icon name="plus" size={18} />
                </View>
              ) : null}
              {main ? <View style={{ position: 'absolute', left: 8, bottom: 8 }}><Chip title="Main" on h={24} /></View> : null}
              {photo && busyAt !== i ? (
                // a visible cue that the photo can be changed (the actions are behind a tap)
                <View pointerEvents="none" style={{ position: 'absolute', right: 8, top: 8, width: 28, height: 28, borderRadius: 14,
                  alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.55)', borderWidth: 1, borderColor: C.line2 }}>
                  <Icon name="edit" size={14} />
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {error ? <ErrorText>{error}</ErrorText> : null}
    </View>
  );
}
