// The check-in in progress, shared by the scan → zone → time screens. In memory only:
// the location fix is sent once to the server and dropped when check-in ends.
import type { Fix, Located, Zone } from './api';

type Draft = { fix?: Fix; where?: Located; zone?: Zone };
let draft: Draft = {};

export const getDraft = () => draft;
export const setDraft = (d: Partial<Draft>) => { draft = { ...draft, ...d }; };
export const clearDraft = () => { draft = {}; };
