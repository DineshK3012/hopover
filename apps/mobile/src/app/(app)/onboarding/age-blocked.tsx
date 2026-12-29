import { supabase } from '@/lib/supabase';
import { Body, Button, H1, Screen } from '@/ui/hop';

export default function AgeBlocked() {
  return (
    <Screen footer={<Button title="Close" kind="glass" onPress={() => supabase.auth.signOut()} />}>
      <H1>Hopover is for adults only</H1>
      <Body>You need to be 18 or older to use it. We’ve closed this sign-up, and it can’t be reopened with a different birthday. We’ll be here when you’re older.</Body>
      <Body style={{ fontSize: 14 }}>If you’re 18 or older and this is a mistake, write to help@hopover.example and we’ll check by hand.</Body>
    </Screen>
  );
}
