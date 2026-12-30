// Screens opened from several places.
import { router } from 'expo-router';

export const openChat = (matchId: string) => router.navigate({ pathname: '/chat/[id]' as never, params: { id: matchId } });
export const openMeetup = (id: string) => router.push({ pathname: '/meetup/[id]' as never, params: { id } });
export const openCheckin = (id: string) => router.push({ pathname: '/checkin/[id]' as never, params: { id } });
export const openReport = (profileId: string, name: string) => router.push({ pathname: '/report/[id]' as never, params: { id: profileId, name } });
/** Back to the Chats tab, dropping the screens above the tabs (after a block, unmatch or report). */
export const leaveToChats = () => { router.dismissAll(); router.navigate('/chats' as never); };
export const openEmergency = () => router.push('/emergency' as never);
export const openSafety = () => router.push('/safety' as never);
export const openBlocked = () => router.push('/blocked' as never);
