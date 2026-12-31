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
export const openEditPrompts = (intent: 'dating' | 'networking') => router.push({ pathname: '/edit-prompts' as never, params: { intent } });
export const openEditNetworking = () => router.push('/edit-networking' as never);
export const openMyReports = () => router.push('/my-reports' as never);
export const openTrip = () => router.push('/trip' as never);
export const openPerks = () => router.push('/perks' as never);
export const openPerk = (offer: string, venue: string) => router.push({ pathname: '/perk' as never, params: { offer, venue } });
export const openVoucher = (id: string) => router.push({ pathname: '/voucher/[id]' as never, params: { id } });
export const openInbox = () => router.push('/inbox' as never);
export const openLikes = () => router.navigate('/likes' as never);
export const openCheckIn = () => router.push('/check-in' as never);
export const openPrivacy = () => router.push('/privacy' as never);
export const openDownloadData = () => router.push('/download-data' as never);
export const openDeleteAccount = () => router.push('/delete-account' as never);
export const openHelp = () => router.push('/help' as never);
export const openSettings = () => router.push('/settings' as never);
export const openEditProfile = (intent: 'dating' | 'networking', tab: 'edit' | 'preview' = 'edit') =>
  router.push({ pathname: '/edit-profile' as never, params: { intent, tab } });
