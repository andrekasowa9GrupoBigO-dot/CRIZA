import { getHealth } from '../../services/api/agentService.js';

export default function renderDashboard(rootElement) {
  rootElement.innerHTML = `
    <div class="page dashboard-page">
      <header class="page-header"><div><p class="eyebrow">Visão geral</p><h1>Painel inicial</h1></div><span class="system-badge" data-system-status>Verificando sistema…</span></header>
      <section class="metric-grid">
        <article class="card metric-card"><span>Aprendizagem</span><strong>78%</strong><small>Curso clínico em progresso</small></article>
        <article class="card metric-card"><span>Conversas</span><strong>24</strong><small>Interações recentes</small></article>
        <article class="card metric-card"><span>Biblioteca</span><strong>146</strong><small>Documentos disponíveis</small></article>
      </section>
      <section class="dashboard-grid">
        <article class="card panel"><h2>Agentes activos</h2><div class="agent-list"><button data-route="/assistant">Medical Tutor</button><button data-route="/research">Medical Research</button><button data-route="/laboratory">Anatomy &amp; Physiology</button></div></article>
        <article class="card panel"><h2>Resumo académico</h2><p>Continue a revisão de fisiologia cardiovascular e anatomia de sistema nervoso.</p><div class="progress-track"><span></span></div></article>
      </section>
    </div>`;

  const status = rootElement.querySelector('[data-system-status]');
  getHealth()
    .then(() => { status.textContent = 'Sistema ONLINE'; status.classList.add('is-online'); })
    .catch(() => { status.textContent = 'Sistema OFFLINE'; status.classList.add('is-offline'); });
}
