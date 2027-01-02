import { emit } from './events.js';
import { readObject } from './store.js';

// what you have scanned with the ship
const KEY = 'solar-system-logbook';
let log = readObject(KEY);

export const found = id => Object.hasOwn(log, id);
export const count = ids => ids.filter(found).length;

export function discover(id, name, fact) {
    if (found(id)) return;
    log[id] = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(log)); } catch { /* only for this visit */ }
    emit('discovery', { id, name, fact });
    emit('sound', 'discover');
}

export function forget() { log = {}; try { localStorage.removeItem(KEY); } catch { /* nothing to do */ } emit('discovery', null); }
