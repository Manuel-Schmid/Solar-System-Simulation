import { HalfFloatType, NoToneMapping, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { BloomEffect, EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
import { settings, watch } from '../core/store.js';
import { screen } from './orbit.js';
import { initTextures } from './textures.js';

const LEVELS = { low: { ratio: 0.75, samples: 0 }, medium: { ratio: 1, samples: 2 }, high: { ratio: 1.5, samples: 4 }, ultra: { ratio: 2, samples: 4 } };

export class Engine {
    constructor(container) {
        this.renderer = new WebGLRenderer({ antialias: false, stencil: false, depth: false, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
        this.renderer.toneMapping = NoToneMapping;
        this.canvas = this.renderer.domElement;
        this.canvas.setAttribute('aria-label', 'Solar system, drag to look around');
        container.append(this.canvas);
        initTextures(this.renderer);

        this.scene = new Scene();
        this.camera = new PerspectiveCamera(45, 1, 0.01, 1e6);
        this.pixelRatio = 1;
        this.auto = 1;
        this.slow = this.fast = 0;

        this.composer = new EffectComposer(this.renderer, { frameBufferType: HalfFloatType, multisampling: 4 });
        this.pass = new RenderPass(this.scene, this.camera);
        this.composer.addPass(this.pass);
        this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.9, luminanceSmoothing: 0.4, intensity: 0.9, radius: 0.72, levels: 7 });
        this.tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
        this.composer.addPass(new EffectPass(this.camera, this.bloom, this.tone, new VignetteEffect({ offset: 0.22, darkness: 0.5 })));

        watch('quality', () => { this.auto = 1; this.resize(); }, false);
        watch('bloom', on => { this.bloom.blendMode.opacity.value = on ? 1 : 0.0; });
        addEventListener('resize', () => this.resize());
        // happens when the graphics driver restarts
        this.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); document.body.classList.add('lost'); });
        this.resize();
    }

    // other modes bring their own scene, null goes back to the solar system
    show(scene, camera) {
        this.pass.mainScene = scene ?? this.scene;
        this.pass.mainCamera = camera ?? this.camera;
    }

    // builds all shaders while the loading screen is up, otherwise the first look at every planet would stutter
    async warmUp() {
        const { renderer } = this, old = renderer.getRenderTarget();
        renderer.setRenderTarget(this.composer.inputBuffer); // shaders depend on where they draw to
        const done = renderer.compileAsync(this.scene, this.camera);
        renderer.setRenderTarget(old);
        await done;
    }

    get level() { return LEVELS[settings.quality] ?? { ratio: 2, samples: 4 }; }

    resize() {
        const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
        this.pixelRatio = Math.min(devicePixelRatio, this.level.ratio) * (settings.quality === 'auto' ? this.auto : 1);
        this.renderer.setPixelRatio(this.pixelRatio);
        this.composer.setSize(w, h);
        const samples = settings.quality === 'auto' && this.auto < 0.8 ? 2 : this.level.samples;
        if (this.composer.multisampling !== samples) this.composer.multisampling = samples;
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.width = w; this.height = h;
        screen.value.set(w, h);
    }

    // size of a pixel at distance 1
    get pixelAngle() { return 2 * Math.tan(this.camera.fov * Math.PI / 360) / this.height; }

    // in automatic mode the resolution drops until the picture is fluid, and comes back when there is room
    adapt(dt) {
        if (settings.quality !== 'auto' || document.hidden || dt > 0.25) return;
        if (dt > 1 / 42) { this.slow += dt; this.fast = 0; } else { this.slow = Math.max(0, this.slow - dt); this.fast += dt; }
        if (this.slow > 1.2 && this.auto > 0.45) { this.auto = Math.max(0.45, this.auto * 0.82); this.slow = 0; this.ceiling = this.auto * 1.1; this.resize(); }
        else if (this.fast > 12 && this.auto < Math.min(1, this.ceiling ?? 1)) { this.auto = Math.min(1, this.auto * 1.1); this.fast = 0; this.resize(); }
    }

    render(dt) { this.composer.render(dt); }

    screenshot() {
        this.render(0);
        return new Promise(r => this.canvas.toBlob(r, 'image/png'));
    }
}
