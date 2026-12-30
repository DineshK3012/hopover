import { router } from 'expo-router';

import { Btn } from './kit';

/** The empty states' main action: back to the deck while you're live, otherwise check in. */
export function GoButton({ live }: { live: boolean }) {
  return live
    ? <Btn title="See who’s here" icon="here" sm style={{ marginTop: 8 }} onPress={() => router.navigate('/')} />
    : <Btn title="Check in at the airport" icon="plane" sm style={{ marginTop: 8 }} onPress={() => router.push('/check-in' as never)} />;
}
