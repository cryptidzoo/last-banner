// The looks, monasteries and structures that each host has to itself. They come in with the next update.
import { SETS } from './sets.js';
export const THEME = {}, NEW = Object.fromEntries(Object.keys(SETS).map(k => [k, []]));
export const GROUPS = [['hq', 'Headquarters'], ['fort', 'Strongholds'], ['guard', 'Defences'], ['work', 'Works and halls'], ['wonder', 'Monuments']];
