import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';
import { applyLang } from './lib/i18n';
import { registerServiceWorker } from './lib/pwa';

await applyLang();
const app = mount(App, { target: document.getElementById('app')! });
registerServiceWorker();
export default app;
