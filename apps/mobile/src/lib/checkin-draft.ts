// The check-in in progress, shared by the scan → flight → zone → time screens. In memory only:
// the location fix is sent once to the server and dropped when check-in ends.
import type { Fix, Flight, Located, MySession, Zone } from './api';

type Draft = { fix?: Fix; where?: Located; flight?: Flight; zone?: Zone };
let draft: Draft = {};

export const getDraft = () => draft;
export const setDraft = (d: Partial<Draft>) => { draft = { ...draft, ...d }; };
export const clearDraft = () => { draft = {}; };

// The trip that just finished, for the "Trip ended" screen. In memory only.
let lastTrip: MySession | null = null;
export const getLastTrip = () => lastTrip;
export const setLastTrip = (t: MySession | null) => { lastTrip = t; };
