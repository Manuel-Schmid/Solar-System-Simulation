import { DEG, TAU } from './constants.js';

// All vectors are plain [x, y, z] arrays in the ecliptic J2000 frame (z = north).

export const wrap = a => ((a % TAU) + TAU) % TAU;
export const wrapPi = a => wrap(a + Math.PI) - Math.PI;

// solves M = E - e sin E (ellipse) or M = e sinh H - H (hyperbola)
export function solveKepler(M, e) {
    if (e < 1) {
        M = wrapPi(M);
        let E = e > 0.8 ? Math.sign(M || 1) * Math.PI * 0.9 : M + e * Math.sin(M);
        for (let i = 0; i < 40; i++) {
            const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
            E -= Math.max(-1, Math.min(1, d));
            if (Math.abs(d) < 1e-13) break;
        }
        return E;
    }
    let H = Math.asinh(M / e);
    for (let i = 0; i < 60; i++) {
        const d = (e * Math.sinh(H) - H - M) / (e * Math.cosh(H) - 1);
        H -= Math.max(-1, Math.min(1, d));
        if (Math.abs(d) < 1e-13) break;
    }
    return H;
}

// unit vectors of the orbital plane: p points to periapsis, q is 90 degrees ahead of it
export function orbitAxes(inc, node, argPeri) {
    const cO = Math.cos(node), sO = Math.sin(node);
    const cw = Math.cos(argPeri), sw = Math.sin(argPeri);
    const ci = Math.cos(inc), si = Math.sin(inc);
    return {
        p: [cO * cw - sO * sw * ci, sO * cw + cO * sw * ci, sw * si],
        q: [-cO * sw - sO * cw * ci, -sO * sw + cO * cw * ci, cw * si],
    };
}

// elements: a (AU), e, inc, node, argPeri, M (radians). returns position and velocity around the primary
export function elementsToState({ a, e, inc, node, argPeri, M }, mu) {
    const { p, q } = orbitAxes(inc, node, argPeri);
    const E = solveKepler(M, e);
    const n = Math.sqrt(mu / Math.abs(a) ** 3);
    let x, y, vx, vy;
    if (e < 1) {
        const c = Math.cos(E), s = Math.sin(E), b = Math.sqrt(1 - e * e), d = n * a / (1 - e * c);
        x = a * (c - e); y = a * b * s;
        vx = -d * s; vy = d * b * c;
    } else {
        const A = Math.abs(a), c = Math.cosh(E), s = Math.sinh(E), b = Math.sqrt(e * e - 1), d = n * A / (e * c - 1);
        x = A * (e - c); y = A * b * s;
        vx = -d * s; vy = d * b * c;
    }
    return {
        pos: [p[0] * x + q[0] * y, p[1] * x + q[1] * y, p[2] * x + q[2] * y],
        vel: [p[0] * vx + q[0] * vy, p[1] * vx + q[1] * vy, p[2] * vx + q[2] * vy],
    };
}

/**
 * Turns an entry of the body catalogue into elements for time t (days since J2000).
 * Two notations are supported:
 *  jpl:   [a, e, i, L, longitude of perihelion, node] plus rates per century
 *  orbit: { a, e, i, node, peri, M, epoch } or { ..., tp } with the time of perihelion (days since J2000)
 */
export function elementsAt(body, t, mu) {
    if (body.jpl) {
        // the slow changes of the orbits are only known for a few thousand years. beyond that they stop,
        // otherwise Saturn would get a negative eccentricity one day. the planet itself keeps moving
        const T = t / 36525, slow = Math.max(-50, Math.min(50, T));
        const [a, e, i, L, w, O] = body.jpl.map((v, k) => v + body.jplRates[k] * (k === 3 ? T : slow));
        return { a, e, inc: i * DEG, node: O * DEG, argPeri: (w - O) * DEG, M: wrap((L - w) * DEG) };
    }
    const o = body.orbit;
    const n = Math.sqrt(mu / Math.abs(o.a) ** 3);
    const M = o.tp !== undefined ? n * (t - o.tp) : o.M * DEG + n * (t - (o.epoch ?? 0));
    return { a: o.a, e: o.e, inc: o.i * DEG, node: o.node * DEG, argPeri: o.peri * DEG, M };
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// the orbit a body would follow if only its primary existed
export function osculatingOrbit(r, v, mu) {
    const R = Math.hypot(...r), v2 = dot(v, v), rv = dot(r, v);
    const h = cross(r, v), H = Math.hypot(...h);
    const ev = r.map((x, i) => ((v2 - mu / R) * x - rv * v[i]) / mu);
    const e = Math.hypot(...ev);
    const a = 1 / (2 / R - v2 / mu);
    if (!(H > 0)) return null;
    const p = e > 1e-9 ? ev.map(x => x / e) : r.map(x => x / R);
    const q = cross(h.map(x => x / H), p);
    const bound = e < 1 && a > 0;
    const x = dot(r, p), y = dot(r, q);
    const b = Math.abs(a) * Math.sqrt(Math.abs(1 - e * e));
    return {
        a, e, b, p, q, bound,
        inc: Math.acos(Math.max(-1, Math.min(1, h[2] / H))),
        anomaly: bound ? Math.atan2(y / b, x / a + e) : Math.asinh(y / b),
        period: bound ? TAU * Math.sqrt(a ** 3 / mu) : Infinity,
        periapsis: bound ? a * (1 - e) : Math.abs(a) * (e - 1),
        apoapsis: bound ? a * (1 + e) : Infinity,
    };
}
