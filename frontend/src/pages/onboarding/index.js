import './onboarding.css';
import { getCurrentStoredUser, saveOnboarding, syncOnboarding, updateUserProfile, logout } from '../../services/api/authService.js';
import { authStore } from '../../stores/auth/authStore.js';
import { voiceStore } from '../../stores/voice/voiceStore.js';

const TOTAL_STEPS = 10;

const STEP_TITLES = [
  'Bem-vindo ao CRIZA!', 'Identificação Pessoal', 'Formação Académica', 'Percurso Académico',
  'Conhecimento e Competências', 'Perfil de Aprendizagem', 'Objectivos Académicos',
  'Preferências de Interacção', 'Interesses Científicos', 'Revisão e Conclusão',
];
const INTEREST_ICONS = {
  Anatomia: '<path d="M12 20s-6-4-6-8a4 4 0 0 1 6-3 4 4 0 0 1 6 3c0 4-6 8-6 8Z"/>',
  Fisiologia: '<path d="M3 12h4l2-5 3 10 2-5h7"/>',
  Histologia: '<circle cx="9" cy="9" r="4"/><circle cx="16" cy="15" r="5"/><circle cx="7" cy="17" r="2.5"/>',
  Bioquímica: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3M8 15h8"/>',
  Microbiologia: '<circle cx="12" cy="12" r="8"/><circle cx="9" cy="10" r="1.5"/><circle cx="15" cy="14" r="2"/><path d="M6 16c3 2 9 2 12-1"/>',
  Farmacologia: '<rect x="3" y="9" width="18" height="7" rx="3.5" transform="rotate(-30 12 12)"/><path d="M9 7 17 16"/>',
  Genética: '<path d="M7 3c0 6 10 6 10 12M7 21c0-6 10-6 10-12M8 7h8M8 17h8"/>',
  Neurociência: '<path d="M9 4c-3 0-5 2-5 5 0 2 1 3 2 4-2 1-3 3-3 5 0 3 3 4 6 4M15 4c3 0 5 2 5 5 0 2-1 3-2 4 2 1 3 3 3 5 0 3-3 4-6 4M12 4v16"/>',
  'IA & Ciência': '<path d="M12 3 3 8v8l9 5 9-5V8l-9-5Z"/><circle cx="12" cy="12" r="3"/><path d="M12 5v4M12 15v4M5 12h4M15 12h4"/>',
  Investigação: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M8 10.5h5M10.5 8v5"/>',
};

const STEP_SYMBOLS = ['✦', '◎', '▣', '◈', '✚', '◐', '★', '◉', '⌕', '✓'];

const LEVEL_RICH = [
  { value: 'Básico', detail: 'Comece pelo essencial com exemplos simples.', icon: '<path d="M4 18h16M6 14l4-4 3 3 5-6"/>' },
  { value: 'Intermédio', detail: 'Já tem bases e quer consolidar conceitos.', icon: '<path d="M4 18h16M5 13l4-4 3 3 4-5 3 3"/>' },
  { value: 'Avançado', detail: 'Prefere detalhe, rigor e discussões aprofundadas.', icon: '<path d="M4 18h16M5 15l4-6 3 4 3-7 4 9"/>' },
];

const DEPTH_RICH = [
  { value: 'Curtas', detail: 'Respostas directas e objectivas.', icon: '<path d="M4 7h16M4 12h10M4 17h7"/>' },
  { value: 'Equilibradas', detail: 'Contexto suficiente sem excessos.', icon: '<path d="M4 7h16M4 12h16M4 17h10"/>' },
  { value: 'Aprofundadas', detail: 'Explicações completas e detalhadas.', icon: '<path d="M4 6h16M4 11h16M4 16h16M4 21h9"/>' },
];
const FORMAT_RICH = [
  { value: 'Textos', detail: 'Esquemas e apontamentos estruturados.', icon: '<path d="M6 3h12v18H6zM9 8h6M9 12h6"/>' },
  { value: 'Imagens', detail: 'Diagramas, ilustrações e modelos 3D.', icon: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m4 18 5-5 4 4 3-3 4 4"/>' },
  { value: 'Vídeos', detail: 'Demonstrações passo a passo.', icon: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>' },
];
const TONE_RICH = [
  { value: 'Amigável', detail: 'Tom próximo, claro e encorajador.', icon: '<circle cx="12" cy="12" r="9"/><path d="M8 14c1.5 2 6.5 2 8 0M9 9h.01M15 9h.01"/>' },
  { value: 'Académico', detail: 'Linguagem técnica e rigor científico.', icon: '<path d="M3 9l9-5 9 5-9 5-9-5ZM6 12v5c3 2 9 2 12 0v-5"/>' },
  { value: 'Formal', detail: 'Comunicação sóbria e profissional.', icon: '<circle cx="12" cy="8" r="4"/><path d="M5 21c0-4 3-7 7-7s7 3 7 7"/>' },
];
const GOAL_ICON_PATHS = [
  '<path d="M4 19V5M4 19h16M8 15l3-4 3 3 5-7"/>',
  '<path d="M4 6h16M4 12h16M4 18h10"/><circle cx="18" cy="18" r="3"/>',
  '<path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h4"/>',
  '<path d="M9 3h6v3H9zM10 6v12a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2V6"/>',
  '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3M8 15h8"/>',
  '<path d="M4 18h16M6 14l4-5 4 4 4-8"/>',
  '<path d="M12 3l8 5v8l-8 5-8-5V8l8-5Z"/><circle cx="12" cy="12" r="3"/>',
  '<path d="M5 4h14v16H5zM9 8h6M9 12h6M9 16h4"/>',
];

const GOALS_DETAILS = {
  'Melhorar as notas': 'Reforçar áreas com menor desempenho.',
  'Compreender disciplinas complexas': 'Explicações passo a passo.',
  'Preparar-se para exames': 'Revisão focada e simulados.',
  'Desenvolver competências clínicas': 'Raciocínio e prática segura.',
  'Aprender investigação científica': 'Evidência e metodologia.',
  'Desenvolver capacidade de análise': 'Interpretar dados e estudos.',
  'Preparar-se para especialização': 'Formação avançada dirigida.',
  'Desenvolver projectos académicos': 'Apoio em trabalhos e relatórios.',
};

const STEP_INSIGHTS = {
  1: { text: 'Um perfil próprio torna cada explicação mais próxima de si.', points: ['Conheça melhor o Assistente', 'Decida o que partilhar'] },
  2: { text: 'Tratá-lo pelo nome preferido cria uma conversa mais natural e humana.', points: ['Identidade e localização', 'Idioma de estudo'] },
  3: { text: 'A sua formação ajusta o vocabulário, a profundidade e os exemplos.', points: ['Curso e instituição', 'Ano e regime de estudo'] },
  4: { text: 'Sabemos o que já estuda e onde precisa de mais apoio.', points: ['Disciplinas activas', 'Dificuldades e investigação'] },
  5: { text: 'O nível certo evita explicações demasiado simples ou densas.', points: ['Auto-avaliação de competências', 'Áreas a reforçar'] },
  6: { text: 'Respeitamos o seu ritmo e formato de aprendizagem favorito.', points: ['Texto, imagens ou vídeo', 'Tempo e horário de estudo'] },
  7: { text: 'Objectivos claros transformam o estudo num plano com direcção.', points: ['Metas académicas', 'Prioridades'] },
  8: { text: 'Escolha como quer que o Assistente fale e responda.', points: ['Tom e formato', 'Voz, texto ou ambos'] },
  9: { text: 'Os seus interesses ganham destaque nos exemplos e sugestões.', points: ['Áreas científicas', 'Foco personalizado'] },
  10: { text: 'Estamos prontos para construir o seu Perfil Inteligente.', points: ['Reveja as respostas', 'Confirme os termos'] },
};

const FIELDS = ['Ciências da Saúde', 'Ciências Naturais', 'Engenharia', 'Ciências Sociais', 'Educação', 'Outra Área'];
const COURSES = ['Medicina', 'Enfermagem', 'Farmácia', 'Outro'];
const YEARS = ['1.º ano', '2.º ano', '3.º ano', '4.º ano', '5.º ano', '6.º ano', 'Internato', 'Graduado'];
const MODES = ['Presencial', 'Online', 'Híbrido'];
const STATUSES = ['Estudante', 'Finalista', 'Graduado'];
const LEVELS = ['Básico', 'Intermédio', 'Avançado'];

const LEARNING_STYLES = [
  { value: 'Visual / Diagramas & 3D', detail: 'Imagens, esquemas e modelos tridimensionais.' },
  { value: 'Auditivo / Explicação Falada', detail: 'Explicações em voz alta e conversação.' },
  { value: 'Prático / Casos Clínicos', detail: 'Aprender resolvendo casos reais simulados.' },
  { value: 'Leitura / Textos Estruturados', detail: 'Resumos, artigos e apontamentos organizados.' },
];
const DEPTHS = ['Explicações curtas e directas', 'Equilibradas', 'Aprofundadas e detalhadas'];
const GOALS = [
  'Melhorar as notas', 'Compreender disciplinas complexas', 'Preparar-se para exames',
  'Desenvolver competências clínicas', 'Aprender investigação científica',
  'Desenvolver capacidade de análise', 'Preparar-se para especialização', 'Desenvolver projectos académicos',
];
const INTERESTS = [
  'Anatomia', 'Fisiologia', 'Histologia', 'Bioquímica', 'Microbiologia',
  'Farmacologia', 'Genética', 'Neurociência', 'Patologia', 'Investigação Científica',
];

const SUBJECT_SETS = {
  Medicina: ['Anatomia', 'Fisiologia', 'Bioquímica', 'Farmacologia', 'Patologia', 'Semiologia', 'Clínica Médica', 'Obstetrícia'],
  Enfermagem: ['Anatomia', 'Fisiologia', 'Semiologia', 'Cuidados Básicos', 'Farmácia Clínica', 'Saúde Materna', 'Urgência'],
  Farmácia: ['Farmacologia', 'Farmacognosia', 'Química Farmacêutica', 'Fisiologia', 'Patologia', 'Bioquímica'],
  Outro: ['Biologia', 'Química', 'Física', 'Matemática', 'Introdução à Saúde'],
};

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function options(values, selected) {
  return values.map((value) => `<option value="${escapeHtml(value)}"${selected === value ? ' selected' : ''}>${escapeHtml(value)}</option>`).join('');
}

function chips(name, values, selected = []) {
  return `<div class="ob-chips">${values.map((value) => `
    <label class="ob-chip"><input type="checkbox" name="${name}" value="${escapeHtml(value)}"${selected.includes(value) ? ' checked' : ''} /><span>${escapeHtml(value)}</span></label>`).join('')}</div>`;
}

function iconSvg(path) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${path || '<circle cx="12" cy="12" r="8"/>'}</svg>`;
}

function choiceCards(name, items, selected) {
  return `<div class="ob-choice-grid">${items.map((item) => {
    const value = typeof item === 'string' ? item : item.value;
    const detail = typeof item === 'string' ? '' : (item.detail || '');
    const icon = typeof item === 'string' ? '' : (item.icon || '');
    return `<label class="ob-choice"><input type="radio" name="${name}" value="${escapeHtml(value)}"${selected === value ? ' checked' : ''} />
      <span class="ob-choice__surface">
        <span class="ob-choice__icon">${iconSvg(icon)}</span>
        <span class="ob-choice__text"><strong>${escapeHtml(value)}</strong>${detail ? `<small>${escapeHtml(detail)}</small>` : ''}</span>
        <span class="ob-choice__check" aria-hidden="true">✓</span>
      </span>
    </label>`;
  }).join('')}</div>`;
}

function field(label, name, value, type = 'text', required = false) {
  return `<label class="ob-field">${escapeHtml(label)}${required ? ' <b>*</b>' : ''}<input type="${type}" name="${name}" value="${escapeHtml(value || '')}"${required ? ' required' : ''} /></label>`;
}

function buildStructuredProfile(data) {
  return {
    'Contexto Académico': {
      area: data.academic.field || '',
      curso: data.academic.course || '',
      ano: data.academic.year || '',
      instituicao: data.academic.institution || '',
      disciplinasPrioritarias: data.trajectory.subjects || [],
      dificuldades: data.trajectory.difficultSubjects || [],
      objectivos: data.goals.top?.length ? data.goals.top : (data.goals.selected || []),
    },
    'Contexto de Aprendizagem': {
      estilo: data.learningStyle.style || '',
      profundidade: data.learningStyle.depth || '',
      ritmo: data.learningStyle.schedule || '',
      tempoDiario: data.learningStyle.dailyMinutes || '',
      areasInteresse: data.interests.areas || [],
    },
    'Contexto de Interacção': {
      idioma: data.personal.language || '',
      nomePreferido: data.personal.preferredName || '',
      tom: data.interaction.tone || '',
      formato: data.interaction.format || '',
      modo: data.interaction.mode || '',
      velocidadeVoz: data.interaction.speed || '',
      estiloTutor: data.interaction.tutorStyle || '',
      correccao: data.interaction.correction || '',
    },
  };
}

export default function renderOnboarding(rootElement) {
  const user = getCurrentStoredUser();
  let onboarding = user.onboarding;
  let step = onboarding.currentStep;
  let message = '';
  let showSuccess = false;

  function navigate(path) {
    const router = window.criza?.router;
    if (router && typeof router.navigate === 'function') router.navigate(path);
    else window.location.href = path;
  }

  function subjectsForCourse(course) {
    return SUBJECT_SETS[course] || SUBJECT_SETS.Outro;
  }

  function sectionForStep() {
    if (step === 2) return 'personal';
    if (step === 3) return 'academic';
    if (step === 4) return 'trajectory';
    if (step === 5) return 'skills';
    if (step === 6) return 'learningStyle';
    if (step === 7) return 'goals';
    if (step === 8) return 'interaction';
    if (step === 9) return 'interests';
    return null;
  }

  function stepMarkup() {
    const d = onboarding.data;
    if (step === 1) {
      return `<div class="ob-intro">
        <h2>Vamos começar?</h2>
        <p>Responda a 10 etapas rápidas para personalizar a sua experiência. Pode voltar e editar sempre que quiser.</p>
        <div class="ob-note"><strong>Privacidade em primeiro lugar</strong><span>As suas respostas ficam guardadas neste dispositivo e são usadas apenas para adaptar explicações, exercícios e recomendações.</span></div>
        <label class="ob-consent"><input type="checkbox" name="consent"${onboarding.consent ? ' checked' : ''} /><span>Autorizo o CRIZA AI a guardar este questionário para personalizar a minha experiência. *</span></label>
      </div>`;
    }
    if (step === 2) {
      const avatar = d.personal.avatarUrl
        ? `<img src="${escapeHtml(d.personal.avatarUrl)}" alt="Foto de perfil" />`
        : '<span>☺</span>';
      return `<div class="ob-step-block"><div class="ob-avatar-picker"><span class="ob-avatar-picker__preview">${avatar}</span><div><strong>Foto de perfil</strong><small>Uma imagem sua torna a experiência mais pessoal.</small><button type="button" data-ob-avatar>Alterar Foto</button><input type="file" accept="image/*" hidden data-ob-avatar-input /><input type="hidden" name="avatarUrl" value="${escapeHtml(d.personal.avatarUrl || '')}" /></div></div>
        <div class="ob-form-grid">
        ${field('Nome Completo', 'fullName', d.personal.fullName, 'text', true)}
        ${field('Nome pelo qual prefere ser chamado', 'preferredName', d.personal.preferredName, 'text', true)}
        ${field('Data de nascimento', 'birthDate', d.personal.birthDate, 'date')}
        ${field('País', 'country', d.personal.country)}
        ${field('Província / Região', 'region', d.personal.region)}
        ${field('Cidade / Município', 'city', d.personal.city)}
        <label class="ob-field">Idioma preferencial<select name="language">${options(['Português (PT)', 'Português (BR)', 'Inglês', 'Francês', 'Espanhol'], d.personal.language)}</select></label>
      </div></div>`;
    }
    if (step === 3) {
      return `<div class="ob-form-grid">
        <label class="ob-field">Área científica <b>*</b><select name="field">${options(FIELDS, d.academic.field)}</select></label>
        <label class="ob-field">Curso <b>*</b><select name="course">${options(COURSES, d.academic.course)}</select></label>
        ${field('Instituição', 'institution', d.academic.institution)}
        ${field('País de estudo', 'studyCountry', d.academic.studyCountry)}
        <label class="ob-field">Ano académico<select name="year">${options(YEARS, d.academic.year)}</select></label>
        <label class="ob-field">Regime<select name="mode">${options(MODES, d.academic.mode)}</select></label>
        <label class="ob-field">Situação<select name="status">${options(STATUSES, d.academic.status)}</select></label>
      </div>
      <p class="ob-tip">As disciplinas e áreas da próxima etapa são ajustadas automaticamente ao curso selecionado.</p>`;
    }
    if (step === 4) {
      const subjects = subjectsForCourse(d.academic.course);
      return `<div class="ob-step-block"><h3>Disciplinas que está a estudar</h3>${chips('subjects', subjects, d.trajectory.subjects || [])}<button type="button" class="ob-add-chip" data-add-chip="subjects">+ Adicionar</button></div>
        <div class="ob-step-block"><h3>Disciplinas com melhores resultados</h3>${chips('bestSubjects', subjects, d.trajectory.bestSubjects || [])}<button type="button" class="ob-add-chip" data-add-chip="bestSubjects">+ Adicionar</button></div>
        <div class="ob-step-block"><h3>Disciplinas com maiores dificuldades</h3>${chips('difficultSubjects', subjects, d.trajectory.difficultSubjects || [])}<button type="button" class="ob-add-chip" data-add-chip="difficultSubjects">+ Adicionar</button></div>
        <div class="ob-step-block"><h3>Investigação científica</h3><div class="ob-radios">${['Sim', 'Não'].map((value) => `<label class="ob-chip"><input type="radio" name="researchExperience" value="${value}"${d.trajectory.researchExperience === value ? ' checked' : ''} /><span>${value}</span></label>`).join('')}</div>
        ${field('Preparação para exames específicos', 'examPrep', d.trajectory.examPrep)}</div>`;
    }
    if (step === 5) {
      const areas = subjectsForCourse(d.academic.course);
      return `<div class="ob-step-block"><h3>Nível de conhecimento geral</h3>${choiceCards('knowledgeLevel', LEVEL_RICH, d.skills.knowledgeLevel)}</div>
        <div class="ob-step-block"><h3>Áreas que domina</h3>${chips('strongAreas', areas, d.skills.strongAreas || [])}<button type="button" class="ob-add-chip" data-add-chip="strongAreas">+ Adicionar</button></div>
        <div class="ob-step-block"><h3>Áreas que pretende melhorar</h3>${chips('improveAreas', areas, d.skills.improveAreas || [])}<button type="button" class="ob-add-chip" data-add-chip="improveAreas">+ Adicionar</button></div>
        <div class="ob-step-block"><h3>Experiência prática clínica / laboratorial</h3><div class="ob-radios">${['Nenhuma', 'Simulações', 'Estágio', 'Prática profissional'].map((value) => `<label class="ob-chip"><input type="radio" name="clinicalExperience" value="${value}"${d.skills.clinicalExperience === value ? ' checked' : ''} /><span>${value}</span></label>`).join('')}</div></div>
        <div class="ob-step-block"><h3>Familiaridade com ferramentas digitais</h3><div class="ob-radios">${LEVELS.map((value) => `<label class="ob-chip"><input type="radio" name="digitalFamiliarity" value="${value}"${d.skills.digitalFamiliarity === value ? ' checked' : ''} /><span>${value}</span></label>`).join('')}</div></div>`;
    }
    if (step === 6) {
      return `<div class="ob-step-block"><h3>Explicações</h3>${choiceCards('depth', DEPTH_RICH, d.learningStyle.depth)}</div>
        <div class="ob-step-block"><h3>Formato preferido</h3>${choiceCards('format', FORMAT_RICH, d.learningStyle.format)}</div>
        <div class="ob-step-block"><h3>Estilo de estudo</h3>${choiceCards('style', [
          { value: 'Teoria', detail: 'Bases conceptuais e fundamentos.', icon: '<path d="M4 5h16v14H4zM8 9h8M8 13h6"/>' },
          { value: 'Exercícios práticos', detail: 'Aprender fazendo e resolvendo.', icon: '<path d="m4 16 6-6 4 4 6-8M15 6h5v5"/>' },
          { value: 'Mistura', detail: 'Teoria e prática em equilíbrio.', icon: '<circle cx="9" cy="9" r="4"/><rect x="12" y="12" width="8" height="8" rx="2"/>' },
        ], d.learningStyle.style)}</div>
        <div class="ob-step-block"><h3>Casos clínicos</h3>${choiceCards('clinicalCases', [
          { value: 'Sim', detail: 'Quero praticar com casos simulados.', icon: '<path d="M9 3h6v3H9zM10 6v12a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2V6"/>' },
          { value: 'Não', detail: 'Prefiro focar no conteúdo teórico.', icon: '<path d="M6 5h12M6 12h12M6 19h8"/>' },
        ], d.learningStyle.clinicalCases)}</div>
        <div class="ob-step-block"><h3>Tempo diário (minutos)</h3>${field('Minutos por dia', 'dailyMinutes', d.learningStyle.dailyMinutes, 'number')}</div>
        <div class="ob-step-block"><h3>Horário habitual</h3>${choiceCards('schedule', ['Manhã', 'Tarde', 'Noite', 'Madrugada'], d.learningStyle.schedule)}</div>`;
    }
    if (step === 7) {
      return `<div class="ob-step-block"><h3>Objectivos académicos <b>*</b></h3><p class="ob-tip">Selecione as suas metas e marque com ★ as que são prioritárias.</p>
        <div class="ob-goals-grid">
          ${GOALS.map((goal, index) => {
            const selected = (d.goals.selected || []).includes(goal);
            const priority = (d.goals.top || []).includes(goal);
            return `<div class="ob-goal-card${selected ? ' is-selected' : ''}${priority ? ' is-priority' : ''}">
              <input class="ob-goal-check" type="checkbox" id="goal-${index}" name="goals" value="${escapeHtml(goal)}"${selected ? ' checked' : ''} hidden />
              <input type="checkbox" name="topGoals" value="${escapeHtml(goal)}"${priority ? ' checked' : ''} hidden />
              <label for="goal-${index}">
                <span class="ob-goal-card__icon">${iconSvg(GOAL_ICON_PATHS[index])}</span>
                <span class="ob-goal-card__text"><strong>${escapeHtml(goal)}</strong><small>${escapeHtml(GOALS_DETAILS[goal] || '')}</small></span>
              </label>
              <button type="button" class="ob-goal-card__priority${priority ? ' is-active' : ''}" data-priority-goal="${escapeHtml(goal)}">★ Prioritário</button>
            </div>`;
          }).join('')}
        </div></div>
        ${field('Outro objectivo (opcional)', 'otherGoal', d.goals.otherGoal)}`;
    }
    if (step === 8) {
      return `<div class="ob-step-block"><h3>Tom de comunicação</h3>${choiceCards('tone', TONE_RICH, d.interaction.tone)}</div>
        <div class="ob-step-block"><h3>Formato das respostas</h3>${choiceCards('format', DEPTH_RICH.map((item) => ({ ...item, value: item.value === 'Aprofundadas' ? 'Detalhadas' : item.value })), d.interaction.format)}</div>
        <div class="ob-step-block"><h3>Modo preferencial</h3>${choiceCards('mode', [
          { value: 'Voz', detail: 'Escutar explicações em voz alta.', icon: '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 11a7 7 0 0 0 14 0M12 18v3"/>' },
          { value: 'Texto', detail: 'Ler respostas com calma.', icon: '<path d="M5 4h14v16H5zM9 9h6M9 13h6"/>' },
          { value: 'Ambos', detail: 'Alternar entre voz e texto.', icon: '<path d="M4 6h10M4 12h16M4 18h10M16 4v8"/>' },
        ], d.interaction.mode)}</div>
        <div class="ob-step-block"><h3>Idioma</h3>${choiceCards('language', ['Português (PT)', 'Português (BR)'], d.interaction.language)}</div>
        <div class="ob-step-block"><h3>Velocidade da voz</h3>${choiceCards('speed', ['Lenta 0.85x', 'Normal 1.0x', 'Rápida 1.2x'], d.interaction.speed)}</div>
        <div class="ob-step-block"><h3>Estilo de orientação</h3>${choiceCards('tutorStyle', ['Professor', 'Orientador', 'Assistente'], d.interaction.tutorStyle)}</div>
        <div class="ob-step-block"><h3>Correcção</h3>${choiceCards('correction', ['Directa', 'Explicativa'], d.interaction.correction)}</div>`;
    }
    if (step === 9) {
      return `<div class="ob-step-block"><h3>Áreas de maior interesse <b>*</b></h3><p class="ob-tip">Estas áreas ganham destaque nos exemplos e recomendações do seu assistente.</p><div class="ob-interest-grid">${INTERESTS.map((value) => `
        <label class="ob-interest"><input type="checkbox" name="interests" value="${escapeHtml(value)}"${(d.interests.areas || []).includes(value) ? ' checked' : ''} />
          <span class="ob-interest__icon">${iconSvg(INTEREST_ICONS[value])}</span>
          <span class="ob-interest__label">${escapeHtml(value)}</span>
          <span class="ob-choice__check" aria-hidden="true">✓</span>
        </label>`).join('')}</div></div>`;
    }
    return reviewMarkup();
  }

  function reviewMarkup() {
    const d = onboarding.data;
    const show = (value) => escapeHtml(Array.isArray(value) ? value.join(', ') : (value || 'Não informado'));
    const card = (title, editSteps, rows) => `<section class="ob-summary__block">
      <header><h3>${title}</h3><div>${editSteps.map((s) => `<button type="button" data-edit-step="${s}">Editar</button>`).join('')}</div></header>
      <dl>${rows.map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${show(value)}</dd></div>`).join('')}</dl>
    </section>`;
    return `<div class="ob-review">
      ${card('Dados Pessoais', [2], [['Nome', d.personal.fullName], ['Preferido', d.personal.preferredName], ['Localização', [d.personal.city, d.personal.country].filter(Boolean).join(', ')], ['Idioma', d.personal.language]])}
      ${card('Formação', [3, 4, 5], [['Curso', d.academic.course], ['Ano', d.academic.year], ['Disciplinas', d.trajectory.subjects], ['Dificuldades', d.trajectory.difficultSubjects], ['Nível', d.skills.knowledgeLevel]])}
      ${card('Preferências', [6, 7, 8, 9], [['Explicações', d.learningStyle.depth], ['Estilo', d.learningStyle.style], ['Objectivos', d.goals.top?.length ? d.goals.top : d.goals.selected], ['Tom', d.interaction.tone], ['Modo', d.interaction.mode], ['Interesses', d.interests.areas]])}
      <label class="ob-consent"><input type="checkbox" name="terms"${onboarding.termsAccepted ? ' checked' : ''} /><span>Aceito os termos de uso e autorizo a personalização do Assistente com os meus dados. *</span></label>
    </div>`;
  }

  function collect() {
    const form = rootElement.querySelector('[data-ob-form]');
    if (!form) return;
    const section = sectionForStep();
    if (step === 1) {
      onboarding.consent = Boolean(form.querySelector('[name="consent"]')?.checked);
      return;
    }
    if (step === 10) {
      onboarding.termsAccepted = Boolean(form.querySelector('[name="terms"]')?.checked);
      return;
    }
    if (!section) return;
    const data = new FormData(form);
    const values = Object.fromEntries(data.entries());
    const group = (name) => [...form.querySelectorAll(`[name="${name}"]:checked`)].map((input) => input.value);
    const target = onboarding.data[section] || {};
    if (step === 4) {
      Object.assign(target, {
        subjects: group('subjects'),
        bestSubjects: group('bestSubjects'),
        difficultSubjects: group('difficultSubjects'),
        researchExperience: values.researchExperience || '',
        examPrep: String(values.examPrep || '').trim(),
      });
    } else if (step === 5) {
      Object.assign(target, {
        knowledgeLevel: values.knowledgeLevel || '',
        strongAreas: group('strongAreas'),
        improveAreas: group('improveAreas'),
        clinicalExperience: values.clinicalExperience || '',
        digitalFamiliarity: values.digitalFamiliarity || '',
      });
    } else if (step === 7) {
      Object.assign(target, {
        selected: group('goals'),
        top: group('topGoals'),
        otherGoal: String(values.otherGoal || '').trim(),
      });
    } else if (step === 9) {
      Object.assign(target, { areas: group('interests') });
    } else {
      Object.assign(target, values);
    }
    onboarding.data[section] = target;
  }

  function validate() {
    const form = rootElement.querySelector('[data-ob-form]');
    if (step === 1 && !onboarding.consent) return 'É necessário autorizar o questionário para continuar.';
    if (step === 2 && (!onboarding.data.personal.fullName || !onboarding.data.personal.preferredName)) return 'Preencha os campos obrigatórios (*).';
    if (step === 3 && (!onboarding.data.academic.field || !onboarding.data.academic.course)) return 'Selecione a área científica e o curso (*).';
    if (step === 4 && !(onboarding.data.trajectory.subjects || []).length) return 'Selecione pelo menos uma disciplina (*).';
    if (step === 5 && !onboarding.data.skills.knowledgeLevel) return 'Selecione o seu nível de conhecimento (*).';
    if (step === 6 && (!onboarding.data.learningStyle.depth || !onboarding.data.learningStyle.format || !onboarding.data.learningStyle.style)) return 'Selecione explicações, formato e estilo (*).';
    if (step === 7 && !(onboarding.data.goals.selected || []).length) return 'Selecione pelo menos um objectivo (*).';
    if (step === 8 && (!onboarding.data.interaction.tone || !onboarding.data.interaction.format || !onboarding.data.interaction.mode)) return 'Selecione tom, formato e modo (*).';
    if (step === 9 && !(onboarding.data.interests.areas || []).length) return 'Selecione pelo menos uma área de interesse (*).';
    if (step === 10 && !onboarding.termsAccepted) return 'Aceite os termos de uso para finalizar (*).';
    if (form && !form.reportValidity()) return 'Preencha os campos obrigatórios (*).';
    return '';
  }

  function persist(nextStep) {
    collect();
    onboarding.currentStep = Math.min(TOTAL_STEPS, Math.max(1, nextStep));
    saveOnboarding(user.id, onboarding);
  }

  async function finish() {
    collect();
    onboarding.currentStep = TOTAL_STEPS;
    onboarding.structuredProfile = buildStructuredProfile(onboarding.data);
    onboarding.completed = true;

    const styleMap = { 'Lenta 0.85x': 0.85, 'Normal 1.0x': 1, 'Rápida 1.2x': 1.2 };
    voiceStore.setSpeechRate(styleMap[onboarding.data.interaction.speed] || 1);
    if (String(onboarding.data.personal.language || '').includes('BR')) voiceStore.setVoiceLocale('pt-BR');
    else voiceStore.setVoiceLocale('pt-PT');
    voiceStore.setTtsEnabled(['Voz', 'Ambos'].includes(onboarding.data.interaction.mode));

    const session = authStore.getState();
    if (session.accessToken && onboarding.data.personal.fullName) {
      authStore.setSession({
        accessToken: session.accessToken,
        user: { ...(session.user || {}), name: onboarding.data.personal.preferredName || onboarding.data.personal.fullName },
      });
    }

    saveOnboarding(user.id, onboarding);
    updateUserProfile({
      name: onboarding.data.personal.preferredName || onboarding.data.personal.fullName || user.name,
      avatarUrl: onboarding.data.personal.avatarUrl || '',
      onboarding,
    });
    await syncOnboarding(user.id, onboarding);
    showSuccess = true;
    render();
  }

  function visualMarkup() {
    const insight = STEP_INSIGHTS[step] || STEP_INSIGHTS[1];
    const d = onboarding.data;
    const name = d.personal.preferredName || d.personal.fullName || 'Por definir';
    const avatar = d.personal.avatarUrl
      ? `<img src="${escapeHtml(d.personal.avatarUrl)}" alt="Foto de perfil" />`
      : escapeHtml(name.slice(0, 1).toUpperCase());
    const item = (label, value) => `<div><small>${label}</small><strong>${escapeHtml(value || 'Por definir')}</strong></div>`;
    return `<article class="ob-editorial ob-editorial--live">
      <header class="ob-editorial__head">
        <span class="ob-editorial__art ob-editorial__art--${step}">${iconSvg(GOAL_ICON_PATHS[(step - 1) % GOAL_ICON_PATHS.length])}</span>
        <span class="ob-editorial__tag">Etapa ${step} de 10</span>
      </header>
      <h2>${STEP_TITLES[step - 1]}</h2>
      <p>${insight.text}</p>
      <div class="ob-editorial__points">
        ${insight.points.map((point, index) => `<div><span>${index === 0 ? '✦' : '✓'}</span><strong>${point}</strong></div>`).join('')}
      </div>
      <section class="ob-live" aria-label="Pré-visualização do perfil">
        <span class="ob-live__label">Pré-visualização do Seu Perfil</span>
        <div class="ob-live__body">
          <div class="ob-live__identity" data-live-identity><span class="ob-live__avatar">${avatar}</span><div><small>Perfil</small><strong>${escapeHtml(name)}</strong></div></div>
          <div class="ob-live__grid">
            ${item('Curso / Ano', [d.academic.course, d.academic.year].filter(Boolean).join(' • '))}
            ${item('Nível', d.skills.knowledgeLevel)}
            ${item('Estilo', d.learningStyle.style || d.learningStyle.depth)}
            ${item('Tom', d.interaction.tone)}
          </div>
        </div>
      </section>
      <footer class="ob-editorial__foot"><span class="ob-editorial__mark">CRIZA</span><small>• Perfil Inteligente</small></footer>
    </article>`;
  }

  function render() {
    if (showSuccess) {
      rootElement.innerHTML = `
        <div class="page ob-page ob-page--success">
          <div class="ob-success">
            <span class="ob-success__check">✓</span>
            <h1>Perfil Construído com Sucesso!</h1>
            <p>O seu Assistente CRIZA já está preparado para estudar consigo.</p>
            <div class="ob-success__logo"><img src="/criza-logo.png" alt="Logótipo CRIZA" /></div>
            <div class="ob-success__summary">
              ${Object.entries(onboarding.structuredProfile || {}).map(([group, values]) => {
                const text = Object.entries(values || {})
                  .map(([key, value]) => (Array.isArray(value) ? value.join(', ') : value))
                  .filter(Boolean)
                  .slice(0, 3)
                  .join(' • ');
                return `<span><strong>${escapeHtml(group)}</strong>${escapeHtml(text || 'Personalizado')}</span>`;
              }).join('')}
            </div>
            <button type="button" class="ob-next" data-ob-enter>Acessar a Plataforma →</button>
          </div>
        </div>`;
      rootElement.querySelector('[data-ob-enter]').addEventListener('click', () => navigate('/'));
      return;
    }

    const percent = Math.round((step / TOTAL_STEPS) * 100);
    const stepper = Array.from({ length: TOTAL_STEPS }, (_, index) => {
      const number = index + 1;
      return `<span class="ob-stepper__item${number === step ? ' is-active' : ''}${number < step ? ' is-done' : ''}"><i>${number < step ? '✓' : number}</i>${number < TOTAL_STEPS ? '<b></b>' : ''}</span>`;
    }).join('');

    rootElement.innerHTML = `
      <div class="page ob-page">
        <header class="ob-header">
          <a class="ob-brand" href="/" data-route="/"><img src="/criza-logo.png" alt="Logótipo CRIZA" /><strong>CRIZA AI</strong></a>
          <div class="ob-header__center">
            <div class="ob-stepper">${stepper}</div>
            <div class="ob-progress"><div class="ob-progress__track"><i style="width:${percent}%"></i></div><small>Etapa ${step} de ${TOTAL_STEPS} • ${percent}%</small></div>
          </div>
          <button type="button" class="ob-exit" data-ob-exit>Sair</button>
        </header>
        <main class="ob-main">
          <div class="ob-layout">
            <aside class="ob-visual">${visualMarkup()}</aside>
            <div class="ob-card">
              <div class="ob-card__eyebrow">Personalização Inteligente</div>
              <h1>${STEP_TITLES[step - 1]}</h1>
              <form class="ob-form" data-ob-form>
                ${stepMarkup()}
                ${message ? `<p class="ob-error">${escapeHtml(message)}</p>` : ''}
                <footer class="ob-actions">
                  <button type="button" class="ob-back" data-ob-back${step === 1 ? ' disabled' : ''}>← Anterior</button>
                  <button type="button" class="ob-next" data-ob-next>${step === 1 ? 'Começar →' : step === TOTAL_STEPS ? 'Finalizar Cadastro ✓' : 'Continuar →'}</button>
                </footer>
              </form>
            </div>
          </div>
        </main>
      </div>`;
    bind();
  }

  function bind() {
    rootElement.querySelector('[data-ob-exit]').addEventListener('click', async () => {
      persist(step);
      await logout();
      authStore.clearSession();
      navigate('/auth');
    });

    rootElement.querySelector('[data-ob-avatar]')?.addEventListener('click', () => rootElement.querySelector('[data-ob-avatar-input]')?.click());
    rootElement.querySelector('[data-ob-avatar-input]')?.addEventListener('change', (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 160;
        canvas.height = 160;
        canvas.getContext('2d').drawImage(image, 0, 0, 160, 160);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        const hidden = rootElement.querySelector('[data-ob-form] [name="avatarUrl"]');
        if (hidden) hidden.value = dataUrl;
        const preview = rootElement.querySelector('.ob-avatar-picker__preview');
        if (preview) preview.innerHTML = `<img src="${dataUrl}" alt="Foto de perfil" />`;
      };
      image.src = URL.createObjectURL(file);
    });

    rootElement.querySelectorAll('[data-priority-goal]').forEach((button) => {
      button.addEventListener('click', () => {
        const card = button.closest('.ob-goal-card');
        const selected = card?.querySelector('.ob-goal-check');
        if (!selected?.checked) return;
        const priority = card.querySelector('input[name="topGoals"]');
        if (!priority) return;
        priority.checked = !priority.checked;
        card.classList.toggle('is-priority', priority.checked);
        button.classList.toggle('is-active', priority.checked);
      });
    });

    const form = rootElement.querySelector('[data-ob-form]');
    form?.addEventListener('input', () => {
      const read = (name) => String(form.querySelector(`[name="${name}"]`)?.value || '').trim();
      const identity = rootElement.querySelector('[data-live-identity]');
      if (identity) {
        const name = read('preferredName') || read('fullName') || 'Por definir';
        identity.querySelector('strong').textContent = name;
        identity.querySelector('.ob-live__avatar').textContent = name.slice(0, 1).toUpperCase();
      }
      const setLive = (index, value) => {
        const element = rootElement.querySelectorAll('.ob-live__grid > div')[index];
        if (element) element.querySelector('strong').textContent = value || 'Por definir';
      };
      setLive(0, [read('course'), read('year')].filter(Boolean).join(' • '));
      setLive(1, read('knowledgeLevel'));
      setLive(2, read('style') || read('depth'));
      setLive(3, read('tone'));
    });

    rootElement.querySelectorAll('[data-add-chip]').forEach((button) => {
      button.addEventListener('click', () => {
        const block = button.parentElement;
        const group = block.querySelector('.ob-chips');
        if (!group || block.querySelector('.ob-inline-add')) return;
        const name = button.dataset.addChip;
        const inline = document.createElement('div');
        inline.className = 'ob-inline-add';
        inline.innerHTML = `<input type="text" maxlength="60" placeholder="Escreva um item..." aria-label="Novo item" /><button type="button">Adicionar</button>`;
        block.append(inline);
        const input = inline.querySelector('input');
        input.focus();
        const confirm = () => {
          const value = input.value.trim();
          if (!value) { inline.remove(); return; }
          const label = document.createElement('label');
          label.className = 'ob-chip';
          label.innerHTML = `<input type="checkbox" name="${name}" value="${escapeHtml(value)}" checked /><span>${escapeHtml(value)}</span>`;
          group.append(label);
          inline.remove();
        };
        inline.querySelector('button').addEventListener('click', confirm);
        input.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') { event.preventDefault(); confirm(); }
          if (event.key === 'Escape') inline.remove();
        });
      });
    });

    rootElement.querySelector('[data-ob-back]').addEventListener('click', () => {
      if (step <= 1) return;
      persist(step - 1);
      step = onboarding.currentStep;
      message = '';
      render();
    });
    rootElement.querySelectorAll('[data-edit-step]').forEach((button) => {
      button.addEventListener('click', () => {
        const target = Number(button.dataset.editStep);
        if (!Number.isFinite(target) || target < 1 || target > 9) return;
        persist(target);
        step = onboarding.currentStep;
        message = '';
        render();
      });
    });
    rootElement.querySelector('[data-ob-next]').addEventListener('click', () => {
      if (step === TOTAL_STEPS) { finish(); return; }
      collect();
      const error = validate();
      if (error) { message = error; render(); return; }
      persist(step + 1);
      step = onboarding.currentStep;
      message = '';
      render();
    });
  }

  render();
}
