import { describe, expect, it } from 'vitest';
import { System } from '../src/sim/system.js';
import { CATALOGUE } from '../src/data/bodies.js';
import { EVENTS, SCENARIOS, TOURS } from '../src/data/explore.js';
import { MOONS, PROBES } from '../src/data/bodies.js';
import { AU_KM, SUN_MASS } from '../src/sim/constants.js';

// the parts of the app that the experiments use, without a picture
function play(id, days, each) {
    const system = new System(CATALOGUE), hits = [];
    system.reset(9860);
    system.collisionScale = 20;
    system.onCollision = h => hits.push([h.loser.id, h.winner.id, system.t - 9860]);
    const app = {
        system, remember() {}, touch() { system.modified = true; system.accelerate(); },
        destroy: x => system.remove(x),
        ignite(x) { Object.assign(system.get(x), { type: 'star', mass: SUN_MASS }); this.touch(); },
        collapse(x) { system.get(x).type = 'blackhole'; this.touch(); },
        setMass(x, m) { system.get(x).mass = m; this.touch(); },
        scaleVelocity(x, f) { const b = system.get(x), p = system.primaryOf(b); b.vel = b.vel.map((v, i) => p.vel[i] + (v - p.vel[i]) * f); this.touch(); },
        spawn: (t, pos, vel) => system.add({ id: `new-${t.key}`, name: t.name, type: t.type, mass: t.mass, radius: t.radius, pos, vel }),
    };
    SCENARIOS.find(s => s.id === id).run(app);
    for (let d = 0; d < days; d += 1) { system.advance(1); each?.(system, d); }
    return { system, hits };
}
const gap = (s, a, b = 'sun') => Math.hypot(...s.get(a).pos.map((x, i) => x - s.get(b).pos[i]));

describe('experiments do what they say', () => {
    it('Mars hits Earth', () => expect(play('crash', 6).hits[0]?.slice(0, 2)).toEqual(['mars', 'earth']));
    it('Earth stops and falls into the Sun in about 65 days', () => {
        const { hits } = play('stop', 80);
        expect(hits[0].slice(0, 2)).toEqual(['earth', 'sun']);
        expect(hits[0][2]).toBeGreaterThan(55); expect(hits[0][2]).toBeLessThan(68);
    });
    it('without the Sun planets fly straight on', () => {
        const { system } = play('nosun', 365);
        expect(system.get('sun')).toBeUndefined();
        expect(Math.hypot(...system.get('earth').pos)).toBeGreaterThan(5.5);
    });
    it('a black hole of the same mass changes nothing', () => {
        const { system } = play('hole', 730);
        expect(gap(system, 'earth')).toBeGreaterThan(0.98); expect(gap(system, 'earth')).toBeLessThan(1.02);
    });
    it('a heavy Sun pulls Earth inwards', () => { let min = 9; play('heavy', 300, s => { min = Math.min(min, gap(s, 'earth')); }); expect(min).toBeLessThan(0.4); });
    it('half a Sun lets Earth go far away', () => { let max = 0; play('light', 900, s => { max = Math.max(max, gap(s, 'earth')); }); expect(max).toBeGreaterThan(4); });
    it('the second Earth hides behind the Sun at first', () => {
        const { system } = play('twins', 30), e = system.get('earth').pos, t = system.get('new-earth').pos, s = system.get('sun').pos;
        const a = e.map((x, i) => x - s[i]), b = t.map((x, i) => x - s[i]);
        expect(a.reduce((m, x, i) => m + x * b[i], 0) / Math.hypot(...a) / Math.hypot(...b)).toBeLessThan(-0.99);
    });
    it('the passing star comes close and leaves the planets shaken', () => {
        let near = 99; const { system } = play('flyby', 365 * 6, s => { if (s.get('new-star')) near = Math.min(near, gap(s, 'new-star')); });
        expect(near).toBeLessThan(6);
        expect(['jupiter', 'saturn', 'uranus'].some(p => system.get(p) && system.orbitOf(system.get(p)).e > 0.2)).toBe(true);
    });
    it('two suns and heavy planets end in chaos, not in a crash of the program', () => {
        for (const id of ['jupiterstar', 'chaos']) for (const b of play(id, 1500).system.bodies) expect(b.pos.every(Number.isFinite)).toBe(true);
    });
});

describe('content', () => {
    const ids = new Set([...CATALOGUE, ...MOONS, ...PROBES].map(b => b.id).concat('iss', 'hubble', 'jwst'));
    it('only points to bodies that exist', () => {
        for (const t of TOURS) for (const s of t.steps) expect(ids).toContain(s.target);
        for (const e of EVENTS) { expect(ids).toContain(e.target); expect(Number.isNaN(Date.parse(e.date))).toBe(false); }
        for (const s of SCENARIOS) expect(ids).toContain(s.view.target);
    });
    it('knows Mars was 55.8 million km away in 2003', () => {
        const s = new System(CATALOGUE); s.reset(Date.parse('2003-08-27T09:51:00Z') / 864e5 + 2440587.5 - 2451545);
        expect(gap(s, 'mars', 'earth') * AU_KM / 1e6).toBeCloseTo(55.76, 0);
    });
});
