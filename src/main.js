import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import './styles/main.css';
import { App } from './app.js';
import { initSound } from './core/sound.js';
import { progress } from './render/textures.js';

const bar = document.querySelector('.loader i');
progress.onChange = ({ loaded, total }) => bar.style.setProperty('--p', total ? loaded / total : 0);

try {
    const app = new App(document.getElementById('scene'), document.getElementById('ui'));
    initSound();
    app.start();
    if (import.meta.env.DEV) window.app = app;
} catch (error) {
    console.error(error);
    document.body.classList.add('failed');
}
