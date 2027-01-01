import { beforeEach, describe, expect, it, vi } from 'vitest';
import { System } from '../src/sim/system.js';
import { CATALOGUE } from '../src/data/bodies.js';
import { dateToDays, formatDate } from '../src/sim/time.js';
import { lunarPosition } from '../src/sim/moon.js';
import { makeLink, readLink } from '../src/core/link.js';

const finite = s => s.bodies.every(b => [...b.pos, ...b.vel, b.mass, b.radius].every(Number.isFinite));
const fresh = (t = 9860) => { const s = new System(CATALOGUE); s.reset(t); return s; };

describe('extreme input', () => {
    it('has a position for every date a browser knows', () => {
        for (const date of ['-271821-04-20', '-010000-01-01', '0001-01-01', '9999-12-31', '+275760-09-13']) {
            const t = dateToDays(new Date(`${date}T00:00:00Z`)), s = fresh(t);
            expect(finite(s), date).toBe(true);
            expect(s.bodies.every(b => b.type === 'comet' || Math.hypot(...b.pos) < 120), date).toBe(true);
            expect(lunarPosition(t).every(Number.isFinite), date).toBe(true);
            expect(formatDate(t)).toMatch(/\d/);
        }
        expect(formatDate(1e12)).toBe('beyond the calendar');
    });
    it('swallows something that appears inside the sun without a jolt', () => {
        const s = fresh(), sun = s.get('sun');
        for (const id of ['a', 'b', 'c']) s.add({ id, name: id, type: 'planet', mass: 5e27, radius: 60000, pos: [...sun.pos], vel: [...sun.vel] });
        s.advance(1);
        expect(s.bodies).toHaveLength(CATALOGUE.length);
        expect(Math.hypot(...s.get('sun').vel)).toBeLessThan(1e-4);
        expect(finite(s)).toBe(true);
    });
    it('goes on with one body, with none and with absurd masses', () => {
        const s = fresh();
        for (const b of [...s.bodies]) { s.remove(b.id); s.advance(5); expect(finite(s)).toBe(true); }
        expect(s.orbitOf({ pos: [1, 0, 0], vel: [0, 0, 0], massless: true })).toBeNull();
        const t = fresh();
        for (const b of t.massive) b.mass *= 1e5;
        t.modified = true;
        for (let i = 0; i < 40; i++) t.advance(1);
        expect(finite(t)).toBe(true);
    });
    it('only lets stars collide at the size they are drawn with', () => {
        const s = fresh(); s.modified = true; s.collisionScale = 60; s.starCollisionScale = 15;
        const sun = s.get('sun');
        s.add({ id: 'x', name: 'x', type: 'planet', mass: 1, radius: 1, pos: sun.pos.map((p, i) => p + (i ? 0 : 0.2)), vel: [...sun.vel] });
        expect(s.collide()).toBe(false);
    });
});

describe('links', () => {
    beforeEach(() => vi.stubGlobal('location', { origin: 'https://x.y', pathname: '/', search: '', hash: '' }));
    const app = t => ({ t, step: 3, selected: { id: 'earth' }, rig: { height: 1, radius: () => 0.1, yaw: 7, pitch: 0.2 } });
    it('come back the same', () => {
        const link = makeLink(app(8000.25)), back = readLink(link.slice(link.indexOf('#')));
        expect(back.t).toBeCloseTo(8000.25, 2); expect(back).toMatchObject({ id: 'earth', step: 3, distance: 1.1, pitch: 0.2 });
    });
    it('work when the calendar has ended', () => expect(makeLink(app(1e12))).toContain('body=earth'));
    it('ignore nonsense', () => {
        expect(readLink('#date=foo&d=-3&yaw=x&speed=99&pitch=1e9')).toEqual({ t: undefined, id: undefined, distance: undefined, yaw: undefined, pitch: 1.55, step: undefined });
        expect(readLink('#%%%')).toBeTruthy(); expect(readLink('')).toBeNull();
    });
});

describe('saved settings', () => {
    const load = async text => {
        const data = { 'solar-system': text };
        vi.resetModules();
        vi.stubGlobal('localStorage', { getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = v; } });
        return { ...(await import('../src/core/store.js')), data };
    };
    it('survive anything', async () => {
        for (const text of ['5', '"x"', 'null', '[1]', '{oops', '{"bodyScale":-4,"quality":"foo","orbits":"yes","__proto__":{"x":1}}']) {
            const { settings } = await load(text);
            expect(settings).toMatchObject({ bodyScale: 20, quality: 'auto', orbits: true });
        }
    });
    it('keep valid values and refuse invalid ones', async () => {
        const { settings, set } = await load('{"bodyScale":7,"unit":"au"}');
        expect(settings).toMatchObject({ bodyScale: 7, unit: 'au' });
        set('bodyScale', 1e9); set('unit', 'miles'); set('nothing', 1);
        expect(settings).toMatchObject({ bodyScale: 7, unit: 'au' });
    });
    it('do not save what a mode changes for a while', async () => {
        const { settings, set, override, data } = await load('{}'), back = override({ orbits: false });
        expect(settings.orbits).toBe(false);
        set('labels', false);
        expect(JSON.parse(data['solar-system'])).toEqual({ labels: false });
        back();
        expect(settings.orbits).toBe(true);
    });
});
