import './landing.css';
import { getCurrentUser } from '../../services/api/authService.js';
import {
  NAV_LINKS,
  HERO_CONTENT,
  ABOUT_CONTENT,
  MASTER_AGENT,
  SPECIALISTS,
  LAB_3D_CONTENT,
  CLINICAL_CASES_CONTENT,
  ACADEMY_CONTENT,
  LIBRARY_CONTENT,
  ASSISTANT_CONTENT,
  HOW_IT_WORKS_STEPS,
  TARGET_AUDIENCE,
  FAQ_ITEMS,
  LEGAL_CONTENT,
} from './data/landingContent.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const CHECK_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 9.5 17 19 7.5"/></svg>`;
const ARROW_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>`;

function renderBrandLockup() {
  return `
    <a class="lp-brand" href="#inicio" aria-label="CRIZA AI — Início">
      <img src="/criza-logo.png" alt="Logótipo CRIZA AI" />
      <span class="lp-brand__name">CRIZA <span>AI</span></span>
    </a>`;
}

function renderSpecialistDetail(specialist) {
  return `
    <div class="lp-specialist-detail__domain">${escapeHtml(specialist.domain)}</div>
    <h4>${escapeHtml(specialist.name)}</h4>
    <p>${escapeHtml(specialist.summary)}</p>
    <div class="lp-specialist-detail__prompt">Exemplo: «${escapeHtml(specialist.samplePrompt)}»</div>`;
}

function renderClinicalDossier(caseItem) {
  return `
    <div class="lp-dossier__head">
      <div>
        <div class="lp-dossier__meta">${escapeHtml(caseItem.specialty)} · Nível ${escapeHtml(caseItem.difficulty)}</div>
        <h3 class="lp-dossier__title">${escapeHtml(caseItem.title)}</h3>
      </div>
    </div>
    <div class="lp-dossier__body">
      <p class="lp-dossier__patient">${escapeHtml(caseItem.patient)}</p>
      <div class="lp-vitals-row" aria-label="Sinais vitais do caso">
        ${caseItem.vitals.map((vital) => `
          <div class="lp-vital ${vital.altered ? 'lp-vital--altered' : ''}">
            <span>${escapeHtml(vital.label)}</span>
            <strong>${escapeHtml(vital.value)}</strong>
          </div>
        `).join('')}
      </div>
      <div class="lp-dossier__qa">
        <small>Anamnese interactiva</small>
        <p><strong>Estudante:</strong> ${escapeHtml(caseItem.question)}</p>
        <p><strong>Paciente:</strong> ${escapeHtml(caseItem.answer)}</p>
      </div>
      <div class="lp-dossier__focus">
        <strong>Foco de raciocínio clínico:</strong> ${escapeHtml(caseItem.focus)}
      </div>
    </div>`;
}

export default function renderLanding(rootElement) {
  const user = getCurrentUser();
  const isAuthenticated = Boolean(user);
  const dashboardRoute = user?.onboarding?.completed ? '/dashboard' : '/onboarding';
  const initialSpecialist = SPECIALISTS[0];
  const initialCase = CLINICAL_CASES_CONTENT.previewCases[0];

  rootElement.innerHTML = `
    <div class="criza-landing">
      <header class="lp-nav">
        <div class="lp-nav__inner">
          ${renderBrandLockup()}

          <nav class="lp-nav__links" aria-label="Navegação principal">
            ${NAV_LINKS.map((item) => `<a href="${item.href}" data-scroll-link>${escapeHtml(item.label)}</a>`).join('')}
          </nav>

          <div class="lp-nav__actions">
            ${isAuthenticated
              ? `<a class="lp-btn lp-btn--primary" href="${dashboardRoute}" data-route="${dashboardRoute}">Ir para o Dashboard ${ARROW_ICON}</a>`
              : `
                <a class="lp-btn lp-btn--ghost" href="/login" data-route="/login">Entrar</a>
                <a class="lp-btn lp-btn--primary" href="/register" data-route="/register">Criar conta</a>
              `}
          </div>

          <button
            type="button"
            class="lp-nav__burger"
            data-mobile-toggle
            aria-expanded="false"
            aria-controls="lp-mobile-menu"
            aria-label="Abrir menu de navegação"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 7h16"/>
              <path d="M4 12h16"/>
              <path d="M4 17h16"/>
            </svg>
          </button>
        </div>
      </header>

      <div id="lp-mobile-menu" class="lp-mobile-menu" data-mobile-menu hidden>
        <nav class="lp-mobile-menu__links" aria-label="Navegação móvel">
          ${NAV_LINKS.map((item) => `<a href="${item.href}" data-scroll-link>${escapeHtml(item.label)}</a>`).join('')}
        </nav>
        <div class="lp-mobile-menu__actions">
          ${isAuthenticated
            ? `<a class="lp-btn lp-btn--primary" href="${dashboardRoute}" data-route="${dashboardRoute}">Ir para o Dashboard</a>`
            : `
              <a class="lp-btn lp-btn--secondary" href="/login" data-route="/login">Entrar</a>
              <a class="lp-btn lp-btn--primary" href="/register" data-route="/register">Criar conta</a>
            `}
        </div>
      </div>

      <main>
        <section id="inicio" class="lp-hero">
          <div class="lp-hero__ambient" aria-hidden="true"></div>
          <div class="lp-hero__grid-bg" aria-hidden="true"></div>

          <div class="lp-container lp-hero__layout">
            <div class="lp-hero__copy">
              <p class="lp-hero__kicker">${escapeHtml(HERO_CONTENT.kicker)}</p>
              <h1 class="lp-hero__title">
                Conhecimento médico. <span>Inteligência sem limites.</span>
              </h1>
              <p class="lp-hero__desc">${escapeHtml(HERO_CONTENT.description)}</p>

              <div class="lp-hero__ctas">
                ${isAuthenticated
                  ? `<a class="lp-btn lp-btn--primary lp-btn--lg" href="${dashboardRoute}" data-route="${dashboardRoute}">Aceder ao Dashboard ${ARROW_ICON}</a>`
                  : `<a class="lp-btn lp-btn--primary lp-btn--lg" href="/register" data-route="/register">${escapeHtml(HERO_CONTENT.primaryCta)} ${ARROW_ICON}</a>`}
                <a class="lp-btn lp-btn--secondary lp-btn--lg" href="#sobre" data-scroll-link>${escapeHtml(HERO_CONTENT.secondaryCta)}</a>
              </div>

              <div class="lp-hero__meta" aria-label="Pilares da plataforma">
                ${HERO_CONTENT.highlights.map((item) => `
                  <span class="lp-hero__meta-item">
                    <span class="lp-hero__meta-dot" aria-hidden="true"></span>
                    <span>${escapeHtml(item)}</span>
                  </span>
                `).join('')}
              </div>
            </div>

            <div class="lp-hero__visual" aria-label="Núcleo tecnológico inteligente CRIZA AI">
              <div class="lp-core-stage">
                <div class="lp-core-stage__halo" aria-hidden="true"></div>
                <div class="lp-core-stage__ring lp-core-stage__ring--outer" aria-hidden="true"></div>
                <div class="lp-core-stage__ring lp-core-stage__ring--inner" aria-hidden="true"></div>
                <div class="lp-core-stage__frame">
                  <img
                    src="/assets/landing/criza-hero-core.jpg"
                    alt="Esfera tecnológica inteligente CRIZA AI com conectividade neural e geometria anatómica"
                    loading="eager"
                    onerror="this.style.display='none'"
                  />
                </div>
                <div class="lp-core-stage__caption">Núcleo Multiagente · Medicina &amp; IA</div>
              </div>
            </div>
          </div>
        </section>

        <section id="sobre" class="lp-section lp-section--tinted" data-reveal>
          <div class="lp-container lp-about__grid">
            <div>
              <span class="lp-eyebrow">${escapeHtml(ABOUT_CONTENT.eyebrow)}</span>
              <h2 class="lp-section-title">${escapeHtml(ABOUT_CONTENT.title)}</h2>
              <p class="lp-section-desc">${escapeHtml(ABOUT_CONTENT.lead)}</p>
            </div>

            <div class="lp-about__pillars">
              ${ABOUT_CONTENT.pillars.map((pillar) => `
                <article class="lp-about__pillar">
                  <span class="lp-about__num">${escapeHtml(pillar.index)}</span>
                  <div>
                    <h3>${escapeHtml(pillar.title)}</h3>
                    <p>${escapeHtml(pillar.body)}</p>
                  </div>
                </article>
              `).join('')}
            </div>
          </div>
        </section>

        <section id="ia-especializada" class="lp-section" data-reveal>
          <div class="lp-container">
            <div class="lp-agents-header">
              <div>
                <span class="lp-eyebrow">Inteligência Artificial Especializada</span>
                <h2 class="lp-section-title">Uma inteligência. Diferentes especialidades.</h2>
                <p class="lp-section-desc">
                  O Coordenador Clínico analisa cada questão, activa os especialistas adequados em paralelo e integra conhecimento indexado por RAG, histórico de sessão e interacção em tempo real.
                </p>
              </div>
            </div>

            <div class="lp-agents-arch">
              <div class="lp-master-panel">
                <div>
                  <span class="lp-master-panel__label">${escapeHtml(MASTER_AGENT.role)}</span>
                  <h3>${escapeHtml(MASTER_AGENT.name)}</h3>
                  <p>${escapeHtml(MASTER_AGENT.description)}</p>
                </div>

                <div class="lp-master-panel__flow">
                  ${MASTER_AGENT.capabilities.map((cap) => `
                    <div class="lp-master-panel__step">
                      ${CHECK_ICON}
                      <span>${escapeHtml(cap)}</span>
                    </div>
                  `).join('')}
                </div>

                <div class="lp-specialist-detail" data-specialist-detail aria-live="polite">
                  ${renderSpecialistDetail(initialSpecialist)}
                </div>
              </div>

              <div class="lp-specialists-grid" role="tablist" aria-label="12 agentes especialistas médicos">
                ${SPECIALISTS.map((agent, index) => `
                  <button
                    type="button"
                    role="tab"
                    class="lp-specialist-btn ${index === 0 ? 'is-active' : ''}"
                    aria-selected="${index === 0 ? 'true' : 'false'}"
                    data-specialist-id="${escapeHtml(agent.id)}"
                  >
                    <span class="lp-specialist-btn__domain">${escapeHtml(agent.domain)}</span>
                    <span class="lp-specialist-btn__name">${escapeHtml(agent.name)}</span>
                  </button>
                `).join('')}
              </div>
            </div>
          </div>
        </section>

        <section id="laboratorio-3d" class="lp-section lp-section--tinted" data-reveal>
          <div class="lp-container lp-lab__layout">
            <div class="lp-lab__visual">
              <div class="lp-lab__toolbar" role="tablist" aria-label="Modos de visualização anatómica">
                <button
                  type="button"
                  role="tab"
                  class="lp-lab__tab is-active"
                  aria-selected="true"
                  data-lab-view="anatomy"
                >
                  Anatomia do Corpo Humano
                </button>
                <button
                  type="button"
                  role="tab"
                  class="lp-lab__tab"
                  aria-selected="false"
                  data-lab-view="cutaway"
                >
                  Corte 3D Volumétrico
                </button>
              </div>

              <div class="lp-lab__stage" data-lab-panel="anatomy">
                <div class="lp-lab__plate">
                  <img
                    src="/assets/aistudio/image_62d9c7af.png"
                    alt="Diagrama anatómico completo do corpo humano com identificação muscular detalhada para exploração interactiva no CRIZA AI"
                    loading="lazy"
                    onerror="this.style.display='none'"
                  />
                </div>
              </div>

              <div class="lp-lab__stage lp-lab__stage--cutaway" data-lab-panel="cutaway" hidden>
                <img
                  src="/assets/landing/criza-lab-3d.jpg"
                  alt="Visualização anatómica 3D de coração e árvore brônquica com plano de corte luminoso"
                  loading="lazy"
                  onerror="this.style.display='none'"
                />
              </div>

              <div class="lp-lab__overlay-bar" data-lab-caption>
                <span><strong>Exploração Anatómica Interactiva</strong> · Estruturas identificadas por sistema</span>
                <span>Z-Anatomy · 9 sistemas · Terminologia TA2</span>
              </div>
            </div>

            <div>
              <span class="lp-eyebrow">${escapeHtml(LAB_3D_CONTENT.eyebrow)}</span>
              <h2 class="lp-section-title">${escapeHtml(LAB_3D_CONTENT.title)}</h2>
              <p class="lp-section-desc">${escapeHtml(LAB_3D_CONTENT.description)}</p>

              <div class="lp-lab__specs">
                ${LAB_3D_CONTENT.specs.map((spec) => `
                  <div class="lp-lab__spec">
                    <h3>${escapeHtml(spec.label)}</h3>
                    <p>${escapeHtml(spec.detail)}</p>
                  </div>
                `).join('')}
              </div>
            </div>
          </div>
        </section>

        <section id="casos-clinicos" class="lp-section" data-reveal>
          <div class="lp-container lp-clinical__layout">
            <div>
              <span class="lp-eyebrow">${escapeHtml(CLINICAL_CASES_CONTENT.eyebrow)}</span>
              <h2 class="lp-section-title">${escapeHtml(CLINICAL_CASES_CONTENT.title)}</h2>
              <p class="lp-section-desc">${escapeHtml(CLINICAL_CASES_CONTENT.description)}</p>

              <div class="lp-clinical__tabs" role="tablist" aria-label="Exemplos de casos clínicos">
                ${CLINICAL_CASES_CONTENT.previewCases.map((item, idx) => `
                  <button
                    type="button"
                    role="tab"
                    class="lp-clinical__tab ${idx === 0 ? 'is-active' : ''}"
                    aria-selected="${idx === 0 ? 'true' : 'false'}"
                    data-case-index="${idx}"
                  >
                    ${escapeHtml(item.specialty)}
                  </button>
                `).join('')}
              </div>

              <div class="lp-clinical__disclaimer" role="note">
                ${escapeHtml(CLINICAL_CASES_CONTENT.disclaimer)}
              </div>
            </div>

            <article class="lp-dossier" data-clinical-dossier aria-live="polite">
              ${renderClinicalDossier(initialCase)}
            </article>
          </div>
        </section>

        <section id="academia" class="lp-section lp-section--tinted" data-reveal>
          <div class="lp-container">
            <div class="lp-academy__header">
              <div>
                <span class="lp-eyebrow">${escapeHtml(ACADEMY_CONTENT.eyebrow)}</span>
                <h2 class="lp-section-title">${escapeHtml(ACADEMY_CONTENT.title)}</h2>
                <p class="lp-section-desc">${escapeHtml(ACADEMY_CONTENT.description)}</p>
              </div>

              <div class="lp-academy__tools">
                ${ACADEMY_CONTENT.tools.map((tool) => `
                  <div class="lp-academy__tool">
                    ${CHECK_ICON}
                    <span>${escapeHtml(tool)}</span>
                  </div>
                `).join('')}
              </div>
            </div>

            <div class="lp-tracks-grid">
              ${ACADEMY_CONTENT.tracks.map((track) => `
                <article class="lp-track-item">
                  <span class="lp-track-item__level">${escapeHtml(track.level)}</span>
                  <h3>${escapeHtml(track.name)}</h3>
                  <p>${escapeHtml(track.detail)}</p>
                </article>
              `).join('')}
            </div>
          </div>
        </section>

        <section id="biblioteca" class="lp-section" data-reveal>
          <div class="lp-container lp-library__layout">
            <div>
              <span class="lp-eyebrow">${escapeHtml(LIBRARY_CONTENT.eyebrow)}</span>
              <h2 class="lp-section-title">${escapeHtml(LIBRARY_CONTENT.title)}</h2>
              <p class="lp-section-desc">${escapeHtml(LIBRARY_CONTENT.description)}</p>
            </div>

            <div class="lp-library__cards">
              ${LIBRARY_CONTENT.capabilities.map((item) => `
                <article class="lp-library__item">
                  <h3>${escapeHtml(item.title)}</h3>
                  <p>${escapeHtml(item.body)}</p>
                </article>
              `).join('')}
            </div>
          </div>
        </section>

        <section id="assistente" class="lp-section lp-section--tinted" data-reveal>
          <div class="lp-container lp-assistant__layout">
            <div class="lp-assistant__visual">
              <img
                src="/assets/landing/criza-assistant-core.jpg"
                alt="Núcleo luminoso do Assistente Inteligente CRIZA AI"
                loading="lazy"
                onerror="this.style.display='none'"
              />
            </div>

            <div>
              <span class="lp-eyebrow">${escapeHtml(ASSISTANT_CONTENT.eyebrow)}</span>
              <h2 class="lp-section-title">${escapeHtml(ASSISTANT_CONTENT.title)}</h2>
              <p class="lp-section-desc">${escapeHtml(ASSISTANT_CONTENT.description)}</p>

              <ul class="lp-assistant__list">
                ${ASSISTANT_CONTENT.features.map((feat) => `
                  <li>
                    ${CHECK_ICON}
                    <span>${escapeHtml(feat)}</span>
                  </li>
                `).join('')}
              </ul>
            </div>
          </div>
        </section>

        <section id="como-funciona" class="lp-section" data-reveal>
          <div class="lp-container">
            <span class="lp-eyebrow">Como Funciona</span>
            <h2 class="lp-section-title">Do primeiro acesso ao estudo clínico diário.</h2>
            <p class="lp-section-desc">
              Um percurso linear pensado para adaptar a plataforma ao seu perfil académico sem fricção.
            </p>

            <div class="lp-steps">
              ${HOW_IT_WORKS_STEPS.map((item) => `
                <article class="lp-step">
                  <span class="lp-step__num">${escapeHtml(item.step)}</span>
                  <h3>${escapeHtml(item.title)}</h3>
                  <p>${escapeHtml(item.body)}</p>
                </article>
              `).join('')}
            </div>
          </div>
        </section>

        <section id="para-quem" class="lp-section lp-section--tinted" data-reveal>
          <div class="lp-container">
            <span class="lp-eyebrow">Para Quem É</span>
            <h2 class="lp-section-title">Concebida para quem estuda e aprofunda a Medicina.</h2>

            <div class="lp-audience-grid">
              ${TARGET_AUDIENCE.map((group) => `
                <article class="lp-audience-item">
                  <small>${escapeHtml(group.tag)}</small>
                  <h3>${escapeHtml(group.title)}</h3>
                  <p>${escapeHtml(group.description)}</p>
                </article>
              `).join('')}
            </div>
          </div>
        </section>

        <section id="faq" class="lp-section" data-reveal>
          <div class="lp-container lp-faq__layout">
            <div>
              <span class="lp-eyebrow">Perguntas Frequentes</span>
              <h2 class="lp-section-title">Respostas directas sobre a plataforma.</h2>
              <p class="lp-section-desc">
                Esclareça como funcionam os agentes especializados, o Laboratório 3D, a personalização e o âmbito educativo da CRIZA AI.
              </p>
            </div>

            <div class="lp-faq__list">
              ${FAQ_ITEMS.map((item, idx) => `
                <article class="lp-faq__item ${idx === 0 ? 'is-open' : ''}" data-faq-item>
                  <button
                    type="button"
                    class="lp-faq__trigger"
                    aria-expanded="${idx === 0 ? 'true' : 'false'}"
                    aria-controls="faq-panel-${idx}"
                    data-faq-trigger
                  >
                    <span>${escapeHtml(item.question)}</span>
                    <span class="lp-faq__icon" aria-hidden="true">+</span>
                  </button>
                  <div id="faq-panel-${idx}" class="lp-faq__panel" data-faq-panel ${idx === 0 ? '' : 'hidden'}>
                    ${escapeHtml(item.answer)}
                  </div>
                </article>
              `).join('')}
            </div>
          </div>
        </section>

        <section class="lp-cta-final" data-reveal>
          <div class="lp-container">
            <div class="lp-cta-box">
              <div class="lp-cta-box__copy">
                <h2>O futuro da aprendizagem médica começa aqui.</h2>
                <p>
                  Crie a sua conta para personalizar o seu percurso académico e explorar o Assistente multiagente, o Laboratório 3D e os Casos Clínicos da CRIZA AI.
                </p>
              </div>
              <div>
                ${isAuthenticated
                  ? `<a class="lp-btn lp-btn--primary lp-btn--lg" href="${dashboardRoute}" data-route="${dashboardRoute}">Ir para o Dashboard ${ARROW_ICON}</a>`
                  : `<a class="lp-btn lp-btn--primary lp-btn--lg" href="/register" data-route="/register">Criar a minha conta ${ARROW_ICON}</a>`}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer class="lp-footer">
        <div class="lp-container">
          <div class="lp-footer__top">
            <div>
              ${renderBrandLockup()}
              <p class="lp-footer__about">
                Plataforma inteligente de aprendizagem médica com agentes especializados, exploração anatómica 3D, simulação de casos clínicos e biblioteca documental para estudantes de Medicina e Ciências da Saúde.
              </p>
            </div>

            <div class="lp-footer__col">
              <h3>Navegação</h3>
              <div class="lp-footer__links">
                <a href="#inicio" data-scroll-link>Início</a>
                <a href="#sobre" data-scroll-link>Sobre a CRIZA AI</a>
                <a href="#como-funciona" data-scroll-link>Como funciona</a>
                <a href="#faq" data-scroll-link>Perguntas frequentes</a>
              </div>
            </div>

            <div class="lp-footer__col">
              <h3>Funcionalidades</h3>
              <div class="lp-footer__links">
                <a href="#ia-especializada" data-scroll-link>IA Especializada</a>
                <a href="#laboratorio-3d" data-scroll-link>Laboratório 3D</a>
                <a href="#casos-clinicos" data-scroll-link>Casos Clínicos</a>
                <a href="#academia" data-scroll-link>Academia</a>
                <a href="#biblioteca" data-scroll-link>Biblioteca RAG</a>
              </div>
            </div>

            <div class="lp-footer__col">
              <h3>Conta &amp; Legal</h3>
              <div class="lp-footer__links">
                ${isAuthenticated
                  ? `<a href="${dashboardRoute}" data-route="${dashboardRoute}">Dashboard</a>`
                  : `
                    <a href="/login" data-route="/login">Entrar</a>
                    <a href="/register" data-route="/register">Criar conta</a>
                  `}
                <button type="button" data-legal-open="privacy">Política de Privacidade</button>
                <button type="button" data-legal-open="terms">Termos de Utilização</button>
              </div>
            </div>
          </div>

          <div class="lp-footer__bottom">
            <span>© 2026 CRIZA AI. Todos os direitos reservados.</span>
            <span>Conteúdo educativo para formação médica — não substitui avaliação clínica profissional.</span>
          </div>
        </div>
      </footer>

      <div class="lp-modal" data-legal-modal hidden role="dialog" aria-modal="true" aria-labelledby="lp-legal-title">
        <div class="lp-modal__backdrop" data-legal-close></div>
        <div class="lp-modal__dialog">
          <div class="lp-modal__header">
            <h2 id="lp-legal-title" data-legal-title></h2>
            <button type="button" class="lp-modal__close" data-legal-close aria-label="Fechar janela">×</button>
          </div>
          <div class="lp-modal__body" data-legal-body></div>
        </div>
      </div>
    </div>`;

  const mobileToggle = rootElement.querySelector('[data-mobile-toggle]');
  const mobileMenu = rootElement.querySelector('[data-mobile-menu]');

  function closeMobileMenu() {
    if (!mobileMenu || !mobileToggle) return;
    mobileMenu.hidden = true;
    mobileToggle.setAttribute('aria-expanded', 'false');
    mobileToggle.setAttribute('aria-label', 'Abrir menu de navegação');
  }

  mobileToggle?.addEventListener('click', () => {
    const willOpen = mobileMenu.hidden;
    mobileMenu.hidden = !willOpen;
    mobileToggle.setAttribute('aria-expanded', String(willOpen));
    mobileToggle.setAttribute('aria-label', willOpen ? 'Fechar menu de navegação' : 'Abrir menu de navegação');
  });

  rootElement.querySelectorAll('[data-scroll-link]').forEach((link) => {
    link.addEventListener('click', (event) => {
      const targetId = link.getAttribute('href');
      if (!targetId || !targetId.startsWith('#')) return;
      const targetEl = rootElement.querySelector(targetId);
      if (!targetEl) return;
      event.preventDefault();
      closeMobileMenu();
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      targetEl.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
    });
  });

  const specialistDetailEl = rootElement.querySelector('[data-specialist-detail]');
  const specialistButtons = rootElement.querySelectorAll('[data-specialist-id]');
  specialistButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const found = SPECIALISTS.find((item) => item.id === button.dataset.specialistId);
      if (!found || !specialistDetailEl) return;
      specialistButtons.forEach((btn) => {
        const active = btn === button;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      });
      specialistDetailEl.innerHTML = renderSpecialistDetail(found);
    });
  });

  const labTabs = rootElement.querySelectorAll('[data-lab-view]');
  const labPanels = rootElement.querySelectorAll('[data-lab-panel]');
  const labCaption = rootElement.querySelector('[data-lab-caption]');
  labTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.labView;
      labTabs.forEach((btn) => {
        const active = btn === tab;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      });
      labPanels.forEach((panel) => {
        panel.hidden = panel.dataset.labPanel !== target;
      });
      if (labCaption) {
        labCaption.innerHTML = target === 'cutaway'
          ? '<span><strong>Z-Anatomy WebGL</strong> · 9 sistemas corporais</span><span>Cortes Axial · Sagital · Coronal</span>'
          : '<span><strong>Exploração Anatómica Interactiva</strong> · Estruturas identificadas por sistema</span><span>Z-Anatomy · 9 sistemas · Terminologia TA2</span>';
      }
    });
  });

  const dossierEl = rootElement.querySelector('[data-clinical-dossier]');
  const caseButtons = rootElement.querySelectorAll('[data-case-index]');
  caseButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const idx = Number(button.dataset.caseIndex);
      const selected = CLINICAL_CASES_CONTENT.previewCases[idx];
      if (!selected || !dossierEl) return;
      caseButtons.forEach((btn) => {
        const active = btn === button;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      });
      dossierEl.innerHTML = renderClinicalDossier(selected);
    });
  });

  const faqItems = rootElement.querySelectorAll('[data-faq-item]');
  faqItems.forEach((item) => {
    const trigger = item.querySelector('[data-faq-trigger]');
    const panel = item.querySelector('[data-faq-panel]');
    trigger?.addEventListener('click', () => {
      const isOpen = item.classList.contains('is-open');
      faqItems.forEach((other) => {
        const otherTrigger = other.querySelector('[data-faq-trigger]');
        const otherPanel = other.querySelector('[data-faq-panel]');
        other.classList.remove('is-open');
        otherTrigger?.setAttribute('aria-expanded', 'false');
        if (otherPanel) otherPanel.hidden = true;
      });
      if (!isOpen) {
        item.classList.add('is-open');
        trigger.setAttribute('aria-expanded', 'true');
        if (panel) panel.hidden = false;
      }
    });
  });

  const legalModal = rootElement.querySelector('[data-legal-modal]');
  const legalTitle = rootElement.querySelector('[data-legal-title]');
  const legalBody = rootElement.querySelector('[data-legal-body]');

  function closeLegalModal() {
    if (legalModal) legalModal.hidden = true;
  }

  rootElement.querySelectorAll('[data-legal-open]').forEach((button) => {
    button.addEventListener('click', () => {
      const key = button.dataset.legalOpen;
      const content = LEGAL_CONTENT[key];
      if (!content || !legalModal || !legalTitle || !legalBody) return;
      legalTitle.textContent = content.title;
      legalBody.innerHTML = content.sections.map((sec) => `
        <section>
          <h3>${escapeHtml(sec.heading)}</h3>
          <p>${escapeHtml(sec.text)}</p>
        </section>
      `).join('');
      legalModal.hidden = false;
    });
  });

  rootElement.querySelectorAll('[data-legal-close]').forEach((el) => {
    el.addEventListener('click', closeLegalModal);
  });

  rootElement._landingAbort?.abort();
  const abortController = new AbortController();
  rootElement._landingAbort = abortController;

  const onKeyDown = (event) => {
    if (!rootElement.isConnected) {
      abortController.abort();
      return;
    }
    if (event.key === 'Escape') {
      closeMobileMenu();
      closeLegalModal();
    }
  };
  document.addEventListener('keydown', onKeyDown, { signal: abortController.signal });

  const revealTargets = rootElement.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    revealTargets.forEach((el) => observer.observe(el));
  } else {
    revealTargets.forEach((el) => el.classList.add('is-visible'));
  }
}
