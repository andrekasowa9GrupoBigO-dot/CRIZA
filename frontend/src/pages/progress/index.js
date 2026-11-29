import './progress.css';
import { getClinicalSummary } from '../../stores/progress/clinicalProgressStore.js';

const ICONS = {
  cases: '<path d="M9 4h6a2 2 0 0 1 2 2v1H7V6a2 2 0 0 1 2-2z"/><path d="M7 7H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2"/><path d="m9 14 2 2 4-4"/>',
  average: '<path d="M4 19V5"/><path d="M4 19h16"/><path d="m7 15 3-4 3 2 4-6"/>',
  last: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
  award: '<circle cx="12" cy="9" r="5"/><path d="m8.5 13.5-1.5 7 5-3 5 3-1.5-7"/>',
  specialties: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  empty: '<path d="M9 4h6a2 2 0 0 1 2 2v1H7V6a2 2 0 0 1 2-2z"/><path d="M7 7H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2"/>',
};

function icon(name) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Data indisponível';
  try {
    return date.toLocaleString('pt-PT', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch (_) {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

function scoreTone(score) {
  if (score >= 85) return { key: 'excellent', label: 'Excelente' };
  if (score >= 70) return { key: 'good', label: 'Bom' };
  return { key: 'review', label: 'A rever' };
}

function averageLabel(average, total) {
  if (!total) return 'A começar';
  if (average >= 85) return 'Excelente';
  if (average >= 70) return 'Consistente';
  if (average >= 50) return 'Em progresso';
  return 'A reforçar';
}

function buildSpecialties(cases) {
  const stats = new Map();
  cases.forEach((item) => {
    const name = item.specialty || 'Geral';
    const entry = stats.get(name) || { count: 0, total: 0, best: 0 };
    entry.count += 1;
    entry.total += item.score;
    entry.best = Math.max(entry.best, item.score);
    stats.set(name, entry);
  });
  return [...stats.entries()]
    .map(([name, entry]) => ({
      name,
      count: entry.count,
      average: Math.round(entry.total / entry.count),
      best: entry.best,
    }))
    .sort((a, b) => b.average - a.average || b.count - a.count);
}

export default function renderProgress(rootElement) {
  const summary = getClinicalSummary();
  const cases = summary.cases;
  const last = cases[0];
  const best = cases.length ? Math.max(...cases.map((item) => item.score)) : null;
  const specialties = buildSpecialties(cases);
  const level = averageLabel(summary.average, summary.total);

  const metricCards = [
    {
      icon: 'cases',
      label: 'Casos resolvidos',
      value: summary.total,
      hint: summary.total === 1 ? '1 simulação concluída' : `${summary.total} simulações concluídas`,
    },
    {
      icon: 'average',
      label: 'Nota média',
      value: `${summary.average}%`,
      hint: level,
    },
    {
      icon: 'last',
      label: 'Última avaliação',
      value: last ? `${last.score}%` : '—',
      hint: last ? formatDate(last.completedAt) : 'Sem registos ainda',
    },
  ];

  const historyMarkup = cases.length
    ? `<div class="criza-progress__timeline">${cases.map((item) => {
        const tone = scoreTone(item.score);
        return `<article class="criza-progress__case">
          <div class="criza-progress__case-head">
            <div class="criza-progress__case-title">
              <strong>${escapeHtml(item.title)}</strong>
              <span>${escapeHtml(item.specialty || 'Geral')}${item.difficulty ? ` • ${escapeHtml(item.difficulty)}` : ''}</span>
            </div>
            <span class="criza-progress__score criza-progress__score--${tone.key}">${item.score}%</span>
          </div>
          <div class="criza-progress__bar criza-progress__bar--${tone.key}"><i style="width:${item.score}%"></i></div>
          <div class="criza-progress__case-foot">
            <span>${escapeHtml(formatDate(item.completedAt))}</span>
            <span class="criza-progress__tone criza-progress__tone--${tone.key}">${tone.label}</span>
          </div>
        </article>`;
      }).join('')}</div>`
    : `<div class="criza-progress__empty">
        <span class="criza-progress__empty-icon">${icon('empty')}</span>
        <h3>Ainda sem casos resolvidos</h3>
        <p>Comece uma simulação clínica para registar o seu desempenho, a nota média e a evolução por especialidade.</p>
        <button class="criza-progress__cta" type="button" data-route="/clinical-cases">Ir para Casos Clínicos →</button>
      </div>`;

  const specialtyMarkup = specialties.length
    ? `<ul class="criza-progress__specialties">${specialties.map((row) => `
        <li class="criza-progress__specialty">
          <div class="criza-progress__specialty-head">
            <span>${escapeHtml(row.name)}</span>
            <strong>${row.average}%</strong>
          </div>
          <div class="criza-progress__bar"><i style="width:${row.average}%"></i></div>
          <small>${row.count} ${row.count === 1 ? 'caso' : 'casos'} • melhor ${row.best}%</small>
        </li>`).join('')}</ul>`
    : `<p class="criza-progress__hint">As especialidades aparecem aqui assim que concluir o primeiro caso clínico.</p>`;

  rootElement.innerHTML = `
    <section class="page criza-progress">
      <header class="criza-progress__hero">
        <div class="criza-progress__hero-copy">
          <p class="criza-progress__eyebrow">CRIZA AI // DESEMPENHO</p>
          <h1>Meu progresso</h1>
          <p class="criza-progress__lead">Acompanhe o seu histórico clínico, a nota média e a evolução por especialidade ao longo das simulações.</p>
          <div class="criza-progress__hero-actions">
            <button class="criza-progress__cta" type="button" data-route="/clinical-cases">Continuar a praticar →</button>
            <span class="criza-progress__chip">${summary.total} ${summary.total === 1 ? 'caso no histórico' : 'casos no histórico'}</span>
          </div>
        </div>
        <div class="criza-progress__gauge" style="--value:${summary.average}" role="img" aria-label="Nota média ${summary.average}%">
          <span class="criza-progress__gauge-value">${summary.average}%</span>
          <span class="criza-progress__gauge-label">Nota média</span>
        </div>
      </header>

      <div class="criza-progress__metrics">
        ${metricCards.map((card) => `<article class="criza-progress__metric">
          <span class="criza-progress__metric-icon">${icon(card.icon)}</span>
          <div class="criza-progress__metric-body">
            <span class="criza-progress__metric-label">${card.label}</span>
            <strong>${card.value}</strong>
            <small>${escapeHtml(card.hint)}</small>
          </div>
        </article>`).join('')}
      </div>

      <div class="criza-progress__grid">
        <article class="criza-progress__panel criza-progress__panel--overview">
          <header class="criza-progress__panel-head">
            <div>
              <p class="criza-progress__panel-eyebrow">VISÃO GERAL</p>
              <h2>Desempenho clínico</h2>
            </div>
            <span class="criza-progress__level">${level}</span>
          </header>

          <div class="criza-progress__overview">
            <div class="criza-progress__stat">
              <span class="criza-progress__stat-icon">${icon('award')}</span>
              <span>Melhor nota</span>
              <strong>${best === null ? '—' : `${best}%`}</strong>
            </div>
            <div class="criza-progress__stat">
              <span class="criza-progress__stat-icon">${icon('specialties')}</span>
              <span>Especialidades</span>
              <strong>${specialties.length}</strong>
            </div>
            <div class="criza-progress__stat">
              <span class="criza-progress__stat-icon">${icon('history')}</span>
              <span>Último caso</span>
              <strong>${last ? `${last.score}%` : '—'}</strong>
            </div>
          </div>

          <div class="criza-progress__average">
            <div class="criza-progress__average-head"><span>Média global</span><strong>${summary.average}%</strong></div>
            <div class="criza-progress__bar criza-progress__bar--large"><i style="width:${summary.average}%"></i></div>
          </div>

          <div class="criza-progress__section-head"><h3>Por especialidade</h3></div>
          ${specialtyMarkup}
        </article>

        <article class="criza-progress__panel criza-progress__panel--history">
          <header class="criza-progress__panel-head">
            <div>
              <p class="criza-progress__panel-eyebrow">REGISTO</p>
              <h2>Histórico de casos clínicos</h2>
            </div>
            <span class="criza-progress__level">${summary.total}</span>
          </header>
          ${historyMarkup}
        </article>
      </div>
    </section>`;
}
