import './home.css';
import { getHealth } from '../../services/api/agentService.js';
import { getSessionHistory } from '../../services/multiagentApi.js';
import { getTrainingStats } from '../../services/trainingApi.js';
import { AGENT_OPTIONS, setSelectedAgent } from '../../stores/agent/agentSelectionStore.js';
import { resolveSessionId } from '../../stores/session/sessionStore.js';
import { queuePrompt, queueTrainingAgent } from '../../stores/session/handoffStore.js';
import { getClinicalSummary } from '../../stores/progress/clinicalProgressStore.js';

const TOTAL_AGENTS = AGENT_OPTIONS.length;
const EXAMPLE_PROMPT = 'Explique a fisiologia do coração ou mostre a anatomia do fígado';
const FALLBACK_PROMPTS = [
  'Explique a fisiologia do coração em linguagem simples',
  'Mostre a anatomia do fígado no Laboratório 3D',
  'Quais são os sinais de alerta numa pneumonia?',
];
const SPECIALISTS = [
  { key: 'tutor', name: 'Tutor', specialty: 'Ensino médico' },
  { key: 'anatomy', name: 'Anatomia', specialty: 'Anatomia & Fisiologia' },
  { key: 'pharmacology', name: 'Farmacologia', specialty: 'Fármacos e interações' },
  { key: 'clinical_reasoning', name: 'Raciocínio Clínico', specialty: 'Diagnóstico diferencial' },
];

const ecgPath = 'M0 30 H28 L34 30 L40 14 L47 46 L54 4 L61 34 L68 30 H96 L104 30 L110 20 L117 38 L124 30 H160 H188 L195 30 L201 14 L208 46 L215 4 L222 34 L229 30 H260 H292 L300 30 L307 20 L314 38 L321 30 H360';

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function toNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function relativeTime(value) {
  if (!value) return 'agora';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'recente';
  const minutes = Math.max(0, Math.round((Date.now() - date.getTime()) / 60000));
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'ontem' : `há ${days} dias`;
}

function navigate(path) {
  const router = window.criza?.router;
  if (router && typeof router.navigate === 'function') router.navigate(path);
  else window.location.href = path;
}

function askMasterAgent(text) {
  const question = String(text || '').trim();
  if (!question) return;
  queuePrompt(question);
  navigate('/assistant');
}

function avatarSvg() {
  return `<svg viewBox="0 0 64 64" aria-hidden="true" class="holo-avatar-svg">
    <defs><linearGradient id="coatGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e8fffb"/><stop offset="1" stop-color="#9dd8cf"/></linearGradient></defs>
    <circle cx="32" cy="20" r="10" fill="#c9e8e2"/>
    <path d="M23 18q9-12 18 0v7q-9 6-18 0z" fill="#173847"/>
    <path d="M14 62V42q0-7 7-9l11 4 11-4q7 2 7 9v20z" fill="url(#coatGrad)"/>
    <path d="M28 37l4 7 4-7v25h-8z" fill="#1d5661"/>
    <path d="M23 39q2 15 11 15t11-15" fill="none" stroke="#0f2d38" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="45" cy="55" r="3.4" fill="#14b8a6" stroke="#0f2d38" stroke-width="1.4"/>
    <path d="M13 46h6M45 46h6" stroke="#14b8a6" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
}

const heroEcg = `<svg class="holo-ecg" viewBox="0 0 360 60" preserveAspectRatio="none" aria-hidden="true">
  <defs><linearGradient id="ecgGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#14b8a6" stop-opacity="0"/><stop offset="0.25" stop-color="#14b8a6" stop-opacity="0.95"/><stop offset="0.75" stop-color="#5eead4" stop-opacity="0.95"/><stop offset="1" stop-color="#14b8a6" stop-opacity="0"/></linearGradient></defs>
  <path d="${ecgPath}" fill="none" stroke="url(#ecgGrad)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
</svg>`;

const bodySvg = `<svg class="holo-body" viewBox="0 0 240 400" aria-hidden="true">
  <defs>
    <linearGradient id="bodyFill" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#14b8a6" stop-opacity="0.22"/><stop offset="0.5" stop-color="#2dd4bf" stop-opacity="0.08"/><stop offset="1" stop-color="#0ea5e9" stop-opacity="0.18"/></linearGradient>
    <filter id="bodyGlow"><feGaussianBlur stdDeviation="5" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <g filter="url(#bodyGlow)" fill="url(#bodyFill)" stroke="#2dd4bf" stroke-width="1.4" stroke-opacity="0.65">
    <circle cx="120" cy="43" r="29"/>
    <path d="M106 70h28l7 22 38 18q12 6 14 22l12 74q2 13-11 16l-16 3-7-58-5 84 12 88q2 13-11 15l-25 2-9-92-10 92-25-2q-13-2-11-15l12-88-5-84-7 58-16-3q-13-3-11-16l12-74q2-16 14-22l38-18z"/>
    <path d="M92 96q28 18 56 0"/>
    <path d="M95 132q25 14 50 0M93 156q27 12 54 0"/>
  </g>
  <g fill="none" stroke="#5eead4" stroke-width="1.2" stroke-opacity="0.5">
    <path d="M120 72v24M60 118h120M48 216h144M84 330h72"/>
    <circle cx="120" cy="118" r="46" stroke-dasharray="4 7"/>
    <circle cx="120" cy="200" r="82" stroke-dasharray="3 9" stroke-opacity="0.3"/>
  </g>
  <g fill="#5eead4" opacity="0.9"><circle cx="120" cy="118" r="3"/><circle cx="120" cy="200" r="3"/><circle cx="60" cy="118" r="2.5"/><circle cx="180" cy="118" r="2.5"/></g>
</svg>`;

const microphoneSvg = `<svg viewBox="0 0 80 80" aria-hidden="true">
  <defs><linearGradient id="micGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5eead4"/><stop offset="1" stop-color="#0d9488"/></linearGradient></defs>
  <rect x="32" y="12" width="16" height="34" rx="8" fill="url(#micGrad)"/>
  <path d="M23 37a17 17 0 0 0 34 0" fill="none" stroke="#2dd4bf" stroke-width="3" stroke-linecap="round"/>
  <path d="M40 54v10M29 66h22" stroke="#2dd4bf" stroke-width="3" stroke-linecap="round"/>
  <g stroke="#14b8a6" stroke-width="2.4" stroke-linecap="round" opacity="0.8"><path d="M14 32v12M20 26v24M60 26v24M66 32v12"/></g>
</svg>`;

const heartSvg = `<svg viewBox="0 0 80 80" aria-hidden="true">
  <defs><linearGradient id="heartGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f87171"/><stop offset="0.55" stop-color="#14b8a6"/><stop offset="1" stop-color="#0f766e"/></linearGradient></defs>
  <path d="M40 69S12 53 12 32a15 15 0 0 1 28-8 15 15 0 0 1 28 8c0 21-28 37-28 37z" fill="url(#heartGrad)" stroke="#5eead4" stroke-width="1.5"/>
  <path d="M18 38h12l5-9 7 19 6-13 5 3h9" fill="none" stroke="#e6fffb" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
  <path d="M40 12v-6M24 18l-4-5M56 18l4-5" stroke="#5eead4" stroke-width="2" stroke-linecap="round"/>
</svg>`;

const crossSvg = `<svg viewBox="0 0 80 80" aria-hidden="true">
  <defs><linearGradient id="crossGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e6fffb"/><stop offset="0.5" stop-color="#2dd4bf"/><stop offset="1" stop-color="#0d9488"/></linearGradient><filter id="crossGlow"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
  <path d="M32 8h16v24h24v16H48v24H32V48H8V32h24z" fill="url(#crossGrad)" stroke="#5eead4" stroke-width="1.4" filter="url(#crossGlow)"/>
  <path d="M40 16v48M16 40h48" stroke="#ffffff" stroke-opacity="0.35" stroke-width="1"/>
</svg>`;

const clockSvg = `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="none" stroke="#14b8a6" stroke-width="2"/><circle cx="24" cy="24" r="15" fill="none" stroke="#2dd4bf" stroke-opacity="0.45"/><path d="M24 12v12l9 5" fill="none" stroke="#5eead4" stroke-width="2.5" stroke-linecap="round"/><circle cx="24" cy="24" r="2.5" fill="#5eead4"/></svg>`;

export default function renderDashboard(rootElement) {
  rootElement.innerHTML = `
    <div class="page dashboard-page criza-dashboard">
      <section class="holo-hero" aria-labelledby="holo-hero-title">
        <div class="holo-hero__content">
          <p class="holo-hero__eyebrow">CRIZA AI // CENTRO DE ESTUDO MÉDICO</p>
          <h1 id="holo-hero-title">Olá, <span class="holo-accent">André Kasowa!</span></h1>
          <p class="holo-hero__subtitle">Bem-vindo ao CRIZA AI — O seu centro de estudo médico inteligente.</p>
          <div class="holo-status" data-hero-status><span class="holo-status__dot"></span><span data-hero-status-text>A verificar o Master Agent…</span></div>
          ${heroEcg.replace('class="holo-ecg"', 'class="holo-ecg holo-ecg--hero"')}
          <form class="holo-ask" data-ask-form>
            <button class="holo-ask__voice" type="button" data-voice-shortcut aria-label="Atalho de voz" title="Falar com o Master Agent">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4M8 21h8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
            </button>
            <input type="text" name="question" autocomplete="off" placeholder="Perguntar ao Master Agent..." aria-label="Perguntar ao Master Agent" />
            <button class="holo-ask__submit" type="submit" aria-label="Enviar pergunta">→</button>
          </form>
          <button class="holo-suggestion" type="button" data-prompt="${escapeHtml(EXAMPLE_PROMPT)}">⚡ Exemplo: ${escapeHtml(EXAMPLE_PROMPT)}</button>
        </div>
        <div class="holo-hero__visual">
          <div class="holo-figure">
            <div class="holo-figure__halo"></div>
            ${bodySvg}
            <div class="holo-figure__ring holo-figure__ring--one"></div>
            <div class="holo-figure__ring holo-figure__ring--two"></div>
          </div>
          <p class="holo-motto">ESTUDE <span>•</span> APRENDA <span>•</span> EVOLUA COM CRIZA AI</p>
        </div>
      </section>

      <section class="holo-kpis" aria-label="Indicadores do sistema">
        <article class="holo-kpi card">
          <span class="holo-kpi__icon" aria-hidden="true">◆</span>
          <span class="holo-kpi__label">Agentes Activos</span>
          <strong class="holo-kpi__value">${TOTAL_AGENTS} <small>/ ${TOTAL_AGENTS}</small></strong>
          <small class="holo-kpi__hint">Coordenação LangGraph</small>
        </article>
        <article class="holo-kpi card">
          <span class="holo-kpi__icon" aria-hidden="true">▤</span>
          <span class="holo-kpi__label">Base de Conhecimento (RAG)</span>
          <strong class="holo-kpi__value" data-kpi-chunks>0</strong>
          <small class="holo-kpi__hint">Blocos Indexados</small>
        </article>
        <article class="holo-kpi card">
          <span class="holo-kpi__icon" aria-hidden="true">✦</span>
          <span class="holo-kpi__label">Aprendizado Contínuo</span>
          <strong class="holo-kpi__value" data-kpi-examples>0</strong>
          <small class="holo-kpi__hint">Exemplos Validados</small>
        </article>
        <article class="holo-kpi card">
          <span class="holo-kpi__icon" aria-hidden="true">◷</span>
          <span class="holo-kpi__label">Sessão &amp; Progresso</span>
          <strong class="holo-kpi__value" data-kpi-session>0</strong>
          <small class="holo-kpi__hint">Interacções na Sessão</small>
        </article>
      </section>

      <section class="holo-section" aria-labelledby="quick-access-title">
        <div class="holo-section__head">
          <div><p class="holo-eyebrow">Acesso rápido</p><h2 id="quick-access-title">Continue a explorar o CRIZA AI</h2></div>
        </div>
        <div class="holo-access-grid">
          <article class="holo-access card">
            <div class="holo-access__art holo-access__art--voice">${microphoneSvg}</div>
            <h3>Assistente Multimodal</h3>
            <p>Faça perguntas por voz ou texto com o Master Agent.</p>
            <button class="holo-pill" type="button" data-route="/assistant">Iniciar Agora →</button>
          </article>
          <article class="holo-access card">
            <div class="holo-access__art holo-access__art--lab">${heartSvg}</div>
            <h3>Laboratório 3D</h3>
            <p>Explore a anatomia humana em 360°.</p>
            <button class="holo-pill" type="button" data-route="/laboratory">Explorar →</button>
          </article>
          <article class="holo-access card">
            <div class="holo-access__art holo-access__art--cases">${crossSvg}</div>
            <h3>Casos Clínicos</h3>
            <p>Treine seu raciocínio diagnóstico com pacientes simulados.</p>
            <button class="holo-pill" type="button" data-route="/clinical-cases">Começar →</button>
          </article>
        </div>
      </section>

      <section class="holo-section" aria-labelledby="specialists-title">
        <div class="holo-section__head">
          <div class="holo-section__title">
            <span class="holo-section__icon" aria-hidden="true">✚</span>
            <div><p class="holo-eyebrow">Treinamento e especialização</p><h2 id="specialists-title">Núcleo de Especialistas &amp; Treinamento</h2></div>
          </div>
          <button class="holo-link" type="button" data-route="/agents">Ver todos os ${TOTAL_AGENTS} agentes →</button>
        </div>
        <div class="holo-specialists">
          ${SPECIALISTS.map((specialist) => `
            <article class="holo-specialist card">
              <div class="holo-specialist__avatar">${avatarSvg()}</div>
              <h3>${escapeHtml(specialist.name)}</h3>
              <p class="holo-specialist__specialty">${escapeHtml(specialist.specialty)}</p>
              <p class="holo-specialist__stat"><strong data-specialist-chunks="${specialist.key}">0</strong> blocos indexados</p>
              <div class="holo-specialist__actions">
                <button class="holo-btn holo-btn--accent" type="button" data-chat-agent="${specialist.key}">▶ Conversar</button>
                <button class="holo-btn holo-btn--dark" type="button" data-train-agent="${specialist.key}">Treinar</button>
              </div>
            </article>`).join('')}
        </div>
      </section>

      <section class="holo-bottom" aria-label="Continuidade e inspiração">
        <article class="holo-continue card">
          <div class="holo-continue__head">
            <span class="holo-clock">${clockSvg}</span>
            <div><p class="holo-eyebrow">Retome o seu estudo</p><h2>Continuar de Onde Paraste</h2></div>
            <span class="holo-case-badge" data-clinical-progress>0 casos clínicos resolvidos</span>
          </div>
          <div class="holo-history" data-history>
            <p class="holo-history__empty">A carregar o histórico da sessão…</p>
          </div>
        </article>
        <article class="holo-quote">
          <div class="holo-quote__mark" aria-hidden="true">“</div>
          <p>O conhecimento é o primeiro passo para salvar vidas.</p>
          <small>— CRIZA AI</small>
          <svg class="holo-quote__ecg" viewBox="0 0 180 50" preserveAspectRatio="none" aria-hidden="true"><path d="M0 32 H26 L33 32 L39 18 L46 42 L53 8 L60 30 L67 32 H96 L104 32 L111 22 L118 38 L125 32 H180" fill="none" stroke="#14b8a6" stroke-width="1.8" stroke-linejoin="round"/></svg>
        </article>
      </section>
    </div>`;

  const statusElement = rootElement.querySelector('[data-hero-status]');
  const statusText = rootElement.querySelector('[data-hero-status-text]');
  const sessionId = resolveSessionId();

  const setText = (selector, value) => {
    const element = rootElement.querySelector(selector);
    if (element) element.textContent = String(value);
  };

  const bindPromptButtons = (scope = rootElement) => {
    scope.querySelectorAll('[data-prompt]').forEach((button) => {
      if (button.dataset.bound === 'true') return;
      button.dataset.bound = 'true';
      button.addEventListener('click', () => askMasterAgent(button.dataset.prompt));
    });
  };

  bindPromptButtons();

  rootElement.querySelector('[data-ask-form]').addEventListener('submit', (event) => {
    event.preventDefault();
    const input = event.currentTarget.elements.question;
    if (!input.value.trim()) {
      input.focus();
      return;
    }
    askMasterAgent(input.value);
  });

  rootElement.querySelector('[data-voice-shortcut]').addEventListener('click', () => navigate('/assistant'));

  rootElement.querySelectorAll('[data-chat-agent]').forEach((button) => {
    button.addEventListener('click', () => {
      setSelectedAgent(button.dataset.chatAgent);
      navigate('/assistant');
    });
  });

  rootElement.querySelectorAll('[data-train-agent]').forEach((button) => {
    button.addEventListener('click', () => {
      queueTrainingAgent(button.dataset.trainAgent);
      navigate('/agents');
    });
  });

  getHealth().then(() => {
    statusText.textContent = `Master Agent Online • ${TOTAL_AGENTS} Especialistas Activos`;
    statusElement.classList.add('is-online');
  }).catch(() => {
    statusText.textContent = 'Master Agent Offline • 0 Especialistas Activos';
    statusElement.classList.add('is-offline');
  });

  const loadTrainingStats = async () => {
    try {
      const stats = await getTrainingStats();
      const entries = Object.values(stats?.by_agent || {});
      const totalChunks = entries.reduce((sum, entry) => sum + toNumber(entry?.chunks), 0);
      const totalExamples = entries.reduce(
        (sum, entry) => sum + toNumber(entry?.validated_feedback ?? entry?.total_feedback),
        0,
      );
      setText('[data-kpi-chunks]', totalChunks);
      setText('[data-kpi-examples]', totalExamples);
      SPECIALISTS.forEach((specialist) => {
        setText(`[data-specialist-chunks="${specialist.key}"]`, toNumber(stats?.by_agent?.[specialist.key]?.chunks));
      });
    } catch (_) {
      setText('[data-kpi-chunks]', '—');
      setText('[data-kpi-examples]', '—');
      SPECIALISTS.forEach((specialist) => {
        setText(`[data-specialist-chunks="${specialist.key}"]`, '—');
      });
    }
  };

  const renderHistory = (messages) => {
    const container = rootElement.querySelector('[data-history]');
    const questions = (Array.isArray(messages) ? messages : [])
      .filter((item) => item?.role === 'user')
      .slice(-3)
      .reverse();
    const items = questions.length
      ? questions.map((item) => `
          <button class="holo-history__item" type="button" data-prompt="${escapeHtml(item.content)}">
            <span class="holo-history__query">${escapeHtml(item.content)}</span>
            <span class="holo-history__time">${escapeHtml(relativeTime(item.created_at))}</span>
            <span class="holo-history__arrow" aria-hidden="true">↗</span>
          </button>`)
      : FALLBACK_PROMPTS.map((prompt) => `
          <button class="holo-history__item" type="button" data-prompt="${escapeHtml(prompt)}">
            <span class="holo-history__query">${escapeHtml(prompt)}</span>
            <span class="holo-history__time">sugestão</span>
            <span class="holo-history__arrow" aria-hidden="true">↗</span>
          </button>`);
    container.innerHTML = items.join('');
    bindPromptButtons(container);
  };

  const loadSession = async () => {
    try {
      const data = await getSessionHistory(sessionId);
      const messages = Array.isArray(data?.messages) ? data.messages : [];
      setText('[data-kpi-session]', messages.length);
      renderHistory(messages);
    } catch (_) {
      setText('[data-kpi-session]', '—');
      renderHistory([]);
    }
  };

  const updateClinicalProgress = () => {
    const badge = rootElement.querySelector('[data-clinical-progress]');
    if (!badge) return;
    const { total, average } = getClinicalSummary();
    badge.textContent = `${total} caso(s) resolvido(s) • ${average}% médio`;
  };

  window.addEventListener('criza:clinical-progress', updateClinicalProgress);
  updateClinicalProgress();
  loadTrainingStats();
  loadSession();
}
