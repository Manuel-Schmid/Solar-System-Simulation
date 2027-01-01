import { describe, expect, it } from 'vitest';
import { System } from '../src/sim/system.js';
import { elementsToState, osculatingOrbit, solveKepler, wrapPi } from '../src/sim/kepler.js';
import { dateToDays, daysToDate, formatDate } from '../src/sim/time.js';
import { poleFrame, spinAngle } from '../src/sim/orientation.js';
import { lunarPosition } from '../src/sim/moon.js';
import { CATALOGUE } from '../src/data/bodies.js';
import { DEG, GM_SUN, AU_KM } from '../src/sim/constants.js';

const at = iso => dateToDays(new Date(iso));
const real = iso => { const s = new System(CATALOGUE); s.reset(at(iso)); return s; };
const sub = (a, b) => a.map((x, i) => x - b[i]);
const len = a => Math.hypot(...a);
const angle = (a, b) => Math.acos(a.reduce((s, x, i) => s + x * b[i], 0) / len(a) / len(b)) / DEG;
const rel = (s, id, to = 'sun') => sub(s.get(id).pos, s.get(to).pos);

describe('kepler', () => {
    it('solves the equation for any eccentricity', () => {
        for (const e of [0, 0.3, 0.9, 0.967, 0.999]) for (let M = -3; M <= 3; M += 0.37) {
            const E = solveKepler(M, e);
            expect(Math.abs(wrapPi(E - e * Math.sin(E) - M))).toBeLessThan(1e-10);
        }
        const H = solveKepler(5, 1.4);
        expect(1.4 * Math.sinh(H) - H).toBeCloseTo(5, 9);
    });
    it('turns a state back into the same orbit', () => {
        const el = { a: 2.3, e: 0.41, inc: 0.5, node: 1.1, argPeri: 2.2, M: 0.9 };
        const { pos, vel } = elementsToState(el, GM_SUN);
        const o = osculatingOrbit(pos, vel, GM_SUN);
        expect(o.a).toBeCloseTo(2.3, 9); expect(o.e).toBeCloseTo(0.41, 9); expect(o.inc).toBeCloseTo(0.5, 9);
        const back = pos.map((_, i) => o.p[i] * o.a * (Math.cos(o.anomaly) - o.e) + o.q[i] * o.b * Math.sin(o.anomaly));
        expect(len(sub(back, pos))).toBeLessThan(1e-9);
    });
});

describe('time', () => {
    it('converts both ways', () => {
        expect(at('2000-01-01T12:00:00Z')).toBe(0);
        expect(daysToDate(at('2027-03-04T05:06:00Z')).toISOString()).toBe('2027-03-04T05:06:00.000Z');
        expect(formatDate(at('2061-07-28T00:00:00Z'))).toBe('28 Jul 2061');
    });
});

describe('real sky', () => {
    it('has Earth at the March equinox point in March', () => {
        const s = real('2024-03-20T03:06:00Z');
        const sun = rel(s, 'sun', 'earth');
        expect(Math.abs(Math.atan2(sun[1], sun[0]) / DEG)).toBeLessThan(0.5);
    });
    it('puts Jupiter and Saturn side by side at the great conjunction of 2020', () => {
        const s = real('2020-12-21T18:00:00Z');
        expect(angle(rel(s, 'jupiter', 'earth'), rel(s, 'saturn', 'earth'))).toBeLessThan(0.3);
    });
    it('puts the Moon in front of the Sun during real eclipses', () => {
        for (const date of ['2017-08-21T18:26:00Z', '2024-04-08T18:18:00Z', '2026-08-12T17:46:00Z', '2027-08-02T10:07:00Z']) {
            const s = real(date);
            // the shadow still touches Earth up to about 1.5 degrees, 2026 is a grazing one
            expect(angle(lunarPosition(s.t), rel(s, 'sun', 'earth')), date).toBeLessThan(1.1);
        }
        const normal = real('2024-04-16T00:00:00Z');
        expect(angle(lunarPosition(normal.t), rel(normal, 'sun', 'earth'))).toBeGreaterThan(60);
    });
    it('lights Greenwich at noon', () => {
        const s = real('2026-06-21T12:00:00Z');
        const { node, east, pole } = poleFrame([0, 90]), W = spinAngle([190.147, 360.9856235], s.t);
        const greenwich = node.map((n, i) => n * Math.cos(W) + east[i] * Math.sin(W));
        const sun = rel(s, 'sun', 'earth');
        expect(angle(greenwich, sun)).toBeLessThan(25);
        expect(90 - angle(pole, sun)).toBeCloseTo(23.4, 0);
    });
    it('brings Halley back in 2061', () => {
        const s = real('2061-07-28T00:00:00Z');
        expect(len(rel(s, 'halley'))).toBeLessThan(0.75);
    });
});

describe('gravity', () => {
    it('follows the real planets for ten years', () => {
        const s = real('2020-01-01T00:00:00Z'), goal = real('2030-01-01T00:00:00Z');
        while (goal.t - s.t > 1e-6) s.advance(Math.min(60, goal.t - s.t));
        for (const [id, tol] of [['mercury', 0.003], ['venus', 0.003], ['earth', 0.003], ['mars', 0.006], ['jupiter', 0.05], ['neptune', 0.1]])
            expect(len(sub(rel(s, id), rel(goal, id))), id).toBeLessThan(tol);
    });
    it('keeps energy and can run backwards', () => {
        const s = real('2020-01-01T00:00:00Z'), e = s.energy(), start = [...s.get('mercury').pos];
        for (let i = 0; i < 60; i++) s.advance(30);
        expect(Math.abs(s.energy() / e - 1)).toBeLessThan(1e-7);
        for (let i = 0; i < 60; i++) s.advance(-30);
        expect(len(sub(s.get('mercury').pos, start))).toBeLessThan(1e-3);
    });
    it('merges colliding bodies without losing mass or momentum', () => {
        const s = real('2020-01-01T00:00:00Z');
        const earth = s.get('earth'), hits = [];
        s.onCollision = h => hits.push(h);
        const pos = [...earth.pos]; pos[0] += 20000 / AU_KM;
        s.add({ id: 'rogue', name: 'Rogue', type: 'planet', mass: 1e24, radius: 3000, pos, vel: [...earth.vel] });
        const mass = s.bodies.reduce((m, b) => m + (b.massless ? 0 : b.mass), 0);
        const p = [0, 1, 2].map(i => s.massive.reduce((m, b) => m + b.mass * b.vel[i], 0));
        s.advance(0.2);
        expect(hits).toHaveLength(1);
        expect(hits[0].winner.id).toBe('earth');
        expect(s.bodies.reduce((m, b) => m + (b.massless ? 0 : b.mass), 0)).toBeCloseTo(mass, -20);
        const q = [0, 1, 2].map(i => s.massive.reduce((m, b) => m + b.mass * b.vel[i], 0));
        expect(len(sub(p, q)) / 1e24).toBeLessThan(1e-6);
    });
    it('restores a snapshot', () => {
        const s = real('2020-01-01T00:00:00Z'), snap = s.snapshot();
        s.remove('sun'); s.advance(100);
        s.restore(snap);
        expect(s.get('sun')).toBeTruthy(); expect(s.modified).toBe(false); expect(s.t).toBe(snap.t);
    });
});
