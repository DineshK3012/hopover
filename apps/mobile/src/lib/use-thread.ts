import { randomUUID } from 'expo-crypto';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { chatHeader, isClosed, isFinal, listen, markRead, sendMessage, thread, type ChatHeader, type Message } from './chat';
import { readChatItems } from './inbox';
import { currentMeetup, type Meetup } from './meetups';

const POLL_MS = 15_000;   // fallback while the chat is in front, if a Realtime hint is lost (docs/05 §3)

/**
 * A message typed here that the server hasn't confirmed: `sending`; `offline` (no answer, sent again
 * automatically); or `failed` (the server refused it, e.g. the chat ended; it can be tapped to try again).
 */
export type Pending = { client_id: string; body: string; created_at: string; status: 'sending' | 'offline' | 'failed' };

/**
 * One chat (HOP-070): loads the header and messages, then keeps up with them. A Realtime hint on
 * "match:<id>", the 15 s poll while the chat is in front, or coming back to the app fetches what's new
 * since the last seq. Sends carry a client id, so a retry never doubles a message.
 */
export function useThread(matchId: string) {
  const [header, setHeader] = useState<ChatHeader | null>(null);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [theirRead, setTheirRead] = useState(0);
  const [error, setError] = useState<string | null>(null);
  /** The chat's open meetup (suggested or confirmed), refreshed whenever a meetup card arrives. */
  const [meetup, setMeetup] = useState<Meetup | null>(null);
  const refreshMeetup = useCallback(() => { currentMeetup(matchId).then(setMeetup).catch(() => undefined); }, [matchId]);
  const lastSeq = useRef(0);
  const myRead = useRef(0);
  const side = useRef<'lo' | 'hi' | null>(null);
  const pendingRef = useRef<Pending[]>([]);
  const focused = useRef(false);
  useEffect(() => { pendingRef.current = pending; }, [pending]);

  const merge = useCallback((rows: Message[]) => {
    if (!rows.length) return;
    if (rows.some((r) => r.kind === 'meetup_card')) refreshMeetup();
    lastSeq.current = Math.max(lastSeq.current, ...rows.map((r) => r.seq));
    const confirmed = new Set(rows.flatMap((r) => (r.client_id ? [r.client_id] : [])));
    setMessages((cur) => {
      const seen = new Set((cur ?? []).map((m) => m.seq));
      return [...(cur ?? []), ...rows.filter((r) => !seen.has(r.seq))].sort((a, b) => a.seq - b.seq);
    });
    if (confirmed.size) setPending((p) => p.filter((x) => !confirmed.has(x.client_id)));
    // Sending moves the sender's read cursor (api.send_message), so a reply means they've seen up to it.
    const theirs = rows.filter((r) => !r.mine).map((r) => r.seq);
    if (theirs.length) setTheirRead((r) => Math.max(r, ...theirs));
  }, [refreshMeetup]);

  // Marks what's on screen as read, only while the chat is in front.
  const readUpTo = useCallback(() => {
    if (!focused.current || lastSeq.current <= myRead.current) return;
    myRead.current = lastSeq.current;
    markRead(matchId, lastSeq.current).catch(() => undefined);
  }, [matchId]);

  const closed = useCallback(() => setHeader((h) => (h ? { ...h, open: false } : h)), []);
  const mark = (id: string, status: Pending['status']) =>
    setPending((cur) => cur.map((x) => (x.client_id === id ? { ...x, status } : x)));

  const send = useCallback(async (p: Pending) => {
    mark(p.client_id, 'sending');
    try {
      // The server answers with the seq, so the message goes in directly; a gap before it is
      // filled by the next fetch.
      const r = await sendMessage(matchId, p.client_id, p.body);
      const before = lastSeq.current;
      merge([{ seq: r.seq, mine: true, kind: 'text', body: p.body, created_at: r.created_at, client_id: p.client_id, payload: null }]);
      if (r.seq > before + 1) merge(await thread(matchId, before));
    } catch (e) {
      mark(p.client_id, isFinal(e) ? 'failed' : 'offline');
      if (isClosed(e)) closed();
      else if (isFinal(e)) setError((e as Error).message);
    }
  }, [matchId, merge, closed]);

  const catchUp = useCallback(async () => {
    try {
      merge(await thread(matchId, lastSeq.current));
      setError(null);
      readUpTo();
      // Offline queue: what got no answer goes again now that the server answers.
      for (const p of pendingRef.current) if (p.status === 'offline') void send(p);
    } catch (e) { if (isClosed(e)) closed(); }
  }, [matchId, merge, readUpTo, send, closed]);

  useEffect(() => {
    Promise.resolve().then(async () => {
      try {
        const [h, rows] = await Promise.all([chatHeader(matchId), thread(matchId, 0)]);
        side.current = h.side; myRead.current = h.my_read_seq;
        setHeader(h); setTheirRead(h.their_read_seq);
        setMessages([]); merge(rows); setError(null);
        readUpTo();
        // The inbox's items for this chat count as seen (a new match has no messages to read).
        readChatItems(matchId).catch(() => undefined);
      } catch (e) { setError((e as Error).message); setMessages((m) => m ?? []); }
    });
  }, [matchId, merge, readUpTo]);

  // Hints for the whole time the screen exists; polling only while it's in front.
  useEffect(() => listen(`match:${matchId}`, {
    msg: () => void catchUp(),
    read: (p) => { if (p.by && p.by !== side.current) setTheirRead((r) => Math.max(r, Number(p.seq) || 0)); },
  }), [matchId, catchUp]);
  useFocusEffect(useCallback(() => {
    focused.current = true;
    Promise.resolve().then(catchUp);
    const poll = setInterval(() => { if (AppState.currentState === 'active') void catchUp(); }, POLL_MS);
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') void catchUp(); });
    return () => { focused.current = false; clearInterval(poll); app.remove(); };
  }, [catchUp]));

  const write = useCallback((body: string) => {
    const text = body.trim();
    if (!text) return;
    const p: Pending = { client_id: randomUUID(), body: text, created_at: new Date().toISOString(), status: 'sending' };
    setPending((cur) => [...cur, p]);
    void send(p);
  }, [send]);

  return { header, messages, pending, theirRead, error, write, retry: send, meetup, refreshMeetup, showMeetup: setMeetup };
}
