import { describe, expect, it } from 'vitest';
import { BORN, clumpAt, CLUMPS, DISTANCE, growth, heat, merged, newMoon, orbitBorn, PACE } from '../src/sim/birth.js';
import { EARTH_MASS } from '../src/sim/constants.js';

const earth = { id: 'earth', name: 'Earth', mass: EARTH_MASS, radius: 6371 }, by = { name: 'Mars', radius: 3389.5 };
const make = extra => newMoon(earth, { p: [1, 0, 0], q: [0, 1, 0], by, ...extra });

describe('birth of a moon', () => {
    it('grows with every clump until it is complete', () => {
        let last = 0;
        for (let t = 0; t < BORN + 5; t += 0.1) { const g = growth(t); expect(g).toBeGreaterThanOrEqual(last - 1e-12); last = g; }
        expect(last).toBeCloseTo(1, 2);
        expect(Math.max(...CLUMPS.map(c => c.merges))).toBe(BORN);
    });
    it('lets every clump arrive at the moon without ever turning back', () => {
        for (const c of CLUMPS) {
            const end = clumpAt(c, c.merges - 1e-3);
            expect(end.ahead).toBeCloseTo(0, 3); expect(end.distance).toBeCloseTo(DISTANCE, 3);
            for (let t = 0.1; t < c.merges - 0.2; t += 0.1) expect(PACE * 0.1 + clumpAt(c, t + 0.1).ahead - clumpAt(c, t).ahead).toBeGreaterThan(0);
        }
    });
    it('reports each merger once, whatever the frame rate', () => {
        for (const dt of [0.016, 0.1]) { let n = 0; for (let t = 0; t < 60; t += dt) if (merged(t, t + dt)) n++; expect(n).toBe(CLUMPS.length); }
    });
    it('is about as large as our moon and obeys Kepler', () => {
        const m = make();
        expect(m.radius).toBeGreaterThan(1500); expect(m.radius).toBeLessThan(1900);
        expect(m.mass).toBeGreaterThan(5e22); expect(m.mass).toBeLessThan(1e23);
        expect(m.period * 24).toBeCloseTo(8.6, 0);
    });
    it('cools down, stands still while time does and runs backwards with it', () => {
        expect(heat(0)).toBe(1); expect(heat(BORN + 60)).toBeLessThan(0.1); expect(heat(BORN + 200)).toBe(0);
        const m = make({ age: BORN + 10, angle: 1 });
        orbitBorn(m, 0, 0); expect(m.born).toMatchObject({ age: BORN + 10, angle: 1 });
        orbitBorn(m, 0.016, -5); expect(m.born.angle).toBeLessThan(1);
    });
});
