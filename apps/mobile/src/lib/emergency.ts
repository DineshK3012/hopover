// Emergency numbers, kept in the app so they show and work with no network (HOP-092, NFR-10).
// The airport record also carries its country and emergency number (api.help_desk); the app keeps the
// last one it saw. This table is the fallback, one entry per country; the pilot is India.
import { Alert, Linking } from 'react-native';

export type Helpline = { name: string; number: string };
export type Numbers = { country: string; emergency: string; who: string; helplines: Helpline[] };

const BY_COUNTRY: Record<string, Numbers> = {
  IN: {
    country: 'India',
    emergency: '112',
    who: 'Police, ambulance and fire in India.',
    helplines: [{ name: 'Women', number: '181' }, { name: 'Police', number: '112' }],
  },
};

/** Numbers for a country (ISO code), falling back to India; the airport's own number wins when known. */
export function numbersFor(country?: string | null, emergency?: string | null): Numbers {
  const n = BY_COUNTRY[country ?? 'IN'] ?? BY_COUNTRY.IN!;
  return emergency ? { ...n, emergency } : n;
}

/**
 * Opens the phone's dialler on a number (the phone asks before calling). A device that can't call
 * (an iPad, a Wi-Fi tablet) says so instead of failing silently.
 */
export const dial = (number: string) => {
  Linking.openURL(`tel:${number}`).catch(() =>
    Alert.alert(`Call ${number}`, `This device can’t make calls. Dial ${number} from any phone, or ask airport staff for help.`));
};
