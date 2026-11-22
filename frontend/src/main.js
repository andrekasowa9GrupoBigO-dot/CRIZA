import './styles/main.css';
import { themeStore } from './stores/theme/themeStore.js';
import { appStore } from './stores/application/appStore.js';
import { createRouter } from './router/router.js';

const app = document.querySelector('#app');

themeStore.initialize();

const router = createRouter(app);
router.start();

window.criza = Object.freeze({ themeStore, appStore, router });
