import {
    AddEquation, BackSide, BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, FrontSide, Group, Matrix4, Mesh, OneFactor,
    OneMinusSrcAlphaFactor, Quaternion, ShaderMaterial, SphereGeometry, Vector3, Vector4,
} from 'three';
import { casterUniform, lights, MAX_STARS } from './lights.js';
import { blank, borrowTexture, canLoad8k, planetTexture, returnTexture } from './textures.js';
import { atmosphereFragment, cloudFragment, atmosphereVertex, planetFragment, planetVertex, ringFragment, ringVertex } from './shaders/planet.js';
import { poleFrame, spinAngle } from '../sim/orientation.js';
import { dirToScene, KM } from './space.js';
import { TAU } from '../sim/constants.js';
import { Aurora } from './aurora.js';
import { DebrisRing } from './debris.js';
import { CalmAngle } from './calm.js';
import { heat } from '../sim/birth.js';

const SPHERES = [new SphereGeometry(1, 48, 24), new SphereGeometry(1, 160, 80)];
const SHELL = new SphereGeometry(1, 96, 48);

function ringGeometry(inner, outer) {
    const SEG = 256, pos = [], idx = [];
    for (let i = 0; i <= SEG; i++) {
        const a = i / SEG * TAU;
        // slightly wider than the texture, the shader cuts the exact circle
        for (const r of [inner * 0.995, outer * 1.005]) pos.push(Math.cos(a) * r, 0, Math.sin(a) * r);
        if (i < SEG) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(idx);
    return g;
}

const q = new Quaternion(), v = new Vector3(), m = new Matrix4();

// Draws a planet, dwarf planet or moon including air, clouds and rings
export class PlanetView {
    constructor(data) {
        this.data = data;
        this.group = new Group();
        this.radius = 1; // in scene units, set by update()
        this.frame = poleFrame(data.pole ?? [0, 90]);
        this.pole = dirToScene(this.frame.pole);
        this.node = dirToScene(this.frame.node);
        this.east = dirToScene(this.frame.east);
        this.angle = 0;
        this.calm = new CalmAngle(1.2);
        this.cloudDrift = 0;
        this.casters = casterUniform();
        this.normalToWorld = new Matrix4();

        const defines = {};
        const uniforms = this.uniforms = {
            ...lights, uCasters: this.casters, uPole: { value: this.pole }, uNormalToWorld: { value: this.normalToWorld },
            uMap: { value: blank(data.color ?? '#888') }, uTint: { value: new Color(1, 1, 1) },
            uRelief: { value: data.relief ?? 0 }, uMapTexel: { value: 1 / 2048 }, uNear: { value: 0 }, uGround: { value: 0 }, uSkyLight: { value: new Vector3() }, uHaze: { value: 0 },
            uImpacts: { value: Array.from({ length: 4 }, () => new Vector4(0, 0, 0, 0)) }, uImpactAge: { value: [0, 0, 0, 0] },
        };
        if (data.tint) uniforms.uTint.value.set(data.tint);
        if (!data.map) uniforms.uTint.value.set(data.color ?? '#999');
        const load = (key, name, options) => name && planetTexture(name, options).then(t => { uniforms[key].value = t; }).catch(() => {});
        load('uMap', data.cover ?? data.map);
        if (data.normal) { defines.USE_NORMAL = 1; uniforms.uNormalMap = { value: blank('#8080ff') }; load('uNormalMap', data.normal, { srgb: false }); }
        if (data.night) { defines.USE_NIGHT = 1; uniforms.uNight = { value: blank() }; load('uNight', data.night); }
        if (data.clouds) { defines.USE_CLOUDS = 1; uniforms.uClouds = { value: blank() }; uniforms.uCloudShift = { value: 0 }; load('uClouds', data.clouds, { srgb: false, gray: true }); }
        if (data.ocean) { defines.USE_OCEAN = 1; uniforms.uOcean = { value: blank() }; load('uOcean', data.ocean, { srgb: false, gray: true }); }
        if (data.atmosphere) defines.USE_ATMOSPHERE = 1;
        if (data.born) { defines.USE_HEAT = 1; uniforms.uHeat = { value: 1 }; }
        if (data.banded) { defines.USE_BANDS = 1; uniforms.uBands = { value: data.banded }; }
        if (data.ring) {
            defines.USE_RING = 1;
            uniforms.uRing = { value: blank('rgba(0,0,0,0)') };
            uniforms.uCenter = { value: new Vector3() };
            uniforms.uRingShape = { value: new Vector4(1, 2, data.ring.opacity, 0) };
            load('uRing', data.ring.map, { repeat: false });
        }

        this.material = new ShaderMaterial({ vertexShader: planetVertex, fragmentShader: planetFragment, uniforms, defines });
        this.surface = new Mesh(SPHERES[0], this.material);
        this.group.add(this.surface);
        this.stretch = new Vector3(...(data.stretch ?? [1, 1 - (data.flattening ?? 0), 1]));

        if (data.atmosphere) this.addAtmosphere(data.atmosphere);
        if (data.ring) this.addRing(data.ring);
        if (data.aurora) { this.aurora = new Aurora(data.aurora); this.group.add(this.aurora); }
    }

    addAtmosphere({ height, color, density }) {
        this.airTop = 1 + height;
        this.air = new Mesh(SHELL, new ShaderMaterial({
            vertexShader: atmosphereVertex, fragmentShader: atmosphereFragment, transparent: true, depthWrite: false,
            blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
            uniforms: {
                uCam: { value: new Vector3() }, uColor: { value: new Vector3(...color) }, uTop: { value: this.airTop }, uDensity: { value: density },
                uAmbient: lights.uAmbient, uCount: lights.uStarCount, uSun: { value: Array.from({ length: MAX_STARS }, () => new Vector3()) },
                uSunColor: lights.uStarColors, uSunVisible: { value: [1, 1, 1, 1] },
            },
        }));
        // the shader works on the unit sphere, the mesh has to be as large as the air
        this.air.geometry = SHELL.clone().scale(this.airTop * 1.002, this.airTop * 1.002, this.airTop * 1.002);
        this.air.renderOrder = 3;
        this.group.add(this.air);
    }

    addRing({ inner, outer, opacity }) {
        this.ring = new Mesh(ringGeometry(inner, outer), new ShaderMaterial({
            vertexShader: ringVertex, fragmentShader: ringFragment, transparent: true, depthWrite: false, side: DoubleSide,
            uniforms: {
                ...lights, uCasters: this.casters, uMap: this.uniforms.uRing, uCenter: this.uniforms.uCenter, uPole: { value: this.pole },
                uTint: { value: new Color(this.data.ring.tint ?? '#fff') }, uShape: { value: new Vector4(inner, outer, opacity, 0) },
                uPlanetRadius: { value: 1 }, uNear: { value: 0 },
            },
        }));
        if (this.data.id !== 'saturn') this.ring.material.uniforms.uTint.value.setScalar(3.5);
        this.ring.renderOrder = 2;
        this.group.add(this.ring);
    }

    spin(t, dtReal) {
        const spin = this.data.spin ?? [0, 100];
        const change = spin[1] / 360 * TAU * (t - (this.lastT ?? t));
        this.lastT = t;
        this.angle = this.calm.update(spinAngle(spin, t), change, dtReal);
    }

    // moons: the prime meridian always looks at the planet
    faceTowards(direction) {
        this.lockedTo = true;
        const x = v.copy(direction).addScaledVector(this.pole, -direction.dot(this.pole)).normalize();
        const z = new Vector3().crossVectors(x, this.pole);
        m.makeBasis(x, this.pole, z);
        this.surface.quaternion.setFromRotationMatrix(m);
    }

    setPole(pole) { this.pole.copy(pole); }

    update({ position, scale, grown, t, dtReal, flow = dtReal, camera, pixelSize, pixelRatio, height }) {
        const r = this.radius = this.data.radius * KM * scale;
        this.group.position.copy(position);
        if (!this.lockedTo) {
            this.spin(t, dtReal);
            const c = Math.cos(this.angle), s = Math.sin(this.angle);
            const x = v.copy(this.node).multiplyScalar(c).addScaledVector(this.east, s);
            const z = new Vector3().crossVectors(x, this.pole);
            m.makeBasis(x, this.pole, z);
            this.surface.quaternion.setFromRotationMatrix(m);
        }
        this.surface.scale.copy(this.stretch).multiplyScalar(r);
        // normals of a stretched sphere use the inverse scale
        this.normalToWorld.makeRotationFromQuaternion(this.surface.quaternion)
            .scale(v.set(1 / this.stretch.x, 1 / this.stretch.y, 1 / this.stretch.z));

        const pixels = r / pixelSize;
        const distance = camera.position.distanceTo(position) - r;
        this.surface.geometry = SPHERES[pixels > 60 ? 1 : 0];
        this.group.visible = pixels > 0.15;
        if (this.standing) {
            this.uniforms.uGround.value = 1 / (r * 0.012);
            if (this.ceiling) { this.ceiling.quaternion.copy(this.surface.quaternion); this.ceiling.scale.copy(this.surface.scale).multiplyScalar(1.0085); }
            this.group.visible = true; this.surface.geometry = SPHERES[1];
        }
        this.uniforms.uNear.value = this.standing ? 1 : Math.min(1, Math.max(0, 1 - distance / (r * 0.9)));
        if (this.uniforms.uCloudShift) {
            this.cloudDrift += dtReal * 0.00035;
            this.uniforms.uCloudShift.value = this.cloudDrift % 1;
        }

        for (let i = 0; i < 4; i++) this.uniforms.uImpactAge.value[i] += dtReal;
        if (this.aurora) { this.aurora.visible = pixels > 12; this.aurora.update(this.surface, position, this.standing); }
        if (this.debris) { this.debris.visible = pixels > 1; this.debris.update(flow, r, { pixelRatio: pixelRatio ?? 1, height: height ?? 800, planetRadius: this.data.radius * (grown ?? 1) }); }
        if (this.uniforms.uHeat) this.uniforms.uHeat.value = heat(this.data.born.age);
        if (this.air) {
            this.air.visible = pixels > 2;
            if (this.air.visible) {
                this.air.quaternion.copy(this.surface.quaternion);
                this.air.scale.copy(this.surface.scale);
                q.copy(this.air.quaternion).invert();
                const u = this.air.material.uniforms;
                const local = p => p.sub(position).applyQuaternion(q).divide(this.air.scale);
                local(u.uCam.value.copy(camera.position));
                for (let i = 0; i < lights.uStarCount.value; i++) {
                    const s = lights.uStars.value[i];
                    local(u.uSun.value[i].set(s.x, s.y, s.z)).normalize();
                }
                // seen from inside the shell only its back is in front of the camera
                const inside = u.uCam.value.length() < this.airTop * 1.01;
                this.air.material.side = inside ? BackSide : FrontSide;
                // standing on the ground, hills have to cover the sky
                this.air.material.depthTest = !inside || !!this.standing;
            }
        }
        if (this.ring) {
            this.uniforms.uCenter.value.copy(position);
            const { inner, outer, opacity } = this.data.ring;
            this.uniforms.uRingShape.value.set(inner * r, outer * r, opacity, 0);
            this.ring.visible = pixels > 1;
            q.setFromUnitVectors(v.set(0, 1, 0), this.pole);
            this.ring.quaternion.copy(q);
            this.ring.scale.setScalar(r);
            const u = this.ring.material.uniforms;
            u.uPlanetRadius.value = r * 0.97;
            const height = Math.abs(v.copy(camera.position).sub(position).dot(this.pole)) / r;
            u.uNear.value = Math.min(1, Math.max(0, 1 - height / 0.25)) * (distance < r * 2 ? 1 : 0);
        }
    }

    makeCeiling() {
        const c = new Mesh(SPHERES[1], new ShaderMaterial({ vertexShader: planetVertex, fragmentShader: cloudFragment, uniforms: this.uniforms, transparent: true, depthWrite: false, side: DoubleSide }));
        c.renderOrder = 4;
        return c;
    }

    // switches between the view from space and the view from the ground
    stand(on) {
        this.standing = on;
        const { relief = 0, banded, cover, map } = this.data;
        this.uniforms.uRelief.value = on && !banded ? Math.max(0.5, relief) : relief;
        // below the clouds of Venus lies another map
        if (cover) planetTexture(on ? map : cover).then(t => { if (this.standing === on) this.uniforms.uMap.value = t; }).catch(() => {});
        if (!on) { this.uniforms.uGround.value = 0; this.ceiling?.removeFromParent(); this.ceiling?.material.dispose(); this.ceiling = null; return; }
        if (!this.uniforms.uClouds) return;
        this.ceiling = this.makeCeiling();
        this.group.add(this.ceiling);
    }

    // something hit this body. direction: from the centre to the impact, size: share of the radius
    hit(direction, size, by) {
        this.struck = by;
        const u = this.uniforms, i = this.hits = ((this.hits ?? -1) + 1) % 4, local = direction.clone().applyQuaternion(q.copy(this.surface.quaternion).invert()).normalize();
        u.uImpacts.value[i].set(local.x, local.y, local.z, Math.min(1.1, Math.max(0.12, size)));
        u.uImpactAge.value[i] = 0;
        if (size < 0.2) return;
        this.debris?.dispose();
        this.debris = new DebrisRing(direction);
        this.group.add(this.debris);
    }

    // the impact never happened, somebody went back in time
    heal(struck) {
        if (this.struck === struck) return;
        this.struck = struck;
        this.debris?.dispose(); this.debris = null;
        for (const i of this.uniforms.uImpacts.value) i.set(0, 0, 0, 0);
    }

    setCasters(list) {
        const slots = this.casters.value;
        for (let i = 0; i < slots.length; i++) {
            const c = list[i];
            if (c) slots[i].set(c.position.x, c.position.y, c.position.z, c.radius); else slots[i].w = 0;
        }
    }

    // swaps in the 8k maps while you look at this body and frees them afterwards
    async setDetail(high) {
        const d = this.data;
        if (!d.hi || !canLoad8k() || !!this.high === high) return;
        this.high = high;
        const maps = [['uMap', d.map, {}], ['uNight', d.night, {}], ['uClouds', d.clouds, { srgb: false, gray: true }]].filter(([, n]) => n && !(d.cover && n === d.map));
        for (const [key, name, options] of maps) {
            const texture = await (high ? borrowTexture(`hi/${name}`, options) : planetTexture(name, options)).catch(() => null);
            // you may have looked away while it was loading
            if (texture && this.high === high) {
                this.uniforms[key].value = texture;
                if (key === 'uMap') this.uniforms.uMapTexel.value = high ? 1 / 5000 : 1 / 2048;
            }
            if (!high) returnTexture(`hi/${name}`);
        }
    }

    dispose() {
        this.setDetail(false);
        this.group.removeFromParent();
        this.material.dispose();
        this.air?.material.dispose();
        this.aurora?.material.dispose();
        this.debris?.dispose();
        this.ring?.material.dispose();
        this.ring?.geometry.dispose();
    }
}
