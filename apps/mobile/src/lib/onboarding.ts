import { SaveFormat, ImageManipulator } from 'expo-image-manipulator';

import { explain, type Intent } from './api';
import type { Gender } from './me';
import { signPhotos } from './photos';
import { supabase } from './supabase';

const MESSAGES: Record<string, string> = {
  bad_name: 'Use your first name, up to 30 characters.',
  bad_birth_date: 'That date doesn’t look right.',
  already_started: 'You’ve already started. Continue where you left off.',
  age_blocked: 'Sign-up is closed for this number.',
  banned: 'This number can’t be used on Hopover. If you think this is a mistake, contact Hopover support.',
  dating_needs_gender: 'For Dating, tell us who you are and who you’d like to meet.',
  no_intent: 'Choose Dating, Networking or both.',
  prompts_count: 'Answer 2 or 3 prompts.',
  bad_prompt: 'Each answer can be up to 150 characters.',
  bad_role: 'Add your role, up to 60 characters.',
  photo_not_uploaded: 'That photo didn’t finish uploading. Try again.',
  old_house_rules: 'The house rules changed. Please read them again.',
  photo_minimum: 'A live Dating profile needs at least 3 photos, Networking 1. Add one before removing this.',
};
function fail(error: { message?: string }): never {
  const m = error.message ?? '';
  if (m.startsWith('incomplete:')) throw new Error('A few steps are still missing. Go back and finish them.');
  throw new Error(MESSAGES[m] ?? explain(error));
}
async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) fail(error);
  return data as T;
}

export const startAccount = (firstName: string, birthDate: string) =>
  call<'ok' | 'age_blocked'>('start_account', { p_first_name: firstName, p_birth_date: birthDate });

export const setIntents = (intents: Intent[], gender: Gender | null, showMe: Gender[] | null) =>
  call<void>('set_intents', { p_intents: intents, p_gender: gender, p_show_me: showMe });

export type CataloguePrompt = { id: number; category: 'dating' | 'networking' | 'travel'; text: string };
export const promptCatalogue = (intent: Intent) => call<CataloguePrompt[]>('prompt_catalogue', { p_intent: intent });
export const savePrompts = (intent: Intent, answers: { prompt_id: number; answer: string }[]) =>
  call<void>('save_prompts', { p_intent: intent, p_answers: answers });

export const saveNetworking = (v: { role: string; industry: string; company: string; showCompany: boolean; canHelp: string[]; looking: string[] }) =>
  call<void>('save_networking', { p_role: v.role, p_industry: v.industry, p_company: v.company, p_show_company: v.showCompany, p_can_help: v.canHelp, p_looking: v.looking });

export const acceptHouseRules = (version: number) => call<void>('accept_house_rules', { p_version: version });

export type MyPhoto = { id: string; storage_key: string; position: number; state: string; url?: string };
export async function myPhotos(intent: Intent): Promise<MyPhoto[]> {
  const rows = await call<MyPhoto[]>('my_photos', { p_intent: intent });
  if (rows.length === 0) return rows;
  const urls = await signPhotos(rows.map((r) => r.storage_key));
  return rows.map((r) => ({ ...r, url: urls.get(r.storage_key) }));
}

/**
 * Re-encodes the photo (which drops EXIF, including any GPS position), shrinks it, uploads it to the
 * caller's own folder in the private bucket, then records it. The moderation worker approves it later (HOP-024).
 */
export async function uploadPhoto(intent: Intent, sourceUri: string, position: number): Promise<void> {
  const ctx = ImageManipulator.manipulate(sourceUri).resize({ width: 1440, height: null });
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.82 });
  const body = await (await fetch(saved.uri)).arrayBuffer();
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error('Please sign in again.');
  const key = `${uid}/${intent}-${position}-${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('profile-photos').upload(key, body, { contentType: 'image/jpeg' });
  if (error) throw new Error('The photo didn’t upload. Check your connection and try again.');
  await call<string>('add_photo', { p_intent: intent, p_storage_key: key, p_position: position });
}

export const removePhoto = (id: string) => call<void>('remove_photo', { p_photo: id });
