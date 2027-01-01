import { App } from './app.js';

const app = new App(document.getElementById('scene'));
app.start();
if (import.meta.env.DEV) window.app = app;
