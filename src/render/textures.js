import { CanvasTexture, LinearMipmapLinearFilter, NoColorSpace, RedFormat, RepeatWrapping, SRGBColorSpace, Texture } from 'three';
import { settings } from '../core/store.js';

// Images are decoded off the main thread, so a 8k texture does not freeze the picture.
const cache = new Map();
let maxAnisotropy = 8, maxSize = 8192;
export const progress = { loaded: 0, total: 0, onChange: null };

export function initTextures(renderer) {
    maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    maxSize = renderer.capabilities.maxTextureSize;
}

const placeholder = new Map();
export function blank(color = '#000') {
    if (!placeholder.has(color)) {
        const c = document.createElement('canvas');
        c.width = c.height = 2;
        const g = c.getContext('2d');
        g.fillStyle = color;
        g.fillRect(0, 0, 2, 2);
        placeholder.set(color, new CanvasTexture(c));
    }
    return placeholder.get(color);
}

export function loadTexture(path, { srgb = true, repeat = true, gray = false } = {}) {
    if (cache.has(path)) return cache.get(path);
    progress.total++;
    const job = (async () => {
        const response = await fetch(`${import.meta.env.BASE_URL}${path}`);
        if (!response.ok) throw new Error(`${path}: ${response.status}`);
        const blob = await response.blob();
        let image, flipped = true;
        try { image = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch {
            // older browsers do not know the options
            image = new Image();
            image.src = URL.createObjectURL(blob);
            await image.decode();
            flipped = false;
        }
        const texture = new Texture(image);
        texture.flipY = !flipped;
        texture.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
        if (gray) texture.format = RedFormat; // a quarter of the memory
        if (repeat) texture.wrapS = RepeatWrapping;
        texture.minFilter = LinearMipmapLinearFilter;
        texture.anisotropy = maxAnisotropy;
        texture.needsUpdate = true;
        // the pixels live on the graphics card after the upload, no need to keep a copy
        texture.onUpdate = () => { image.close?.(); if (!flipped) URL.revokeObjectURL(image.src); texture.onUpdate = null; };
        return texture;
    })();
    job.catch(error => { cache.delete(path); console.warn('texture failed', error); })
        .finally(() => { progress.loaded++; progress.onChange?.(progress); });
    cache.set(path, job);
    return job;
}

export const planetTexture = (name, options) => loadTexture(`textures/${name}.webp`, options);
// a 8k map takes 170 MB of graphics memory. phones close the page when that gets too much
const small = globalThis.matchMedia?.('(pointer: coarse)').matches || (navigator.deviceMemory ?? 8) < 4;
export const canLoad8k = () => maxSize >= 8192 && (!small || settings.quality === 'ultra');

// large maps are counted, because the main view and the size comparison may show the same one
const users = new Map();
export function borrowTexture(name, options) {
    const path = `textures/${name}.webp`;
    users.set(path, (users.get(path) ?? 0) + 1);
    return loadTexture(path, options);
}

export async function returnTexture(name) {
    const path = `textures/${name}.webp`, left = (users.get(path) ?? 0) - 1;
    if (left < 0) return;
    users.set(path, left);
    if (left > 0) return;
    const job = cache.get(path);
    cache.delete(path);
    (await job?.catch(() => null))?.dispose();
}
