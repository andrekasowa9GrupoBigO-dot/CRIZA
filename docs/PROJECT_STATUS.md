# CRIZA AI — Estado do Projecto

_Última actualização: 2026-11-29_

## Estado actual

**Etapa 1 (Backend Multiagente + Master Agent) CONCLUÍDA.**
**Etapa 2 (Integração Frontend <-> Master Agent) CONCLUÍDA.**
**Etapa 3A (Motor RAG, Ingestão de PDFs/Textos e Aprendizado Contínuo no
Backend) CONCLUÍDA.**
**Etapa 3B (UI de Treinamento em `/agents` e Feedback/Aprendizado Contínuo em
`/assistant`) CONCLUÍDA.**
**Etapa 4 (Expansão para 8 Agentes Médicos Especializados: Tutor, Research,
Anatomy, Clinical Skills, Farmacologia, Obstetrícia, Patologia e Raciocínio
Clínico) CONCLUÍDA.**
**Etapa 5 (12/12 Agentes Activos + Agentes Multimodais + Ponte com Laboratório
3D e Voice) CONCLUÍDA.**
**Etapa 6 (Memória Persistente de Conversa e Comunicação em Tempo Real via
WebSocket) CONCLUÍDA. Arquitectura do Sistema Multiagente do CRIZA AI 100%
implementada.**
**Etapa 7 (Barra de Progresso no Treinamento RAG + Painel de Chat Desocultável
e Voz Ligada ao Master Agent) CONCLUÍDA.**
**Etapa 8 (Auto-detecção de Modelo Ollama, Fix NaN%, Timeout 120s no Lab 3D e
Fallback de Voz PT) CONCLUÍDA.**
**Etapa 9 (Corpo Anatómico Completo Z-Anatomy: GLB único com 9 sistemas e
montagem progressiva no Laboratório 3D) CONCLUÍDA.**

## O que foi criado nesta etapa

### Dependências (`backend/requirements.txt`)

Confirmadas e presentes no ambiente virtual `backend/.venv`:

| Pacote             | Versão instalada |
| ------------------ | ---------------- |
| `langgraph`        | 1.2.24           |
| `langchain-core`   | 1.8.4            |
| `langchain-ollama` | 1.2.0            |
| `pydantic-settings`| 2.16.3           |

### Conexão centralizada com Ollama

- `backend/app/core/llm.py` — função `get_llm(model=None, temperature=0.2, json_mode=False)`
  que devolve um `ChatOllama` configurado a partir de `OLLAMA_BASE_URL`
  (default `http://localhost:11434`) e `OLLAMA_MODEL` (default `llama3.1`).
  Quando `json_mode=True`, aplica `format="json"`.

### Estado partilhado LangGraph

- `backend/app/agents/state.py`
  - `SubTask` (`TypedDict`): `agent`, `instruction`.
  - `MultiAgentState` (`TypedDict`): `user_query`, `session_id`, `context`,
    `intent_summary`, `execution_plan`, `agent_outputs` (com reducer
    `merge_dicts`), `validation_notes`, `final_response`, `ui_actions`.

### Classe base e especialistas

- `backend/app/agents/base.py` — `BaseSpecialistAgent` (ABC) com `name`,
  `display_name`, `specialty`, `system_prompt` e `async run(state) -> dict`.
  Lê a instrução delegada em `execution_plan`, responde em Português de Portugal
  com rigor científico e trata falhas do modelo de forma segura.
- `backend/app/agents/specialists.py` — `SPECIALIST_REGISTRY` com:
  - `tutor` → `MedicalTutorAgent` (ensino médico, explicações e resumos).
  - `research` → `MedicalResearchAgent` (evidência, fisiopatologia, diretrizes).
  - `anatomy` → `AnatomyPhysiologyAgent` (anatomia, fisiologia e CRIZA LAB 3D).

### Master Agent

- `backend/app/agents/master.py`
  - `master_plan_node(state)` — `get_llm(temperature=0.1, json_mode=True)` +
    validação Pydantic (`MasterPlan`/`SubTaskModel`), gera `execution_plan` com
    1 a 3 subtarefas; fallback seguro para `tutor` se o JSON falhar.
  - `master_synthesize_node(state)` — unifica os pareceres de `agent_outputs`
    numa `final_response` em Markdown/Português e preenche `validation_notes`
    com os agentes colaboradores.

### Orquestrador LangGraph

- `backend/app/agents/graph.py`
  - `execute_specialists_node` — corre os especialistas em paralelo com
    `asyncio.gather`.
  - `build_orchestrator()` compila `master_plan → execute_specialists →
    master_synthesize → END`.
  - Exporta `criza_orchestrator`.

### Endpoint FastAPI e registo

- `backend/app/api/multiagent.py` — router com `POST /api/agents/ask`
  (`query`, `session_id`, `target_agent` opcional, `context`).
  - `target_agent` preenchido → consulta directa ao especialista.
  - `target_agent` ausente → executa o `criza_orchestrator` (Master Agent).
- `backend/app/main.py` — `app.include_router(multiagent_router)` adicionado,
  preservando todas as rotas existentes (`app.api.v1`).

## Validação executada

- Importação de `app.main` com `backend/.venv/Scripts/python.exe`: **OK**
  (`IMPORT_OK`).
- Registo do endpoint confirmado no OpenAPI: `/api/agents/ask` presente.
- Teste end-to-end do grafo com LLM simulado: plano gerado (`tutor` +
  `anatomy`), execução paralela, síntese final e `validation_notes` com os
  colaboradores — **OK**.
- Ollama não estava em execução no momento do teste; o sistema recorre a
  fallback seguro sem quebrar.

## Etapa 2 — Integração Frontend <-> Master Agent (CONCLUÍDA)

### CORS

- Verificado `backend/app/main.py` + `backend/app/core/config.py`: o
  `CORSMiddleware` permite `http://localhost:5173` e
  `http://127.0.0.1:5173` (e variantes `:5174`), com `allow_methods=["*"]` e
  `allow_headers=["*"]`. O `.env` do backend não sobrescreve `CORS_ORIGINS`.

### Serviço de comunicação

- `frontend/src/services/multiagentApi.js` — `askMultiAgent({ query,
  sessionId, targetAgent, context })` envia `POST` para
  `${API_URL}/api/agents/ask` (por omissão `http://127.0.0.1:8000`, com
  `VITE_API_URL` configurável) e traduz falhas em mensagens claras em
  Português:
  - rede/servidor offline → indica backend FastAPI + Ollama;
  - `AbortError` → tempo limite excedido (120 s por omissão);
  - HTTP não-2xx → mostra `status` e `detail` do backend.

### Ligação `/agents` -> `/assistant`

- `frontend/src/pages/agents/index.js` — os 3 cartões activos
  (`01 Medical Tutor` → `tutor`, `02 Medical Research` → `research`,
  `03 Anatomy & Physiology` → `anatomy`) navegam para `/assistant` e registam
  o especialista escolhido.
- `frontend/src/stores/agent/agentSelectionStore.js` — persistência leve em
  `sessionStorage` (`criza.selectedAgent`) e catálogo `AGENT_OPTIONS`.

### Chat multiagente (`/assistant`)

- `frontend/src/pages/assistant/index.js`
  - Novo selector visual **"Agente responsável"** com `Master Agent (Equipa
    Completa)` (`targetAgent = null`) + os 3 especialistas.
  - Texto → `askMultiAgent`; imagens continuam no endpoint de visão existente.
  - Resposta renderizada em Markdown (ver `frontend/src/utils/renderMarkdown.js`,
    com escape de HTML) e selo discreto de colaboração abaixo da mensagem:
    `Coordenado por Master Agent • Especialistas: ...` ou
    `Consulta directa • Especialista: ...`; as `validation_notes` aparecem no
    `title` do selo.
  - Actualiza o HUD central com o agente responsável e mantém a síntese por voz.
- `frontend/src/styles/components.css` — estilos do selector, Markdown e selo,
  mantendo a identidade escura/ciano (`#0b131e` / `#14b8a6`).

### Validação executada

- CORS em runtime: `POST http://127.0.0.1:8000/api/agents/ask` com
  `Origin: http://localhost:5173` → **200** e
  `Access-Control-Allow-Origin: http://localhost:5173`; modo `direct` com
  `agent=anatomy` confirmado.
- `npm run build` em `frontend/`: **OK** (45 módulos transformados, build em
  ~3.7 s). O aviso de chunk >500 kB é do visualizador Three.js do laboratório
  (pré-existente e não relacionado).
- `renderMarkdown` testado em Node (títulos, negrito/itálico, listas, citação,
  código com escape de HTML) — **OK**.

## Etapa 3A — Motor RAG, Ingestão e Aprendizagem Contínua (CONCLUÍDA)

### Dependências

Adicionadas a `backend/requirements.txt` e instaladas em `backend/.venv`:
`pypdf`, `psycopg[binary]`, `pgvector`, `numpy`.

### Schema SQL

- `database/rag_schema.sql` — habilita `CREATE EXTENSION IF NOT EXISTS vector;`
  e cria:
  - `knowledge_chunks` (`id`, `agent_name`, `source_title`, `content`,
    `embedding VECTOR(768)`, `created_at`);
  - `agent_feedback` (`id`, `session_id`, `agent_name`, `user_query`,
    `agent_response`, `corrected_response`, `rating`, `query_embedding
    VECTOR(768)`, `created_at`).

### Serviço RAG e aprendizagem

- `backend/app/services/rag_service.py` — `RAGLearningService` (singleton
  `rag_service`):
  - Embeddings via `OllamaEmbeddings` (`OLLAMA_EMBED_MODEL`, default
    `nomic-embed-text`) com **fallback determinístico em numpy** (hashing de
    tokens, 768 dims) quando o Ollama está offline.
  - **PostgreSQL + pgvector** quando `DATABASE_URL` está configurado e
    acessível; caso contrário **JSON local** em `backend/data/rag_store.json`
    com busca por similaridade de cosseno em numpy. A DSN ignora placeholders
    (`[SUA_SENHA...]`) e normaliza `+asyncpg`/`postgres://`.
  - Métodos: `ingest_text` (chunks ~800/overlap 100), `search_knowledge`
    (agente + `global`), `save_feedback`, `search_validated_examples`
    (rating > 0 ou corrigido) e `get_training_stats`.
- `backend/app/core/config.py` — novos campos `database_url`, `supabase_url`,
  `supabase_key`, `ollama_embed_model` (também corrige referências latentes em
  `core/database.py`).

### Integração nos agentes

- `backend/app/agents/base.py` — `BaseSpecialistAgent.run` consulta
  `search_knowledge` e `search_validated_examples` (via `asyncio.to_thread`),
  injecta o conhecimento validado e os exemplos few-shot no prompt, e devolve
  `knowledge_sources`. Falhas de RAG são silenciosas (não quebram o agente).

### Endpoints de treino

- `backend/app/api/training.py` (prefixo `/api/training`):
  - `POST /ingest-text` — `{ agent_name, source_title, content }`.
  - `POST /ingest-pdf` — `UploadFile` PDF + `agent_name` (Form) +
    `source_title` opcional, com extracção via `pypdf`.
  - `POST /feedback` — `{ session_id, agent_name, user_query,
    agent_response, rating (1/-1), corrected_response }`.
  - `GET /stats` — documentos/chunks e feedback validado por agente.
- `backend/app/main.py` — `training_router` registado, preservando as rotas
  existentes.
- `.gitignore` — `backend/data/` ignorado (store runtime regenerado).

### Validação executada

- `import app.main`: **OK**; rotas `/api/training/*` presentes no OpenAPI.
- Ingestão de texto médico (4 chunks), busca semântica (score ~0.57), feedback
  (`id=1`) e `search_validated_examples` (score ~0.77) — **OK** com Ollama
  offline (fallback numpy) e backend JSON.
- Integração no agente: prompt contém conhecimento RAG + few-shot e
  `knowledge_sources` preenchido — **OK**.
- Testes HTTP reais com o servidor em `:8000`: `ingest-text` → 200, `feedback`
  → 200, `stats` → 200 — **OK**. Store de teste resetado para estado vazio.

## Etapa 3B — UI de Treinamento e Aprendizado por Feedback (CONCLUÍDA)

### Backend — fontes RAG na resposta

- `backend/app/api/multiagent.py` — `MultiAgentResponse` expõe
  `knowledge_sources: list[str]` com `Field(default_factory=list)`.
- Agregação sem duplicados via `_collect_knowledge_sources`, a partir de
  `agent_outputs[*].knowledge_sources` (produzidos por `BaseSpecialistAgent`).
- Compatibilidade preservada: campo opcional com default vazio; modos `direct`,
  `coordinated` e `error` continuam inalterados.

### Serviço de API de treinamento

- `frontend/src/services/trainingApi.js` — funções assíncronas:
  - `getTrainingStats()` → `GET /api/training/stats`;
  - `ingestText({ agentName, sourceTitle, content })` →
    `POST /api/training/ingest-text`;
  - `ingestPdf({ agentName, file })` → `POST /api/training/ingest-pdf` com
    `FormData` (`file`, `agent_name`);
  - `sendAgentFeedback({ sessionId, agentName, userQuery, agentResponse,
    rating, correctedResponse })` → `POST /api/training/feedback`.
- Erros de rede, timeout e respostas HTTP não-2xx são traduzidos para
  mensagens claras em Português; reutiliza `API_URL` de `apiClient.js`.

### Interface `/agents`

- `frontend/src/pages/agents/index.js`
  - `getTrainingStats()` ao carregar a página; indicador da Base Global no
    cabeçalho com `chunks` e exemplos aprendidos, mais o backend ativo
    (`PostgreSQL + pgvector` ou `Armazenamento local (JSON)`).
  - Cartões activos mostram contadores reais por agente
    (`tutor`, `research`, `anatomy`).
  - Botão `Treinar` nos 3 cartões activos e `Treinar Base Global` no cabeçalho.
  - Modal no tema escuro/ciano com duas abas: `Upload PDF` e
    `Texto / Protocolo`; mostra progresso/sucesso com nº de blocos indexados e
    actualiza os contadores após ingestão.

### Interface `/assistant`

- `frontend/src/pages/assistant/index.js`
  - Bolhas de resposta mostram `Fontes RAG: ...` quando `knowledge_sources`
    existe (inclui fallback a partir de `agent_outputs`).
  - Botões compactos `Útil` (`rating: 1`) e `Corrigir` (caixa inline com
    `correctedResponse`, `rating: -1`) chamam `sendAgentFeedback`.
  - Confirmação `Aprendizado registado!`; estado visual `is-approved` /
    `is-corrected`; erros permanecem visíveis sem quebrar o chat.
- `frontend/src/styles/components.css` — estilos do modal, contadores, fontes
  RAG e controlos de feedback, mantendo `#0b131e` / `#14b8a6`.

### Validação executada

- `import app.main` com `backend/.venv`: **OK**;
  `MultiAgentResponse.model_fields` inclui `knowledge_sources`;
  `_collect_knowledge_sources` deduplica `['A', 'B']` — **OK**.
- Teste HTTP real: `ingest-text` → 200; `POST /api/agents/ask` com
  `target_agent=tutor` → 200 e `knowledge_sources: "Teste 3B Fontes"`.
- Store de teste resetado para estado vazio.
- `npm run build` em `frontend/`: **OK** (46 módulos transformados, build em
  ~7.2 s). Aviso de chunk >500 kB é do laboratório Three.js pré-existente.

## Etapa 4 — Expansão para 8 Agentes Médicos Especializados (CONCLUÍDA)

### Backend — novos especialistas

- `backend/app/agents/specialists.py` — adicionadas e registadas:
  - `clinical_skills` → `ClinicalSkillsAgent` (`Clinical Skills`): semiologia,
    anamnese dirigida, exame físico passo a passo, procedimentos e comunicação
    médico-paciente.
  - `pharmacology` → `PharmacologyAgent` (`Farmacologia`): mecanismos de acção,
    farmacocinética/farmacodinâmica, posologia, efeitos adversos,
    contraindicações e interacções.
  - `obstetrics` → `ObstetricsAgent` (`Obstetrícia`): saúde materna/fetal,
    gestação, pré-natal, parto, puerpério e urgências obstétricas.
  - `pathology` → `PathologyAgent` (`Patologia`): fisiopatologia, mecanismos de
    doença, alterações celulares/histopatológicas, etiologia e evolução.
  - `clinical_reasoning` → `ClinicalReasoningAgent` (`Raciocínio Clínico`):
    casos clínicos, diferencial hierarquizado, `red flags` e exames
    complementares.
- `SPECIALIST_REGISTRY` contém agora os 8 especialistas activos, expostos
  também como `ACTIVE_AGENT_NAMES`.

### Master Agent

- `backend/app/agents/master.py`
  - Novo `MASTER_PLANNER_PROMPT` com os 8 identificadores permitidos e regras
    de combinação: caso complexo → `clinical_reasoning` + `pathology` +
    `pharmacology`; gestante com sintomas → `obstetrics` +
    `clinical_reasoning`; semiologia → `clinical_skills`; fármacos →
    `pharmacology`.
  - `SubTaskModel.agent` validado/normalizado via `field_validator`; apenas os
    8 activos são aceites, com fallback seguro para `tutor`.
- `backend/app/api/multiagent.py` — descrição de `target_agent` actualizada
  para os 8 especialistas.

### RAG e treino

- `backend/app/services/rag_service.py` — `get_training_stats()` inicializa e
  reporta estatísticas zeradas para os 8 agentes e `global`; constante
  `ACTIVE_AGENT_NAMES` partilhada.
- `backend/app/api/training.py` — `VALID_AGENTS` passa a aceitar os 8 agentes
  activos + `global`, permitindo treinar os novos especialistas via PDF/texto.

### Frontend

- `frontend/src/stores/agent/agentSelectionStore.js` — `AGENT_OPTIONS`
  estendido com os 5 novos agentes; o selector do `/assistant` herda a lista.
- `frontend/src/pages/agents/index.js` — 8 cartões activos com numeração 01–08,
  estatísticas reais, `Abrir agente` e `Treinar`; os restantes 4
  (`Visualização 3D`, `Vision & Gesture`, `Voice`, `Automation & Memory`)
  permanecem `Em breve` para a Etapa 5.
- `frontend/src/pages/assistant/index.js` — lista de agentes válidos para
  feedback actualizada para os 8 especialistas + `global`.
- `frontend/src/services/multiagentApi.js` — inalterado; já reenvia
  `targetAgent` para qualquer especialista registado.

### Validação executada

- `import app.main` no Python de `backend/.venv`: **OK**.
- `SPECIALIST_REGISTRY` contém exactamente os 8 agentes activos: **OK**.
- `get_training_stats().by_agent` contém os 8 agentes + `global`: **OK**.
- Simulação no `criza_orchestrator` com LLM fake: plano
  `clinical_reasoning + pathology + pharmacology`, 3 outputs e síntese final:
  **OK**.
- `VALID_AGENTS` de `/api/training` aceita os 8 agentes + `global`: **OK**.
- `npm run build` em `frontend/`: **OK** (46 módulos, build final em ~3.8 s;
  aviso de chunk >500 kB do laboratório Three.js, pré-existente).

## Etapa 5 — 12/12 Agentes, Multimodalidade e Ponte 3D/Voice (CONCLUÍDA)

### Backend — 12 agentes activos

- `backend/app/agents/specialists.py` — adicionados:
  - `visualization_3d` → `Visualization3DAgent` (`Visualização 3D`): anatomia
    espacial e, quando a pergunta identifica uma estrutura, devolve
    `ui_actions` com `{"type": "focus_organ", "target", "label"}` (mapa PT/EN
    para coração, pulmões, cérebro, fígado, rim, estômago, intestino, etc.).
  - `vision` → `VisionGestureAgent` (`Vision & Gesture`): imagens médicas,
    radiografias, exames visuais e gestos no laboratório.
  - `voice` → `VoiceAgent` (`Voice`): explicações fluidas optimizadas para TTS.
  - `automation_memory` → `AutomationMemoryAgent` (`Automation & Memory`):
    memória de sessão, resumos, flashcards e progresso de estudo.
- `SPECIALIST_REGISTRY` e `ACTIVE_AGENT_NAMES` passam a ter 12 agentes.

### Propagação de `ui_actions`

- `backend/app/agents/graph.py` — `execute_specialists_node` agrega e deduplica
  `ui_actions` de todos os outputs no estado partilhado.
- `backend/app/agents/master.py` — `MASTER_PLANNER_PROMPT` conhece os 12
  agentes e obriga a activar `visualization_3d` para pedidos de ver/3D/focar/
  explorar; `master_synthesize_node` preserva as acções recebidas.
- `backend/app/api/multiagent.py` — `MultiAgentResponse` expõe `ui_actions`;
  modos `direct` e `coordinated` devolvem acções agregadas; descrição de
  `target_agent` actualizada para os 12 agentes.
- `backend/app/services/rag_service.py` — `get_training_stats()` reporta os
  12 agentes + `global`.

### Frontend — 12/12 e integração nativa

- `frontend/src/stores/agent/agentSelectionStore.js` — `AGENT_OPTIONS` com os
  12 agentes; selector do `/assistant` actualizado automaticamente.
- `frontend/src/pages/agents/index.js` — 12 cartões activos com estatísticas
  RAG reais, `Abrir agente` e `Treinar`.
- `frontend/src/pages/assistant/index.js`
  - Botão **"Ver `<label>` no Laboratório 3D"** quando `ui_actions` contém
    `focus_organ`; guarda o alvo e navega para `/laboratory`.
  - Botão discreto **"Ouvir resposta"** usa `voiceEngine.speak` (com fallback
    `speechSynthesis`/`pt-PT` já existente no módulo Voice).
- `frontend/src/stores/lab/labFocusStore.js` (novo) — ponte `sessionStorage`
  (`criza.labFocus`) entre `/assistant` e o laboratório.
- `frontend/src/pages/laboratory/index.js` — consome o foco pedido após o
  índice TA2 estar pronto e reutiliza `addModel`, `_showInfo` e
  `focusOnObject`, sem alterar a lógica Three.js.

### Validação executada

- `import app.main` no Python de `backend/.venv`: **OK**.
- `SPECIALIST_REGISTRY`: exactamente 12 agentes — **OK**.
- `get_training_stats().by_agent`: 12 agentes + `global` — **OK**.
- Query simulada `Mostre o coracao em 3D` via `ask_multiagent`: plano
  `visualization_3d`, `ui_actions = [{"type": "focus_organ", "target": "heart",
  "label": "Coração"}]` — **OK**.
- `npm run build` em `frontend/`: **OK** (47 módulos; aviso de chunk >500 kB do
  laboratório Three.js, pré-existente).

## Etapa 6 — Memória Persistente e Comunicação em Tempo Real (CONCLUÍDA)

### Memória de conversa

- `database/memory_schema.sql` — tabela `conversation_messages` (`id`,
  `session_id`, `role` com `user|assistant`, `content`, `metadata JSONB`,
  `created_at`) e índice por sessão.
- `backend/app/services/memory_service.py` — `ConversationMemoryService`:
  - PostgreSQL quando `DATABASE_URL` é válido/acessível, com fallback
    automático para `backend/data/sessions.json`;
  - `add_message`, `get_history`, `get_recent_context_summary` e
    `clear_history`; criação automática da tabela quando possível.

### Integração no fluxo multiagente

- `backend/app/agents/master.py` — `master_plan_node` e
  `master_synthesize_node` recebem o resumo recente da conversa via
  `memory_service.get_recent_context_summary(session_id)`, permitindo resolver
  referências a mensagens anteriores.
- `backend/app/api/multiagent.py`
  - O estado inicial inclui `context.conversation_history`.
  - Pergunta e resposta final são guardadas automaticamente em todas as
    consultas (`direct`, `coordinated` e erro).
  - Novos endpoints: `GET /api/agents/history/{session_id}` e
    `DELETE /api/agents/history/{session_id}`.

### WebSocket em tempo real

- `backend/app/api/ws_agents.py` — `@router.websocket("/ws/agents/{session_id}")`
  emite: `status(planning)`, `plan`, `status(executing)`,
  `status(synthesizing)` e `result` com o `MultiAgentResponse` completo.
  Suporta `target_agent` directo e guarda a troca na memória persistente.
- `backend/app/main.py` — `ws_agents_router` registado; rotas REST anteriores
  preservadas.

### Frontend

- `frontend/src/services/multiagentApi.js`
  - `askMultiAgentRealtime({ query, sessionId, targetAgent, context, onProgress })`
    liga a `ws(s)://.../ws/agents/{sessionId}`, reporta eventos ao callback e
    faz fallback automático para `askMultiAgent` se o WebSocket falhar.
  - `getSessionHistory(sessionId)` e `clearSessionHistory(sessionId)`.
- `frontend/src/pages/assistant/index.js`
  - `criza_session_id` persistente em `localStorage`.
  - Histórico carregado ao abrir a página.
  - Botão discreto **"Nova conversa"** limpa o histórico e cria novo `session_id`.
  - Indicador dinâmico com etapas do Master Agent e nomes dos especialistas.
- `frontend/src/styles/components.css` — estilos do indicador e do novo botão,
  mantendo `#0b131e` / `#14b8a6`.

### Validação executada

- `import app.main` no Python de `backend/.venv`: **OK**.
- `memory_service`: gravar 2 mensagens, ler histórico e gerar resumo — **OK**;
  `clear_history` — **OK**.
- Teste real via `TestClient` em `/ws/agents/ws-test-session`: eventos
  `status → plan → status → status → result` e `ui_actions` com
  `focus_organ/heart` — **OK**.
- `npm run build` em `frontend/`: **OK** (47 módulos; aviso de chunk >500 kB do
  laboratório Three.js, pré-existente).

## Etapa 7 — Progresso RAG, Chat Split-View e Voz -> Master Agent (CONCLUÍDA)

### Treino RAG com progresso

- `frontend/src/services/trainingApi.js`
  - `ingestPdf({ agentName, file, onProgress })` usa `XMLHttpRequest` com
    `xhr.upload.onprogress`: 0–50% durante o envio e progressão suave 50–95%
    enquanto o backend extrai/indexa; 100% em HTTP 200.
  - `ingestText({ ..., onProgress })` reporta fases e conclui a 100%.
  - Timeout generoso (120 s) e erros em Português.
- `frontend/src/pages/agents/index.js`
  - Modal mostra barra ciano com percentagem e etiqueta de fase
    (`A enviar PDF (42%)...`, `A indexar conhecimento na base RAG...`,
    `Concluído! X blocos adicionados.`).
  - Modal permanece aberto 1,5 s após 100% antes de actualizar contadores.

### Chat desocultável em `/assistant`

- `frontend/src/pages/assistant/index.js`
  - Split-view: orbe à esquerda e painel de chat à direita, sem sobreposição.
  - Botão `Abrir Chat de Texto` / `Ocultar Chat` no HUD do orbe; chat abre
    automaticamente ao enviar/receber mensagem.
  - Selector do Master Agent + 12 especialistas, Nova conversa, Fontes RAG,
    Útil/Corrigir e `Ver no Laboratório 3D` continuam acessíveis no painel.
- `frontend/src/components/voice-core/VoiceCore.js` — botão de chat emite
  eventos e sincroniza o rótulo com o estado do painel; orbe preservado.
- `frontend/src/stores/session/sessionStore.js` (novo) — ID de sessão
  partilhado entre chat e voz.

### Voz ligada ao Master Agent

- `frontend/src/services/voice/voiceEngine.js`
  - A fala transcrita chama `askMultiAgentRealtime` com o especialista
    seleccionado ou Master Agent e o `session_id` persistente.
  - Eventos `criza:voice-user-message`, `-progress`, `-result` e `-error`
    alimentam o painel de chat; progresso do Master Agent visível.
  - Resposta lida por `speechSynthesis` quando TTS está activo.
  - Mensagens claras (`Servidor IA offline ou microfone indisponível — usa o
    Chat de Texto ao lado`) em vez de `ERROR` genérico.
- `frontend/src/styles/components.css` — estilos do split-view, barra de
  progresso e botão de chat, mantendo `#0b131e` / `#14b8a6`.

### Validação executada

- `npm run build` em `frontend/`: **OK** (48 módulos; aviso de chunk >500 kB do
  laboratório Three.js, pré-existente).

## Etapa 8 — Correções de Robustez (CONCLUÍDA)

### Auto-detecção Ollama e timeout

- `backend/app/core/llm.py`
  - `resolve_available_model(preferred_model)` consulta `/api/tags` com cache
    em memória e timeout curto de descoberta.
  - Usa o modelo preferido se instalado; caso contrário, o primeiro modelo de
    chat instalado (ignorando embeddings); fallback `llama3.2:3b` / `llama3.1`.
  - `ChatOllama` com `client_kwargs={"timeout": 120.0}`.
- `backend/app/services/rag_service.py` — embeddings com detecção automática
  do modelo de embedding instalado e timeout de 120 s; fallback numpy mantido.
- `backend/app/agents/base.py` e `master.py` — exceções do LLM não interrompem
  o fluxo; reply/intent/validation_notes incluem indicador claro em modo fallback.

### Correções frontend

- `frontend/src/services/trainingApi.js` — progresso com validação
  `Number.isFinite`, `total > 0` e clamp `0–100`; `NaN%` eliminado.
- `frontend/src/services/api/chatService.js` + `frontend/src/pages/laboratory/index.js`
  — `sendChatMessage` aceita `timeoutMs`; o Laboratório 3D usa 120000 ms.
- `frontend/src/services/voice/voiceEngine.js`
  - Selecciona voz por prioridade: `pt-AO` → `pt-PT` → `pt-BR` → qualquer
    `pt*` → voz padrão; nunca desactiva TTS quando existe voz PT.
  - `canSpeak()` bloqueia leitura de mensagens técnicas (`ResponseError`,
    `não está disponível neste momento`, `Erro ao conectar`, etc.).
- `frontend/src/pages/assistant/index.js` — `speak()` e "Ouvir resposta"
  respeitam `canSpeak()` e evitam ler erros.

### Validação executada

- `import app.main` no Python de `backend/.venv`: **OK** (12 agentes).
- `resolve_available_model('llama3.1')`: **OK** (fallback `llama3.2:3b` com
  Ollama offline); `REQUEST_TIMEOUT = 120.0`.
- `npm run build` em `frontend/`: **OK** (48 módulos; aviso de chunk >500 kB do
  laboratório Three.js, pré-existente).

## Passo 2 — Estilização e Refatoração do Início — Dashboard `/` (CONCLUÍDA)

**Passo 2 (Estilização e Refatoração do Início — Dashboard `/`) CONCLUÍDA. Próxima etapa: Passo 3 — Refinamento Visual da Página Assistente (`/assistant`).**

### Sidebar preservada

- Sidebar oficial inalterada: 4 grupos / 9 itens exactamente como estavam. Todo o novo design foi aplicado apenas dentro do container principal da página Início (`/` → `/dashboard`).

### Dashboard holográfico (`frontend/src/pages/dashboard/index.js` + `home.css`)

- **Bloco 1 — Hero**: saudação `"Olá, André Kasowa!"` com destaque ciano, subtítulo, indicador dinâmico do Master Agent (`getHealth()` → `Master Agent Online • 12 Especialistas Activos`, com variante offline), ECG em SVG, barra `Perguntar ao Master Agent...` com atalho de voz e botão circular ciano `→`, sugestão clicável e silhueta anatómica holográfica em SVG com o lema `ESTUDE • APRENDA • EVOLUA COM CRIZA AI`.
- **Bloco 2 — KPIs**: `12 / 12` agentes (Coordenação LangGraph), blocos indexados e exemplos validados via `getTrainingStats()`, e interacções da sessão via `getSessionHistory(sessionId)` (`resolveSessionId()`).
- **Bloco 3 — Acesso rápido**: Assistente Multimodal → `/assistant`, Laboratório 3D → `/laboratory`, Casos Clínicos → `/clinical-cases`, com arte SVG própria e botões pill.
- **Bloco 4 — Especialistas**: Tutor, Anatomia, Farmacologia e Raciocínio Clínico com avatares SVG, contagem real de blocos RAG, `▶ Conversar` (selecciona o agente via `setSelectedAgent` e abre `/assistant`) e `Treinar` (abre o modal desse agente em `/agents`).
- **Bloco 5 — Inferior (70/30)**: últimas 3 perguntas do utilizador com timestamp relativo e retomada no `/assistant`; sem histórico, 3 sugestões clínicas clicáveis. Cartão de citação glassmorphism com borda ciano e ECG no canto inferior direito.
- **CSS dedicado**: `frontend/src/pages/dashboard/home.css` com tema escuro profundo (`#070d16` / `#0b131e`), bordas `rgba(20, 184, 166, 0.22)`, sombras suaves, hovers e breakpoints em 1180/980/760/480 px, além de `prefers-reduced-motion`.

### Handoff entre páginas

- Novo `frontend/src/stores/session/handoffStore.js` (sessionStorage): pergunta pendente e agente de treino pendente.
- `/assistant` consome a pergunta pendente e envia-a automaticamente ao Master Agent; `/agents` consome o agente de treino pendente e abre o modal de treino correspondente.
- Integrações preservadas: `trainingApi.js`, `multiagentApi.js`, `agentSelectionStore.js` e `sessionStore.js` inalterados na sua API.

### Validação executada

- `npm run build` em `frontend/`: **OK** (48 módulos transformados, build em ~4.1 s; aviso de chunk >500 kB do laboratório Three.js, pré-existente).

## Passo 3 — Refinamento Visual e Multimodal da Página Assistente `/assistant` (CONCLUÍDA)

**Passo 3 (Refinamento Visual e Multimodal da Página Assistente `/assistant`) CONCLUÍDA. Próxima etapa: Passo 4 — Estilização Avançada da Página Agentes (`/agents`).**

### Regras preservadas

- Sidebar oficial inalterada (4 grupos / 9 itens); tema escuro profundo e ciano (`#070d16` / `#0b131e` / `#14b8a6`) mantido em todo o assistente.
- Integrações preservadas: `askMultiAgentRealtime`, `getSessionHistory`, `clearSessionHistory` (`multiagentApi.js`) e `ingestPdf`, `sendAgentFeedback` (`trainingApi.js`).

### Layout e orbe (`frontend/src/pages/assistant/index.js` + `assistant.css`)

- Split-view com barra superior de layout (`Compacto 380px` / `Equilibrado 50%` / `Expandido 100%`) e divisor vertical arrastável (pointer + setas do teclado) entre o Orbe Central e o chat.
- Orbe holográfico com anéis concêntricos ciano, microfone central e ondas sonoras horizontais nos dois lados, activas durante `LISTENING` / `WAKE_DETECTED`.
- Cápsula translúcida ao vivo abaixo do orbe: mostra `●●● Fale agora... estou a ouvir`, transcreve em tempo real via `voiceStore.transcript` e dispara o envio da frase final ao Master Agent após pausa.
- `SpeechRecognition` / `webkitSpeechRecognition` com `interimResults = true`, `continuous = true` e idioma priorizado `pt-PT` → `pt-BR` → qualquer `pt`. Síntese de voz com fallback `pt-PT` / `pt-BR` / voz PT padrão, sem depender de `pt-AO`; `canSpeak()` continua a impedir leitura de mensagens técnicas/de erro.
- Barra inferior unificada: botão circular `+` com popover de 4 acções (Anexar Imagem/Exame, Carregar PDF Clínico via `ingestPdf` do agente activo com confirmação no chat, Importar Órgão do Laboratório 3D via `consumeLabFocus`, Colar Caso Clínico Estruturado), campo `Digite sua pergunta ou fale com o Master Agent...` com Enter para enviar e Shift+Enter para nova linha, e botão circular ciano de envio com ícone de avião de papel.

### Painel direito `CONVERSATION // TEXT`

- Cabeçalho fixo (fora da área de scroll) com avatar CRIZA/especialista, nome dinâmico da conversa e `+ Nova Conversa`.
- Barra de 4–5 avatares circulares de vozes em Português (sistema, PT-PT, PT-BR, PT-AO e vozes clonadas do backend), com anel ciano na voz activa; selector moderno de Master Agent/12 especialistas com ícone e especialidade.
- Separadores de sessões `Conversas Recentes | Hoje | Ontem | Anteriores` alimentados por `localStorage` (`conversationIndexStore.js`), com alternância entre conversas, hora/agrupamento e abertura da conversa activa.
- Área de mensagens com gradiente profundo e scroll isolado; animação de `Pensamento Clínico` com pulso ciano e etapas ao vivo do WebSocket; selo multiagente, fontes RAG, `Útil`/`Corrigir` e `Ver no Laboratório 3D` preservados.

### Validação executada

- `npm run build` em `frontend/`: **OK** (50 módulos transformados, build em ~3.7 s; aviso de chunk >500 kB do laboratório Three.js, pré-existente).

## Limpeza minimalista e responsividade fluida do Assistente `/assistant` (CONCLUÍDA)

**Limpeza minimalista e responsividade fluida do Assistente (`/assistant`) CONCLUÍDAS. Próxima etapa: Passo 4 — Estilização Avançada da Página Agentes (`/agents`).**

- Núcleo esquerdo sem microfone interno: a esfera holográfica permanece puramente visual e reage à voz/pensamento através das ondas laterais e do canvas; eliminados os rótulos técnicas dos cantos inferiores (`LINK STATUS: SECURE`, `LATENCY: 12.4 MS`, `CORE SYSTEMS: NOMINAL`, `AUDIO INPUT`), o eixo decorativo, os states-pills e a legenda duplicada. Restam o cabeçalho limpo, a esfera, a cápsula de transcrição ao vivo e um único botão circular de microfone abaixo da esfera.
- Topo do orbe reestruturado com `display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap`: `CRIZA // ONLINE`, badge do agente activo e relógio nunca se sobrepõem quando o chat é alargado.
- Cabeçalho fixo do chat em duas linhas flexíveis com `flex-wrap: wrap`: linha 1 com avatar, nome com `text-overflow: ellipsis; min-width: 0; flex: 1`, `+ Nova`, `Conversas` (gaveta de histórico `Hoje / Ontem / Anteriores` oculta por omissão) e fechar; linha 2 com selector de agente (`flex: 1; min-width: 160px`) e ícones circulares de voz (`gap: 0.45rem; flex-shrink: 0`), corrigindo a sobreposição anterior.
- Barra inferior polida: botão `+`, campo e botão Enviar com bases fixas, `min-width: 0` no campo e ajustes em 480 px para não cortar botões em ecrãs estreitos.
- Funcionalidades preservadas: WebSocket, histórico agrupado, selecção de vozes, botão `+` com os 4 anexos, redimensionamento e sidebar oficial intacta.
- `npm run build` em `frontend/`: **OK** (50 módulos transformados, build em ~3.9 s; aviso de chunk >500 kB do laboratório Three.js, pré-existente).

## Optimização de latência e personalidade conversacional (CONCLUÍDA)

**Optimização de latência (Fast-Path + Single-Agent Bypass + keep_alive) e personalidade conversacional amigável CONCLUÍDAS.**

### O que mudou

- `backend/app/core/llm.py`: `get_llm()` passa a criar `ChatOllama` com `keep_alive="30m"` e `num_predict=700`, mantendo o modelo residente no Ollama e limitando respostas longas em CPU (timeout de 120 s e detecção de modelo intactos).
- `backend/app/agents/master.py`: novo fast-path conversacional em `master_plan_node()` — saudações, cumprimentos e interacções sociais curtas sem termos clínicos geram directamente `execution_plan = [{"agent": "conversational", "instruction": query}]`, sem chamada de planeamento JSON. `master_synthesize_node()` aplica **Single-Agent Bypass**: com apenas 1 output, devolve o texto do especialista sem invocar o LLM; a síntese via LLM continua apenas para 2 ou mais agentes.
- `backend/app/agents/graph.py`: `execute_specialists_node()` trata `conversational` numa única chamada ao `ChatOllama`, com a personalidade central do CRIZA AI (amigável, calorosa, natural, empática, directa, sem listas académicas nem jargão robótico), sem RAG e sem especialistas.
- `backend/app/agents/base.py`: todas as respostas passam a usar uma diretriz de tom comum — Português natural, empático e acolhedor, com adaptação de profundidade à complexidade da pergunta; o prompt final reforça brevidade calorosa em dúvidas simples e estrutura em casos complexos.
- `backend/app/agents/specialists.py`: prompt do Tutor humanizado e diretriz `NATURAL_TONE` aplicada aos 12 especialistas registados.

### Contratos preservados

- `MultiAgentResponse` (REST `/api/agents/ask`) e o WebSocket `/ws/agents/{session_id}` mantêm os mesmos campos e eventos; o fast-path apenas preenche `execution_plan` com `conversational` e usa `agent_outputs["conversational"]`.
- Modo `direct` (target_agent) inalterado; histórico e memória de conversa inalterados.

### Validação executada

- `import app.main` no Python de `backend/.venv`: **OK**.
- Teste do fluxo `"Olá, como estás?"`: `master_plan_node` → `conversational` sem chamada ao LLM; `execute_specialists_node` → resposta única; `master_synthesize_node` → bypass sem nova chamada — **OK**.
- Confirmação de que `Olá, tenho dor no peito` **não** é classificado como conversa casual — **OK**.
- `ChatOllama` instanciado com `keep_alive='30m'` e `num_predict=700` — **OK**.
- Aviso operacional: reiniciar o `uvicorn` (mesmo com `--reload`, se não detectar as alterações) para aplicar as melhorias de latência.

## Passo 4 — Estilização Avançada da Página Agentes `/agents` (CONCLUÍDA)

**Passo 4 (Estilização Avançada da Página Agentes `/agents` com grelha codificada e Painel de Inspeção) CONCLUÍDA. Próxima etapa: Passo 5 — Criação e Estilização da Página Casos Clínicos (`/clinical-cases`).**

### Regras preservadas

- Sidebar oficial intacta (4 grupos / 9 itens); os 12 agentes oficiais continuam a ser a fonte única (`AGENT_OPTIONS`), sem alteração de identificadores ou contratos.
- `trainingApi.js` inalterado: `getTrainingStats()`, `ingestPdf()` e `ingestText()` continuam a alimentar cartões, inspector e modal com barra de progresso de 0% a 100%.

### Layout em 3 zonas (`frontend/src/pages/agents/index.js` + `agents.css`)

- **Zona 1**: hero compacto com título, subtítulo, badge dinâmico `● Sistema Online • Todos os Agentes Activos` (`getHealth()`), ECG em SVG e silhueta holográfica com o lema; controlos com pesquisa em tempo real, filtros `Todos (12)`, `Núcleo Académico & Pesquisa`, `Especialidades Médicas` e `Multimodal & Memória`, mais `⚡ Treinar Base Global` e informação da base global/storage.
- **Zona 2**: split-view com grelha de 12 cartões (4/3/2/1 colunas conforme largura), borda codificada por categoria (ciano `#14b8a6`, esmeralda `#10b981`, âmbar `#f59e0b`), número `01`–`12`, ícone SVG próprio, subtítulo, métricas reais `X RAG • Y Feedback` e botões `▶ Abrir`, `Treinar` e `👁`. Inspector lateral de 340 px, fechável/reabrível, começa com `01. Tutor`: ilustração, descrição, 2 cartões de métricas, 3 perguntas de exemplo que enviam a pergunta ao `/assistant` com o agente seleccionado, barra de estado de treino (0–100% calculado a partir de chunks/feedbacks) e rodapé `▶ Abrir Agente` / `Treinar Mais` / `Detalhes`.
- **Zona 3**: modal de treino preservado e polido com abas `Upload PDF Médico` e `Texto / Protocolo Clínico`, progresso animado e actualização imediata de cartões e inspector após indexação; handoff `criza.pendingTrainingAgent` do dashboard abre o modal do agente pretendido.
- CSS dedicado com tema `#070d16` / `#0b131e` / `#14b8a6`, brilhos por categoria, hovers suaves e breakpoints em 1400/1120/900/620 px.

### Validação executada

- `npm run build` em `frontend/`: **OK** (51 módulos transformados; aviso de chunk >500 kB do laboratório Three.js, pré-existente).

## Laboratório 3D completo — 9 sistemas Z-Anatomy (CONCLUÍDO)

**Laboratório 3D (/laboratory) actualizado com todas as 9 camadas do Z-Anatomy, corte Axial/Sagital/Coronal, controles flutuantes e Inspetor Científico avançado.**

### Preservação

- Sidebar oficial inalterada (4 grupos / 9 itens); carregamento `.glb` Z-Anatomy mantido via `GLTFLoader` + `DRACOLoader` (DRACO em `/draco/`), com os 12 ficheiros originais e carregamento preguiçoso por sistema.
- `sendChatMessage(..., 120000)` mantido em todas as consultas de IA (Explicar Estrutura, Função Principal, Quiz Prático 3D, barra rápida e voz), evitando abortos por timeout.
- `consumeLabFocus()` continua a receber foco de estrutura vindo do `/assistant`.

### Implementação

- Hero compacto com ícone/título/subtítulo, ECG SVG e silhueta holográfica; faixa horizontal com 9 pílulas interactivas (Esquelético, Inserções Musculares, Articulações, Muscular, Cardiovascular, Linfático, Nervoso e Sentidos, Visceral, Regiões do Corpo), cada uma com ícone SVG próprio, cor de sistema e acção de destacar/expandir/focar.
- Outliner esquerdo com pesquisa em tempo real e árvore expansível das 9 coleções mapeadas a partir das malhas/grupos reais do `.glb`, visibilidade por coleção e por estrutura, foco suave de câmara e categoria de segurança para malhas não classificadas.
- Corte anatómico real com `renderer.localClippingEnabled = true` e `THREE.Plane`: eixos Axial (Y), Sagital (X) e Coronal (Z) com slider 0–100% ligado aos materiais das malhas.
- Viewport com pad direcional (^, <, ⌂, >, v), acções rápidas (tela cheia, focar estrutura, raio-X, centralizar) e barra flutuante Girar/Zoom/Mover/Reset que altera `OrbitControls.mouseButtons` e restaura a vista inicial.
- Inspetor Científico com cabeçalho ícone/nome/badge `● Ativo`, descrição, subestruturas reais com contagem, `Ver mais estruturas`, switches funcionais (nomes anatómicos, transparência/Raio-X, iluminação dinâmica), botões de IA e barra de pergunta rápida.
- Rodapé de estado com status real do `.glb`, `9 Sistemas`, contagem real de malhas e `Modo Interativo`.
- CSS dedicado `frontend/src/pages/laboratory/laboratory.css` com tema `#070d16` / `#0b131e` / `#14b8a6` e breakpoints em 1180/900/620 px.

### Validação executada

- `npm run build` em `frontend/`: **OK** (52 módulos transformados; aviso de chunk >500 kB do Three.js, pré-existente).

## Despoluição visual do Lab 3D, varredura GLB e chat limpo (CONCLUÍDA)

**Limpeza visual do Laboratório 3D (painéis retráteis + remoção de barras redundantes), varredura profunda de malhas GLB e simplificação limpa do Chat (/assistant) CONCLUÍDAS.**

### Laboratório 3D

- Removidos o banner hero gigante e a faixa horizontal dos 9 sistemas; substituídos por uma barra superior de 44 px com título `Laboratório 3D`, contador real de estruturas e os botões `[◧ Camadas]` / `[◨ Inspetor]`.
- Painéis esquerdo e direito agora retráteis com transição suave (`width`/`padding`/`opacity`), maximizando largura e altura do canvas; o painel esquerdo mantém apenas pesquisa (`Pesquisar estruturas...`), árvore das 9 camadas + `Outras Estruturas` e o Corte Anatómico dentro de um `<details>` recolhível.
- Cada coleção da árvore ganhou botão `◎` para destacar o sistema no 3D, substituindo a barra duplicada.

### Varredura profunda do GLB

- `gltf.scene.traverse((node) => ...)` percorre todos os níveis (grupos aninhados e malhas), força `node.visible = true` no carregamento e indexa **todas** as `THREE.Mesh` em `state.meshes` / `state.meshByName`, sem excluir fascia/tendões. A visibilidade padrão deixou de ocultar malhas marcadas como fascia.
- Caminhos exactos verificados:
  - **Carregados pelo frontend**: `frontend/public/models/anatomy/{skeletal,skeletal,muscular,cardiovascular,nervous,visceral}/*.glb`, servidos por Vite em `/models/anatomy/...` — 12 ficheiros: `skeleton_axial.glb`, `skeleton_appendicular.glb`, `muscles_trunk.glb`, `muscles_limbs.glb`, `muscles_head_neck.glb`, `heart_detailed.glb`, `systemic_vessels.glb`, `brain_cortex.glb`, `peripheral_nerves.glb`, `digestive_tract.glb`, `respiratory_system.glb`, `urogenital_system.glb`.
  - **Cópias de origem/exportação não servidas**: `resources/z-anatomy/exports_fixed/**/*.glb`, `resources/z-anatomy/exports/**/*.glb` e `resources/z-anatomy/documentation/_mat_test.glb`.
  - Metadata TA2 em `frontend/public/models/anatomy/metadata/z_anatomy_index.json`.

### Chat `/assistant`

- Cabeçalho reduzido a duas linhas compactas: nome da conversa + `+ Nova` + `Conversas` + `⋯` + fechar; selector de agente e avatares de voz na segunda linha. Os detalhes técnicos (`CONVERSATION // TEXT`, avatar, especialidade e motor de voz) ficam no popover discreto `⋯`.
- Bolhas de mensagem com menos ruído (mais respiração, contraste suave, badges/selos/RAG/feedback mais pequenos) preservando conteúdo e acções; WebSocket, histórico, voz e sidebar oficial intactos.

### Validação executada

- `npm run build` em `frontend/`: **OK** (52 módulos transformados; aviso de chunk >500 kB do Three.js, pré-existente).

## Passo 5 — Simulador de Casos Clínicos Interactivos `/clinical-cases` (CONCLUÍDA)

**Passo 5 (Simulador de Casos Clínicos Interactivos `/clinical-cases`) CONCLUÍDA. Próxima etapa: Passo 6 — Estilização da Página Academia (`/academy`).**

- Vista inicial limpa: título `Casos Clínicos Interactivos`, subtítulo pedido, filtros por área (`Todas`, `Cardiologia`, `Pneumologia`, `Obstetrícia`, `Neurologia`, `Urgência`) e dificuldade (`Básico`, `Intermédio`, `Avançado`), e botão `+ Gerar Novo Caso com IA`.
- Gerador por IA usa `askMultiAgent({ targetAgent: 'clinical_reasoning', timeoutMs: 120000 })` com prompt de JSON estruturado, parsing robusto (com ou sem fences Markdown) e fallback local caso o Ollama esteja offline; o caso gerado abre imediatamente na simulação.
- Biblioteca com 6 casos curados (idade/sexo, especialidade, dificuldade, badge `✓ Concluído • nota` quando resolvido e `Iniciar Simulação →`), com CSS dedicado `clinical.css` no tema `#070d16` / `#0b131e` / `#14b8a6`.
- Simulação em split-view: prontuário com queixa, história, sinais vitais com realce de valores alterados e 3 investigações interactivas (`Solicitar Exame Físico` → `clinical_skills`, `Solicitar Exames Laboratoriais / Imagem` → `research`, `Fazer Pergunta ao Paciente` com respostas locais); à direita, formulário de hipótese, diferenciais e conduta submetido ao Master Agent (sem `targetAgent`) para gerar Relatório de Preceptoria com nota, acertos, pontos a melhorar, diagnóstico de referência e conduta recomendada — com avaliação local de fallback.
- Progresso persistido em `localStorage` com a chave exacta `criza_solved_cases` via `clinicalProgressStore.js`; Dashboard mostra badge `X caso(s) resolvido(s) • Y% médio` e `/progress` apresenta totais, nota média, último resultado e histórico de casos.
- Sidebar oficial inalterada; nenhuma chamada existente a `multiagentApi.js` foi modificada.

### Validação executada

- `npm run build` em `frontend/`: **OK** (55 módulos transformados; aviso de chunk >500 kB do laboratório Three.js, pré-existente).

## Passo 6 — Academia Médica Interactiva `/academy` (CONCLUÍDA)

**Passo 6 (Academia Médica Interactiva `/academy` com Trilhas, Quiz Inteligente e Flashcards) CONCLUÍDA. Próxima etapa: Passo 7 — Estilização da Página Biblioteca (`/library`).**

### Regras preservadas

- Sidebar oficial inalterada (4 grupos / 9 itens); tema escuro profundo e ciano (`#070d16` / `#0b131e` / `#14b8a6`) mantido em toda a página.
- `multiagentApi.js` intacto: o gerador de plano, o quiz e os flashcards usam `askMultiAgent` com `targetAgent: 'tutor'` (timeout 120 s) e fallback local seguro quando o Ollama está offline.

### Cabeçalho e gerador de plano de estudo

- `frontend/src/pages/academy/index.js` — hero com `Academia Médica`, subtítulo pedido, resumo de progresso (`Aulas Concluídas`, `Média em Quizzes`, `Flashcards Revistos`) e botão `+ Gerar Plano de Estudo com IA`.
- Modal rápido com tema livre e tópicos sugeridos (`Sistema Cardiovascular`, `Antibióticos Beta-lactâmicos`, `Pré-eclâmpsia`, etc.); o Medical Tutor devolve um roteiro em Markdown, guardado em `sessionStorage` (`criza_study_plan`) e apresentado num painel de estudo imediato, com acção `Aprofundar com Tutor`.

### Separador 1 — Trilhas de Estudo

- Grelha de 6 trilhas curadas (*Anatomia & Fisiologia*, *Farmacologia Clínica*, *Semiologia Médica*, *Patologia*, *Obstetrícia*, *Raciocínio Clínico*) com ícone SVG, nível, barra de progresso e lista expansível de 3 módulos por trilha.
- Modal de aula com conteúdo didáctico em Markdown, botão `Marcar como Concluída` (persistido em `localStorage` `criza_academy_progress`), `Aprofundar com Tutor` (selecciona `tutor` e abre `/assistant` com o tema) e `Ver no Laboratório 3D` para módulos anatómicos (usa `labFocusStore` + `/laboratory`).

### Separador 2 — Quiz Inteligente

- Banco inicial de 12 questões por especialidade + `Gerar Quiz com IA` (3–5 questões em JSON estruturado sobre o tema escolhido), com parsing robusto e fallback ao banco local.
- Feedback imediato: opção correcta a verde/ciano, incorrecta destacada e explicação clínica completa; pontuação percentual registada em `criza_academy_progress` e reflectida em `Média em Quizzes`.

### Separador 3 — Flashcards de Revisão Activa

- Cartão central com animação `flip` CSS 3D entre `Pergunta / Conceito` e `Resposta / Mecanismo Clínico`, botões `Preciso Rever` / `Dominei` (contagem de revistos/dominados em `criza_academy_progress`) e geração de novos baralhos por tema via IA com fallback local.

### Validação executada

- `npm run build` em `frontend/`: **OK** (57 módulos transformados; `academy.css` gerado; aviso de chunk >500 kB do laboratório Three.js, pré-existente).

## Passo 7 — Biblioteca Médica & Investigação `/library` (CONCLUÍDA)

**Passo 7 (Biblioteca Médica & Investigação `/library` com Split-View e Inspetor de Documentos) CONCLUÍDA. Próxima etapa: Passo 8 — Estilização das Páginas Progresso (`/progress`) e Definições (`/settings`).**

### Regras preservadas

- Sidebar oficial inalterada (4 grupos / 9 itens); tema escuro profundo e ciano (`#070d16` / `#0b131e` / `#14b8a6`) mantido em toda a Biblioteca.
- `multiagentApi.js` intacto: resumos e perguntas usam `askMultiAgent` com `targetAgent: 'research'` (timeout 120 s); a navegação para o assistente usa `setSelectedAgent` + `queuePrompt`.

### Backend — listagem e remoção de documentos RAG

- `backend/app/services/rag_service.py`
  - `list_documents(agent_name=None)` agrupa chunks por `source_title` + `agent_name` e devolve `source_title`, `agent_name`, `chunk_count`, `created_at`, `preview` e os primeiros 24 `chunks` por documento (resposta leve), com suporte a PostgreSQL/pgvector e fallback JSON.
  - `delete_document(source_title, agent_name=None)` remove todos os chunks do documento e devolve o número removido.
- `backend/app/api/training.py` — novos `GET /api/training/documents` (filtro opcional `agent_name`) e `DELETE /api/training/documents?source_title=...` (com validação do agente).
- `frontend/src/services/trainingApi.js` — `getTrainingDocuments(agentName)` e `deleteTrainingDocument(sourceTitle, agentName)`; `ingestPdf` passa a aceitar `sourceTitle` opcional.

### Interface `/library` (`frontend/src/pages/library/index.js` + `library.css`)

- Cabeçalho com ícone de livro ciano, título `Biblioteca Médica & Investigação`, subtítulo pedido, pesquisa unificada e botão `+ Adicionar Documento / PDF`.
- Faixa de filtros com ícones SVG (`Todos (X)`, `Base Global`, `Tutor`, `Medical Research`, `Anatomia`, `Farmacologia`, `Patologia`, `Obstetrícia`, `Clínica`).
- Split-view: lista de documentos indexados (contador, ordenação `Mais Recentes`/`Mais Blocos`, cartões PDF/DOC, metadados, badge `Atualizado`) e painel de leitura com modos `Visualização`, `Resumo IA` e `Perguntas sobre este Doc.`.
- Rodapé do painel com `Resumir com Medical Research`, `Fazer Perguntas` (abre `/assistant` com contexto do documento) e `Remover` (confirmação + `deleteTrainingDocument`).
- Modal de adição com abas `Upload PDF` e `Texto Clínico`, escolha de agente, barra de progresso real (`ingestPdf`/`ingestText`) e actualização automática da lista.
- Banner glassmorphism de `Investigação Científica Inteligente` com botão `Consultar o Medical Research →`.

### Validação executada

- `import app.main` no Python de `backend/.venv`: **OK**; `app.api.training.router` expõe `GET/DELETE /api/training/documents`.
- `RAGLearningService` com store temporário: agrupamento por documento/agente, `preview`, `chunks`, filtro por agente e `delete_document` — **OK**.
- `npm run build` em `frontend/`: **OK** (57 módulos transformados; `library.css` gerado; aviso de chunk >500 kB do laboratório Three.js, pré-existente).

## Passo 8 — Progresso `/progress` e Definições `/settings` (CONCLUÍDA)

**Passo 8 (Estilização das Páginas Progresso `/progress` e Definições `/settings`) CONCLUÍDA. Próxima etapa: a definir com o utilizador.**

### Regras preservadas

- Sidebar oficial inalterada (4 grupos / 9 itens); tema escuro profundo e ciano (`#070d16` / `#0b131e` / `#14b8a6`) aplicado às duas páginas.
- Funcionalidades existentes mantidas: histórico em `localStorage` (`criza_solved_cases`), CTA para `/clinical-cases`, gravação/upload de amostra vocal, Voice ID manual, perfis e integrações.

### Progresso `/progress`

- Hero com eyebrow, título, subtítulo, CTA `Continuar a praticar →`, chip de casos e gauge circular da nota média.
- Três cartões de métricas (casos resolvidos, nota média, última avaliação) com ícones e contexto.
- Painel `Desempenho clínico` com melhor nota, especialidades, último caso, média global e barras por especialidade.
- Histórico em timeline com badge de score por tonalidade (`Excelente` / `Bom` / `A rever`), barra e data; estado vazio com CTA.
- `progress.css` reescrito com o tema escuro/ciano, layout responsivo e respeito por `prefers-reduced-motion`.

### Definições `/settings`

- Novo `settings.css` importado na página, com hero, cartões, formulário, perfis e integrações no tema.
- Formulário de clonagem de voz reorganizado (nome, Voice ID, gravação de 20 s, upload, consentimento e submit) sem alterar os `data-*`, `name` e classes usados pelo JavaScript.
- Perfis disponíveis com contador, cartões, activação e eliminação; campos escapados antes de entrar no HTML.
- Integrações com ícones e estados; cartão `Estado do motor` preenchido por `getHealth()` (modelo, fornecedor, versão e dica de configuração).
- Indicador global de sistema no hero (online/offline) com actualização a partir do backend.

### Validação executada

- `npm run build` em `frontend/`: **OK** (58 módulos transformados; `progress.css` 10.71 kB e `settings.css` 9.27 kB gerados; aviso de chunk >500 kB do laboratório Three.js, pré-existente).

## Arquitectura

**Arquitectura do Sistema Multiagente do CRIZA AI 100% implementada.**

## Notas de continuidade

- **Não apagar nem reescrever** módulos funcionais de `backend/app/` (ex.:
  anatomia/fisiologia, `app.api.v1`). Ler antes de alterar.
- Ficheiros da Etapa 1 **não versionados** no Git
  (`?? backend/app/agents/*.py`, `?? backend/app/api/multiagent.py`,
  `?? backend/app/core/llm.py`); `backend/app/main.py` /
  `backend/requirements.txt` modificados.
- Ficheiros da Etapa 2: novos `frontend/src/services/multiagentApi.js`,
  `frontend/src/stores/agent/agentSelectionStore.js`,
  `frontend/src/utils/renderMarkdown.js`; modificados
  `frontend/src/pages/agents/index.js`,
  `frontend/src/pages/assistant/index.js` e
  `frontend/src/styles/components.css`.
- Ficheiros da Etapa 3A: novos `database/rag_schema.sql`,
  `backend/app/services/rag_service.py`, `backend/app/api/training.py`;
  modificados `backend/app/agents/base.py`, `backend/app/core/config.py`,
  `backend/app/main.py`, `backend/requirements.txt` e `.gitignore`.
- O store local `backend/data/rag_store.json` é criado automaticamente e está
  ignorado no Git. Para usar PostgreSQL basta configurar `DATABASE_URL` (sem
  placeholder) e executar `database/rag_schema.sql`; o serviço cria as tabelas
  automaticamente quando tem permissões.
- Ficheiros da Etapa 3B: novo `frontend/src/services/trainingApi.js`;
  modificados `backend/app/api/multiagent.py`,
  `frontend/src/pages/agents/index.js`,
  `frontend/src/pages/assistant/index.js` e
  `frontend/src/styles/components.css`.
- Ficheiros da Etapa 4: modificados `backend/app/agents/specialists.py`,
  `backend/app/agents/master.py`, `backend/app/services/rag_service.py`,
  `backend/app/api/training.py`, `backend/app/api/multiagent.py`,
  `frontend/src/stores/agent/agentSelectionStore.js` e
  `frontend/src/pages/agents/index.js`.
- Ficheiros da Etapa 5: novo `frontend/src/stores/lab/labFocusStore.js`;
  modificados `backend/app/agents/specialists.py`,
  `backend/app/agents/master.py`, `backend/app/agents/graph.py`,
  `backend/app/api/multiagent.py`, `backend/app/services/rag_service.py`,
  `frontend/src/stores/agent/agentSelectionStore.js`,
  `frontend/src/pages/agents/index.js`,
  `frontend/src/pages/assistant/index.js`,
  `frontend/src/pages/laboratory/index.js` e
  `frontend/src/styles/components.css`.
- Ficheiros da Etapa 8: modificados `backend/app/core/llm.py`,
  `backend/app/services/rag_service.py`, `backend/app/agents/base.py`,
  `backend/app/agents/master.py`,
  `frontend/src/services/trainingApi.js`,
  `frontend/src/services/api/chatService.js`,
  `frontend/src/pages/laboratory/index.js`,
  `frontend/src/services/voice/voiceEngine.js` e
  `frontend/src/pages/assistant/index.js`.
- Ficheiros da Etapa 7: novo `frontend/src/stores/session/sessionStore.js`;
  modificados `frontend/src/services/trainingApi.js`,
  `frontend/src/pages/agents/index.js`,
  `frontend/src/pages/assistant/index.js`,
  `frontend/src/components/voice-core/VoiceCore.js`,
  `frontend/src/services/voice/voiceEngine.js` e
  `frontend/src/styles/components.css`.
- Ficheiros do Passo 2: novo `frontend/src/pages/dashboard/home.css` e
  `frontend/src/stores/session/handoffStore.js`; modificados
  `frontend/src/pages/dashboard/index.js`, `frontend/src/pages/assistant/index.js`,
  `frontend/src/pages/agents/index.js` e `docs/PROJECT_STATUS.md`.
- Ficheiros do Passo 3: novos `frontend/src/pages/assistant/assistant.css` e
  `frontend/src/stores/session/conversationIndexStore.js`; modificados
  `frontend/src/pages/assistant/index.js`,
  `frontend/src/services/voice/voiceEngine.js`,
  `frontend/src/stores/voice/voiceStore.js` e `docs/PROJECT_STATUS.md`.
- Ficheiros do Passo 5: novos `frontend/src/pages/clinical-cases/clinical.css`,
  `frontend/src/pages/progress/progress.css` e
  `frontend/src/stores/progress/clinicalProgressStore.js`; modificados
  `frontend/src/pages/clinical-cases/index.js`,
  `frontend/src/pages/dashboard/index.js`, `frontend/src/pages/dashboard/home.css`,
  `frontend/src/pages/progress/index.js` e `docs/PROJECT_STATUS.md`.
- Ficheiros da despoluição visual: modificados
  `frontend/src/pages/laboratory/index.js`,
  `frontend/src/pages/laboratory/laboratory.css`,
  `frontend/src/pages/assistant/index.js`,
  `frontend/src/pages/assistant/assistant.css` e `docs/PROJECT_STATUS.md`.
- Ficheiros do Laboratório 3D completo: novo
  `frontend/src/pages/laboratory/laboratory.css`; modificado
  `frontend/src/pages/laboratory/index.js` e `docs/PROJECT_STATUS.md`.
- Ficheiros do Passo 4: novo `frontend/src/pages/agents/agents.css`; modificado
  `frontend/src/pages/agents/index.js` e `docs/PROJECT_STATUS.md`.
- Ficheiros da optimização de latência: modificados `backend/app/core/llm.py`,
  `backend/app/agents/master.py`, `backend/app/agents/graph.py`,
  `backend/app/agents/base.py`, `backend/app/agents/specialists.py` e
  `docs/PROJECT_STATUS.md`.
- Ficheiros da limpeza do Assistente: modificados
  `frontend/src/components/voice-core/VoiceCore.js`,
  `frontend/src/pages/assistant/index.js`,
  `frontend/src/pages/assistant/assistant.css` e `docs/PROJECT_STATUS.md`.
- Ficheiros da Etapa 6: novos `database/memory_schema.sql`,
  `backend/app/services/memory_service.py`, `backend/app/api/ws_agents.py`;
  modificados `backend/app/agents/master.py`,
  `backend/app/api/multiagent.py`, `backend/app/main.py`,
  `frontend/src/services/multiagentApi.js`,
  `frontend/src/pages/assistant/index.js` e
  `frontend/src/styles/components.css`.
- O store local `backend/data/sessions.json` é criado automaticamente e está
  ignorado por `backend/data/`. Para PostgreSQL, executar
  `database/memory_schema.sql` ou deixar o serviço criar a tabela.
- Para respostas reais é necessário `ollama serve` com o modelo definido em
  `OLLAMA_MODEL` (`llama3.2` no `.env` actual) e, para embeddings, o modelo
  `OLLAMA_EMBED_MODEL` (`nomic-embed-text` por omissão). Sem Ollama, o RAG usa
  o fallback numpy e o FastAPI continua operacional.
- O feedback em modo coordenado é atribuído ao primeiro especialista válido em
  `agent_outputs`; em modo directo usa o agente seleccionado; sem agentes
  válidos usa `global`.
- **Não refactorar** o visualizador Three.js do laboratório nem outros ficheiros
  não relacionados.
- Ficheiros do Passo 6: novos `frontend/src/pages/academy/academy.css` e
  `frontend/src/stores/academy/academyProgressStore.js`; modificados
  `frontend/src/pages/academy/index.js` e `docs/PROJECT_STATUS.md`. O progresso
  da Academia persiste em `localStorage` (`criza_academy_progress`) e o plano de
  estudo gerado por IA em `sessionStorage` (`criza_study_plan`).
- Ficheiros do Passo 7: novo `frontend/src/pages/library/library.css`;
  modificados `backend/app/services/rag_service.py`,
  `backend/app/api/training.py`, `frontend/src/services/trainingApi.js`,
  `frontend/src/pages/library/index.js` e `docs/PROJECT_STATUS.md`. A Biblioteca
  consome `GET/DELETE /api/training/documents` e mantém `ingestPdf`/`ingestText`
  para indexação com progresso.
- Ficheiros do Passo 8: novo `frontend/src/pages/settings/settings.css`;
  modificados `frontend/src/pages/progress/index.js`,
  `frontend/src/pages/progress/progress.css`,
  `frontend/src/pages/settings/index.js` e `docs/PROJECT_STATUS.md`. `/settings`
  usa `getHealth()` para o estado do motor e mantém a clonagem de voz/perfis.

## Etapa 9 — Corpo Anatómico Completo e Montagem Progressiva (CONCLUÍDA)

**Objectivo:** extrair os 9 sistemas do `Startup.blend` para um único GLB
alinhado e adaptar o Laboratório 3D para montagem progressiva do corpo,
começando apenas com o Sistema Esquelético visível.

### Extração Z-Anatomy

- Novo `resources/z-anatomy/extract_all_systems.py` (argparse com `--output`,
  `--systems`, `--no-draco`).
- Fonte: `resources/z-anatomy/extracted/Z-Anatomy/Z-Anatomy/Startup.blend`.
- Filtros aplicados: excluir proxies `.g`, helpers `.j`/`.i` com 0 polígonos,
  FONT/CAMERA/LIGHT/EMPTY e colecções auxiliares; converter `CURVE` em `MESH`;
  tornar mesh data single-user; aplicar transformações; inverter normais quando
  o determinante é negativo.
- Exportação com `export_yup=True`, `export_materials='NONE'`,
  `export_extras=True`, Draco nível 6 e quantização 14/10/12/10/12.
- Saída: `frontend/public/models/z-anatomy-complete.glb` com **33,01 MB**,
  **3.848 malhas** e **0 materiais**.
- Contagens por sistema: `{1: 277, 2: 705, 3: 409, 4: 669, 5: 676, 6: 158,
  7: 580, 8: 118, 9: 256}`.
- Validação do GLB: `MIN [-0.3401, -0.0004, -0.1483]`,
  `MAX [0.3401, 1.7433, 0.1456]`; todos os nós sem transformações próprias;
  orientação Y-up e frente para `+Z` (compatível com a câmara em `+Z`).
- Metadados por nó: `system_index`, `system_name`, `system_subsystem` e
  `source_name`; o frontend usa estes campos para classificar e colorir.

### Laboratório 3D (`frontend/src/pages/laboratory/index.js`)

- Novo `COMPLETE_MODEL_URL = '/models/z-anatomy-complete.glb'`, `SYSTEM_LABEL` e
  `FALLBACK_URLS` (GLBs legados).
- `loadCompleteModel()` carrega o corpo completo, registra as malhas com
  `_registerCompleteMesh()` e activa `state.completeModel`.
- `fitCompleteModel()` faz enquadramento determinístico: rotação zero, escala
  para 2,0 m de altura, pés em `y=0`, centragem em X/Z e câmara em `(0, 1, 2.7)`.
- Novo estado `visibleSystems` (`Set` iniciado em `skeletal`) e
  `activeSystem` (`skeletal`).
- `_applyVisibility()` respeita `visibleSystems` e o modo isolado;
  `setSystemVisible()`, `showOnlySkeleton()` e `showAllSystems()` controlam a
  montagem.
- Painel esquerdo “Constituição do Corpo”: contador `X / 9`, barra de progresso,
  botões `Só esqueleto` / `Montar tudo`, lista das 9 colecções com contagem e
  olho `✓`/`＋` para adicionar/remover sistemas.
- Clique no nome do sistema adiciona/remove; `◎` selecciona e garante
  visibilidade; o caret expande as subestruturas.
- `renderOutliner()` mostra classes `is-visible` / `is-hidden`, actualiza o
  contador e permite ocultar malhas individuais.
- `selectSystem()` não carrega GLBs legados quando o corpo completo está
  activo, mantém os outros sistemas e actualiza o inspector.
- O arranque faz `fitCompleteModel()`/`fitBodyGroupToPlatform()` antes de
  `_focusFromAction()`, para o foco usar coordenadas já transformadas.
- No fallback, adicionar um sistema pelo olho carrega os ficheiros em falta e
  reaplica materiais (transparência/clipping) às malhas novas.
- O clipping reaplica materiais na transição 0↔>0 e ao mudar de eixo; o slider
  evita reaplicações repetidas enquanto o corte está activo.
- Pesquisa TA2 e foco vindos do Assistente revelam automaticamente o sistema da
  estrutura encontrada.
- `_material()` ganhou cores para `insertions`, `joints`, `lymphatic` e
  `regions`; os materiais base são partilhados e cada malha recebe um clone para
  selecção/transparência.
- Rodapé e barra superior passam a mostrar estruturas e sistemas visíveis;
  `updateAssembly()` actualiza o contador e a barra do painel.
- Fallback: se o GLB completo falhar, carrega `FALLBACK_URLS` (modelos legados),
  usa `fitBodyGroupToPlatform()` e mantém a montagem progressiva.
- CSS novo em `frontend/src/pages/laboratory/laboratory.css` para
  `.lab-assembly*`, estados do outliner e botões de visibilidade.

### Validação executada

- `npm run build` em `frontend/`: **OK** (58 módulos; chunk do laboratório com
  ≈709 kB, aviso de chunk >500 kB pré-existente).
- GLB presente em `frontend/dist/models/z-anatomy-complete.glb` após o build.
- Decoder Draco local confirmado em `frontend/public/draco/` e
  `frontend/dist/draco/` (`draco_decoder.js`, `draco_decoder.wasm`,
  `draco_wasm_wrapper.js`).
- Validação estrutural do GLB por script Python: contagens, extras, ausência de
  transformações de nó e bounding box **OK**.

### Notas e limitações

- O carregamento inicial do corpo completo é pesado (33 MB comprimidos e 3.848
  malhas); a validação visual em browser e a medição de FPS ficam pendentes.
- O Sistema 8 tem 118 malhas em vez das 119 esperadas; o aviso de dependency
  cycle em `Oesophagus`/`Oesophagus-profile` pode explicar uma curva não
  convertida.
- O GLB não inclui materiais; as cores são atribuídas no frontend por
  `system_subsystem`.
- O fallback legado continua disponível e não altera a Sidebar oficial, os
  painéis, a precisão da IA nem o modo voz.

### Ficheiros alterados

- Novo: `resources/z-anatomy/extract_all_systems.py`.
- Novo: `frontend/public/models/z-anatomy-complete.glb`.
- Modificados: `frontend/src/pages/laboratory/index.js`,
  `frontend/src/pages/laboratory/laboratory.css` e
  `docs/PROJECT_STATUS.md`.

### Próximo passo recomendado

- Abrir `/laboratory` num browser, confirmar orientação frente/trás, montagem
  progressiva, contadores e desempenho; se necessário, ajustar a escala inicial
  ou limitar a renderização de sistemas muito densos.
