import { color } from '@hopover/design-tokens';
import { Tabs } from 'expo-router';

import { TabsProvider } from '@/lib/tabs';
import { TabBar } from '@/ui/tab-bar';

// Here · Likes · Chats · You, with the kit's boarding-stub tab bar and trip stub.
export default function TabsLayout() {
  return (
    <TabsProvider>
      <Tabs tabBar={(props) => <TabBar {...props} />}
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: color.bg }, animation: 'fade' }}>
        <Tabs.Screen name="index" />
        <Tabs.Screen name="likes" />
        <Tabs.Screen name="chats" />
        <Tabs.Screen name="you" />
      </Tabs>
    </TabsProvider>
  );
}
