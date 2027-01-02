import {
    AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, LineBasicMaterial, LineSegments, Mesh,
    Points, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial,
} from 'three';
import { raDecToEcliptic } from '../sim/orientation.js';
import { OBLIQUITY } from '../sim/constants.js';
import { blank, loadTexture } from './textures.js';
import { blackbody } from './lights.js';
import { dirToScene } from './space.js';

const R = 1000;
// colour index of a star -> temperature (Ballesteros)
const temperature = bv => 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));

// The real night sky: the Milky Way, 5000 stars you can see without a telescope and the constellations
export class Sky {
    constructor() {
        this.group = new Group();
        this.group.matrixAutoUpdate = true;
        this.milkyWay = new Mesh(new SphereGeometry(R * 1.2, 48, 24), new ShaderMaterial({
            side: BackSide, depthTest: false, depthWrite: false,
            uniforms: { uMap: { value: blank() }, uOn: { value: 0 }, uDim: { value: 1 }, uGrid: { value: 0 }, uTilt: { value: [Math.cos(OBLIQUITY), Math.sin(OBLIQUITY)] } },
            vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
            fragmentShader: /* glsl */`
uniform sampler2D uMap; uniform float uOn, uGrid, uDim; uniform vec2 uTilt; varying vec3 vD;
float line(float v, float stepSize) { float x = v / stepSize, d = abs(fract(x - .5) - .5), w = min(fwidth(x), fwidth(mod(x + 12., 24.))); return w > .5 ? 0. : 1. - smoothstep(0., w * 1.4, d); }
void main() {
    vec3 d = normalize(vD), e = vec3(d.x, -d.z, d.y);                       // scene -> ecliptic
    vec3 q = vec3(e.x, uTilt.x * e.y - uTilt.y * e.z, uTilt.y * e.y + uTilt.x * e.z); // -> equatorial
    float ra = atan(q.y, q.x), dec = asin(clamp(q.z, -1., 1.));
    vec2 uv = vec2(.5 - ra / 6.2831853, .5 + dec / 3.14159265);
    vec3 c = textureGrad(uMap, uv, dFdx(vec2(d.x, d.y)) * .2, dFdy(vec2(d.x, d.y)) * .2).rgb;
    c = max(c - .02, 0.); c *= .55 + 1.1 * dot(c, vec3(.33)); c = mix(vec3(dot(c, vec3(.3, .5, .2))), c, 1.25) * .3;
    vec3 g = vec3(.16, .3, .5) * (line(degrees(ra), 15.) * step(abs(dec), 1.45) + line(degrees(dec), 15.)) * .13;
    float ecl = degrees(asin(clamp(e.z, -1., 1.))), we = fwidth(ecl); g += vec3(.9, .6, .2) * (1. - smoothstep(0., we * 1.4, abs(ecl))) * .35;
    gl_FragColor = vec4(c * uOn * uDim + g * uGrid, 1.);
}`,
        }));
        this.milkyWay.renderOrder = -100;
        this.group.add(this.milkyWay);
        this.opacity = 0;
        this.dim = 1; // daylight outshines the stars
        this.names = new Group();
        this.names.visible = false;
        this.group.add(this.names);
        this.ready = this.load();
    }

    async load() {
        loadTexture('sky/milkyway.webp').then(t => { this.milkyWay.material.uniforms.uMap.value = t; }).catch(() => {});
        const catalog = await (await fetch(`${import.meta.env.BASE_URL}sky/catalog.json`)).json();
        const n = catalog.stars.length / 4, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), mag = new Float32Array(n), c = new Color();
        for (let i = 0; i < n; i++) {
            const [ra, dec, m, bv] = catalog.stars.slice(i * 4, i * 4 + 4);
            dirToScene(raDecToEcliptic(ra, dec)).multiplyScalar(R).toArray(pos, i * 3);
            blackbody(temperature(bv), c).toArray(col, i * 3);
            mag[i] = m;
        }
        const g = new BufferGeometry();
        g.setAttribute('position', new BufferAttribute(pos, 3));
        g.setAttribute('color', new BufferAttribute(col, 3));
        g.setAttribute('aMag', new BufferAttribute(mag, 1));
        this.stars = new Points(g, new ShaderMaterial({
            transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uPixel: { value: 1 }, uDim: { value: 1 } },
            vertexShader: /* glsl */`
attribute float aMag; attribute vec3 color; uniform float uPixel, uDim; varying vec3 vC;
void main() {
    float flux = pow(10., -.4 * (aMag - 2.)); // brightness follows the real magnitude scale, slightly compressed
    float size = clamp(1.5 + 1.6 * pow(flux, .4), 1.5, 9.);
    vC = mix(vec3(1.), color, 1.3) * min(pow(flux, .62) * .95 + .05, 6.) * (size < 2. ? .9 : 1.) * uDim;
    gl_PointSize = size * uPixel; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    gl_Position.z = gl_Position.w * .9999999; // behind everything else
}`,
            fragmentShader: 'varying vec3 vC; void main() { float d = length(gl_PointCoord - .5) * 2.; float a = exp(-d * d * 3.5) * (1. - smoothstep(.8, 1., d)); gl_FragColor = vec4(max(vC, 0.) * a, 1.); }',
        }));
        this.stars.renderOrder = -99;
        this.group.add(this.stars);

        const seg = [];
        for (const l of catalog.lines) for (let i = 0; i + 3 < l.length; i += 2) {
            const a = dirToScene(raDecToEcliptic(l[i], l[i + 1])), b = dirToScene(raDecToEcliptic(l[i + 2], l[i + 3]));
            const d = b.clone().sub(a), len = d.length();
            if (len < 0.03) continue;
            // leave a gap around the stars so they stay readable
            d.multiplyScalar(0.012 / len);
            seg.push(...a.add(d).multiplyScalar(R).toArray(), ...b.sub(d).multiplyScalar(R).toArray());
        }
        const lg = new BufferGeometry();
        lg.setAttribute('position', new BufferAttribute(new Float32Array(seg), 3));
        this.lines = new LineSegments(lg, new LineBasicMaterial({ color: '#5f8fd0', transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending }));
        this.lines.renderOrder = -98;
        this.lines.visible = false;
        this.group.add(this.lines);
        this.catalog = catalog;
    }

    buildNames() {
        for (const [name, rank, ra, dec] of this.catalog.constellations) {
            if (rank > 2) continue;
            const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
            canvas.width = 512; canvas.height = 64;
            g.font = '500 30px "Barlow Condensed", sans-serif';
            g.letterSpacing = '6px';
            g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#a9c8f5';
            g.fillText(name, 256, 34);
            const sprite = new Sprite(new SpriteMaterial({ map: new CanvasTexture(canvas), transparent: true, opacity: 0.75, depthWrite: false, sizeAttenuation: true }));
            sprite.position.copy(dirToScene(raDecToEcliptic(ra, dec))).multiplyScalar(R);
            sprite.scale.set(R * 0.28, R * 0.035, 1);
            sprite.renderOrder = -97;
            this.names.add(sprite);
        }
    }

    update(camera, dt, { milkyWay, constellations, skyGrid }, pixelRatio) {
        this.group.position.copy(camera.position);
        const u = this.milkyWay.material.uniforms, ease = Math.min(1, dt * 3);
        u.uOn.value += ((milkyWay ? 1 : 0) - u.uOn.value) * ease;
        u.uGrid.value += ((skyGrid ? 1 : 0) - u.uGrid.value) * ease;
        u.uDim.value = this.dim;
        if (!this.lines) return;
        this.stars.material.uniforms.uDim.value = this.dim;
        this.stars.material.uniforms.uPixel.value = pixelRatio;
        this.opacity += ((constellations ? 1 : 0) - this.opacity) * ease;
        this.lines.visible = this.names.visible = this.opacity > 0.01;
        if (this.lines.visible && !this.names.children.length) this.buildNames();
        this.lines.material.opacity = this.opacity * 0.5;
        for (const s of this.names.children) s.material.opacity = this.opacity * 0.7;
    }
}
