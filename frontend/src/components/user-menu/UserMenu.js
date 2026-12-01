import './user-menu.css';
import { authStore } from '../../stores/auth/authStore.js';
import { logout } from '../../services/api/authService.js';

const SILHOUETTE = `<svg class="user-menu__silhouette" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="4"/><path d="M4.5 21c0-4.3 3.2-7 7.5-7s7.5 2.7 7.5 7"/></svg>`;

function nameFor(user) {
  return String(user?.name || user?.email || 'Utilizador CRIZA').trim();
}

function readProfile() {
  try { return JSON.parse(localStorage.getItem('criza_profile') || '{}'); } catch (_) { return {}; }
}

export function renderUserMenu(rootElement, router) {
  rootElement.innerHTML = `
    <div class="user-menu" data-user-menu>
      <button type="button" class="user-menu__trigger" data-user-trigger aria-expanded="false" aria-label="Abrir menu da conta">
        <span class="user-menu__avatar" data-user-avatar>${SILHOUETTE}<img class="user-menu__photo" data-user-photo alt="Foto de perfil" hidden /></span>
      </button>
      <div class="user-menu__dropdown" data-user-dropdown hidden>
        <header class="user-menu__head">
          <span class="user-menu__head-avatar" data-drop-avatar>${SILHOUETTE}<img class="user-menu__photo" data-drop-photo alt="Foto de perfil" hidden /></span>
          <div><strong data-drop-name>Utilizador CRIZA</strong><small data-drop-course>Estudante de Medicina</small></div>
        </header>
        <button type="button" data-user-route="/profile">Meu Perfil</button>
        <button type="button" data-user-route="/onboarding">Personalizar Estudo (Onboarding)</button>
        <button type="button" data-user-accounts>Criar Conta / Entrar</button>
        <button type="button" data-user-route="/settings">Definições</button>
        <button type="button" class="is-danger" data-user-logout>Terminar Sessão</button>
      </div>
    </div>`;

  const menu = rootElement.querySelector('[data-user-menu]');
  const trigger = rootElement.querySelector('[data-user-trigger]');
  const dropdown = rootElement.querySelector('[data-user-dropdown]');
  const abort = new AbortController();

  const applyAvatar = (host, photo, avatarUrl) => {
    const silhouette = host.querySelector('.user-menu__silhouette');
    if (avatarUrl) {
      photo.src = avatarUrl;
      photo.hidden = false;
      silhouette.hidden = true;
    } else {
      photo.removeAttribute('src');
      photo.hidden = true;
      silhouette.hidden = false;
    }
  };

  const sync = () => {
    const user = authStore.getState().user || {};
    const profile = readProfile();
    const course = [profile.academicLevel, profile.focusArea].filter(Boolean).join(' • ') || 'Estudante de Medicina';
    rootElement.querySelector('[data-drop-name]').textContent = nameFor(user);
    rootElement.querySelector('[data-drop-course]').textContent = course;
    const avatarUrl = profile.avatarUrl || user.avatarUrl || '';
    applyAvatar(rootElement.querySelector('[data-user-avatar]'), rootElement.querySelector('[data-user-photo]'), avatarUrl);
    applyAvatar(rootElement.querySelector('[data-drop-avatar]'), rootElement.querySelector('[data-drop-photo]'), avatarUrl);
  };

  const setOpen = (open) => {
    dropdown.hidden = !open;
    trigger.setAttribute('aria-expanded', String(Boolean(open)));
  };

  const navigate = (path) => {
    if (router && typeof router.navigate === 'function') router.navigate(path);
    else window.location.href = path;
  };

  trigger.addEventListener('click', () => setOpen(dropdown.hidden));
  rootElement.querySelectorAll('[data-user-route]').forEach((button) => {
    button.addEventListener('click', () => { setOpen(false); navigate(button.dataset.userRoute); });
  });
  rootElement.querySelector('[data-user-accounts]').addEventListener('click', () => {
    setOpen(false);
    try { sessionStorage.setItem('criza.profile.section', 'accounts'); } catch (_) {}
    navigate('/profile');
  });
  rootElement.querySelector('[data-user-logout]').addEventListener('click', async () => {
    const token = authStore.getState().accessToken;
    if (token) { try { await logout(token); } catch (_) {} }
    authStore.clearSession();
    window.dispatchEvent(new CustomEvent('criza:user-changed'));
    setOpen(false);
    navigate('/login');
  });
  document.addEventListener('pointerdown', (event) => {
    if (!menu.contains(event.target)) setOpen(false);
  }, { signal: abort.signal });
  window.addEventListener('criza:user-changed', sync, { signal: abort.signal });
  authStore.subscribe(sync);
  sync();

  return () => abort.abort();
}
