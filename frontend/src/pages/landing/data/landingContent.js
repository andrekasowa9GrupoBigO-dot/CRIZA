export const NAV_LINKS = [
  { label: 'Início', href: '#inicio' },
  { label: 'Plataforma', href: '#sobre' },
  { label: 'Funcionalidades', href: '#ia-especializada' },
  { label: 'Como funciona', href: '#como-funciona' },
  { label: 'Sobre', href: '#para-quem' },
];

export const HERO_CONTENT = {
  kicker: 'UMA NOVA FORMA DE APRENDER MEDICINA.',
  title: 'Conhecimento médico. Inteligência sem limites.',
  description:
    'A CRIZA AI combina inteligência artificial, conhecimento científico e experiências interactivas para transformar a forma como os estudantes de Medicina aprendem, exploram e desenvolvem o raciocínio clínico.',
  primaryCta: 'Começar gratuitamente',
  secondaryCta: 'Explorar a plataforma',
  highlights: [
    '12 Especialidades Médicas',
    'Laboratório Anatómico 3D',
    'Simulação de Casos Clínicos',
  ],
};

export const ABOUT_CONTENT = {
  eyebrow: 'Sobre a CRIZA AI',
  title: 'Mais do que uma ferramenta. Um novo ambiente de aprendizagem médica.',
  lead: 'Estudar Medicina exige integrar anatomia tridimensional, fisiopatologia, farmacologia e tomada de decisão clínica sob pressão. A CRIZA AI reúne esses pilares numa única plataforma desenhada para o estudo autónomo e estruturado.',
  pillars: [
    {
      index: '01',
      title: 'Propósito pedagógico claro',
      body: 'Organizar o estudo médico em torno do raciocínio clínico, ligando teoria, visualização espacial 3D e prática guiada num fluxo contínuo.',
    },
    {
      index: '02',
      title: 'Arquitectura multiagente especializada',
      body: 'Em vez de uma única resposta genérica, um Coordenador Clínico articula agentes médicos dedicados por domínio científico.',
    },
    {
      index: '03',
      title: 'Rigor e transparência académica',
      body: 'Concebida especificamente para formação médica e revisão de conteúdos, mantendo sempre a distinção face à prática clínica real.',
    },
  ],
};

export const MASTER_AGENT = {
  name: 'Coordenador Clínico',
  role: 'Agente Orquestrador (Master Agent)',
  description:
    'Analisa a pergunta do estudante, define subtarefas por área médica, consulta os especialistas relevantes em paralelo e sintetiza uma resposta clínica coerente e estruturada.',
  capabilities: [
    'Orquestração multiagente',
    'Sistema RAG com documentos indexados',
    'Memória persistente de sessão',
    'Interacção por texto e voz em tempo real',
  ],
};

export const SPECIALISTS = [
  {
    id: 'tutor',
    name: 'Tutor Médico',
    domain: 'Didática & Estudo',
    summary: 'Explica mecanismos médicos passo a passo, cria resumos orientados ao exame e adapta a profundidade ao ano académico.',
    samplePrompt: 'Explica a regulação da pressão arterial pelo sistema renina-angiotensina-aldosterona passo a passo.',
  },
  {
    id: 'research',
    name: 'Investigação Científica',
    domain: 'Evidência & Literatura',
    summary: 'Foca-se em fisiopatologia, diretrizes clínicas, evidência científica e leitura crítica de conteúdos indexados.',
    samplePrompt: 'Compara os critérios diagnósticos actuais da insuficiência cardíaca com fração de ejeção preservada.',
  },
  {
    id: 'anatomy',
    name: 'Anatomia e Fisiologia',
    domain: 'Morfologia & TA2',
    summary: 'Correlaciona estruturas anatómicas, terminologia TA2 em Latim e relações espaciais com o Laboratório 3D.',
    samplePrompt: 'Descreve as relações anatómicas do nervo vago no mediastino superior.',
  },
  {
    id: 'clinical_skills',
    name: 'Competências Clínicas',
    domain: 'Semiologia & Exame',
    summary: 'Orienta anamnese dirigida, exame físico sistematizado, auscultação e reconhecimento precoce de sinais de alarme.',
    samplePrompt: 'Como estruturar a anamnese e o exame físico perante dor torácica aguda?',
  },
  {
    id: 'pharmacology',
    name: 'Farmacologia',
    domain: 'Terapêutica & Segurança',
    summary: 'Detalha mecanismos de acção, farmacocinética, contraindicações, efeitos adversos e interacções medicamentosas.',
    samplePrompt: 'Qual a diferença farmacocinética e clínica entre IECA e bloqueadores dos canais de cálcio?',
  },
  {
    id: 'obstetrics',
    name: 'Obstetrícia',
    domain: 'Saúde Materno-Fetal',
    summary: 'Cobre vigilância pré-natal, fisiologia da gestação, trabalho de parto, puerpério e urgências obstétricas.',
    samplePrompt: 'Quais são os critérios de gravidade da pré-eclâmpsia e a conduta inicial?',
  },
  {
    id: 'pathology',
    name: 'Patologia',
    domain: 'Mecanismos de Doença',
    summary: 'Aprofunda lesão celular, inflamação aguda e crónica, trombose, aterosclerose e bases moleculares das neoplasias.',
    samplePrompt: 'Explica os eventos vasculares e celulares da inflamação aguda.',
  },
  {
    id: 'clinical_reasoning',
    name: 'Raciocínio Clínico',
    domain: 'Diagnóstico Diferencial',
    summary: 'Estrutura diagnósticos diferenciais hierarquizados, red flags e estratégias para mitigar vieses cognitivos.',
    samplePrompt: 'Organiza o diagnóstico diferencial hierarquizado de dispneia súbita no adulto.',
  },
  {
    id: 'visualization_3d',
    name: 'Visualização 3D',
    domain: 'Integração Espacial',
    summary: 'Traduz perguntas anatómicas em comandos directos para focar órgãos e sistemas no Laboratório 3D.',
    samplePrompt: 'Foca o coração e os grandes vasos no Laboratório 3D e explica as válvulas semilunares.',
  },
  {
    id: 'vision',
    name: 'Visão e Gestos',
    domain: 'Análise Multimodal',
    summary: 'Interpreta imagens médicas ou esquemas anexados pelo estudante e apoia interacção multimodal.',
    samplePrompt: 'Analisa os achados principais desta radiografia torácica anexada para fins de estudo.',
  },
  {
    id: 'voice',
    name: 'Assistente de Voz',
    domain: 'Diálogo Falado',
    summary: 'Optimiza explicações clínicas para diálogo por voz e síntese áudio fluida em Português.',
    samplePrompt: 'Faz uma revisão oral rápida sobre os pares cranianos motores.',
  },
  {
    id: 'automation_memory',
    name: 'Memória e Automação',
    domain: 'Síntese & Revisão',
    summary: 'Consolida notas da sessão, organiza pontos-chave para revisão e preserva o contexto de estudo.',
    samplePrompt: 'Sintetiza os três conceitos mais críticos que estudámos hoje em farmacologia renal.',
  },
];

export const LAB_3D_CONTENT = {
  eyebrow: 'Laboratório Anatómico 3D',
  title: 'Explore o corpo humano em três dimensões.',
  description:
    'Inspeccione modelos anatómicos tridimensionais organizados por sistema, isole estruturas com terminologia TA2, aplique planos de corte em tempo real e ligue o modelo directamente às explicações do Assistente IA.',
  specs: [
    { label: '9 Sistemas do corpo humano', detail: 'Esquelético, muscular, cardiovascular, nervoso, respiratório, digestivo, urinário, endócrino e reprodutor.' },
    { label: '12 Modelos Z-Anatomy (.glb)', detail: 'Integração anatómica tridimensional organizada por regiões e sistemas com controlo de camadas.' },
    { label: 'Cortes anatómicos em tempo real', detail: 'Planos Axial, Sagital e Coronal ajustáveis, além de modo transparência e Raio-X.' },
    { label: 'Ponte directa com a IA', detail: 'Seleccione um órgão ou peça ao Assistente para focar uma estrutura directamente na cena 3D.' },
  ],
};

export const CLINICAL_CASES_CONTENT = {
  eyebrow: 'Casos Clínicos',
  title: 'Desenvolva o seu raciocínio clínico.',
  description:
    'Treine com prontuários interactivos estruturados por especialidade e grau de dificuldade. Analise sinais vitais, interrogue o paciente simulado, interprete exames e confronte a sua hipótese com preceptoria orientada por IA.',
  disclaimer:
    'Aviso pedagógico: os casos clínicos da CRIZA AI são simulações educativas concebidas exclusivamente para treino académico e não substituem a avaliação, o diagnóstico ou a conduta médica profissional.',
  previewCases: [
    {
      specialty: 'Cardiologia',
      difficulty: 'Avançado',
      title: 'Dor torácica com elevação de ST',
      patient: 'Homem, 58 anos · Dor opressiva há 40 minutos com irradiação para o membro superior esquerdo',
      vitals: [
        { label: 'PA', value: '148/92 mmHg', altered: true },
        { label: 'FC', value: '112 bpm', altered: true },
        { label: 'SpO₂', value: '94%', altered: true },
        { label: 'Temp', value: '36,8 °C', altered: false },
      ],
      question: 'A dor melhora com o repouso?',
      answer: 'Não. Mantém-se opressiva mesmo em repouso, associada a sudação fria.',
      focus: 'ECG de 12 derivações, estratificação de risco imediata e diagnósticos diferenciais vitais.',
    },
    {
      specialty: 'Pneumologia',
      difficulty: 'Intermédio',
      title: 'Dispneia e febre após viagem longa',
      patient: 'Mulher, 34 anos · Dispneia progressiva há 3 dias, dor pleurítica direita e febre',
      vitals: [
        { label: 'PA', value: '118/76 mmHg', altered: false },
        { label: 'FC', value: '104 bpm', altered: true },
        { label: 'FR', value: '26 irpm', altered: true },
        { label: 'SpO₂', value: '91%', altered: true },
      ],
      question: 'A tosse tornou-se produtiva nas últimas horas?',
      answer: 'Sim, expectoração amarelada e dor torácica agravada à inspiração profunda.',
      focus: 'Avaliação da troca gasosa, leitura da consolidação lobar e exclusão de embolia pulmonar.',
    },
    {
      specialty: 'Neurologia',
      difficulty: 'Avançado',
      title: 'Cefaleia súbita de intensidade máxima',
      patient: 'Homem, 45 anos · Início explosivo durante esforço físico há 90 minutos',
      vitals: [
        { label: 'PA', value: '186/108 mmHg', altered: true },
        { label: 'FC', value: '96 bpm', altered: true },
        { label: 'FR', value: '20 irpm', altered: false },
        { label: 'SpO₂', value: '97%', altered: false },
      ],
      question: 'Ocorreu aura visual prévia ou episódios semelhantes?',
      answer: 'Não. Dor imediata e máxima desde o primeiro segundo, acompanhada de vómitos.',
      focus: 'Reconhecimento de sinais de alarme neurológicos, interpretação de angio-TC e conduta urgente.',
    },
  ],
};

export const ACADEMY_CONTENT = {
  eyebrow: 'Academia Médica',
  title: 'Aprender. Praticar. Evoluir.',
  description:
    'Percursos de estudo estruturados que ligam a teoria essencial à prática interactiva e ao Laboratório 3D.',
  tracks: [
    { name: 'Anatomia & Fisiologia', level: 'Fundamental', detail: 'Sistemas cardiovascular, respiratório e nervoso central com ligação ao Lab 3D.' },
    { name: 'Farmacologia Clínica', level: 'Intermédio', detail: 'Beta-lactâmicos, farmacocinética essencial e terapêutica anti-hipertensora.' },
    { name: 'Semiologia Médica', level: 'Intermédio', detail: 'Anamnese dirigida, exame cardiovascular e sinais vitais de alarme.' },
    { name: 'Patologia', level: 'Avançado', detail: 'Inflamação aguda e crónica, neoplasias e aterosclerose.' },
    { name: 'Obstetrícia', level: 'Intermédio', detail: 'Vigilância pré-natal, trabalho de parto normal e pré-eclâmpsia.' },
    { name: 'Raciocínio Clínico', level: 'Avançado', detail: 'Método hipotético-dedutivo, diferenciais hierarquizados e vieses cognitivos.' },
  ],
  tools: [
    'Módulos com objectivos e síntese clínica',
    'Flashcards de revisão activa',
    'Quizzes por tema com feedback imediato',
    'Plano de estudo pessoal e registo de progresso',
  ],
};

export const LIBRARY_CONTENT = {
  eyebrow: 'Biblioteca Médica & RAG',
  title: 'O conhecimento que precisa, num só lugar.',
  description:
    'Organize os seus materiais de estudo médicos num repositório pesquisável ligado directamente aos agentes da plataforma. Carregue apontamentos, artigos em PDF ou textos clínicos para fundamentar as respostas do Assistente.',
  capabilities: [
    {
      title: 'Indexação por especialidade ou Base Global',
      body: 'Associe documentos a um agente específico (como Farmacologia ou Patologia) ou disponibilize-os para toda a equipa multiagente.',
    },
    {
      title: 'Carregamento de PDFs e notas clínicas',
      body: 'Importe ficheiros PDF ou trechos de texto para construir a sua própria base de consulta contextualizada.',
    },
    {
      title: 'Pesquisa e resumos executivos',
      body: 'Filtre documentos por área, consulte trechos indexados e gere sínteses estruturadas com apoio da IA.',
    },
  ],
};

export const ASSISTANT_CONTENT = {
  eyebrow: 'Assistente Inteligente',
  title: 'O seu espaço de aprendizagem inteligente.',
  description:
    'Converse com o Coordenador Clínico ou seleccione directamente qualquer um dos 12 especialistas médicos. Alterne entre escrita e voz, anexe exames ou documentos PDF e retome o seu histórico organizado por datas.',
  features: [
    'Comunicação em tempo real por texto e voz com síntese áudio em Português',
    'Selecção directa do Coordenador Clínico ou de cada um dos 12 especialistas',
    'Respostas fundamentadas nos documentos indexados na sua Biblioteca (RAG)',
    'Histórico persistente de sessões clínicas e anexo de imagens ou PDFs de estudo',
  ],
};

export const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Crie a sua conta',
    body: 'Registe-se em segundos com o seu e-mail académico ou acesso rápido e aceda ao seu espaço pessoal.',
  },
  {
    step: '02',
    title: 'Configure o seu perfil',
    body: 'Complete o onboarding em seis etapas para adaptar especialidades, nível académico, objectivos e preferências de voz.',
  },
  {
    step: '03',
    title: 'Explore a plataforma',
    body: 'Navegue entre o Assistente multiagente, o Laboratório 3D, os Casos Clínicos, a Academia e a sua Biblioteca RAG.',
  },
  {
    step: '04',
    title: 'Desenvolva os seus conhecimentos',
    body: 'Consolide o raciocínio clínico com quizzes, flashcards, simulações e sessões contínuas ajustadas ao seu percurso.',
  },
];

export const TARGET_AUDIENCE = [
  {
    tag: 'Formação pré-graduada',
    title: 'Estudantes de Medicina',
    description:
      'Para quem precisa de integrar anatomia, fisiopatologia, semiologia e farmacologia desde os anos básicos até aos estágios clínicos.',
  },
  {
    tag: 'Ciências biomédicas e saúde',
    title: 'Estudantes das Ciências da Saúde',
    description:
      'Apoio estruturado para estudantes de Enfermagem, Farmácia, Fisioterapia e Ciências Biomédicas que procuram clareza anatómica e clínica.',
  },
  {
    tag: 'Estudo contínuo',
    title: 'Utilizadores interessados no conhecimento médico',
    description:
      'Para quem deseja explorar o corpo humano em 3D e aprofundar conceitos científicos num ambiente organizado e pedagógico.',
  },
];

export const FAQ_ITEMS = [
  {
    question: 'O que é a CRIZA AI?',
    answer:
      'A CRIZA AI é uma plataforma web de aprendizagem médica inteligente que reúne um Assistente multiagente com 12 especialidades e um Coordenador Clínico, Laboratório Anatómico 3D, Casos Clínicos simulados, Academia com trilhas de estudo e uma Biblioteca documental com pesquisa RAG.',
  },
  {
    question: 'Para quem foi criada a plataforma?',
    answer:
      'Foi concebida principalmente para estudantes de Medicina e das Ciências da Saúde em diferentes fases do percurso académico, bem como para utilizadores que pretendam estudar anatomia, fisiologia e conceitos médicos de forma estruturada.',
  },
  {
    question: 'Como funcionam os agentes especializados?',
    answer:
      'Quando coloca uma questão ao Assistente, pode falar com o Coordenador Clínico — que analisa a pergunta, delega subtarefas aos especialistas relevantes (como Anatomia, Farmacologia, Patologia ou Raciocínio Clínico) e sintetiza a resposta — ou seleccionar directamente qualquer um dos 12 agentes.',
  },
  {
    question: 'O Laboratório 3D funciona no navegador?',
    answer:
      'Sim. O Laboratório Anatómico 3D corre directamente no navegador, com modelos anatómicos Z-Anatomy organizados por 9 sistemas, controlo de visibilidade, transparência/Raio-X, cortes em tempo real (Axial, Sagital e Coronal), pesquisa TA2 e ligação directa ao Assistente.',
  },
  {
    question: 'Posso utilizar a plataforma por voz e por texto?',
    answer:
      'Sim. O Assistente suporta escrita em chat em tempo real, ditado por voz, leitura áudio das respostas em Português e anexo de imagens ou ficheiros PDF para discussão pedagógica.',
  },
  {
    question: 'Os casos clínicos substituem orientação médica real?',
    answer:
      'Não. Todos os casos clínicos, explicações dos agentes e conteúdos da plataforma têm finalidade exclusivamente educativa e de treino do raciocínio clínico. Nunca substituem avaliação, diagnóstico ou prescrição por um profissional de saúde habilitado.',
  },
  {
    question: 'Como funciona a personalização do meu perfil?',
    answer:
      'Após criar conta, um fluxo de onboarding em seis etapas recolhe o seu curso, ano académico, disciplinas prioritárias, nível de confiança, objectivos e preferências do assistente, adaptando o seu perfil e contexto de estudo em toda a plataforma.',
  },
  {
    question: 'Como posso começar a utilizar a CRIZA AI?',
    answer:
      'Basta seleccionar «Começar gratuitamente» ou «Criar conta», concluir o registo e preencher o onboarding inicial para desbloquear o painel principal e todas as áreas de estudo.',
  },
];

export const LEGAL_CONTENT = {
  privacy: {
    title: 'Política de Privacidade',
    sections: [
      {
        heading: 'Dados de conta e personalização académica',
        text: 'A CRIZA AI recolhe apenas as informações fornecidas por si no registo e no onboarding académico (como nome, instituição, curso, ano de estudo e preferências de aprendizagem) para personalizar a experiência de estudo.',
      },
      {
        heading: 'Documentos e histórico de sessões',
        text: 'Os ficheiros PDF, notas carregadas na Biblioteca e conversas com o Assistente são utilizados exclusivamente para contextualizar as suas sessões de estudo dentro da plataforma.',
      },
      {
        heading: 'Controlo pelo utilizador',
        text: 'Pode consultar, editar ou actualizar os seus dados de perfil e remover documentos indexados directamente na sua conta a qualquer momento.',
      },
    ],
  },
  terms: {
    title: 'Termos de Utilização',
    sections: [
      {
        heading: 'Finalidade exclusivamente educativa',
        text: 'A CRIZA AI destina-se exclusivamente ao apoio ao estudo médico, revisão académica e treino de raciocínio clínico simulado. Não constitui dispositivo médico nem presta aconselhamento clínico a doentes.',
      },
      {
        heading: 'Responsabilidade na prática clínica',
        text: 'Nenhuma simulação, resumo ou resposta gerada por Inteligência Artificial substitui o julgamento clínico presencial, protocolos institucionais vigentes ou orientação por médicos e profissionais de saúde credenciados.',
      },
      {
        heading: 'Utilização adequada da conta',
        text: 'Os utilizadores comprometem-se a utilizar a plataforma de forma ética, respeitando direitos de autor ao carregar materiais de estudo pessoais na Biblioteca.',
      },
    ],
  },
};
