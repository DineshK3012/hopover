// Screens opened from several places.
import { router } from 'expo-router';

export const openChat = (matchId: string) => router.navigate({ pathname: '/chat/[id]' as never, params: { id: matchId } });
export const openMeetup = (id: string) => router.push({ pathname: '/meetup/[id]' as never, params: { id } });
export const openCheckin = (id: string) => router.push({ pathname: '/checkin/[id]' as never, params: { id } });
