import './auth.css';
import { registerAccount, loginAccount, loginWithGoogleSimulated } from '../../services/api/authService.js';
import { authStore } from '../../stores/auth/authStore.js';

const GOOGLE_ACCOUNTS = [
  { name: 'Dra. Ana Ribeiro', email: 'ana.ribeiro@gmail.com' },
  { name: 'Dr. Miguel Santos', email: 'miguel.santos@gmail.com' },
];

export default function renderAuth(rootElement) {
  let mode = 'login';

  rootElement.innerHTML = `
    <div class="auth-page">
      <div class="auth-hero-glow" aria-hidden="true"></div>
      <section class="auth-card">
        <div class="auth-logo"><img src="/criza-logo.png" alt="Logótipo CRIZA" /></div>
        <h1>Bem-vindo ao CRIZA AI</h1>
        <p class="auth-subtitle">A sua plataforma médica inteligente para estudar, praticar e evoluir.</p>

        <div class="auth-tabs" role="tablist">
          <button type="button" class="is-active" data-auth-tab="login" role="tab" aria-selected="true">Entrar</button>
          <button type="button" data-auth-tab="register" role="tab" aria-selected="false">Criar Conta</button>
        </div>

        <button type="button" class="auth-google" data-google-open>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.4Z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1a5.9 5.9 0 0 1-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.4 14A6 6 0 0 1 6.1 12c0-.7.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2L6.4 14Z"/><path fill="#EA4335" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.8-2.8A10 10 0 0 0 3.1 7.4L6.4 10A5.9 5.9 0 0 1 12 6Z"/></svg>
          Continuar com Google
        </button>

        <div class="auth-divider"><span>ou continuar com email</span></div>

        <form class="auth-form" data-auth-form>
          <label data-name-field hidden>Nome completo<input type="text" name="name" autocomplete="name" placeholder="Nome completo" /></label>
          <label>Email<input type="email" name="email" autocomplete="email" placeholder="nome@instituicao.edu" required /></label>
          <label>Palavra-passe<input type="password" name="password" autocomplete="current-password" placeholder="Mínimo 6 caracteres" required minlength="6" /></label>
          <p class="auth-error" data-auth-error hidden></p>
          <button class="auth-submit" type="submit" data-auth-submit>Entrar</button>
        </form>
      </section>

      <div class="auth-modal" data-google-modal hidden>
        <div class="auth-modal__backdrop" data-google-close></div>
        <div class="auth-modal__dialog">
          <header><div><small>Google</small><h2>Escolha uma conta</h2></div><button type="button" data-google-close aria-label="Fechar">×</button></header>
          <p>Selecione uma conta de exemplo ou introduza o seu nome e email Google.</p>
          <div class="auth-google-list">
            ${GOOGLE_ACCOUNTS.map((account, index) => `
              <button type="button" data-google-account="${index}">
                <span class="auth-google-list__avatar">${escapeHtml(account.name[0])}</span>
                <span><strong>${escapeHtml(account.name)}</strong><small>${escapeHtml(account.email)}</small></span>
              </button>`).join('')}
          </div>
          <div class="auth-google-custom">
            <input type="text" data-google-name placeholder="Nome (opcional)" />
            <input type="email" data-google-email placeholder="email@gmail.com" />
            <button type="button" class="auth-submit" data-google-custom-submit>Continuar</button>
          </div>
        </div>
      </div>
    </div>`;

  const form = rootElement.querySelector('[data-auth-form]');
  const nameField = rootElement.querySelector('[data-name-field]');
  const submit = rootElement.querySelector('[data-auth-submit]');
  const errorElement = rootElement.querySelector('[data-auth-error]');
  const googleModal = rootElement.querySelector('[data-google-modal]');

  function escapeHtml(value) {
    return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  }

  function navigate(path) {
    const router = window.criza?.router;
    if (router && typeof router.navigate === 'function') router.navigate(path);
    else window.location.href = path;
  }

  function startSession(response) {
    authStore.setSession({
      accessToken: response.access_token,
      user: { id: response.user_id, email: response.email, name: response.name },
    });
    navigate(response.user?.onboarding?.completed ? '/' : '/onboarding');
  }

  function syncMode() {
    const registration = mode === 'register';
    nameField.hidden = !registration;
    nameField.querySelector('input').required = registration;
    submit.textContent = registration ? 'Criar Conta' : 'Entrar';
    rootElement.querySelectorAll('[data-auth-tab]').forEach((button) => {
      const active = button.dataset.authTab === mode;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
    });
    errorElement.hidden = true;
  }

  rootElement.querySelectorAll('[data-auth-tab]').forEach((button) => {
    button.addEventListener('click', () => { mode = button.dataset.authTab; syncMode(); });
  });
  syncMode();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const payload = {
      name: String(data.get('name') || '').trim(),
      email: String(data.get('email') || '').trim(),
      password: String(data.get('password') || ''),
    };
    submit.disabled = true;
    submit.textContent = mode === 'register' ? 'A criar conta...' : 'A entrar...';
    errorElement.hidden = true;
    try {
      const response = mode === 'register' ? await registerAccount(payload) : await loginAccount(payload);
      startSession(response);
    } catch (error) {
      errorElement.textContent = error?.message || 'Não foi possível continuar.';
      errorElement.hidden = false;
    } finally {
      submit.disabled = false;
      syncMode();
    }
  });

  rootElement.querySelector('[data-google-open]').addEventListener('click', () => { googleModal.hidden = false; });
  rootElement.querySelectorAll('[data-google-close]').forEach((button) => button.addEventListener('click', () => { googleModal.hidden = true; }));
  rootElement.querySelectorAll('[data-google-account]').forEach((button) => {
    button.addEventListener('click', async () => {
      const account = GOOGLE_ACCOUNTS[Number(button.dataset.googleAccount)];
      const response = await loginWithGoogleSimulated(account);
      startSession(response);
    });
  });
  rootElement.querySelector('[data-google-custom-submit]').addEventListener('click', async () => {
    const name = rootElement.querySelector('[data-google-name]').value.trim();
    const email = rootElement.querySelector('[data-google-email]').value.trim();
    if (!email) return;
    const response = await loginWithGoogleSimulated({ name, email });
    startSession(response);
  });
}
