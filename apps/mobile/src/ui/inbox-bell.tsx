import { View } from 'react-native';

import { openInbox } from '@/lib/routes';
import { useTabs } from '@/lib/tabs';

import { C, IconBtn } from './kit';

/** The bell that opens the inbox (You tab, Here's trip bar). A filled dot means something is unread. */
export function InboxBell({ size = 40 }: { size?: number }) {
  const { badges } = useTabs();
  const n = badges.inbox;
  return (
    <View>
      <IconBtn name="bell" label={n ? `Notifications, ${n} new` : 'Notifications'} size={size} onPress={openInbox} />
      {n ? <View pointerEvents="none" style={{ position: 'absolute', top: size * 0.16, right: size * 0.16, width: 9, height: 9, borderRadius: 5,
        backgroundColor: '#fff', borderWidth: 1.5, borderColor: C.bg }} /> : null}
    </View>
  );
}
