import './profile.css';
import { authStore } from '../../stores/auth/authStore.js';
import { login, registerAccount, getCurrentStoredUser, getDisplayName, logout } from '../../services/api/authService.js';
import { AGENT_OPTIONS, MASTER_AGENT_LABEL, clearSelectedAgent, getSelectedAgent, setSelectedAgent } from '../../stores/agent/agentSelectionStore.js';
import { voiceStore } from '../../stores/voice/voiceStore.js';

const PROFILE_KEY = 'criza_profile';
const ACCOUNTS_KEY = 'criza_accounts';
const ACADEMIC_LEVELS = ['Estudante de Medicina', 'Interno', 'Médico', 'Enfermeiro', 'Investigador'];
const FOCUS_AREAS = ['Cardiologia', 'Pneumologia', 'Neurologia', 'Obstetrícia', 'Farmacologia', 'Patologia', 'Raciocínio Clínico', 'Geral'];

const AVATAR_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="4"/><path d="M4.5 21c0-4.3 3.2-7 7.5-7s7.5 2.7 7.5 7"/></svg>`;

function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; } catch (_) { return fallback; }
}

function writeJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function nameFor(user) {
  return String(user?.name || user?.email || 'Utilizador CRIZA').trim();
}

export default function renderProfile(rootElement) {
  let profile = readJson(PROFILE_KEY, {
    academicLevel: 'Estudante de Medicina',
    focusArea: 'Geral',
    institution: '',
    avatarUrl: '',
  });
  let accounts = readJson(ACCOUNTS_KEY, []);
  let authMode = 'login';

  function navigate(path) {
    const router = window.criza?.router;
    if (router && typeof router.navigate === 'function') router.navigate(path);
    else window.location.href = path;
  }

  function avatarMarkup(sizeClass = '') {
    return profile.avatarUrl
      ? `<img class="prf-avatar-photo ${sizeClass}" src="${escapeHtml(profile.avatarUrl)}" alt="Foto de perfil" />`
      : `<span class="prf-avatar-icon ${sizeClass}">${AVATAR_SVG}</span>`;
  }

  function render() {
    const state = authStore.getState();
    const user = state.user || {};
    const voice = voiceStore.getState();
    const selectedAgent = getSelectedAgent();
    const stored = getCurrentStoredUser();
    const onboarding = stored.onboarding;
    const structured = onboarding.structuredProfile;
    const course = [profile.academicLevel, profile.focusArea].filter(Boolean).join(' • ');

    rootElement.innerHTML = `
      <div class="page prf-page">
        <header class="prf-hero">
          <svg class="prf-hero__ecg" viewBox="0 0 420 44" preserveAspectRatio="none" aria-hidden="true"><path d="M0 24h48l8-2 6-12 8 24 7-17 6 7h52l8-2 6-10 8 22 7-11 6 5h72l8-2 6-13 8 25 7-17 6 7h50" fill="none" stroke="#14b8a6" stroke-width="1.8" stroke-linejoin="round"/></svg>
          <div class="prf-hero__content">
            <p class="prf-hero__pill">● Espaço Pessoal CRIZA</p>
            <h1>Olá, ${escapeHtml(getDisplayName())}!</h1>
            <p class="prf-hero__subtitle">O seu espaço de identidade, acesso e personalização do estudo.</p>
          </div>
          <div class="prf-hero__visual">
            <div class="prf-hero__logo"><img src="/criza-logo.png" alt="Logótipo CRIZA" /></div>
            <p>ESTUDE <span>•</span> APRENDA <span>•</span> EVOLUA COM CRIZA</p>
          </div>
        </header>

        <div class="prf-grid">
          <section class="prf-column">
            <article class="prf-card prf-card--compact">
              <header class="prf-card__head"><h2>Meu Perfil</h2><button type="button" class="prf-link" data-edit-profile>Editar Perfil</button></header>
              <div class="prf-identity">
                <div class="prf-photo">${avatarMarkup()}<button type="button" class="prf-photo__edit" data-upload-avatar aria-label="Carregar foto">✎</button><input type="file" accept="image/*" hidden data-avatar-input /></div>
                <div class="prf-identity__text">
                  <strong>${escapeHtml(getDisplayName())}</strong>
                  <span>${escapeHtml(course || 'Estudante de Medicina')}</span>
                  <small>${escapeHtml(profile.institution || 'Instituição não informada')}</small>
                  <small>${escapeHtml(user.email || 'convidado@criza.ai')}</small>
                </div>
              </div>
            </article>

            <article class="prf-card prf-card--compact" id="profile-accounts">
              <header class="prf-card__head"><h2>Contas &amp; Acesso Web</h2></header>
              <div class="prf-account-actions">
                <button type="button" class="prf-submit" data-auth-open="register">+ Criar Nova Conta</button>
                <button type="button" class="prf-secondary" data-auth-open="login">Entrar na Conta</button>
              </div>
              <div class="prf-accounts-row">
                ${accounts.length ? accounts.map((account, index) => `
                  <button type="button" class="prf-account-chip" data-switch-account="${index}">
                    <span class="prf-account-chip__avatar">${escapeHtml(String(account.user?.name || 'U')[0].toUpperCase())}</span>
                    <span>${escapeHtml(nameFor(account.user))}</span>
                  </button>`).join('') : '<p class="prf-hint">Nenhuma outra conta guardada neste dispositivo.</p>'}
              </div>
              <button type="button" class="prf-link is-danger" data-profile-logout>Terminar Sessão</button>
            </article>
          </section>

          <section class="prf-column">
            <article class="prf-card prf-card--onboarding">
              <header class="prf-card__head"><h2>Perfil Inteligente de Estudo</h2></header>
              ${structured
                ? `<div class="prf-structured">${Object.entries(structured).map(([group, values]) => `
                    <div><strong>${escapeHtml(group)}</strong><p>${escapeHtml(Object.entries(values || {}).map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(', ') : value}`).filter(([, value]) => value && (!Array.isArray(value) || value.length)).join(' • '))}</p></div>`).join('')}</div>
                  <button type="button" class="prf-secondary" data-route="/onboarding">Rever Questionário →</button>`
                : `<div class="prf-onboarding-cta">
                    <div class="prf-onboarding-cta__icon">${AVATAR_SVG}</div>
                    <p>Responda às 10 etapas e os 12 agentes passam a adaptar explicações, exemplos e tom ao seu perfil.</p>
                    <div class="pr-xp-line"><span>Etapa ${onboarding.currentStep} de 10</span><strong>${Math.round((onboarding.currentStep / 10) * 100)}%</strong></div>
                    <div class="pr-bar"><i style="width:${Math.round((onboarding.currentStep / 10) * 100)}%"></i></div>
                    <button type="button" class="prf-submit" data-route="/onboarding">Iniciar Questionário de Perfil →</button>
                  </div>`}
            </article>

            <article class="prf-card prf-card--compact">
              <header class="prf-card__head"><h2>Preferências de Estudo &amp; Voz</h2></header>
              <label class="prf-field">Agente padrão
                <select data-default-agent>
                  <option value=""${!selectedAgent ? ' selected' : ''}>${MASTER_AGENT_LABEL}</option>
                  ${AGENT_OPTIONS.map((option) => `<option value="${option.value}"${selectedAgent === option.value ? ' selected' : ''}>${escapeHtml(option.label)}</option>`).join('')}
                </select>
              </label>
              <label class="prf-field">Idioma
                <select data-voice-locale>
                  <option value="pt-PT"${voice.voiceLocale === 'pt-PT' ? ' selected' : ''}>Português (PT)</option>
                  <option value="pt-BR"${voice.voiceLocale === 'pt-BR' ? ' selected' : ''}>Português (BR)</option>
                </select>
              </label>
              <div class="prf-field">
                <div class="prf-range__head"><span>Velocidade de leitura</span><strong data-rate-label>${Number(voice.speechRate || 1).toFixed(2)}x</strong></div>
                <input type="range" min="0.75" max="1.5" step="0.05" value="${voice.speechRate || 1}" data-speech-rate />
              </div>
              <label class="prf-switch"><input type="checkbox" data-tts-enabled${voice.ttsEnabled ? ' checked' : ''} /><span class="prf-switch__track"></span><span>Leitura automática</span></label>
            </article>
          </section>
        </div>

        <div class="prf-modal" data-profile-modal hidden>
          <div class="prf-modal__backdrop" data-profile-close></div>
          <form class="prf-modal__dialog" data-profile-form>
            <header><div><h2>Editar Perfil</h2></div><button type="button" data-profile-close aria-label="Fechar">×</button></header>
            <label>Nome Completo<input name="name" type="text" value="${escapeHtml(profile.name || user.name || '')}" placeholder="Nome completo" /></label>
            <label>Email<input name="email" type="email" value="${escapeHtml(profile.email || user.email || '')}" placeholder="nome@instituicao.edu" /></label>
            <label>Perfil Académico<select name="academicLevel">${ACADEMIC_LEVELS.map((level) => `<option value="${level}"${profile.academicLevel === level ? ' selected' : ''}>${level}</option>`).join('')}</select></label>
            <label>Especialidade de Foco<select name="focusArea">${FOCUS_AREAS.map((area) => `<option value="${area}"${profile.focusArea === area ? ' selected' : ''}>${area}</option>`).join('')}</select></label>
            <label>Instituição<input name="institution" type="text" value="${escapeHtml(profile.institution || '')}" placeholder="Universidade / Hospital" /></label>
            <p class="prf-message" data-profile-message></p>
            <button type="submit" class="prf-submit">Guardar</button>
          </form>
        </div>

        <div class="prf-modal" data-auth-modal hidden>
          <div class="prf-modal__backdrop" data-auth-close></div>
          <form class="prf-modal__dialog" data-auth-form>
            <header><div><h2 data-auth-title>Criar conta</h2></div><button type="button" data-auth-close aria-label="Fechar">×</button></header>
            <label data-auth-name hidden>Nome completo<input name="name" type="text" placeholder="Nome completo" /></label>
            <label>Email<input name="email" type="email" required autocomplete="email" placeholder="nome@instituicao.edu" /></label>
            <label>Palavra-passe<input name="password" type="password" required minlength="6" autocomplete="current-password" placeholder="Mínimo 6 caracteres" /></label>
            <p class="prf-message" data-auth-message></p>
            <button type="submit" class="prf-submit" data-auth-submit>Criar conta</button>
            <button type="button" class="prf-secondary" data-auth-toggle>Já tenho conta</button>
          </form>
        </div>
      </div>`;

    bind();
  }

  function rememberAccount(session) {
    const email = session.user?.email || '';
    accounts = [{ accessToken: session.accessToken, user: session.user }, ...accounts.filter((item) => item.user?.email !== email)].slice(0, 8);
    writeJson(ACCOUNTS_KEY, accounts);
  }

  function saveProfile(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    profile = {
      ...profile,
      name: String(data.get('name') || '').trim(),
      email: String(data.get('email') || '').trim(),
      academicLevel: String(data.get('academicLevel') || ''),
      focusArea: String(data.get('focusArea') || ''),
      institution: String(data.get('institution') || '').trim(),
    };
    writeJson(PROFILE_KEY, profile);
    const session = authStore.getState();
    if (session.accessToken) {
      authStore.setSession({ accessToken: session.accessToken, user: { ...(session.user || {}), name: profile.name || session.user?.name, email: profile.email || session.user?.email, avatarUrl: profile.avatarUrl } });
    }
    window.dispatchEvent(new CustomEvent('criza:user-changed'));
    render();
  }

  function resizeAvatar(file, done) {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 160;
      canvas.height = 160;
      canvas.getContext('2d').drawImage(image, 0, 0, 160, 160);
      done(canvas.toDataURL('image/jpeg', 0.85));
    };
    image.onerror = () => done('');
    image.src = URL.createObjectURL(file);
  }

  function bind() {
    const profileModal = rootElement.querySelector('[data-profile-modal]');
    rootElement.querySelector('[data-edit-profile]').addEventListener('click', () => { profileModal.hidden = false; });
    rootElement.querySelectorAll('[data-profile-close]').forEach((button) => button.addEventListener('click', () => { profileModal.hidden = true; }));
    rootElement.querySelector('[data-profile-form]').addEventListener('submit', saveProfile);

    rootElement.querySelector('[data-upload-avatar]').addEventListener('click', () => rootElement.querySelector('[data-avatar-input]').click());
    rootElement.querySelector('[data-avatar-input]').addEventListener('change', (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      resizeAvatar(file, (dataUrl) => {
        if (!dataUrl) return;
        profile = { ...profile, avatarUrl: dataUrl };
        writeJson(PROFILE_KEY, profile);
        const session = authStore.getState();
        if (session.accessToken) {
          authStore.setSession({ accessToken: session.accessToken, user: { ...(session.user || {}), avatarUrl: dataUrl } });
        }
        window.dispatchEvent(new CustomEvent('criza:user-changed'));
        render();
      });
    });

    rootElement.querySelector('[data-default-agent]').addEventListener('change', (event) => {
      if (event.target.value) setSelectedAgent(event.target.value);
      else clearSelectedAgent();
    });
    rootElement.querySelector('[data-voice-locale]').addEventListener('change', (event) => voiceStore.setVoiceLocale(event.target.value));
    const rate = rootElement.querySelector('[data-speech-rate]');
    rate.addEventListener('input', () => {
      voiceStore.setSpeechRate(rate.value);
      rootElement.querySelector('[data-rate-label]').textContent = `${Number(rate.value).toFixed(2)}x`;
    });
    rootElement.querySelector('[data-tts-enabled]').addEventListener('change', (event) => voiceStore.setTtsEnabled(event.target.checked));

    rootElement.querySelectorAll('[data-switch-account]').forEach((button) => {
      button.addEventListener('click', () => {
        const account = accounts[Number(button.dataset.switchAccount)];
        if (!account) return;
        authStore.setSession(account);
        window.dispatchEvent(new CustomEvent('criza:user-changed'));
        render();
      });
    });
    rootElement.querySelector('[data-profile-logout]').addEventListener('click', async () => {
      await logout();
      authStore.clearSession();
      navigate('/auth');
    });

    const authModal = rootElement.querySelector('[data-auth-modal]');
    const form = rootElement.querySelector('[data-auth-form]');
    const title = rootElement.querySelector('[data-auth-title]');
    const submit = rootElement.querySelector('[data-auth-submit]');
    const toggle = rootElement.querySelector('[data-auth-toggle]');
    const nameField = rootElement.querySelector('[data-auth-name]');
    const message = rootElement.querySelector('[data-auth-message]');

    const syncMode = () => {
      const registration = authMode === 'register';
      nameField.hidden = !registration;
      nameField.querySelector('input').required = registration;
      title.textContent = registration ? 'Criar conta CRIZA' : 'Entrar no CRIZA';
      submit.textContent = registration ? 'Criar conta' : 'Entrar';
      toggle.textContent = registration ? 'Já tenho conta' : 'Criar uma nova conta';
    };
    syncMode();

    rootElement.querySelectorAll('[data-auth-open]').forEach((button) => {
      button.addEventListener('click', () => {
        authMode = button.dataset.authOpen;
        syncMode();
        message.textContent = '';
        authModal.hidden = false;
      });
    });
    rootElement.querySelectorAll('[data-auth-close]').forEach((button) => button.addEventListener('click', () => { authModal.hidden = true; }));
    toggle.addEventListener('click', () => { authMode = authMode === 'login' ? 'register' : 'login'; syncMode(); });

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
      message.textContent = authMode === 'register' ? 'A criar conta...' : 'A entrar...';
      try {
        const response = authMode === 'register'
          ? await registerAccount(payload)
          : await login({ email: payload.email, password: payload.password });
        if (!response.access_token) {
          message.textContent = 'Conta criada. Confirme o email antes de entrar.';
          return;
        }
        const session = {
          accessToken: response.access_token,
          user: { id: response.user_id, email: response.email, name: response.name || payload.name },
        };
        authStore.setSession(session);
        rememberAccount(session);
        window.dispatchEvent(new CustomEvent('criza:user-changed'));
        authModal.hidden = true;
        if (authMode === 'register') navigate('/onboarding');
        else render();
      } catch (error) {
        message.textContent = error?.message || 'Não foi possível autenticar.';
      } finally {
        submit.disabled = false;
      }
    });
  }

  const events = new AbortController();
  window.addEventListener('criza:user-changed', render, { signal: events.signal });
  render();

  try {
    if (sessionStorage.getItem('criza.profile.section') === 'accounts') {
      sessionStorage.removeItem('criza.profile.section');
      requestAnimationFrame(() => rootElement.querySelector('#profile-accounts')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    }
  } catch (_) {}
}
