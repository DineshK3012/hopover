// Your own profile: what the editor shows, basics, photo order and the preview card (HOP-030).
import { rpc, type Intent } from './api';
import { signCard, type ProfileCard } from './discovery';
import type { Gender } from './me';
import type { CataloguePrompt } from './onboarding';

export const PROFILE_MESSAGES: Record<string, string> = {
  bad_headline: 'Keep your work line to 80 characters.',
  bad_city: 'Keep your home city to 40 characters.',
  bad_languages: 'Up to 6 languages.',
  bad_age_range: 'Pick an age range between 18 and 99.',
  dating_needs_gender: 'Choose who you’d like to meet.',
  bad_order: 'Your photos changed. Try again.',
  profile_incomplete: 'Finish this profile first: Dating needs 3 photos and 2 prompts, Networking a role and a photo.',
  no_profile: 'Set up that profile first.',
  bad_setting: 'That setting didn’t save. Try again.',
};
const call = <T>(fn: string, args?: Record<string, unknown>) => rpc<T>(fn, args, PROFILE_MESSAGES);

export type EditableProfile = {
  intent: Intent; first_name: string; age: number;
  headline: string | null; home_city: string | null; languages: string[];
  gender: Gender | null; show_me: Gender[] | null; age_min: number | null; age_max: number | null;
  visible: boolean; completeness: number;
  prompts: { prompt_id: number; category: CataloguePrompt['category']; text: string; answer: string }[];
};
export const myProfile = (intent: Intent) => call<EditableProfile | null>('my_profile', { p_intent: intent });

export const saveBasics = (intent: Intent, v: { headline: string; homeCity: string; languages: string[]; showMe?: Gender[]; ageMin?: number; ageMax?: number }) =>
  call<void>('save_basics', {
    p_intent: intent, p_headline: v.headline, p_home_city: v.homeCity, p_languages: v.languages,
    p_show_me: v.showMe ?? null, p_age_min: v.ageMin ?? null, p_age_max: v.ageMax ?? null,
  });

/** Puts your photos in this order; the first is the main one. */
export const reorderPhotos = (intent: Intent, ids: string[]) => call<void>('reorder_photos', { p_intent: intent, p_ids: ids });

/** Your card exactly as others get it, with signed photo links. */
export const myCard = (intent: Intent) => call<ProfileCard>('my_card', { p_intent: intent }).then(signCard);

export const setVisible = (intent: Intent, visible: boolean) => call<void>('set_visible', { p_intent: intent, p_visible: visible });
export const setVerifiedOnly = (on: boolean) => call<void>('set_verified_only', { p_on: on });
