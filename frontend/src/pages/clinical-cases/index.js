import './clinical.css';
import { askMultiAgent } from '../../services/multiagentApi.js';
import { listSolvedCases, saveSolvedCase } from '../../stores/progress/clinicalProgressStore.js';

const AREAS = ['Todas', 'Cardiologia', 'Pneumologia', 'Neurologia', 'Gastroenterologia', 'Obstetrícia', 'Farmacologia'];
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
  {
    id: 'case-07',
    title: 'Epigastralgia com hematémese',
    age: 52,
    sex: 'M',
    specialty: 'Gastroenterologia',
    difficulty: 'Intermédio',
    complaint: 'Dor epigástrica queimosa há uma semana, com dois episódios de hematémese nas últimas 24 horas.',
    history: 'Consumo regular de anti-inflamatórios não esteroides por dor lombar. Sem cirurgias abdominais prévias. Refere melena hoje.',
    vitals: {
      pa: { value: '104/68 mmHg', altered: true },
      fc: { value: '106 bpm', altered: true },
      fr: { value: '20 irpm', altered: false },
      temp: { value: '36,7 °C', altered: false },
      spo2: { value: '97%', altered: false },
    },
    physical: 'Abdómen suave, sensibilidade epigástrica sem defesa. Sem hepatomegalia ou ascites. Pele pale e mucosa seca.',
    labs: 'Hemograma: hemoglobina 9,2 g/dL. Endoscopia digestiva alta: úlcera duodenal posterior com sangramento activo. Teste para Helicobacter pylori positivo.',
    patientQA: [
      { q: 'Toma anti-inflamatórios com frequência?', a: 'Sim, ibuprofeno quase todos os dias.' },
      { q: 'As fezes escureceram?', a: 'Sim, hoje de manhã estavam muito escuras.' },
    ],
    expected: {
      diagnosis: 'Hemorragia digestiva alta por úlcera duodenal associada a AINE e Helicobacter pylori.',
      differentials: 'Varizes esofágicas, gastrite erosiva, síndrome de Mallory-Weiss, carcinoma gástrico.',
      conduct: 'Internamento, jejum, dois acessos venosos, fluidos e transfusão se indicada, inibidor de bomba de protões em infusão, endoscopia terapêutica e erradicação do H. pylori.',
    },
    keywords: ['úlcera', 'hematémese', 'melena', 'endoscopia', 'inibidor de bomba', 'helicobacter', 'transfusão'],
  },
  {
    id: 'case-08',
    title: 'Interação medicamentosa com varfarina',
    age: 67,
    sex: 'F',
    specialty: 'Farmacologia',
    difficulty: 'Avançado',
    complaint: 'NINR aumentado para 6,8 em consulta de rotina, sem queixas ou sangramento evidente.',
    history: 'Varfarina por fibrilação atrial. Iniciou antibioterapia com trimetoprim-sulfametoxazol há oito dias para infeção urinária. Dieta e álcool sem alterações.',
    vitals: {
      pa: { value: '128/80 mmHg', altered: false },
      fc: { value: '88 bpm', altered: false },
      fr: { value: '17 irpm', altered: false },
      temp: { value: '36,8 °C', altered: false },
      spo2: { value: '98%', altered: false },
    },
    physical: 'Sem petéquias, hematomas extensos ou sangramento gengival. Auscultação cardíaca com ritmo irregular. Resto do exame sem alterações.',
    labs: 'INR 6,8 (anterior 2,4). TTPa normal. Função renal e hepática normais. Hemograma sem anemia.',
    patientQA: [
      { q: 'Iniciou algum remédio novo?', a: 'Sim, um antibiótico para a infeção urinária.' },
      { q: 'Notou sangue na urina ou nas fezes?', a: 'Não notei nada.' },
    ],
    expected: {
      diagnosis: 'Potenciação do efeito anticoagulante da varfarina por inibição do CYP2C9 e do metabolismo da vitamina K pelo trimetoprim-sulfametoxazol.',
      differentials: 'Sobredosagem acidental, alteração dietética, insuficiência hepática, interação com anti-inflamatórios ou fitoterápicos.',
      conduct: 'Suspender varfarina temporariamente, avaliar sangramento oculto, considerar vitamina K conforme protocolo e monitorizar INR até estabilização; ajustar antibiótico e reativar anticoagulação quando INR estiver em alvo.',
    },
    keywords: ['varfarina', 'inr', 'interação', 'cyp2c9', 'trimetoprim', 'vitamina k', 'anticoagulação'],
  },
];

const CASE_ART = {
  Cardiologia: `<svg viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="43" fill="#1b2b3d"/><path d="M48 76S16 56 16 37a17 17 0 0 1 32-8 17 17 0 0 1 32 8c0 19-32 39-32 39Z" fill="#ef4444"/><path d="M20 39h13l6-10 9 22 6-13h22" fill="none" stroke="#fecaca" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="48" cy="48" r="38" fill="none" stroke="#f87171" stroke-opacity="0.5" stroke-dasharray="4 6"/></svg>`,
  Pneumologia: `<svg viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="43" fill="#152b3a"/><path d="M48 16v32" stroke="#93c5fd" stroke-width="5" stroke-linecap="round"/><path d="M48 34 30 26M48 34l18-8" stroke="#93c5fd" stroke-width="3"/><path d="M45 36C30 36 18 48 18 66c0 10 8 14 16 10l9-12V36Z" fill="#60a5fa"/><path d="M51 36c15 0 27 12 27 30 0 10-8 14-16 10l-9-12V36Z" fill="#3b82f6"/><path d="M48 40v25" stroke="#dbeafe" stroke-width="2"/></svg>`,
  Neurologia: `<svg viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="43" fill="#2a1d3d"/><path d="M48 18c-9 0-15 6-15 14 0 5 3 8 3 12-6 2-9 7-9 13 0 8 6 13 14 14 2 4 6 7 12 7s10-3 12-7c8-1 14-6 14-14 0-6-3-11-9-13 0-4 3-7 3-12 0-8-6-14-15-14Z" fill="#c084fc"/><path d="M48 20v52M32 36c6-2 9 2 9 7M64 36c-6-2-9 2-9 7M31 58c7-1 10 3 11 8M65 58c-7-1-10 3-11 8" fill="none" stroke="#f3e8ff" stroke-width="2.5" stroke-linecap="round"/><circle cx="48" cy="48" r="39" fill="none" stroke="#e9d5ff" stroke-opacity="0.5" stroke-dasharray="3 7"/></svg>`,
  Gastroenterologia: `<svg viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="43" fill="#3a2417"/><path d="M40 18v16c0 8-12 8-12 20 0 12 9 22 21 22s21-10 21-22c0-10-10-12-10-20V18" fill="#fb923c"/><path d="M38 20h16M40 38c4 6 14 6 18 0" fill="none" stroke="#fed7aa" stroke-width="3" stroke-linecap="round"/><path d="M48 56c-8 0-12 6-12 12 0 5 5 9 12 9s12-4 12-9c0-6-4-12-12-12Z" fill="#f97316"/><circle cx="48" cy="48" r="39" fill="none" stroke="#fdba74" stroke-opacity="0.5" stroke-dasharray="3 6"/></svg>`,
  Obstetrícia: `<svg viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="43" fill="#33202c"/><circle cx="48" cy="24" r="10" fill="#fbcfe8"/><path d="M30 80c0-20 7-36 18-36s18 16 18 36Z" fill="#f472b6"/><ellipse cx="48" cy="66" rx="15" ry="13" fill="#fb7185"/><path d="M48 56v20M40 66h16" stroke="#fff1f2" stroke-width="2" stroke-linecap="round"/></svg>`,
  Farmacologia: `<svg viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="43" fill="#132b2b"/><rect x="30" y="26" width="36" height="48" rx="7" fill="#0f766e"/><rect x="30" y="38" width="36" height="24" rx="3" fill="#5eead4"/><path d="M28 26h40M34 18h28" stroke="#99f6e4" stroke-width="4" stroke-linecap="round"/><g transform="rotate(-32 48 50)"><rect x="38" y="42" width="20" height="12" rx="6" fill="#fbbf24"/><path d="M48 42v12" stroke="#fff7ed" stroke-width="2"/></g></svg>`,
  Urgência: `<svg viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="43" fill="#142a35"/><path d="M12 52h18l6-14 9 30 8-22 6 6h25" fill="none" stroke="#5eead4" stroke-width="3.5" stroke-linejoin="round"/><path d="M48 12v8M48 76v8M12 48h8M76 48h8" stroke="#14b8a6" stroke-width="3" stroke-linecap="round"/></svg>`,
};

const FILTER_ICONS = {
  Todas: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16M4 12h16"/>',
  Cardiologia: '<path d="M12 20S4 14 4 8a4 4 0 0 1 8-2 4 4 0 0 1 8 2c0 6-8 12-8 12Z"/>',
  Pneumologia: '<path d="M12 3v10M12 9 7 6M12 9l5-3M9 11C5 12 4 17 5 20l5-1V11ZM15 11c4 1 5 6 4 9l-5-1V11Z"/>',
  Neurologia: '<path d="M12 4c-3 0-5 2-5 5 0 2 1 3 1 5-2 1-3 3-3 5 0 3 3 5 7 5s7-2 7-5c0-2-1-4-3-5 0-2 1-3 1-5 0-3-2-5-5-5Z"/><path d="M12 5v15"/>',
  Gastroenterologia: '<path d="M10 4v6c0 3-4 3-4 8 0 4 3 7 6 7s6-3 6-7c0-4-4-5-4-8V4"/>',
  Obstetrícia: '<circle cx="12" cy="5" r="3"/><path d="M6 21c0-7 3-11 6-11s6 4 6 11Z"/>',
  Farmacologia: '<rect x="4" y="9" width="16" height="8" rx="4" transform="rotate(-25 12 13)"/><path d="M12 9v8"/>',
};

const VITAL_ICONS = {
  pa: '<path d="M3 12h4l3-6 4 12 3-6h4"/>',
  fc: '<path d="M12 20S5 15 5 9a4 4 0 0 1 7-3 4 4 0 0 1 7 3c0 6-7 11-7 11Z"/>',
  fr: '<path d="M12 3v10M12 9 8 6M12 9l4-3M9 11c-3 1-4 5-3 8l4-1V11ZM15 11c3 1 4 5 3 8l-4-1V11Z"/>',
  temp: '<path d="M10 5a2 2 0 0 1 4 0v8a4 4 0 1 1-4 0V5Z"/><path d="M12 9v7"/>',
  spo2: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11Z"/><path d="M9 15c0 2 1 3 3 3"/>',
};

function splitVital(value) {
  const match = String(value || '').trim().match(/^([\d.,/]+)\s*(.*)$/);
  return match ? { number: match[1], unit: match[2].trim() } : { number: String(value || '—'), unit: '' };
}

function caseArt(specialty) {
  return CASE_ART[specialty] || CASE_ART.Urgência;
}

function filterIcon(area) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${FILTER_ICONS[area] || FILTER_ICONS.Todas}</svg>`;
}

function shortSummary(text) {
  const clean = String(text || '').trim();
  return clean.length > 118 ? `${clean.slice(0, 115).trimEnd()}…` : clean;
}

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
      : 'Avaliação local por indisponibilidade do relatório estruturado do Coordenador Clínico.',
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
  let searchTerm = '';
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
Usa apenas as especialidades: Cardiologia, Pneumologia, Neurologia, Gastroenterologia, Obstetrícia, Farmacologia. Não inventes tratamentos perigosos e mantém conteúdo estritamente educativo.`;

  function solvedFor(id) {
    return solved.find((item) => item.id === id) || null;
  }

  function renderLibrary() {
    rootElement.innerHTML = `
      <div class="page clinical-page criza-cases">
        <header class="cases-hero">
          <div class="cases-hero__content">
            <span class="cases-hero__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 3v6a6 6 0 0 0 12 0V3"/><path d="M12 15v2a4 4 0 0 0 8 0v-2"/><circle cx="20" cy="15" r="2"/></svg></span>
            <div>
              <h1>Casos Clínicos</h1>
              <p>Simule, raciocine e desenvolva suas habilidades médicas</p>
            </div>
          </div>
          <button class="cases-generate" type="button" data-generate>✦ Gerar Novo Caso com IA</button>
        </header>

        <div class="cases-toolbar">
          <label class="cases-search">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/></svg>
            <input type="search" data-search-input placeholder="Pesquisar por caso, especialidade ou sintoma..." aria-label="Pesquisar casos clínicos" />
          </label>
          <div class="cases-filter-row">
            <div class="cases-filter-group" role="group" aria-label="Filtrar por especialidade">
              ${AREAS.map((area) => `<button type="button" class="cases-filter${area === areaFilter ? ' is-active' : ''}" data-area="${area}">${filterIcon(area)}<span>${area}</span></button>`).join('')}
            </div>
            <select class="cases-level" data-level-select aria-label="Filtrar por nível">
              <option value="Todas">Todos os níveis</option>
              ${LEVELS.map((level) => `<option value="${level}"${level === levelFilter ? ' selected' : ''}>${level}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="cases-section-title">
          <svg class="cases-ecg" viewBox="0 0 360 32" preserveAspectRatio="none" aria-hidden="true"><path d="M0 18h40l7-2 6-11 8 23 7-16 6 6h44l7-2 6-9 8 20 6-7h68l7-2 6-12 8 23 7-16 6 6h53" fill="none" stroke="#14b8a6" stroke-width="1.8" stroke-linejoin="round"/></svg>
          <h2>Cenários Clínicos Disponíveis (<span data-cases-count>0</span>)</h2>
        </div>

        <div class="cases-grid" data-cases-grid></div>

        <section class="cases-progress card" aria-label="Seu progresso">
          <span class="cases-progress__trophy" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 4h8v5a4 4 0 0 1-8 0V4Z"/><path d="M8 6H5v2a3 3 0 0 0 3 3M16 6h3v2a3 3 0 0 1-3 3M12 13v4M8 21h8M10 17h4"/></svg></span>
          <div class="cases-progress__info">
            <h3>Seu Progresso</h3>
            <p>Casos Resolvidos: <strong data-progress-count>0 / ${cases.length}</strong></p>
          </div>
          <div class="cases-progress__track"><span data-progress-fill style="width:0%"></span></div>
          <strong class="cases-progress__percent" data-progress-percent>0%</strong>
          <span class="cases-progress__badge">Desafie-se! Torne-se um especialista em medicina</span>
        </section>
      </div>`;
    rootElement.querySelector('[data-search-input]').value = searchTerm;
    renderCasesGrid();
    rootElement.querySelector('[data-generate]').addEventListener('click', generateCase);
    rootElement.querySelector('[data-search-input]').addEventListener('input', (event) => {
      searchTerm = event.target.value.trim().toLowerCase();
      renderCasesGrid();
    });
    rootElement.querySelector('[data-level-select]').addEventListener('change', (event) => {
      levelFilter = event.target.value;
      renderCasesGrid();
    });
  }

  function renderCasesGrid() {
    const grid = rootElement.querySelector('[data-cases-grid]');
    const visible = cases.filter((item) => {
      const matchesArea = areaFilter === 'Todas' || item.specialty === areaFilter;
      const matchesLevel = levelFilter === 'Todas' || item.difficulty === levelFilter;
      const haystack = `${item.title} ${item.specialty} ${item.complaint} ${item.history} ${item.keywords.join(' ')}`.toLowerCase();
      return matchesArea && matchesLevel && (!searchTerm || haystack.includes(searchTerm));
    });

    rootElement.querySelector('[data-cases-count]').textContent = String(visible.length);
    const progressCount = Math.min(solved.length, cases.length);
    const percent = cases.length ? Math.round((progressCount / cases.length) * 100) : 0;
    rootElement.querySelector('[data-progress-count]').textContent = `${progressCount} / ${cases.length}`;
    rootElement.querySelector('[data-progress-fill]').style.width = `${percent}%`;
    rootElement.querySelector('[data-progress-percent]').textContent = `${percent}%`;

    grid.innerHTML = visible.length
      ? visible.map((item) => {
          const done = solvedFor(item.id);
          const levelKey = ({ Básico: 'basico', Intermédio: 'intermedio', Avançado: 'avancado' })[item.difficulty] || 'intermedio';
          return `
            <article class="case-card card">
              <div class="case-card__art case-card__art--${levelKey}">${caseArt(item.specialty)}</div>
              <div class="case-card__body">
                <div class="case-card__badges">
                  <span class="case-card__specialty">${escapeHtml(item.specialty)}</span>
                  <span class="case-card__level level-${levelKey}">${escapeHtml(item.difficulty)}</span>
                </div>
                <h3>${escapeHtml(item.title)}</h3>
                <p class="case-card__summary">${escapeHtml(shortSummary(item.complaint))}</p>
                <p class="case-card__meta">~15 min • Caso completo</p>
              </div>
              <div class="case-card__action">
                ${done ? `<span class="case-card__done" title="Pontuação obtida">✓ Concluído • ${done.score}%</span>` : ''}
                <button class="case-card__start" type="button" data-start-case="${escapeHtml(item.id)}">▶ Iniciar Caso →</button>
              </div>
            </article>`;
        }).join('')
      : '<p class="cases-empty">Nenhum caso corresponde à pesquisa ou aos filtros seleccionados.</p>';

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
  }

  async function generateCase() {
    if (generating) return;
    generating = true;
    const button = rootElement.querySelector('[data-generate]');
    const originalLabel = '✦ Gerar Novo Caso com IA';
    button.textContent = '✦ A criar caso...';
    let generated = null;
    let offline = false;
    try {
      const result = await askMultiAgent({
        query: generationPrompt,
        sessionId: 'criza-clinical-cases',
        targetAgent: 'clinical_reasoning',
        timeoutMs: 12000,
      });
      const parsed = extractJsonObject(result?.response || '');
      if (parsed) generated = normalizeCase({ ...parsed, id: `ai-${Date.now()}`, generated: true }, cases.length);
    } catch (_) {
      offline = true;
    } finally {
      button.textContent = originalLabel;
      generating = false;
    }
    if (!generated) {
      const base = CASES[cases.length % CASES.length];
      generated = normalizeCase({ ...base, id: `ai-${Date.now()}`, generated: true, title: `Variação: ${base.title}` }, cases.length);
      offline = true;
    }
    generated.offline = offline;
    cases.unshift(generated);
    renderLibrary();
    activeCase = generated;
    renderSimulation();
  }

  function appendLog(title, text, status = '') {
    const log = rootElement.querySelector('[data-investigation-log]');
    const entry = document.createElement('article');
    entry.className = 'case-log-entry is-new';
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
    log.querySelector('.case-log-entry.is-intro')?.remove();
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
      const specialistName = ({ clinical_skills: 'Competências Clínicas', research: 'Investigação Científica' })[agent] || title;
      appendLog(title, String(result?.response || 'Sem resposta do especialista.'), `Especialista: ${specialistName}`);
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
          <button type="button" class="sim-back" data-back>← Voltar aos Casos</button>
          <span class="sim-avatar" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="9" r="4"/><path d="M5 21c0-5 3-8 7-8s7 3 7 8"/></svg></span>
          <div class="sim-heading">
            <h1>${escapeHtml(item.title)}</h1>
            <div class="sim-pills">
              <span class="sim-pill sim-pill--specialty">${escapeHtml(item.specialty)}</span>
              <span class="sim-pill level-${({ Básico: 'basico', Intermédio: 'intermedio', Avançado: 'avancado' })[item.difficulty] || 'intermedio'}">${escapeHtml(item.difficulty)}</span>
              <span class="sim-pill sim-pill--patient">${item.age} anos • ${escapeHtml(item.sex === 'F' ? 'Feminino' : 'Masculino')}</span>
            </div>
          </div>
          <span class="sim-status"><i aria-hidden="true"></i>Simulação em Curso</span>
        </header>
        <div class="sim-grid">
          <section class="sim-record card">
            <h2>Prontuário & Investigação Clínica</h2>
            <div class="sim-block"><h3>Queixa Principal</h3><p>${escapeHtml(item.complaint)}</p></div>
            <div class="sim-block"><h3>História da Doença Actual</h3><p>${escapeHtml(item.history)}</p></div>
            <div class="sim-block"><h3>Sinais Vitais</h3>
              <div class="vitals-grid">
                ${Object.entries(item.vitals).map(([key, vital]) => {
                  const parts = splitVital(vital.value);
                  const label = { pa: 'PA', fc: 'FC', fr: 'FR', temp: 'Temp', spo2: 'SpO₂' }[key] || key;
                  return `
                    <div class="vital${vital.altered ? ' is-altered' : ''}" title="${vital.altered ? 'Parâmetro alterado' : 'Dentro do esperado'}">
                      <span class="vital__icon"><svg viewBox="0 0 24 24" aria-hidden="true">${VITAL_ICONS[key] || VITAL_ICONS.pa}</svg></span>
                      <span class="vital__label">${escapeHtml(label)}</span>
                      <strong class="vital__value">${escapeHtml(parts.number)}</strong>
                      <small class="vital__unit">${escapeHtml(parts.unit || '—')}</small>
                    </div>`;
                }).join('')}
              </div>
            </div>
            <div class="sim-block"><h3>Investigação Clínica</h3>
              <div class="investigation-actions">
                <button type="button" data-investigate="physical"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3v6a6 6 0 0 0 12 0V3M12 15v2a4 4 0 0 0 8 0v-2"/><circle cx="20" cy="15" r="2"/></svg>Exame Físico</button>
                <button type="button" data-investigate="labs"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3M8 15h8"/></svg>Exames Laboratoriais / Imagem</button>
              </div>
              <div class="patient-question">
                <span class="patient-question__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 6h16v11H9l-5 4V6Z"/><path d="M8 11h8M8 14h5"/></svg></span>
                <input type="text" data-patient-question placeholder="Perguntar ao Paciente (Anamnese)..." aria-label="Pergunta ao paciente" />
                <button type="button" data-investigate="patient">Perguntar</button>
              </div>
            </div>
            <div class="case-log" data-investigation-log>
              <article class="case-log-entry is-intro"><strong>Registo de Investigação</strong><p>Os achados solicitados aparecem aqui, organizados por ordem cronológica.</p></article>
            </div>
          </section>
          <section class="sim-reasoning card">
            <h2>Raciocínio Diagnóstico</h2>
            <p class="sim-reasoning__hint">Analise os achados antes de submeter. A avaliação é educativa e não substitui um diagnóstico clínico real.</p>
            <form class="reasoning-form" data-reasoning-form>
              <label><span class="reasoning-step">01</span><span>Hipótese Diagnóstica Principal<textarea rows="3" data-answer="diagnosis" placeholder="Qual é a sua hipótese principal?"></textarea></span></label>
              <label><span class="reasoning-step">02</span><span>Diagnósticos Diferenciais<textarea rows="3" data-answer="differentials" placeholder="Liste as principais alternativas..."></textarea></span></label>
              <label><span class="reasoning-step">03</span><span>Conduta Terapêutica Inicial<textarea rows="4" data-answer="conduct" placeholder="O que faria de imediato?"></textarea></span></label>
              <button class="reasoning-submit" type="submit">Submeter Caso para Avaliação</button>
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
            'Competências Clínicas',
          );
        } else if (kind === 'labs') {
          appendLog('Exames Laboratoriais / Imagem', item.labs);
          consultAgent(
            'research',
            `Caso: ${item.title}. Resultados: ${item.labs}. interpreta os achados e indica o que a evidência recomenda verificar a seguir.`,
            'Investigação Científica',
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
      submit.textContent = 'A avaliar o seu raciocínio...';

      const context = {
        caso: { titulo: item.title, queixa: item.complaint, historia: item.history, sinais_vitais: item.vitals },
        respostas_do_estudante: answers,
        referencia: item.expected,
      };
      let report = null;
      try {
        const result = await askMultiAgent({
          query: `És o Coordenador Clínico do CRIZA AI, preceptor de medicina. Avalia as respostas do estudante para o caso "${item.title}" e devolve APENAS JSON válido com: {"score": número 0-100, "acertos": [strings], "pontos_melhorar": [strings], "conduta_recomendada": string, "diagnostico_referencia": string, "comentario": string}. Sê justo, educativo e rigoroso, em Português de Portugal.`,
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
        <div class="preceptorship__head">
          <h3>Relatório de Avaliação <small>${report.source === 'ai' ? 'Avaliação clínica' : 'Avaliação local'}</small></h3>
          <div class="report-score"><strong>${report.score}%</strong><span>${report.score >= 70 ? 'Bom desempenho' : report.score >= 50 ? 'Em progresso' : 'A reforçar'}</span></div>
        </div>
        <div class="report-block"><h4>Pontos Fortes</h4><ul>${(report.acertos.length ? report.acertos : ['—']).map((text) => `<li>${escapeHtml(text)}</li>`).join('')}</ul></div>
        <div class="report-block"><h4>Pontos de Atenção</h4><ul>${(report.pontos_melhorar.length ? report.pontos_melhorar : ['—']).map((text) => `<li>${escapeHtml(text)}</li>`).join('')}</ul></div>
        <div class="report-block"><h4>Diagnóstico de Referência</h4><p>${escapeHtml(report.diagnostico_referencia)}</p></div>
        <div class="report-block"><h4>Conduta Recomendada</h4><p>${escapeHtml(report.conduta_recomendada)}</p></div>
        <p class="report-comment">${escapeHtml(report.comentario)}</p>
        <button type="button" class="report-finish" data-finish-case>Concluir e Voltar aos Casos →</button>`;

      reportBox.querySelector('[data-finish-case]').addEventListener('click', renderLibrary);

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
      submit.textContent = 'Submeter Caso para Avaliação';
      reportBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }

  renderLibrary();
}
