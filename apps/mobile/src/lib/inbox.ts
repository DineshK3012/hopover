// The notifications inbox (HOP-101). Items come from the server; the app only reads and marks them.
import { rpc } from './api';
import { openChat, openLikes, openTrip, openVoucher } from './routes';

export type InboxKind = 'like' | 'match' | 'message' | 'meetup' | 'time' | 'perk';
export type InboxItem = {
  id: number; kind: InboxKind; title: string; body: string | null; is_read: boolean; created_at: string;
  data: { match_id?: string; meetup_id?: string; intent?: string; count?: number; voucher_id?: string } | null;
};

export const inbox = () => rpc<InboxItem[]>('inbox');
export const readItems = (ids: number[]) => rpc<void>('inbox_read', { p_ids: ids });
export const readAll = () => rpc<void>('inbox_read_all');
/** Opening a chat reads its match, message and meetup items. */
export const readChatItems = (match: string) => rpc<void>('inbox_read_chat', { p_match: match });

/** Where an item leads: its chat, the Likes tab, the trip pass or a perk's receipt. */
export function openItem(item: InboxItem) {
  if (item.data?.voucher_id) return openVoucher(item.data.voucher_id);
  if (item.data?.match_id) return openChat(item.data.match_id);
  if (item.kind === 'like') return openLikes();
  if (item.kind === 'time') return openTrip();
}
