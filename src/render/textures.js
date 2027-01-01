import { CanvasTexture, LinearMipmapLinearFilter, NoColorSpace, RedFormat, RepeatWrapping, SRGBColorSpace, Texture } from 'three';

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
        const image = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        const texture = new Texture(image);
        texture.flipY = false;
        texture.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
        if (gray) texture.format = RedFormat; // a quarter of the memory
        if (repeat) texture.wrapS = RepeatWrapping;
        texture.minFilter = LinearMipmapLinearFilter;
        texture.anisotropy = maxAnisotropy;
        texture.needsUpdate = true;
        // the pixels live on the graphics card after the upload, no need to keep a copy
        texture.onUpdate = () => { image.close(); texture.onUpdate = null; };
        return texture;
    })();
    job.catch(error => { cache.delete(path); console.warn('texture failed', error); })
        .finally(() => { progress.loaded++; progress.onChange?.(progress); });
    cache.set(path, job);
    return job;
}

export const planetTexture = (name, options) => loadTexture(`textures/${name}.webp`, options);
export const canLoad8k = () => maxSize >= 8192;

export async function dropTexture(path) {
    const job = cache.get(path);
    cache.delete(path);
    (await job?.catch(() => null))?.dispose();
}
