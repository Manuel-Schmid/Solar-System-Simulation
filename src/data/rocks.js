import { IcosahedronGeometry, Vector3 } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// a lumpy rock with craters, made from a sphere
export function rockGeometry(detail = 3, seed = 1) {
    const ball = new IcosahedronGeometry(1, detail * 4);
    ball.deleteAttribute('normal');
    // keeps the seam of the texture but shares all other corners, so the light is smooth
    const g = mergeVertices(ball, 1e-4), p = g.attributes.position, v = new Vector3();
    const rnd = i => { const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return x - Math.floor(x); };
    const craters = Array.from({ length: 9 }, (_, i) => ({ at: new Vector3(rnd(i) - 0.5, rnd(i + 20) - 0.5, rnd(i + 40) - 0.5).normalize(), r: 0.18 + rnd(i + 60) * 0.42 }));
    const waves = Array.from({ length: 7 }, (_, i) => ({ d: new Vector3(rnd(i + 80) - 0.5, rnd(i + 90) - 0.5, rnd(i + 100) - 0.5).normalize().multiplyScalar(1.2 + i * 0.9), o: rnd(i + 110) * 6.28, a: 0.2 / (1 + i * 0.8) }));
    const sx = 0.75 + rnd(200) * 0.5, sy = 0.65 + rnd(201) * 0.35;
    for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).normalize();
        let h = 1;
        for (const w of waves) h += w.a * Math.sin(v.dot(w.d) * 2 + w.o);
        for (const c of craters) { const d = v.distanceTo(c.at) / c.r; if (d < 1.25) h += d < 1 ? -0.16 * c.r * (1 - d * d) * 2 : 0.05 * c.r * (1.25 - d) * 4; }
        p.setXYZ(i, v.x * h * sx, v.y * h * sy, v.z * h);
    }
    p.needsUpdate = true;
    g.computeVertexNormals();
    return g;
}
