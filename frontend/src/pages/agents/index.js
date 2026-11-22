const agents = [
  'Medical Tutor','Medical Research','Anatomy & Physiology','Clinical Diagnostician','Radiology Assistant','Pharmacology Expert','Nursing Mentor','Genetics Specialist','Emergency Medicine','Surgery Assistant','Public Health Analyst','Mental Health Support'
];

export default function renderAgents(rootElement) {
  rootElement.innerHTML = `
    <div class="page">
      <header class="page-header"><div><p class="eyebrow">Ecossistema inteligente</p><h1>Agentes especializados</h1></div></header>
      <div class="agent-grid">
        ${agents.map((name, index) => `<article class="card agent-card ${index < 3 ? 'is-active' : ''}"><span class="agent-symbol">${String(index + 1).padStart(2, '0')}</span><h2>${name}</h2><p>${index < 3 ? 'Activo no MVP' : 'Disponível na próxima fase'}</p><button class="button ${index < 3 ? 'button-accent' : ''}" ${index < 3 ? `data-route="${index === 0 ? '/assistant' : index === 1 ? '/research' : '/laboratory'}"` : 'disabled'}>${index < 3 ? 'Abrir agente' : 'Em breve'}</button></article>`).join('')}
      </div>
    </div>`;
}
