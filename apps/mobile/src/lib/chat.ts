// Chats, messages and the likes inbox. The database is the source of truth: Realtime only sends a
// hint ({seq}) and the app fetches the messages itself (docs/05 §3), so a lost hint costs time, not data.
import type { RealtimeChannel } from '@supabase/supabase-js';

import { ApiError, rpc, type Intent } from './api';
import { withPhotoUrls } from './photos';
import { supabase } from './supabase';

export { when } from './time';

export type ChatRow = {
  match_id: string; intent: Intent; open: boolean; this_trip: boolean;
  first_name: string; photo: string | null;
  last_kind: string | null; last_body: string | null; last_mine: boolean | null; last_at: string; unread: number;
  free_label: string | null; airport: string | null;
  /** Signed link for `photo`. */
  photoUrl?: string;
};

export type LikeItem =
  | { kind: 'profile' }
  | { kind: 'prompt'; label: string; answer: string }
  | { kind: 'photo'; key: string };

export type ChatHeader = {
  match_id: string; intent: Intent; open: boolean; side: 'lo' | 'hi'; profile_id: string; first_name: string; verified: boolean;
  photo: string | null; zone_code: string | null; free_label: string | null; together_min: number | null;
  their_read_seq: number; my_read_seq: number;
  likes: { mine: boolean; note: string | null; item: LikeItem }[];
  prompts: { label: string; answer: string }[];
  photoUrl?: string;
};

export type Message = {
  seq: number; mine: boolean; kind: 'text' | 'meetup_card' | string; body: string | null; created_at: string; client_id: string | null;
  /** Cards: which meetup and version, and what happened ('proposed' | 'changed' | 'confirmed' | 'cancelled'). */
  payload: { meetup_id?: string; version?: number; event?: string } | null;
};

export type LikeRow = {
  like_id: string; profile_id: string; first_name: string; age: number | null; verified: boolean; photo: string | null;
  item: LikeItem; note: string | null; expires_label: string; leaving_soon: boolean; created_at: string;
  photoUrl?: string;
};

const MESSAGES: Record<string, string> = {
  not_a_member: 'This chat isn’t available.',
  chat_closed: 'This chat has ended.',
  empty_message: 'Write something first.',
  message_too_long: 'That’s too long for one message.',
};
const call = <T>(fn: string, args?: Record<string, unknown>) => rpc<T>(fn, args, MESSAGES);

export const isClosed = (e: unknown) => e instanceof ApiError && e.code === 'chat_closed';
/** The server answered with a refusal, so sending again won't help (unlike being offline). */
export const isFinal = (e: unknown) => e instanceof ApiError && e.server;

export const chats = async () => withPhotoUrls(await call<ChatRow[]>('chats'));
export const chatHeader = async (match: string) => (await withPhotoUrls([await call<ChatHeader>('chat_header', { p_match: match })]))[0]!;

const PAGE = 200;   // the server's most per call
/** Every message after `after`, page by page, so a long chat or a long time offline isn't cut short. */
export async function thread(match: string, after = 0): Promise<Message[]> {
  const out: Message[] = [];
  for (let from = after; ;) {
    const page = await call<Message[]>('thread', { p_match: match, p_after: from, p_limit: PAGE });
    out.push(...page);
    if (page.length < PAGE) return out;
    from = page[page.length - 1]!.seq;
  }
}
export const markRead = (match: string, seq: number) => call<void>('mark_read', { p_match: match, p_seq: seq });
/** Safe to retry with the same client id: the server keeps one copy. */
export const sendMessage = (match: string, clientId: string, body: string) =>
  call<{ seq: number; created_at: string }[]>('send_message', { p_match: match, p_client_id: clientId, p_kind: 'text', p_body: body })
    .then((r) => r[0]!);

export const likesInbox = async (intent: Intent) => withPhotoUrls(await call<LikeRow[]>('likes_inbox', { p_intent: intent }));
export const likesSent = async (intent: Intent) => withPhotoUrls(await call<LikeRow[]>('likes_sent', { p_intent: intent }));
export type Badges = { unread: number; likes: number; inbox: number; new_matches: number };
export const badges = () => call<Badges>('badges');

type Handlers = Record<string, (payload: Record<string, unknown>) => void>;
type Topic = { channel: RealtimeChannel | null; listeners: Set<Handlers> };
// supabase-js keeps one channel per topic, so screens listening to the same topic share it here.
const topics = new Map<string, Topic>();
// "inbox": an item was added or changed (ops.inbox_hint); the badges, the inbox and vouchers look again.
const EVENTS = ['msg', 'read', 'inbox'];

function open(name: string, t: Topic) {
  void supabase.realtime.setAuth().then(() => {
    if (topics.get(name) !== t) return;   // everyone left before it opened
    const channel = supabase.channel(name, { config: { private: true } });
    // One binding per event; it fans out to whoever is listening when the hint arrives.
    for (const event of EVENTS) {
      channel.on('broadcast', { event }, (m) => {
        for (const h of t.listeners) h[event]?.((m.payload ?? {}) as Record<string, unknown>);
      });
    }
    t.channel = channel;
    channel.subscribe();
  });
}

/**
 * Listens on a private Realtime topic ("match:<id>" or "user:<id>"); the database decides who may
 * join. Returns a function that stops listening; the channel closes when its last listener leaves.
 */
export function listen(name: string, handlers: Handlers): () => void {
  let t = topics.get(name);
  if (!t) { t = { channel: null, listeners: new Set() }; topics.set(name, t); open(name, t); }
  const topic = t;
  topic.listeners.add(handlers);
  return () => {
    topic.listeners.delete(handlers);
    if (topic.listeners.size) return;
    topics.delete(name);
    if (topic.channel) void supabase.removeChannel(topic.channel);
  };
}

/** What a like pointed at, as one word: "Liked your prompt", "You liked their photo". */
export const likeThing = (item: LikeItem, intent: Intent) =>
  item.kind === 'prompt' ? 'prompt' : item.kind === 'photo' ? 'photo' : intent === 'networking' ? 'intro' : 'profile';

/** Three ways to start: one about something on their profile, then two simple ones. */
export function openers(h: ChatHeader): string[] {
  const liked = h.likes.find((l) => l.mine && l.item.kind === 'prompt')?.item;
  const answer = liked?.kind === 'prompt' ? liked.answer : h.prompts[0]?.answer;
  const plain = h.intent === 'networking'
    ? ['What brings you through today?', 'Got 15 minutes to chat?']
    : ['Where are you flying to?', 'Coffee before we board?'];
  return answer ? [`“${short(answer)}”, tell me more`, ...plain] : plain;
}
// Cut at a word, never inside one ("Someone who reads the…", not "…the safe…").
const short = (s: string) => {
  if (s.length <= 28) return s;
  const cut = s.slice(0, 27);
  const at = cut.lastIndexOf(' ');
  return `${(at > 10 ? cut.slice(0, at) : cut).replace(/[\s,.;:!?-]+$/, '')}…`;
};

/** A meetup card's line: the server sends a phrase without its subject ("suggested meeting at …"). */
export const cardLine = (who: string, phrase: string | null) => `${who} ${phrase ?? 'sent a meetup card'}`;
