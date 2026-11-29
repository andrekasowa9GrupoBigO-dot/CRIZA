import './clinical.css';
import { askMultiAgent } from '../../services/multiagentApi.js';
import { listSolvedCases, saveSolvedCase } from '../../stores/progress/clinicalProgressStore.js';

const AREAS = ['Todas', 'Cardiologia', 'Pneumologia', 'Obstetrícia', 'Neurologia', 'Urgência'];
const LEVELS = ['Básico', 'Intermédio', 'Avançado'];

const CASES = [
  {
    id: 'case-01',
    title: 'Dor torácica com elevação de ST',
    age: 58,
    sex: 'M',
    specialty: 'Cardiologia',
    difficulty: 'Avançado',
    complaint: 'Dor torácica opressiva há 40 minutos, com irradiação para o braço esquerdo.',
    history: 'Hipertenso e fumador. Início súbito durante esforço, associado a sudação fria e náuseas. Sem cirurgia prévia.',
    vitals: {
      pa: { value: '148/92 mmHg', altered: true },
      fc: { value: '112 bpm', altered: true },
      fr: { value: '24 irpm', altered: true },
      temp: { value: '36,8 °C', altered: false },
      spo2: { value: '94%', altered: true },
    },
    physical: 'Doente ansioso, palidez cutânea e sudação. Auscultação cardíaca com ritmo regular, sem sopros; pulmões com murmúrio vesicular simétrico sem crepitações.',
    labs: 'ECG: elevação do segmento ST em II, III e aVF. Troponina I elevada. Ecocardiograma: hipocinesia inferior. Hemograma sem alterações relevantes.',
    patientQA: [
      { q: 'A dor melhora com repouso?', a: 'Não. Continua igual mesmo sentado.' },
      { q: 'Tem falta de ar?', a: 'Sinto o peito pesado, mas consigo respirar.' },
      { q: 'Já teve dor semelhante?', a: 'Há dois meses, mas durou poucos minutos.' },
    ],
    expected: {
      diagnosis: 'Enfarte agudo do miocárdio com elevação de ST (STEMI inferior).',
      differentials: 'Angina instável, dissecção aórtica, pericardite aguda, embolia pulmonar.',
      conduct: 'ECG de 12 derivações imediato, oxigénio se hipóxico, dupla antiagregação, anticoagulação, analgesia e ativação do laboratório de hemodinâmica para intervenção coronariana percutânea primária.',
    },
    keywords: ['enfarte', 'stemi', 'miocárdio', 'elevação de st', 'troponina', 'angioplastia', 'pci', 'antiagregação', 'hemodinâmica'],
  },
  {
    id: 'case-02',
    title: 'Dispneia e febre após viagem longa',
    age: 34,
    sex: 'F',
    specialty: 'Pneumologia',
    difficulty: 'Intermédio',
    complaint: 'Dispneia progressiva há três dias e febre de 38,6 °C após viagem de avião de 12 horas.',
    history: 'Sem doenças crónicas. Refere tosse seca e dor pleurítica à direita. Sem contacto conhecido com doentes respiratórios.',
    vitals: {
      pa: { value: '118/76 mmHg', altered: false },
      fc: { value: '104 bpm', altered: true },
      fr: { value: '26 irpm', altered: true },
      temp: { value: '38,6 °C', altered: true },
      spo2: { value: '91%', altered: true },
    },
    physical: 'Auscultação com diminuição do murmúrio vesicular e crepitações no base direita. Sem edema periférico.',
    labs: 'Radiografia de tórax: consolidação lobar inferior direita. PCR 96 mg/L. Leucocitose com neutrofilia. Procalcitonina ligeiramente elevada.',
    patientQA: [
      { q: 'A tosse é produtiva?', a: 'Sim, escarro amarelado nas últimas 24 horas.' },
      { q: 'Dói ao respirar fundo?', a: 'Sim, sobretudo do lado direito.' },
    ],
    expected: {
      diagnosis: 'Pneumonia comunitária adquirida, provavelmente bacteriana, com hipoxemia.',
      differentials: 'Embolia pulmonar, bronquite aguda, exacerbação de asma, edema pulmonar.',
      conduct: 'Oximetria e gasometria, radiografia de tórax, culturas de escarro, antibioterapia empírica conforme diretrizes, hidratação e suporte respiratório; considerar TC pulmonar se dúvida de embolia.',
    },
    keywords: ['pneumonia', 'consolidação', 'antibiótico', 'hipoxemia', 'radiografia', 'embolia', 'procalcitonina'],
  },
  {
    id: 'case-03',
    title: 'Grávida com dor abdominal súbita',
    age: 29,
    sex: 'F',
    specialty: 'Obstetrícia',
    difficulty: 'Avançado',
    complaint: 'Dor abdominal intensa no quadrante inferior direito há 6 horas, em gravidez de 28 semanas.',
    history: 'Segunda gravidez, sem complicações prévias. Nega contrações regulares ou perda de líquido. Última consulta pré-natal normal.',
    vitals: {
      pa: { value: '102/64 mmHg', altered: true },
      fc: { value: '118 bpm', altered: true },
      fr: { value: '22 irpm', altered: true },
      temp: { value: '37,4 °C', altered: false },
      spo2: { value: '98%', altered: false },
    },
    physical: 'Abdómen distendido, sensibilidade à palpação em fossa ilíaca direita com defesa muscular. Feto com movimentos presentes.',
    labs: 'Leucocitose moderada. Ecografia abdominal: apêndice dilatado com parede espessada. Cardiotocografia sem sinais de sofrimento fetal imediato.',
    patientQA: [
      { q: 'A dor é constante ou em ondas?', a: 'Constante, piorou depois do almoço.' },
      { q: 'Tem contrações?', a: 'Sinto o ventre duro por vezes, mas não é ritmado.' },
    ],
    expected: {
      diagnosis: 'Apendicite aguda na gravidez.',
      differentials: 'Abruptio placentae, ameaça de parto prematuro, torção de ovário, colecistite, pielonefrite.',
      conduct: 'Internamento, avaliação obstétrica e cirúrgica conjunta, reanimação com fluidos, antibioterapia de amplo espectro e decisão de cirurgia com monitorização fetal.',
    },
    keywords: ['apendicite', 'gravidez', 'cirurgia', 'fetal', 'cardiotocografia', 'diagnóstico diferencial', 'antibioterapia'],
  },
  {
    id: 'case-04',
    title: 'Cefaleia súbita "o pior da vida"',
    age: 45,
    sex: 'M',
    specialty: 'Neurologia',
    difficulty: 'Avançado',
    complaint: 'Cefaleia explosiva de início súbito há 90 minutos, descrita como a pior da vida.',
    history: 'Hipertenso sem tratamento regular. Sem antecedentes de enxaqueca. Início durante esforço físico.',
    vitals: {
      pa: { value: '186/108 mmHg', altered: true },
      fc: { value: '96 bpm', altered: true },
      fr: { value: '20 irpm', altered: false },
      temp: { value: '36,9 °C', altered: false },
      spo2: { value: '97%', altered: false },
    },
    physical: 'Consciente, orientado, sem défices focais. Rigidez de nuca ligeira. Fundoscopia sem papiledema.',
    labs: 'TC cerebral sem hemorragia evidente. Angio-TC: aneurisma sacular da artéria cerebral média esquerda. Pressão arterial persistentemente elevada.',
    patientQA: [
      { q: 'Perdeu a visão ou teve aura?', a: 'Não. Foi uma dor muito forte e imediata.' },
      { q: 'Tem vómitos?', a: 'Sim, vomitou duas vezes.' },
    ],
    expected: {
      diagnosis: 'Hemorragia subaracnoide por rotura de aneurisma cerebral (a confirmar com punção lombar se TC negativo).',
      differentials: 'Enxaqueca, cefaleia tensional, meningite, dissecção arterial, trombose de seio venoso.',
      conduct: 'Urgência neurológica: estabilização, controlo da pressão arterial, angio-TC/RM, punção lombar se necessário, consulta neurocirúrgica e tratamento do aneurisma.',
    },
    keywords: ['hemorragia subaracnoide', 'aneurisma', 'cefaleia', 'tc', 'neurocirurgia', 'pressão arterial', 'punção lombar'],
  },
  {
    id: 'case-05',
    title: 'Palpitações e tontura em jovem',
    age: 22,
    sex: 'F',
    specialty: 'Cardiologia',
    difficulty: 'Básico',
    complaint: 'Palpitações intermitentes e tontura leve há duas semanas, sem dor torácica.',
    history: 'Estudante, sem doenças conhecidas. Refere consumo frequente de cafeína e privação de sono. Sem síncope prévia.',
    vitals: {
      pa: { value: '112/70 mmHg', altered: false },
      fc: { value: '98 bpm', altered: false },
      fr: { value: '16 irpm', altered: false },
      temp: { value: '36,6 °C', altered: false },
      spo2: { value: '99%', altered: false },
    },
    physical: 'Auscultação cardíaca com batimentos regulares, sem sopros. Resto do exame físico normal.',
    labs: 'ECG: ritmo sinusal normal, sem pré-excitação. Hemograma e eletrólitos normais. TSH normal. Holter: raros batimentos ectópicos supra-ventriculares.',
    patientQA: [
      { q: 'Quando começam as palpitações?', a: 'Normalmente quando estou a estudar tarde e bebo café.' },
      { q: 'Já desmaiou?', a: 'Não, apenas sinto a cabeça leve.' },
    ],
    expected: {
      diagnosis: 'Palpitações benignas associadas a estimulantes e privação de sono.',
      differentials: 'Arritmia supraventricular, hipertiroidismo, anemia, ansiedade,efeitos de estimulantes.',
      conduct: 'Tranquilizar, reduzir cafeína, melhorar sono, ECG e Holter se persistência; reavaliação se síncope ou arritmia documentada.',
    },
    keywords: ['ritmo sinusal', 'cafeína', 'sono', 'holter', 'arritmia', 'tranquilizar', 'estimulantes'],
  },
  {
    id: 'case-06',
    title: 'Dor abdominal inferior direita',
    age: 19,
    sex: 'M',
    specialty: 'Urgência',
    difficulty: 'Intermédio',
    complaint: 'Dor no quadrante inferior direito há 18 horas, com perda de apetite.',
    history: 'Inicialmente periumbilical, migrada para a fossa ilíaca direita. Nega diarreia ou disúria. Sem febre referida em casa.',
    vitals: {
      pa: { value: '124/78 mmHg', altered: false },
      fc: { value: '92 bpm', altered: false },
      fr: { value: '18 irpm', altered: false },
      temp: { value: '37,8 °C', altered: true },
      spo2: { value: '98%', altered: false },
    },
    physical: 'Sensibilidade e defesa na fossa ilíaca direita, com sinal de Rovsing positivo. Resto do abdómen suave.',
    labs: 'Leucocitose com neutrofilia. PCR 78 mg/L. Urina sem leucócitos. Ecografia: apêndice dilatado de 7 mm.',
    patientQA: [
      { q: 'A dor começou à volta do umbigo?', a: 'Sim, depois desceu para o lado direito.' },
      { q: 'Tem náuseas?', a: 'Sim, e não quero comer.' },
    ],
    expected: {
      diagnosis: 'Apendicite aguda não complicada.',
      differentials: 'Gastroenterite, litiase ureteral,adenite mesentérica, diverticulite do ceco, torção de testículo.',
      conduct: 'Avaliação cirúrgica, jejum, analgesia, fluidos e antibioterapia conforme protocolo; apendicectomia laparoscópica precoce.',
    },
    keywords: ['apendicite', 'rovsing', 'laparoscopia', 'cirurgia', 'leucocitose', 'antibioterapia', 'fossa ilíaca'],
  },
];

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function extractJsonObject(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object') return parsed;
  } catch (_) {}
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const parsed = JSON.parse(match[0]);
      if (parsed && typeof parsed === 'object') return parsed;
    } catch (_) {}
  }
  return null;
}

function normalizeVitals(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  return Object.fromEntries(['pa', 'fc', 'fr', 'temp', 'spo2'].map((key) => {
    const value = source[key];
    return [key, {
      value: String((value && (value.value ?? value)) || '—'),
      altered: Boolean(value && typeof value === 'object' ? value.altered : false),
    }];
  }));
}

function normalizeCase(raw, fallbackIndex = 0) {
  const reference = CASES[fallbackIndex % CASES.length];
  const source = raw && typeof raw === 'object' ? raw : {};
  const expected = source.expected && typeof source.expected === 'object' ? source.expected : {};
  return {
    id: String(source.id || `ai-${Date.now()}`),
    title: String(source.title || reference.title),
    age: Number(source.age) || reference.age,
    sex: String(source.sex || reference.sex),
    specialty: String(source.specialty || reference.specialty),
    difficulty: LEVELS.includes(source.difficulty) ? source.difficulty : 'Intermédio',
    complaint: String(source.complaint || source.chief_complaint || reference.complaint),
    history: String(source.history || source.history_of_present_illness || reference.history),
    vitals: normalizeVitals(source.vitals),
    physical: String(source.physical || source.physical_exam || reference.physical),
    labs: String(source.labs || source.investigations || reference.labs),
    patientQA: Array.isArray(source.patientQA) && source.patientQA.length
      ? source.patientQA.map((item) => ({
          q: String(item?.q || item?.question || 'Pergunta'),
          a: String(item?.a || item?.answer || 'Resposta'),
        }))
      : reference.patientQA,
    expected: {
      diagnosis: String(expected.diagnosis || reference.expected.diagnosis),
      differentials: String(expected.differentials || reference.expected.differentials),
      conduct: String(expected.conduct || reference.expected.conduct),
    },
    keywords: Array.isArray(source.keywords) && source.keywords.length
      ? source.keywords.map((item) => String(item).toLowerCase())
      : reference.keywords,
    generated: Boolean(source.generated),
  };
}

function localReport(caseItem, answers, offline = false) {
  const text = `${answers.diagnosis} ${answers.differentials} ${answers.conduct}`.toLowerCase();
  const hits = caseItem.keywords.filter((keyword) => text.includes(keyword));
  const ratio = caseItem.keywords.length ? hits.length / caseItem.keywords.length : 0;
  const score = Math.max(10, Math.min(100, Math.round(35 + ratio * 65)));
  const missed = caseItem.keywords.filter((keyword) => !text.includes(keyword)).slice(0, 4);
  return {
    score,
    acertos: hits.length
      ? [`Identificou ${hits.length} conceito(s)-chave: ${hits.join(', ')}.`]
      : ['Estrutura a melhorar: identifique o diagnóstico principal com base na queixa e nos sinais vitais.'],
    pontos_melhorar: missed.length
      ? [`Não referiu: ${missed.join(', ')}.`]
      : ['Boa cobertura dos pontos essenciais; aprofunde a justificação fisiopatológica.'],
    conduta_recomendada: caseItem.expected.conduct,
    diagnostico_referencia: caseItem.expected.diagnosis,
    comentario: offline
      ? 'Avaliação local (IA offline): revisão comparada com a referência do caso.'
      : 'Avaliação local por indisponibilidade do relatório estruturado do Master Agent.',
    source: 'local',
  };
}

function parseReport(text, caseItem, answers) {
  const parsed = extractJsonObject(text);
  if (!parsed) return localReport(caseItem, answers, false);
  const list = (value) => (Array.isArray(value)
    ? value.map((item) => String(item || '').trim()).filter(Boolean)
    : String(value || '').split(/\n+/).map((item) => item.trim()).filter(Boolean));
  return {
    score: Math.max(0, Math.min(100, Math.round(Number(parsed.score ?? parsed.nota ?? 0)))),
    acertos: list(parsed.acertos ?? parsed.strengths),
    pontos_melhorar: list(parsed.pontos_melhorar ?? parsed.improvements ?? parsed.pontos_a_melhorar),
    conduta_recomendada: String(parsed.conduta_recomendada || caseItem.expected.conduct),
    diagnostico_referencia: String(parsed.diagnostico_referencia || caseItem.expected.diagnosis),
    comentario: String(parsed.comentario || parsed.comentario_final || 'Relatório da equipa multiagente.'),
    source: 'ai',
  };
}

export default function renderClinicalCases(rootElement) {
  const cases = [...CASES];
  let areaFilter = 'Todas';
  let levelFilter = 'Todas';
  let solved = listSolvedCases();
  let activeCase = null;
  let generating = false;

  const generationPrompt = `Cria UM caso clínico realista e educativo para estudo médico, em Português de Portugal.
Devolve APENAS um objecto JSON válido com as chaves:
{
  "title": "título curto",
  "age": 54,
  "sex": "F",
  "specialty": "Cardiologia",
  "difficulty": "Intermédio",
  "complaint": "queixa principal",
  "history": "história da doença atual",
  "vitals": {"pa": {"value": "120/80 mmHg", "altered": false}, "fc": {"value": "80 bpm", "altered": false}, "fr": {"value": "16 irpm", "altered": false}, "temp": {"value": "36,7 °C", "altered": false}, "spo2": {"value": "98%", "altered": false}},
  "physical": "achados do exame físico",
  "labs": "resultados de exames laboratoriais e imagem",
  "patientQA": [{"q": "pergunta ao paciente", "a": "resposta curta"}],
  "expected": {"diagnosis": "...", "differentials": "...", "conduct": "..."},
  "keywords": ["conceito1", "conceito2", "conceito3"]
}
Usa apenas as especialidades: Cardiologia, Pneumologia, Obstetrícia, Neurologia, Urgência. Não inventes tratamentos perigosos e mantém conteúdo estritamente educativo.`;

  function solvedFor(id) {
    return solved.find((item) => item.id === id) || null;
  }

  function renderLibrary() {
    rootElement.innerHTML = `
      <div class="page clinical-page criza-cases">
        <header class="cases-hero">
          <div>
            <p class="cases-eyebrow">CRIZA AI // SIMULADOR CLÍNICO</p>
            <h1>Casos Clínicos Interactivos</h1>
            <p>Treine raciocínio diagnóstico, semiologia e conduta terapêutica com a equipa multiagente</p>
          </div>
          <button class="cases-generate" type="button" data-generate>+ Gerar Novo Caso com IA</button>
        </header>
        <div class="cases-controls">
          <div class="cases-filter-group" role="group" aria-label="Filtrar por área">
            ${AREAS.map((area) => `<button type="button" class="cases-filter${area === areaFilter ? ' is-active' : ''}" data-area="${area}">${area}</button>`).join('')}
          </div>
          <div class="cases-filter-group" role="group" aria-label="Filtrar por dificuldade">
            <button type="button" class="cases-filter${levelFilter === 'Todas' ? ' is-active' : ''}" data-level="Todas">Todas</button>
            ${LEVELS.map((level) => `<button type="button" class="cases-filter${levelFilter === level ? ' is-active' : ''}" data-level="${level}">${level}</button>`).join('')}
          </div>
          <span class="cases-summary" data-cases-summary></span>
        </div>
        <div class="cases-grid" data-cases-grid></div>
      </div>`;
    renderCasesGrid();
  }

  function renderCasesGrid() {
    const grid = rootElement.querySelector('[data-cases-grid]');
    const visible = cases.filter((item) => (
      (areaFilter === 'Todas' || item.specialty === areaFilter)
      && (levelFilter === 'Todas' || item.difficulty === levelFilter)
    ));
    rootElement.querySelector('[data-cases-summary]').textContent =
      `${visible.length} caso(s) • ${solved.length} resolvido(s)`;
    rootElement.querySelector('[data-generate]').addEventListener('click', generateCase);
    grid.innerHTML = visible.length
      ? visible.map((item) => {
          const done = solvedFor(item.id);
          return `
            <article class="case-card card">
              <div class="case-card__top"><span class="case-card__specialty">${escapeHtml(item.specialty)}</span><span class="case-card__level level-${({ Básico: 'basico', Intermédio: 'intermedio', Avançado: 'avancado' })[item.difficulty] || 'intermedio'}">${escapeHtml(item.difficulty)}</span></div>
              <h2>${escapeHtml(item.title)}</h2>
              <p class="case-card__patient">${item.age} anos • ${escapeHtml(item.sex === 'F' ? 'Feminino' : 'Masculino')}</p>
              <p class="case-card__complaint">${escapeHtml(item.complaint)}</p>
              <div class="case-card__footer">
                ${done ? `<span class="case-card__done" title="Pontuação obtida">✓ Concluído • ${done.score}%</span>` : '<span class="case-card__pending">Por resolver</span>'}
                <button class="case-card__start" type="button" data-start-case="${escapeHtml(item.id)}">Iniciar Simulação →</button>
              </div>
            </article>`;
        }).join('')
      : '<p class="cases-empty">Nenhum caso corresponde aos filtros seleccionados.</p>';

    grid.querySelectorAll('[data-start-case]').forEach((button) => {
      button.addEventListener('click', () => {
        activeCase = cases.find((item) => item.id === button.dataset.startCase);
        if (activeCase) renderSimulation();
      });
    });
    rootElement.querySelectorAll('[data-area]').forEach((button) => {
      button.addEventListener('click', () => {
        areaFilter = button.dataset.area;
        rootElement.querySelectorAll('[data-area]').forEach((item) => item.classList.toggle('is-active', item === button));
        renderCasesGrid();
      });
    });
    rootElement.querySelectorAll('[data-level]').forEach((button) => {
      button.addEventListener('click', () => {
        levelFilter = button.dataset.level;
        rootElement.querySelectorAll('[data-level]').forEach((item) => item.classList.toggle('is-active', item === button));
        renderCasesGrid();
      });
    });
  }

  async function generateCase() {
    if (generating) return;
    generating = true;
    const button = rootElement.querySelector('[data-generate]');
    button.disabled = true;
    button.textContent = 'A gerar caso clínico...';
    let generated = null;
    let offline = false;
    try {
      const result = await askMultiAgent({
        query: generationPrompt,
        sessionId: 'criza-clinical-cases',
        targetAgent: 'clinical_reasoning',
        timeoutMs: 120000,
      });
      const parsed = extractJsonObject(result?.response || '');
      if (parsed) generated = normalizeCase({ ...parsed, id: `ai-${Date.now()}`, generated: true }, cases.length);
    } catch (_) {
      offline = true;
    }
    if (!generated) {
      const base = CASES[cases.length % CASES.length];
      generated = normalizeCase({ ...base, id: `ai-${Date.now()}`, generated: true, title: `Variação: ${base.title}` }, cases.length);
      offline = true;
    }
    generated.offline = offline;
    cases.unshift(generated);
    generating = false;
    renderLibrary();
    activeCase = generated;
    renderSimulation();
  }

  function appendLog(title, text, status = '') {
    const log = rootElement.querySelector('[data-investigation-log]');
    const entry = document.createElement('article');
    entry.className = 'case-log-entry';
    const heading = document.createElement('strong');
    heading.textContent = title;
    const body = document.createElement('p');
    body.textContent = text;
    entry.append(heading, body);
    if (status) {
      const note = document.createElement('small');
      note.className = 'case-log-status';
      note.textContent = status;
      entry.append(note);
    }
    log.prepend(entry);
  }

  async function consultAgent(agent, prompt, title) {
    try {
      const result = await askMultiAgent({
        query: prompt,
        sessionId: 'criza-clinical-cases',
        targetAgent: agent,
        timeoutMs: 120000,
      });
      appendLog(title, String(result?.response || 'Sem resposta do especialista.'), `Especialista: ${agent}`);
    } catch (_) {
      appendLog(title, 'Especialista indisponível; dados locais do caso apresentados acima.', 'IA offline');
    }
  }

  function matchPatientAnswer(question) {
    const normalized = question.toLowerCase();
    const found = activeCase.patientQA.find((item) => {
      const words = item.q.toLowerCase().split(/\s+/).filter((word) => word.length > 3);
      return words.some((word) => normalized.includes(word));
    });
    return found ? found.a : 'Não tenho mais informação para além do que já referi. Pode perguntar de outra forma?';
  }

  function renderSimulation() {
    const item = activeCase;
    rootElement.innerHTML = `
      <div class="page clinical-page criza-cases is-simulating">
        <header class="sim-topbar">
          <button type="button" data-back>← Voltar aos Casos</button>
          <div><h1>${escapeHtml(item.title)}</h1><small>${item.age} anos • ${escapeHtml(item.sex === 'F' ? 'Feminino' : 'Masculino')} • ${escapeHtml(item.specialty)} • ${escapeHtml(item.difficulty)}</small></div>
          <span class="sim-status">● Simulação Activa</span>
        </header>
        <div class="sim-grid">
          <section class="sim-record card">
            <h2>Prontuário & Investigação Clínica</h2>
            <div class="sim-block"><h3>Queixa Principal</h3><p>${escapeHtml(item.complaint)}</p></div>
            <div class="sim-block"><h3>História da Doença Actual</h3><p>${escapeHtml(item.history)}</p></div>
            <div class="sim-block"><h3>Sinais Vitais</h3>
              <div class="vitals-grid">
                ${Object.entries(item.vitals).map(([key, vital]) => `
                  <div class="vital${vital.altered ? ' is-altered' : ''}"><span>${escapeHtml({ pa: 'PA', fc: 'FC', fr: 'FR', temp: 'Temp', spo2: 'SpO₂' }[key])}</span><strong>${escapeHtml(vital.value)}</strong>${vital.altered ? '<small>Alterado</small>' : ''}</div>`).join('')}
              </div>
            </div>
            <div class="sim-block"><h3>Investigação Clínica</h3>
              <div class="investigation-actions">
                <button type="button" data-investigate="physical">Solicitar Exame Físico</button>
                <button type="button" data-investigate="labs">Solicitar Exames Laboratoriais / Imagem</button>
              </div>
              <div class="patient-question">
                <input type="text" data-patient-question placeholder="Fazer pergunta ao paciente (anamnese)..." aria-label="Pergunta ao paciente" />
                <button type="button" data-investigate="patient">Fazer Pergunta ao Paciente</button>
              </div>
            </div>
            <div class="case-log" data-investigation-log><article class="case-log-entry"><strong>Registo de investigação</strong><p>Os achados pedidos aparecem aqui.</p></article></div>
          </section>
          <section class="sim-reasoning card">
            <h2>Raciocínio Diagnóstico</h2>
            <form class="reasoning-form" data-reasoning-form>
              <label>Hipótese Diagnóstica Principal<textarea rows="3" data-answer="diagnosis" placeholder="Qual é a sua hipótese principal?"></textarea></label>
              <label>Diagnósticos Diferenciais<textarea rows="3" data-answer="differentials" placeholder="Liste as principais alternativas..."></textarea></label>
              <label>Conduta Terapêutica Inicial<textarea rows="4" data-answer="conduct" placeholder="O que faria de imediato?"></textarea></label>
              <button class="reasoning-submit" type="submit">Submeter para Avaliação da Equipa IA</button>
            </form>
            <div class="preceptorship" data-report hidden></div>
          </section>
        </div>
      </div>`;

    rootElement.querySelector('[data-back]').addEventListener('click', renderLibrary);

    rootElement.querySelectorAll('[data-investigate]').forEach((button) => {
      button.addEventListener('click', () => {
        const kind = button.dataset.investigate;
        if (kind === 'physical') {
          appendLog('Exame Físico', item.physical);
          consultAgent(
            'clinical_skills',
            `Caso: ${item.title}. Queixa: ${item.complaint}. Exame físico: ${item.physical}. Comenta semiologicamente os achados e o que procurar a seguir.`,
            'Clinical Skills',
          );
        } else if (kind === 'labs') {
          appendLog('Exames Laboratoriais / Imagem', item.labs);
          consultAgent(
            'research',
            `Caso: ${item.title}. Resultados: ${item.labs}. interpreta os achados e indica o que a evidência recomenda verificar a seguir.`,
            'Medical Research',
          );
        } else {
          const input = rootElement.querySelector('[data-patient-question]');
          const question = input.value.trim() || 'Como se sente neste momento?';
          appendLog(`Paciente: ${question}`, matchPatientAnswer(question));
          input.value = '';
        }
      });
    });

    rootElement.querySelector('[data-reasoning-form]').addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const answers = {
        diagnosis: form.elements.diagnosis.value.trim(),
        differentials: form.elements.differentials.value.trim(),
        conduct: form.elements.conduct.value.trim(),
      };
      if (!answers.diagnosis && !answers.differentials && !answers.conduct) return;
      const submit = form.querySelector('.reasoning-submit');
      submit.disabled = true;
      submit.textContent = 'A avaliar com a equipa multiagente...';

      const context = {
        caso: { titulo: item.title, queixa: item.complaint, historia: item.history, sinais_vitais: item.vitals },
        respostas_do_estudante: answers,
        referencia: item.expected,
      };
      let report = null;
      try {
        const result = await askMultiAgent({
          query: `És o Master Agent do CRIZA AI, preceptor de medicina. Avalia as respostas do estudante para o caso "${item.title}" e devolve APENAS JSON válido com: {"score": número 0-100, "acertos": [strings], "pontos_melhorar": [strings], "conduta_recomendada": string, "diagnostico_referencia": string, "comentario": string}. Sê justo, educativo e rigoroso, em Português de Portugal.`,
          sessionId: 'criza-clinical-cases',
          context,
          timeoutMs: 120000,
        });
        report = parseReport(result?.response || '', item, answers);
      } catch (_) {
        report = localReport(item, answers, true);
      }

      const reportBox = rootElement.querySelector('[data-report]');
      reportBox.hidden = false;
      reportBox.innerHTML = `
        <h3>Relatório de Preceptoria <small>${report.source === 'ai' ? 'Equipa Multiagente' : 'Avaliação local (IA offline)'}</small></h3>
        <div class="report-score"><strong>${report.score}%</strong><span>${report.score >= 70 ? 'Aprovado' : report.score >= 50 ? 'Em progresso' : 'A reforçar'}</span></div>
        <div class="report-block"><h4>Acertos</h4><ul>${(report.acertos.length ? report.acertos : ['—']).map((text) => `<li>${escapeHtml(text)}</li>`).join('')}</ul></div>
        <div class="report-block"><h4>Pontos a Melhorar</h4><ul>${(report.pontos_melhorar.length ? report.pontos_melhorar : ['—']).map((text) => `<li>${escapeHtml(text)}</li>`).join('')}</ul></div>
        <div class="report-block"><h4>Diagnóstico de Referência</h4><p>${escapeHtml(report.diagnostico_referencia)}</p></div>
        <div class="report-block"><h4>Conduta Recomendada</h4><p>${escapeHtml(report.conduta_recomendada)}</p></div>
        <p class="report-comment">${escapeHtml(report.comentario)}</p>`;

      saveSolvedCase({
        id: item.id,
        title: item.title,
        specialty: item.specialty,
        difficulty: item.difficulty,
        score: report.score,
        completedAt: new Date().toISOString(),
      });
      solved = listSolvedCases();
      window.dispatchEvent(new CustomEvent('criza:clinical-progress', { detail: { total: solved.length } }));
      submit.disabled = false;
      submit.textContent = 'Submeter para Avaliação da Equipa IA';
      reportBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }

  renderLibrary();
}
