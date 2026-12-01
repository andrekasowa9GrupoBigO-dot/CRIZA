import { routes, routeAliases } from './routes.js';
import { renderMainLayout } from '../layouts/MainLayout/index.js';
import { renderAuthLayout } from '../layouts/AuthLayout/index.js';
import { getCurrentUser } from '../services/api/authService.js';

export class NativeRouter {
  constructor(rootElement) {
    this.rootElement = rootElement;
    this.currentPath = null;
  }

  normalizePath(pathname) {
    const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
    return routeAliases[normalized] || normalized;
  }

  navigate(path, { replace = false } = {}) {
    const target = this.normalizePath(path);
    if (replace) history.replaceState({}, '', target);
    else history.pushState({}, '', target);
    this.render(target);
  }

  async render(pathname = window.location.pathname) {
    const path = this.normalizePath(pathname);
    if (path !== pathname) history.replaceState({}, '', path);

    const user = getCurrentUser();
    const authPaths = ['/auth', '/login', '/register'];
    const isPublicPath = path === '/' || path === '/landing' || authPaths.includes(path);

    if (!user && !isPublicPath) {
      history.replaceState({}, '', '/auth');
      return this.render('/auth');
    }
    if (user && !user.onboarding?.completed && path !== '/onboarding' && path !== '/landing') {
      history.replaceState({}, '', '/onboarding');
      return this.render('/onboarding');
    }
    if (user?.onboarding?.completed && authPaths.includes(path)) {
      history.replaceState({}, '', '/');
      return this.render('/');
    }

    this.currentPath = path;
    const effectivePath = !user && path === '/' ? '/landing' : path;
    const route = routes[effectivePath];

    if (!route) {
      document.title = '404 — CRIZA';
      this.rootElement.innerHTML = `
        <main class="container p-8">
          <section class="card p-8">
            <h1>404</h1>
            <p class="mt-4">Página não encontrada.</p>
            <button class="button button-accent mt-6" data-route="/dashboard">Voltar ao painel</button>
          </section>
        </main>`;
      this.bindLinks();
      return;
    }

    document.title = effectivePath === '/landing' ? route.title : `${route.title} — CRIZA`;

    try {
      const module = await route.loader();
      const renderPage = module.default || module.render;
      if (typeof renderPage !== 'function') throw new Error('Vista sem função de renderização');

      const pageRoot = document.createElement('div');
      renderPage(pageRoot);

      if (route.layout === 'AuthLayout') {
        renderAuthLayout(this.rootElement, pageRoot);
      } else if (route.layout === 'OnboardingLayout' || route.layout === 'LandingLayout') {
        this.rootElement.innerHTML = '';
        this.rootElement.append(pageRoot);
      } else {
        renderMainLayout(this.rootElement, this, pageRoot);
      }
    } catch (error) {
      console.error('[Router] Falha ao carregar a vista:', route.title, error);
      this.rootElement.innerHTML = `
        <main class="container p-8">
          <section class="card p-8">
            <h1>${route.title}</h1>
            <p class="mt-4">Não foi possível carregar esta vista.</p>
            <button class="button mt-6" data-route="/dashboard">Voltar ao painel</button>
          </section>
        </main>`;
    }

    this.bindLinks();
  }

  bindLinks() {
    this.rootElement.querySelectorAll('[data-route]').forEach((element) => {
      if (element.dataset.routerBound) return;
      element.dataset.routerBound = 'true';
      element.addEventListener('click', (event) => {
        event.preventDefault();
        this.navigate(element.dataset.route);
      });
    });
  }

  start() {
    window.addEventListener('popstate', () => this.render(window.location.pathname));
    document.addEventListener('click', (event) => {
      const link = event.target.closest('a[data-route]');
      if (!link) return;
      event.preventDefault();
      this.navigate(link.dataset.route);
    });
    this.render();
  }
}

export function createRouter(rootElement) {
  return new NativeRouter(rootElement);
}
