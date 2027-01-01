import { Color, Vector3, Vector4 } from 'three';

// uniforms shared by every lit material, updated once per frame
export const MAX_STARS = 4;
export const MAX_CASTERS = 8;

export const lights = {
    uStarCount: { value: 1 },
    uStars: { value: Array.from({ length: MAX_STARS }, () => new Vector4(0, 0, 0, 1)) },
    uStarColors: { value: Array.from({ length: MAX_STARS }, () => new Color(1, 1, 1)) },
    uAmbient: { value: 0.015 },
    uTime: { value: 0 }, // real seconds, for things that move on their own
};

export const casterUniform = () => ({ value: Array.from({ length: MAX_CASTERS }, () => new Vector4(0, 0, 0, 0)) }); // radius 0 = unused

// colour of a glowing body by temperature (Tanner Helland's fit), linear rgb
export function blackbody(kelvin, out = new Color()) {
    const t = Math.min(40000, Math.max(1000, kelvin)) / 100;
    const r = t <= 66 ? 255 : 329.7 * (t - 60) ** -0.1332;
    const g = t <= 66 ? 99.47 * Math.log(t) - 161.1 : 288.1 * (t - 60) ** -0.0755;
    const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5 * Math.log(t - 10) - 305;
    const c = v => Math.min(255, Math.max(0, v)) / 255;
    return out.setRGB(c(r), c(g), c(b), 'srgb');
}

const v = new Vector3();
export function nearestStarDirection(position, out = new Vector3()) {
    let best = Infinity;
    out.set(0, 1, 0);
    for (let i = 0; i < lights.uStarCount.value; i++) {
        const s = lights.uStars.value[i];
        v.set(s.x, s.y, s.z).sub(position);
        if (v.lengthSq() < best) { best = v.lengthSq(); out.copy(v).normalize(); }
    }
    return out;
}
