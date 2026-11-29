import './academy.css';
import { askMultiAgent } from '../../services/multiagentApi.js';
import { setSelectedAgent } from '../../stores/agent/agentSelectionStore.js';
import { queuePrompt } from '../../stores/session/handoffStore.js';
import { setLabFocus } from '../../stores/lab/labFocusStore.js';
import { renderMarkdown } from '../../utils/renderMarkdown.js';
import {
  getAcademyProgress,
  getAcademySummary,
  markModuleComplete,
  recordFlashcard,
  recordQuizResult,
} from '../../stores/academy/academyProgressStore.js';

const PLAN_STORAGE_KEY = 'criza_study_plan';
const ACADEMY_SESSION = 'criza-academy';

const QUICK_TOPICS = [
  'Sistema Cardiovascular',
  'Antibióticos Beta-lactâmicos',
  'Pré-eclâmpsia',
  'Insuficiência Cardíaca',
  'AVC Isquémico',
];

const TRACKS = [
  {
    id: 'anatomia',
    name: 'Anatomia & Fisiologia',
    level: 'Fundamental',
    icon: 'anatomy',
    description: 'Estrutura e função dos grandes sistemas, com ponte directa para o Laboratório 3D.',
    modules: [
      {
        id: 'cardiovascular',
        title: 'Sistema Cardiovascular',
        summary: 'Coração, câmaras, válvulas e circulação sistémica.',
        lab: { target: 'heart', label: 'Coração' },
        content: `## Objectivos
Compreender a anatomia funcional do coração e a lógica da circulação.

## Estrutura
- Quatro câmaras: aurículas (recepção) e ventrículos (ejeção).
- Válvulas auriculoventriculares: tricúspide (direita) e mitral (esquerda).
- Válvulas semilunares: pulmonar e aórtica.

## Fisiologia
- O ventrículo direito impulsiona sangue para a circulação pulmonar; o esquerdo para a sistémica.
- Débito cardíaco = frequência cardíaca × volume sistólico.
- A pré-carga, a pós-carga e a contratilidade determinam o volume sistólico.

## Aplicação clínica
- Sopro sistólico na auscultação pode traduzir estenose ou insuficiência valvular.
- A fração de ejeção é um marcador central da função sistólica.`,
      },
      {
        id: 'respiratorio',
        title: 'Sistema Respiratório',
        summary: 'Vias aéreas, alvéolos e troca gasosa.',
        lab: { target: 'lungs', label: 'Pulmões' },
        content: `## Objectivos
Relacionar a arquitectura das vias aéreas com a eficiência da hematose.

## Estrutura
- Vias aéreas superiores: nariz, faringe, laringe.
- Árvore traqueobrônquica até aos bronquíolos terminais.
- Alvéolos como unidade de troca gasosa.

## Fisiologia
- A ventilação move o ar; a perfusão leva sangue aos alvéolos.
- A relação ventilação/perfusão (V/Q) explica a hipoxemia em várias doenças.
- O surfactante reduz a tensão superficial e evita o colapso alveolar.

## Aplicação clínica
- Crepitações e hipoxemia sugerem envolvimento alveolar.
- A gasometria distingue insuficiência respiratória tipo I e tipo II.`,
      },
      {
        id: 'nervoso',
        title: 'Sistema Nervoso Central',
        summary: 'Encéfalo, medula e organização funcional.',
        lab: { target: 'brain', label: 'Cérebro' },
        content: `## Objectivos
Localizar as grandes regiões encefálicas e relacioná-las com a clínica.

## Estrutura
- Córtex cerebral, diencéfalo, tronco encefálico e cerebelo.
- Medula espinal com organização em substância cinzenta e branca.

## Fisiologia
- O córtex integra funções motoras, sensitivas e cognitivas.
- O tronco encefálico controla funções vitais e vias ascendentes/descendentes.
- O cerebelo coordena equilíbrio e precisão do movimento.

## Aplicação clínica
- Défices focais ajudam a localizar a lesão.
- A avaliação pupilar e dos reflexos do tronco é crítica na urgência.`,
      },
    ],
  },
  {
    id: 'farmacologia',
    name: 'Farmacologia Clínica',
    level: 'Intermédio',
    icon: 'pharma',
    description: 'Mecanismos de acção, farmacocinética e prescrição segura.',
    modules: [
      {
        id: 'beta-lactamicos',
        title: 'Antibióticos Beta-lactâmicos',
        summary: 'Penicilinas, cefalosporinas e resistências.',
        content: `## Objectivos
Escolher beta-lactâmicos com base no mecanismo e no espectro.

## Mecanismo
- Inibem a síntese da parede bacteriana ligando-se às proteínas ligantes de penicilina (PBP).
- Efeito bactericida dependente do tempo acima da concentração inibitória mínima.

## Classes
- Penicilinas (naturais, aminopenicilinas, antipseudomónicas).
- Cefalosporinas por gerações.
- Carbapenemes para infeções graves/resistentes.

## Resistência
- Beta-lactamases (incluindo ESBL) inactivam o anel beta-lactâmico.
- Associação com inibidores (clavulanato, tazobactam) amplia o espectro.

## Aplicação clínica
- Ajustar à função renal e à gravidade da infeção.
- Alergia à penicilina exige avaliação cuidadosa e alternativas.`,
      },
      {
        id: 'farmacocinetica',
        title: 'Farmacocinética Essencial',
        summary: 'Absorção, distribuição, metabolismo e eliminação.',
        content: `## Objectivos
Aplicar os princípios de ADME à posologia.

## Absorção
- Via oral sofre efeito de primeira passagem hepática.

## Distribuição
- Volume de distribuição relaciona dose com concentração plasmática.
- Ligação a proteínas limita a fracção livre activa.

## Metabolismo
- Fígado, citocromo P450, indução e inibição enzimática.

## Eliminação
- Renal (filtração, secreção, reabsorção) e biliar.
- Clearance e meia-vida orientam o intervalo entre doses.`,
      },
      {
        id: 'anti-hipertensores',
        title: 'Anti-hipertensores',
        summary: 'Classes, mecanismos e escolha inicial.',
        content: `## Objectivos
Distinguir as classes e os seus efeitos adversos.

## Classes principais
- IECA / ARA: reduzem angiotensina II; vigiar creatinina e potássio.
- Bloqueadores dos canais de cálcio: vasodilatação arterial.
- Diuréticos tiazídicos: primeira linha em muitos doentes.
- Beta-bloqueadores: úteis em cardiopatia isquémica e insuficiência cardíaca.

## Aplicação clínica
- Individualizar por comorbilidades (diabetes, doença renal, asma).
- Confirmar adesão antes de escalar a terapêutica.`,
      },
    ],
  },
  {
    id: 'semiologia',
    name: 'Semiologia Médica',
    level: 'Intermédio',
    icon: 'semiologia',
    description: 'Anamnese dirigida, exame físico e reconhecimento de sinais de alarme.',
    modules: [
      {
        id: 'anamnese',
        title: 'Anamnese Dirigida',
        summary: 'Estrutura da história clínica e perguntas-chave.',
        content: `## Objectivos
Conduzir uma anamnese eficiente e centrada no doente.

## Estrutura
- Queixa principal e duração.
- História da doença actual (início, carácter, factores de alívio/agravamento).
- Antecedentes, medicação, alergias e hábitos.
- Contexto familiar, social e ocupacional.

## Técnica
- Perguntas abertas primeiro, depois dirigidas.
- Explorar red flags de forma sistemática.
- Confirmar a compreensão do doente e negociar prioridades.`,
      },
      {
        id: 'exame-cardiovascular',
        title: 'Exame Cardiovascular',
        summary: 'Inspecção, palpação e auscultação cardíaca.',
        content: `## Objectivos
Executar e interpretar o exame cardiovascular passo a passo.

## Inspecção e palpação
- Pesquisa de turgescência jugular e impulso apical.
- Palpação de pulsos periféricos e simetria.

## Auscultação
- Focos aórtico, pulmonar, tricúspide e mitral.
- Identificar S1, S2, sopros e ritmo.

## Correlação
- Sopro sistólico pode indicar estenose aórtica ou insuficiência mitral.
- Crepitações pulmonares e edema sugerem congestão.`,
      },
      {
        id: 'sinais-vitais',
        title: 'Sinais Vitais e Red Flags',
        summary: 'Valores alterados que mudam a conduta.',
        content: `## Objectivos
Reconhecer rapidamente sinais de gravidade.

## Parâmetros
- PA, FC, FR, temperatura, SpO₂ e estado de consciência.

## Red flags
- Hipotensão com má perfusão, taquipneia marcada ou hipoxemia.
- Alteração do estado de consciência.
- Dor torácica com sudação ou sinais de choque.

## Conduta
- Estabilizar antes de investigar em profundidade.
- Reavaliar após cada intervenção.`,
      },
    ],
  },
  {
    id: 'patologia',
    name: 'Patologia',
    level: 'Avançado',
    icon: 'patologia',
    description: 'Mecanismos de doença, inflamação, neoplasia e trombose.',
    modules: [
      {
        id: 'inflamacao',
        title: 'Inflamação Aguda e Crónica',
        summary: 'Resposta vascular, mediadores e reparação.',
        content: `## Objectivos
Relacionar os mediadores inflamatórios com os sinais clínicos.

## Inflamação aguda
- Vasodilatação, aumento da permeabilidade e recrutamento de neutrófilos.
- Rubor, calor, tumor, dor e perda de função.

## Inflamação crónica
- Macrófagos, linfócitos e fibrose.
- Pode levar a disfunção de órgão.

## Reparação
- Regeneração versus cicatriz.
- O excesso de fibrose compromete a função.`,
      },
      {
        id: 'neoplasias',
        title: 'Neoplasias: Bases Moleculares',
        summary: 'Oncogenes, supressores e progressão tumoral.',
        content: `## Objectivos
Compreender os mecanismos centrais da carcinogénese.

## Bases
- Mutações em oncogenes e genes supressores tumorais.
- Instabilidade genómica e evasão da apoptose.

## Progressão
- Angiogénese, invasão e metastização.
- O microambiente tumoral modula a resposta imune.

## Aplicação clínica
- O estadiamento orienta o prognóstico e o tratamento.
- Terapias-alvo dependem de marcadores moleculares.`,
      },
      {
        id: 'aterosclerose',
        title: 'Aterosclerose e Trombose',
        summary: 'Placa aterosclerótica, rotura e eventos agudos.',
        content: `## Objectivos
Ligar aterosclerose a síndromes trombóticos agudos.

## Formação da placa
- Disfunção endotelial, acumulação de LDL e inflamação.
- Células espumosas e capa fibrosa.

## Complicações
- Rotura da placa expõe material trombogénico.
- Trombose arterial causa isquemia aguda.

## Aplicação clínica
- Antiagregação, estatina e controlo de factores de risco.
- O tempo é crítico na reperfusão.`,
      },
    ],
  },
  {
    id: 'obstetricia',
    name: 'Obstetrícia',
    level: 'Intermédio',
    icon: 'obstetricia',
    description: 'Gravidez normal, pré-natal e urgências obstétricas.',
    modules: [
      {
        id: 'pre-eclampsia',
        title: 'Pré-eclâmpsia',
        summary: 'Definição, critérios de gravidade e conduta.',
        content: `## Objectivos
Identificar e orientar a pré-eclâmpsia.

## Definição
- Hipertensão de novo após as 20 semanas com proteinúria ou disfunção de órgão-alvo.

## Sinais de gravidade
- PA ≥ 160/110 mmHg, cefaleia, alterações visuais, dor epigástrica.
- Trombocitopenia, elevação de transaminases, disfunção renal.

## Conduta
- Internamento e monitorização materno-fetal.
- Sulfato de magnésio na prevenção da eclâmpsia.
- Resolução da gravidez conforme idade gestacional e gravidade.`,
      },
      {
        id: 'pre-natal',
        title: 'Cuidados Pré-Natais',
        summary: 'Consultas, rastreios e suplementação.',
        content: `## Objectivos
Estruturar uma vigilância pré-natal completa.

## Consultas
- Avaliação regular do bem-estar materno e fetal.
- Rastreio de diabetes gestacional e pré-eclâmpsia.

## Suplementação
- Ácido fólico na fase pré-concepcional.
- Ferro e vitamina D conforme necessidade.

## Educação
- Sinais de alarme e plano de parto.
- Promoção de estilos de vida saudáveis.`,
      },
      {
        id: 'parto',
        title: 'Trabalho de Parto Normal',
        summary: 'Fases do parto e vigilância.',
        content: `## Objectivos
Reconhecer a progressão normal do trabalho de parto.

## Fases
- Dilatação, expulsão e dequitação.

## Vigilância
- Cardiotocografia e progresso da dilatação.
- Avaliação de sinais de sofrimento fetal.

## Aplicação clínica
- Apoio contínuo e analgesia adequada.
- Identificar distócias e necessidade de intervenção.`,
      },
    ],
  },
  {
    id: 'raciocinio',
    name: 'Raciocínio Clínico',
    level: 'Avançado',
    icon: 'raciocinio',
    description: 'Método diagnóstico, diferenciais hierarquizados e erros cognitivos.',
    modules: [
      {
        id: 'metodo',
        title: 'Método Hipotético-Dedutivo',
        summary: 'Da queixa à hipótese testável.',
        content: `## Objectivos
Aplicar um raciocínio clínico estruturado.

## Passos
- Recolher dados relevantes e identificar o problema.
- Gerar hipóteses e priorizar por probabilidade e gravidade.
- Solicitar exames que alterem a decisão.

## Princípios
- Toda a informação deve ser interpretada no contexto.
- Reavaliar hipóteses com novos dados.`,
      },
      {
        id: 'diferencial',
        title: 'Diagnóstico Diferencial Hierarquizado',
        summary: 'Priorizar causas prováveis e perigosas.',
        content: `## Objectivos
Organizar diferenciais de forma útil à decisão.

## Estratégia
- Listar causas comuns, graves e tratáveis.
- Excluir primeiro o que é potencialmente fatal.

## Ferramentas
- Padrões sindromáticos e prevalência contextual.
- Testes com boa sensibilidade para excluir.`,
      },
      {
        id: 'erros',
        title: 'Erros Cognitivos em Medicina',
        summary: 'Vieses que comprometem o diagnóstico.',
        content: `## Objectivos
Reconhecer e mitigar vieses clínicos.

## Vieses comuns
- Ancoragem, disponibilidade e confirmação.
- Fecho precoce e excesso de confiança.

## Mitigação
- Pausas de reflexão e listas de verificação.
- Pedir segunda opinião em casos complexos.
- Reavaliar quando a evolução não é a esperada.`,
      },
    ],
  },
];

const QUIZ_BANK = [
  {
    specialty: 'Anatomia & Fisiologia',
    question: 'Qual estrutura separa o ventrículo direito do ventrículo esquerdo?',
    options: ['Septo interventricular', 'Válvula tricúspide', 'Septo interauricular', 'Válvula pulmonar'],
    answer: 0,
    explanation: 'O septo interventricular separa os ventrículos e conduz parte do sistema de condução (feixe de His).',
  },
  {
    specialty: 'Anatomia & Fisiologia',
    question: 'A troca gasosa ocorre predominantemente em que estrutura?',
    options: ['Brônquios principais', 'Alvéolos', 'Traqueia', 'Bronquíolos terminais'],
    answer: 1,
    explanation: 'Os alvéolos possuem parede fina e capilares adjacentes, permitindo a difusão de O₂ e CO₂.',
  },
  {
    specialty: 'Farmacologia Clínica',
    question: 'Qual é o mecanismo principal dos antibióticos beta-lactâmicos?',
    options: ['Inibição da síntese da parede bacteriana', 'Inibição da síntese proteica no ribossoma 50S', 'Bloqueio da topoisomerase II', 'Inibição da síntese de ácido fólico'],
    answer: 0,
    explanation: 'Os beta-lactâmicos ligam-se às PBP e inibem a transpeptidação do peptidoglicano da parede bacteriana.',
  },
  {
    specialty: 'Farmacologia Clínica',
    question: 'Qual parâmetro relaciona a dose com a concentração plasmática?',
    options: ['Volume de distribuição', 'Meia-vida de eliminação', 'Biodisponibilidade', 'Clearance hepática'],
    answer: 0,
    explanation: 'O volume de distribuição (Vd) relaciona a quantidade de fármaco no organismo com a concentração plasmática.',
  },
  {
    specialty: 'Semiologia Médica',
    question: 'Qual achado é um sinal de alarme numa cefaleia súbita?',
    options: ['Início explosivo ("a pior da vida")', 'Melhoria com analgésico comum', 'Cefaleia bilateral leve', 'História de enxaqueca típica'],
    answer: 0,
    explanation: 'A cefaleia em trovoada exige exclusão de hemorragia subaracnoide e outras causas secundárias graves.',
  },
  {
    specialty: 'Semiologia Médica',
    question: 'A presença de crepitações pulmonares e edema periférico sugere:',
    options: ['Congestão pulmonar', 'Pneumotórax hipertensivo', 'Asma intermitente', 'Derrame pericárdico isolado'],
    answer: 0,
    explanation: 'Crepitações com edema são compatíveis com congestão, frequentemente por insuficiência cardíaca.',
  },
  {
    specialty: 'Patologia',
    question: 'Qual célula predomina na inflamação aguda inicial?',
    options: ['Neutrófilo', 'Linfócito', 'Macrófago', 'Plasmócito'],
    answer: 0,
    explanation: 'Os neutrófilos são recrutados precocemente na inflamação aguda, seguidos por macrófagos.',
  },
  {
    specialty: 'Patologia',
    question: 'A rotura de uma placa aterosclerótica favorece sobretudo:',
    options: ['Trombose arterial aguda', 'Fibrose pulmonar', 'Anemia hemolítica', 'Insuficiência hepática'],
    answer: 0,
    explanation: 'A exposição do núcleo trombogénico activa plaquetas e coagulação, causando trombose arterial.',
  },
  {
    specialty: 'Obstetrícia',
    question: 'A pré-eclâmpsia surge tipicamente após que idade gestacional?',
    options: ['20 semanas', '8 semanas', '12 semanas', '36 semanas exclusivamente'],
    answer: 0,
    explanation: 'A pré-eclâmpsia é definida por hipertensão de novo após as 20 semanas, com proteinúria ou disfunção de órgão-alvo.',
  },
  {
    specialty: 'Obstetrícia',
    question: 'Qual fármaco é usado na prevenção da eclâmpsia?',
    options: ['Sulfato de magnésio', 'Ácido acetilsalicílico em dose alta', 'Metformina', 'Warfarina'],
    answer: 0,
    explanation: 'O sulfato de magnésio previne convulsões em doentes com pré-eclâmpsia grave.',
  },
  {
    specialty: 'Raciocínio Clínico',
    question: 'Qual é o primeiro passo do raciocínio hipotético-dedutivo?',
    options: ['Identificar o problema clínico e gerar hipóteses', 'Pedir todos os exames disponíveis', 'Iniciar antibioterapia empírica', 'Consultar imediatamente um especialista'],
    answer: 0,
    explanation: 'O raciocínio parte da identificação do problema e da geração de hipóteses a testar de forma dirigida.',
  },
  {
    specialty: 'Raciocínio Clínico',
    question: 'O viés de ancoragem caracteriza-se por:',
    options: ['Fixação na primeira hipótese, ignorando dados novos', 'Excesso de exames desnecessários', 'Subestimar sempre a gravidade', 'Recusar a história clínica do doente'],
    answer: 0,
    explanation: 'Na ancoragem, o clínico mantém-se preso à hipótese inicial e desvaloriza informação discordante.',
  },
];

const FLASHCARDS = [
  { topic: 'Anatomia', front: 'Débito cardíaco', back: 'Débito cardíaco = frequência cardíaca × volume sistólico. Determinado por pré-carga, pós-carga e contratilidade.' },
  { topic: 'Fisiologia', front: 'Relação ventilação/perfusão (V/Q)', back: 'O desequilíbrio V/Q explica a hipoxemia: áreas ventiladas sem perfusão ou perfundidas sem ventilação.' },
  { topic: 'Farmacologia', front: 'Mecanismo dos beta-lactâmicos', back: 'Inibem a síntese da parede bacteriana ao ligarem-se às proteínas ligantes de penicilina (PBP), com efeito bactericida.' },
  { topic: 'Farmacologia', front: 'Efeito de primeira passagem', back: 'Metabolismo hepático do fármaco antes de atingir a circulação sistémica, reduzindo a biodisponibilidade oral.' },
  { topic: 'Semiologia', front: 'Tríade da pré-eclâmpsia grave', back: 'Hipertensão ≥160/110 mmHg, sinais de disfunção de órgão-alvo e risco de convulsões; sulfato de magnésio é protetor.' },
  { topic: 'Patologia', front: 'Sinais cardinais da inflamação aguda', back: 'Rubor, calor, tumor, dor e perda de função, resultantes de vasodilatação e aumento da permeabilidade.' },
  { topic: 'Obstetrícia', front: 'Definição de pré-eclâmpsia', back: 'Hipertensão de novo após as 20 semanas com proteinúria ou disfunção de órgão-alvo.' },
  { topic: 'Raciocínio Clínico', front: 'Diagnóstico diferencial hierarquizado', back: 'Priorizar causas comuns, graves e tratáveis; excluir primeiro o que é potencialmente fatal.' },
  { topic: 'Raciocínio Clínico', front: 'Viés de confirmação', back: 'Tendência para procurar e valorizar informação que confirma a hipótese inicial, ignorando dados discordantes.' },
  { topic: 'Anatomia', front: 'Circulação pulmonar vs sistémica', back: 'O ventrículo direito envia sangue aos pulmões (baixa pressão); o esquerdo à circulação sistémica (alta pressão).' },
];

const TRACK_ICONS = {
  anatomy: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 4c-4 0-7 3-7 7 0 2 .8 3.6 2 4.8V22a5 5 0 0 0 10 0v-6.2c1.2-1.2 2-2.8 2-4.8 0-4-3-7-7-7Z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M16 10v7M13 14h6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  pharma: '<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="7" y="13" width="18" height="9" rx="4.5" transform="rotate(-35 16 17.5)" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 22l8-9" stroke="currentColor" stroke-width="1.8"/></svg>',
  semiologia: '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M7 16h5l2-4 3 8 2-4h6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  patologia: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M11 6h10l3 6-3 14H11L8 12l3-6Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 16h8M14 20h4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  obstetricia: '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M16 17v9M10 22c3 2 9 2 12 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  raciocinio: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M12 6a5 5 0 0 0-4 8v5a5 5 0 0 0 8 4M20 6a5 5 0 0 1 4 8v5a5 5 0 0 1-8 4" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M16 6v18" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
};

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function extractJsonValue(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(cleaned);
  } catch (_) {}
  const objectMatch = cleaned.match(/\{[\s\S]*\}/);
  const arrayMatch = cleaned.match(/\[[\s\S]*\]/);
  for (const candidate of [arrayMatch, objectMatch]) {
    if (!candidate) continue;
    try {
      return JSON.parse(candidate[0]);
    } catch (_) {}
  }
  return null;
}

function navigate(path) {
  const router = window.criza?.router;
  if (router && typeof router.navigate === 'function') router.navigate(path);
  else window.location.href = path;
}

function readSavedPlan() {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(PLAN_STORAGE_KEY) || 'null');
    if (parsed && typeof parsed === 'object' && parsed.content) return parsed;
  } catch (_) {}
  return null;
}

function savePlan(plan) {
  try {
    if (plan) sessionStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(plan));
    else sessionStorage.removeItem(PLAN_STORAGE_KEY);
  } catch (_) {}
}

function localStudyPlan(topic) {
  const theme = String(topic || '').trim() || 'Tema médico';
  return `## Plano de Estudo — ${theme}

### Objectivos de aprendizagem
- Compreender os fundamentos fisiopatológicos de **${theme}**.
- Reconhecer a apresentação clínica e os sinais de alarme.
- Aplicar uma conduta diagnóstica e terapêutica inicial segura.

### Roteiro em tópicos
1. **Anatomia e fisiologia relevante** — rever estruturas e função.
2. **Fisiopatologia** — mecanismos centrais e progressão.
3. **Semiologia** — anamnese dirigida e exame físico focal.
4. **Diagnóstico** — diferenciais hierarquizados e exames-chave.
5. **Tratamento** — princípios e opções de primeira linha.
6. **Complicações e prognóstico** — red flags e seguimento.

### Revisão activa
- Criar flashcards dos conceitos-chave.
- Resolver 5 questões de escolha múltipla.
- Explicar o tema em voz alta em 3 minutos.

### Auto-avaliação
1. Qual é o mecanismo central de ${theme}?
2. Que achados obrigam a intervenção imediata?
3. Qual é a primeira linha de abordagem?`;
}

function buildStudyPlanPrompt(topic) {
  return `És o Medical Tutor do CRIZA AI. Cria um plano de estudo estruturado sobre "${topic}" para um estudante de medicina.
Devolve apenas Markdown, em Português de Portugal, com:
## Plano de Estudo — ${topic}
### Objectivos de aprendizagem (3 a 5 pontos)
### Roteiro em tópicos (5 a 7 tópicos sequenciais, cada um com 1 a 2 pontos)
### Revisão activa (3 acções)
### Auto-avaliação (3 perguntas)
Sê rigoroso, conciso e clinicamente útil. Não inventes referências.`;
}

function buildQuizPrompt(topic) {
  return `És o Medical Tutor do CRIZA AI. Cria um quiz de 3 a 5 questões de escolha múltipla sobre "${topic}".
Devolve APENAS um array JSON válido. Cada item deve ter:
{"question": "pergunta", "options": ["A", "B", "C", "D"], "answer": 0, "explanation": "explicação clínica completa", "specialty": "área"}
"answer" é o índice (0-3) da opção correcta. Português de Portugal. Conteúdo estritamente educativo.`;
}

function buildFlashcardsPrompt(topic) {
  return `És o Medical Tutor do CRIZA AI. Cria 4 flashcards de revisão activa sobre "${topic}".
Devolve APENAS um array JSON válido. Cada item deve ter:
{"front": "pergunta ou conceito", "back": "resposta ou mecanismo clínico", "topic": "${topic}"}
Português de Portugal, respostas curtas e precisas. Conteúdo estritamente educativo.`;
}

function normalizeAiQuestion(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const options = Array.isArray(raw.options)
    ? raw.options.map((option) => String(option ?? '').trim()).filter(Boolean)
    : [];
  if (options.length < 2) return null;
  let answer = raw.answer ?? raw.correct ?? raw.correct_index ?? 0;
  if (typeof answer === 'string') {
    const letter = answer.trim().toUpperCase();
    if (/^[A-Z]$/.test(letter)) answer = letter.charCodeAt(0) - 65;
    else answer = Number(answer);
  }
  answer = Number(answer);
  if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) answer = 0;
  return {
    question: String(raw.question || raw.pergunta || 'Questão').trim(),
    options,
    answer,
    explanation: String(raw.explanation || raw.explicacao || raw.explanation_clinical || 'Sem explicação disponível.'),
    specialty: String(raw.specialty || raw.area || 'Academia'),
  };
}

function normalizeAiFlashcard(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const front = String(raw.front || raw.question || raw.conceito || '').trim();
  const back = String(raw.back || raw.answer || raw.resposta || '').trim();
  if (!front || !back) return null;
  return { front, back, topic: String(raw.topic || raw.area || 'Revisão').trim() };
}

export default function renderAcademy(rootElement) {
  let activeTab = 'tracks';
  const expandedTracks = new Set();

  const quizState = {
    specialty: 'Todas',
    questions: QUIZ_BANK.map((item) => ({ ...item })),
    answers: {},
    recorded: false,
    topicLabel: 'Banco inicial',
    topicText: '',
    loading: false,
    error: '',
  };

  const flashState = {
    deck: FLASHCARDS.map((item) => ({ ...item })),
    index: 0,
    flipped: false,
    loading: false,
    message: '',
  };

  function summary() {
    return getAcademySummary();
  }

  function completedSet() {
    return new Set(getAcademyProgress().completedModules);
  }

  function findModule(key) {
    const [trackId, moduleId] = String(key || '').split(':');
    const track = TRACKS.find((item) => item.id === trackId);
    const module = track?.modules.find((item) => item.id === moduleId);
    return track && module ? { track, module, key } : null;
  }

  function refreshSummary() {
    const data = summary();
    const lessons = rootElement.querySelector('[data-stat-lessons]');
    const quiz = rootElement.querySelector('[data-stat-quiz]');
    const cards = rootElement.querySelector('[data-stat-cards]');
    if (lessons) lessons.textContent = String(data.completedLessons);
    if (quiz) quiz.textContent = `${data.quizAverage}%`;
    if (cards) cards.textContent = String(data.flashcardsReviewed);
  }

  function tracksMarkup() {
    const completed = completedSet();
    return `<div class="academy-tracks">
      ${TRACKS.map((track) => {
        const total = track.modules.length;
        const done = track.modules.filter((module) => completed.has(`${track.id}:${module.id}`)).length;
        const percent = total ? Math.round((done / total) * 100) : 0;
        const expanded = expandedTracks.has(track.id);
        return `<article class="academy-track card${expanded ? ' is-open' : ''}">
          <div class="academy-track__head">
            <span class="academy-track__icon">${TRACK_ICONS[track.icon] || TRACK_ICONS.anatomy}</span>
            <div class="academy-track__title">
              <h2>${escapeHtml(track.name)}</h2>
              <span class="academy-track__level">${escapeHtml(track.level)}</span>
            </div>
            <span class="academy-track__count">${done}/${total}</span>
          </div>
          <p class="academy-track__desc">${escapeHtml(track.description)}</p>
          <div class="academy-progress"><i style="width:${percent}%"></i></div>
          <div class="academy-track__footer">
            <span>${percent}% concluído</span>
            <button type="button" data-track-modules="${track.id}">${expanded ? 'Ocultar módulos' : 'Ver módulos'}</button>
          </div>
          ${expanded ? `<ul class="academy-modules">
            ${track.modules.map((module) => {
              const key = `${track.id}:${module.id}`;
              const isDone = completed.has(key);
              return `<li class="academy-module${isDone ? ' is-done' : ''}">
                <button type="button" data-open-module="${key}">
                  <span class="academy-module__check">${isDone ? '✓' : '○'}</span>
                  <span class="academy-module__text"><strong>${escapeHtml(module.title)}</strong><small>${escapeHtml(module.summary)}</small></span>
                  <span class="academy-module__open">Abrir →</span>
                </button>
              </li>`;
            }).join('')}
          </ul>` : ''}
        </article>`;
      }).join('')}
    </div>`;
  }

  function questionMarkup(item, index, answers) {
    const chosen = answers[index];
    const isAnswered = chosen !== undefined;
    return `<article class="academy-question">
      <p class="academy-question__specialty">${escapeHtml(item.specialty)}</p>
      <h3>${index + 1}. ${escapeHtml(item.question)}</h3>
      <div class="academy-options">
        ${item.options.map((option, optionIndex) => {
          let className = 'academy-option';
          if (isAnswered) {
            if (optionIndex === item.answer) className += ' is-correct';
            else if (optionIndex === chosen) className += ' is-wrong';
          }
          return `<button type="button" class="${className}" data-quiz-option="${index}:${optionIndex}" ${isAnswered ? 'disabled' : ''}>
            <span class="academy-option__letter">${String.fromCharCode(65 + optionIndex)}</span>
            <span>${escapeHtml(option)}</span>
          </button>`;
        }).join('')}
      </div>
      ${isAnswered ? `<div class="academy-explanation"><strong>${chosen === item.answer ? 'Correcto' : 'Explicação clínica'}:</strong> ${escapeHtml(item.explanation)}</div>` : ''}
    </article>`;
  }

  function quizMarkup() {
    const answered = Object.keys(quizState.answers).length;
    const total = quizState.questions.length;
    const correct = quizState.questions.reduce(
      (count, item, index) => count + (quizState.answers[index] === item.answer ? 1 : 0),
      0,
    );
    const specialties = ['Todas', ...new Set(QUIZ_BANK.map((item) => item.specialty))];
    return `<section class="academy-quiz">
      <div class="academy-quiz__controls">
        <label class="academy-field">
          <span>Especialidade</span>
          <select data-quiz-specialty>
            ${specialties.map((specialty) => `<option value="${escapeHtml(specialty)}"${specialty === quizState.specialty ? ' selected' : ''}>${escapeHtml(specialty)}</option>`).join('')}
          </select>
        </label>
        <label class="academy-field academy-field--grow">
          <span>Gerar Quiz com IA</span>
          <div class="academy-inline">
            <input type="text" data-quiz-topic value="${escapeHtml(quizState.topicText)}" placeholder="Tema (ex.: Antibióticos Beta-lactâmicos)" />
            <button type="button" class="academy-btn academy-btn--accent" data-generate-quiz ${quizState.loading ? 'disabled' : ''}>${quizState.loading ? 'A gerar...' : 'Gerar Quiz com IA'}</button>
          </div>
        </label>
        <button type="button" class="academy-btn academy-btn--ghost" data-reset-quiz>Reiniciar</button>
      </div>
      ${quizState.error ? `<p class="academy-alert">${escapeHtml(quizState.error)}</p>` : ''}
      <div class="academy-quiz__meta">
        <span>${escapeHtml(quizState.topicLabel)}</span>
        <span>Respondidas: ${answered}/${total}</span>
        <span>Acertos: ${correct}/${total}</span>
      </div>
      <div class="academy-questions">
        ${quizState.questions.map((item, index) => questionMarkup(item, index, quizState.answers)).join('')}
      </div>
    </section>`;
  }

  function flashcardsMarkup() {
    const card = flashState.deck[flashState.index] || FLASHCARDS[0];
    return `<section class="academy-flashcards">
      <div class="academy-flashcards__controls">
        <label class="academy-field academy-field--grow">
          <span>Gerar Flashcards com IA</span>
          <div class="academy-inline">
            <input type="text" data-flash-topic placeholder="Tema (ex.: Pré-eclâmpsia)" />
            <button type="button" class="academy-btn academy-btn--accent" data-generate-flashcards ${flashState.loading ? 'disabled' : ''}>${flashState.loading ? 'A gerar...' : 'Gerar Flashcards'}</button>
          </div>
        </label>
        <span class="academy-flashcards__count">Cartão ${flashState.index + 1} / ${flashState.deck.length}</span>
      </div>
      <div class="academy-flashcard" data-flashcard-flip>
        <div class="academy-flashcard__inner${flashState.flipped ? ' is-flipped' : ''}">
          <div class="academy-flashcard__face academy-flashcard__face--front">
            <span class="academy-flashcard__tag">Pergunta / Conceito</span>
            <p>${escapeHtml(card.front)}</p>
            <small>${escapeHtml(card.topic || 'Revisão')} • Toque para virar</small>
          </div>
          <div class="academy-flashcard__face academy-flashcard__face--back">
            <span class="academy-flashcard__tag">Resposta / Mecanismo Clínico</span>
            <p>${escapeHtml(card.back)}</p>
            <small>Toque para voltar</small>
          </div>
        </div>
      </div>
      <div class="academy-flashcards__actions">
        <button type="button" class="academy-btn academy-btn--warn" data-flashcard-action="review">Preciso Rever</button>
        <button type="button" class="academy-btn academy-btn--ok" data-flashcard-action="known">Dominei</button>
      </div>
      <p class="academy-flashcards__status">${escapeHtml(flashState.message)}</p>
    </section>`;
  }

  function renderTab() {
    rootElement.querySelectorAll('[data-tab]').forEach((button) => {
      button.classList.toggle('is-active', button.dataset.tab === activeTab);
    });
    const container = rootElement.querySelector('[data-tab-content]');
    if (!container) return;
    if (activeTab === 'tracks') container.innerHTML = tracksMarkup();
    else if (activeTab === 'quiz') container.innerHTML = quizMarkup();
    else container.innerHTML = flashcardsMarkup();
  }

  function renderPlanPanel() {
    const panel = rootElement.querySelector('[data-plan-panel]');
    if (!panel) return;
    const plan = readSavedPlan();
    if (!plan) {
      panel.hidden = true;
      panel.innerHTML = '';
      return;
    }
    panel.hidden = false;
    panel.innerHTML = `<header class="academy-plan__head">
      <div>
        <span class="academy-plan__eyebrow">Plano de Estudo gerado pelo Medical Tutor</span>
        <h2>${escapeHtml(plan.topic || 'Plano de Estudo')}</h2>
      </div>
      <button type="button" class="academy-plan__close" data-clear-plan aria-label="Fechar plano">×</button>
    </header>
    <div class="academy-plan__body">${renderMarkdown(plan.content)}</div>
    <footer class="academy-plan__foot">
      <span>${plan.offline ? 'Gerado localmente (IA offline)' : 'Gerado por IA'} • ${escapeHtml(plan.createdAt ? new Date(plan.createdAt).toLocaleString('pt-PT') : 'agora')}</span>
      <button type="button" class="academy-btn academy-btn--ghost" data-ask-plan-tutor>Aprofundar com Tutor</button>
    </footer>`;
  }

  function openPlanModal() {
    const modal = rootElement.querySelector('[data-plan-modal]');
    if (!modal) return;
    modal.hidden = false;
    const input = modal.querySelector('[data-plan-topic]');
    const status = modal.querySelector('[data-plan-status]');
    if (status) status.textContent = '';
    if (input) {
      input.value = '';
      input.focus();
    }
  }

  function closePlanModal() {
    const modal = rootElement.querySelector('[data-plan-modal]');
    if (modal) modal.hidden = true;
  }

  async function generatePlan(topic) {
    const clean = String(topic || '').trim();
    if (!clean) return;
    const modal = rootElement.querySelector('[data-plan-modal]');
    const status = modal?.querySelector('[data-plan-status]');
    const submit = modal?.querySelector('[data-plan-submit]');
    if (status) status.textContent = 'O Medical Tutor está a estruturar o plano...';
    if (submit) {
      submit.disabled = true;
      submit.textContent = 'A gerar plano...';
    }
    let content = '';
    let offline = false;
    try {
      const result = await askMultiAgent({
        query: buildStudyPlanPrompt(clean),
        sessionId: ACADEMY_SESSION,
        targetAgent: 'tutor',
        timeoutMs: 120000,
      });
      content = String(result?.response || '').trim();
    } catch (_) {
      offline = true;
    }
    if (!content) {
      content = localStudyPlan(clean);
      offline = true;
    }
    savePlan({ topic: clean, content, offline, createdAt: new Date().toISOString() });
    if (submit) {
      submit.disabled = false;
      submit.textContent = 'Gerar Plano';
    }
    closePlanModal();
    renderPlanPanel();
    const panel = rootElement.querySelector('[data-plan-panel]');
    panel?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  function openModule(key) {
    const found = findModule(key);
    if (!found) return;
    const { track, module } = found;
    const modal = rootElement.querySelector('[data-module-modal]');
    if (!modal) return;
    const isDone = isModuleComplete(key);
    modal.hidden = false;
    modal.innerHTML = `<div class="academy-modal__backdrop" data-close-module></div>
      <div class="academy-modal__dialog academy-modal__dialog--wide">
        <header class="academy-modal__head">
          <div>
            <span class="academy-modal__eyebrow">${escapeHtml(track.name)} • ${escapeHtml(track.level)}</span>
            <h2>${escapeHtml(module.title)}</h2>
          </div>
          <button type="button" class="academy-modal__close" data-close-module aria-label="Fechar">×</button>
        </header>
        <div class="academy-modal__body academy-lesson">${renderMarkdown(module.content)}</div>
        <footer class="academy-modal__foot">
          <button type="button" class="academy-btn academy-btn--ok" data-mark-complete="${key}" ${isDone ? 'disabled' : ''}>${isDone ? 'Concluída ✓' : 'Marcar como Concluída'}</button>
          <button type="button" class="academy-btn academy-btn--ghost" data-ask-tutor="${key}">Aprofundar com Tutor</button>
          ${module.lab ? `<button type="button" class="academy-btn academy-btn--ghost" data-lab-target="${escapeHtml(module.lab.target)}" data-lab-label="${escapeHtml(module.lab.label)}">Ver no Laboratório 3D</button>` : ''}
        </footer>
      </div>`;
  }

  function closeModule() {
    const modal = rootElement.querySelector('[data-module-modal]');
    if (modal) {
      modal.hidden = true;
      modal.innerHTML = '';
    }
  }

  function askTutorForModule(key) {
    const found = findModule(key);
    if (!found) return;
    const { track, module } = found;
    setSelectedAgent('tutor');
    queuePrompt(`Aprofunda com rigor o tema "${module.title}" da trilha "${track.name}". Inclui mecanismos, aplicação clínica e pontos importantes para exame.`);
    navigate('/assistant');
  }

  function goToLab(target, label) {
    if (!target) return;
    setLabFocus({ target, label: label || target });
    navigate('/laboratory');
  }

  function filteredBank(specialty) {
    if (!specialty || specialty === 'Todas') return QUIZ_BANK;
    return QUIZ_BANK.filter((item) => item.specialty === specialty);
  }

  function resetQuiz(questions, topicLabel) {
    quizState.questions = questions;
    quizState.answers = {};
    quizState.recorded = false;
    quizState.topicLabel = topicLabel;
    quizState.error = '';
  }

  function answerQuiz(questionIndex, optionIndex) {
    if (quizState.answers[questionIndex] !== undefined) return;
    const question = quizState.questions[questionIndex];
    if (!question) return;
    quizState.answers[questionIndex] = optionIndex;
    if (!quizState.recorded && Object.keys(quizState.answers).length === quizState.questions.length) {
      const correct = quizState.questions.reduce(
        (count, item, index) => count + (quizState.answers[index] === item.answer ? 1 : 0),
        0,
      );
      recordQuizResult({ score: correct, total: quizState.questions.length, topic: quizState.topicLabel });
      quizState.recorded = true;
      refreshSummary();
    }
    renderTab();
  }

  async function generateQuiz() {
    if (quizState.loading) return;
    const topic = (quizState.topicText || quizState.specialty || '').trim();
    if (!topic || topic === 'Todas') {
      quizState.error = 'Escreva um tema para gerar o quiz com IA.';
      renderTab();
      return;
    }
    quizState.loading = true;
    quizState.error = '';
    renderTab();
    let questions = null;
    let offlineNote = '';
    try {
      const result = await askMultiAgent({
        query: buildQuizPrompt(topic),
        sessionId: ACADEMY_SESSION,
        targetAgent: 'tutor',
        timeoutMs: 120000,
      });
      const parsed = extractJsonValue(result?.response || '');
      const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.questions) ? parsed.questions : null;
      if (list) {
        const normalized = list.map(normalizeAiQuestion).filter(Boolean).slice(0, 5);
        if (normalized.length >= 1) questions = normalized;
      }
    } catch (_) {
      offlineNote = 'IA offline: quiz gerado a partir do banco local.';
    }
    if (!questions) {
      const pool = filteredBank(quizState.specialty);
      questions = (pool.length ? pool : QUIZ_BANK).slice(0, 5).map((item) => ({ ...item }));
      if (!offlineNote) offlineNote = 'Quiz gerado a partir do banco local (IA indisponível).';
    }
    resetQuiz(questions, topic);
    quizState.error = offlineNote;
    quizState.loading = false;
    renderTab();
  }

  function advanceFlashcard(known) {
    recordFlashcard(known);
    refreshSummary();
    flashState.flipped = false;
    flashState.index = flashState.deck.length ? (flashState.index + 1) % flashState.deck.length : 0;
    flashState.message = known
      ? 'Marcado como dominado. Próximo cartão.'
      : 'Guardado para revisão. Próximo cartão.';
    renderTab();
  }

  async function generateFlashcards() {
    if (flashState.loading) return;
    const input = rootElement.querySelector('[data-flash-topic]');
    const topic = String(input?.value || '').trim();
    if (!topic) {
      flashState.message = 'Escreva um tema para gerar flashcards com IA.';
      renderTab();
      return;
    }
    flashState.loading = true;
    flashState.message = 'O Medical Tutor está a criar flashcards...';
    renderTab();
    let cards = null;
    try {
      const result = await askMultiAgent({
        query: buildFlashcardsPrompt(topic),
        sessionId: ACADEMY_SESSION,
        targetAgent: 'tutor',
        timeoutMs: 120000,
      });
      const parsed = extractJsonValue(result?.response || '');
      const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.flashcards) ? parsed.flashcards : null;
      if (list) {
        const normalized = list.map(normalizeAiFlashcard).filter(Boolean).slice(0, 8);
        if (normalized.length >= 1) cards = normalized;
      }
    } catch (_) {}
    if (!cards) {
      cards = FLASHCARDS.filter((card) => card.topic.toLowerCase().includes(topic.toLowerCase()))
        .map((card) => ({ ...card }));
      if (!cards.length) cards = FLASHCARDS.slice(0, 4).map((card) => ({ ...card }));
      flashState.message = 'IA offline: flashcards locais carregados.';
    } else {
      flashState.message = `Novo baralho criado para "${topic}".`;
    }
    flashState.deck = cards;
    flashState.index = 0;
    flashState.flipped = false;
    flashState.loading = false;
    renderTab();
  }

  rootElement.innerHTML = `<div class="page academy-page criza-academy">
    <header class="academy-hero">
      <div class="academy-hero__intro">
        <p class="academy-eyebrow">CRIZA AI // ACADEMIA MÉDICA</p>
        <h1>Academia Médica</h1>
        <p class="academy-subtitle">Trilhas estruturadas, revisão activa e avaliações guiadas pelo Medical Tutor</p>
      </div>
      <div class="academy-hero__side">
        <div class="academy-stats">
          <div class="academy-stat"><strong data-stat-lessons>0</strong><span>Aulas Concluídas</span></div>
          <div class="academy-stat"><strong data-stat-quiz>0%</strong><span>Média em Quizzes</span></div>
          <div class="academy-stat"><strong data-stat-cards>0</strong><span>Flashcards Revistos</span></div>
        </div>
        <button type="button" class="academy-generate" data-open-plan>+ Gerar Plano de Estudo com IA</button>
      </div>
    </header>

    <section class="academy-plan" data-plan-panel hidden></section>

    <nav class="academy-tabs" role="tablist">
      <button type="button" class="academy-tab is-active" data-tab="tracks">Trilhas de Estudo</button>
      <button type="button" class="academy-tab" data-tab="quiz">Quiz Inteligente</button>
      <button type="button" class="academy-tab" data-tab="flashcards">Flashcards de Revisão Activa</button>
    </nav>

    <div class="academy-tab-content" data-tab-content></div>

    <div class="academy-modal" data-plan-modal hidden>
      <div class="academy-modal__backdrop" data-close-plan></div>
      <div class="academy-modal__dialog">
        <header class="academy-modal__head">
          <div>
            <span class="academy-modal__eyebrow">Medical Tutor</span>
            <h2>Gerar Plano de Estudo com IA</h2>
          </div>
          <button type="button" class="academy-modal__close" data-close-plan aria-label="Fechar">×</button>
        </header>
        <p class="academy-modal__hint">Escreva um tema e o Medical Tutor gera um roteiro estruturado em tópicos, guardado nesta sessão para estudo imediato.</p>
        <form data-plan-form>
          <input type="text" data-plan-topic placeholder="Ex.: Sistema Cardiovascular" autocomplete="off" />
          <div class="academy-quick-topics">
            ${QUICK_TOPICS.map((topic) => `<button type="button" data-plan-topic-value="${escapeHtml(topic)}">${escapeHtml(topic)}</button>`).join('')}
          </div>
          <button type="submit" class="academy-btn academy-btn--accent academy-btn--full" data-plan-submit>Gerar Plano</button>
        </form>
        <p class="academy-plan-status" data-plan-status></p>
      </div>
    </div>

    <div class="academy-modal" data-module-modal hidden></div>
  </div>`;

  rootElement.addEventListener('click', (event) => {
    const target = event.target.closest('[data-tab], [data-open-plan], [data-close-plan], [data-plan-topic-value], [data-clear-plan], [data-ask-plan-tutor], [data-track-modules], [data-open-module], [data-close-module], [data-mark-complete], [data-ask-tutor], [data-lab-target], [data-quiz-option], [data-generate-quiz], [data-reset-quiz], [data-flashcard-flip], [data-flashcard-action], [data-generate-flashcards]');
    if (!target) return;

    if (target.dataset.tab) {
      activeTab = target.dataset.tab;
      renderTab();
      return;
    }
    if (target.hasAttribute('data-open-plan')) {
      openPlanModal();
      return;
    }
    if (target.hasAttribute('data-close-plan')) {
      closePlanModal();
      return;
    }
    if (target.dataset.planTopicValue) {
      const input = rootElement.querySelector('[data-plan-topic]');
      if (input) input.value = target.dataset.planTopicValue;
      return;
    }
    if (target.hasAttribute('data-clear-plan')) {
      savePlan(null);
      renderPlanPanel();
      return;
    }
    if (target.hasAttribute('data-ask-plan-tutor')) {
      const plan = readSavedPlan();
      if (plan) {
        setSelectedAgent('tutor');
        queuePrompt(`Aprofunda o plano de estudo sobre "${plan.topic}". Detalha os tópicos e propõe perguntas de auto-avaliação.`);
        navigate('/assistant');
      }
      return;
    }
    if (target.dataset.trackModules) {
      const trackId = target.dataset.trackModules;
      if (expandedTracks.has(trackId)) expandedTracks.delete(trackId);
      else expandedTracks.add(trackId);
      renderTab();
      return;
    }
    if (target.dataset.openModule) {
      openModule(target.dataset.openModule);
      return;
    }
    if (target.hasAttribute('data-close-module')) {
      closeModule();
      return;
    }
    if (target.dataset.markComplete) {
      markModuleComplete(target.dataset.markComplete);
      refreshSummary();
      renderTab();
      openModule(target.dataset.markComplete);
      return;
    }
    if (target.dataset.askTutor) {
      askTutorForModule(target.dataset.askTutor);
      return;
    }
    if (target.dataset.labTarget) {
      goToLab(target.dataset.labTarget, target.dataset.labLabel);
      return;
    }
    if (target.dataset.quizOption) {
      const [questionIndex, optionIndex] = target.dataset.quizOption.split(':').map(Number);
      answerQuiz(questionIndex, optionIndex);
      return;
    }
    if (target.hasAttribute('data-generate-quiz')) {
      generateQuiz();
      return;
    }
    if (target.hasAttribute('data-reset-quiz')) {
      resetQuiz(filteredBank(quizState.specialty).map((item) => ({ ...item })), quizState.specialty);
      renderTab();
      return;
    }
    if (target.hasAttribute('data-flashcard-flip')) {
      flashState.flipped = !flashState.flipped;
      const inner = target.querySelector('.academy-flashcard__inner');
      if (inner) inner.classList.toggle('is-flipped', flashState.flipped);
      return;
    }
    if (target.dataset.flashcardAction) {
      advanceFlashcard(target.dataset.flashcardAction === 'known');
      return;
    }
    if (target.hasAttribute('data-generate-flashcards')) {
      generateFlashcards();
    }
  });

  rootElement.addEventListener('input', (event) => {
    if (event.target.matches('[data-quiz-topic]')) quizState.topicText = event.target.value;
  });

  rootElement.addEventListener('change', (event) => {
    if (event.target.matches('[data-quiz-specialty]')) {
      quizState.specialty = event.target.value;
      resetQuiz(filteredBank(quizState.specialty).map((item) => ({ ...item })), quizState.specialty);
      quizState.topicText = '';
      renderTab();
    }
  });

  rootElement.addEventListener('submit', (event) => {
    if (event.target.matches('[data-plan-form]')) {
      event.preventDefault();
      const input = event.target.querySelector('[data-plan-topic]');
      generatePlan(input?.value || '');
    }
  });

  refreshSummary();
  renderPlanPanel();
  renderTab();
}
