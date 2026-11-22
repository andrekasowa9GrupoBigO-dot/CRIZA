# CRIZA — Ecossistema Inteligente Multimodal e Multiagente

Plataforma especializada em **Medicina e Ciências da Saúde**.

## Arquitetura Aprovada
- **Frontend:** HTML5, CSS3, JavaScript (ES6+), Vite 6, Three.js
- **Multiplataforma:** Tauri (Desktop) & Capacitor (Mobile)
- **Backend:** Python 3.11+, FastAPI
- **Orquestração de Agentes:** LangGraph
- **Base de Dados & Vectores:** PostgreSQL + pgvector

## Estrutura do Repositório
- \rontend/\: Interface web, visualização 3D e wrappers nativos.
- \ackend/\: API REST, lógica clínica e grafos multiagente (LangGraph).
- \database/\: Migrações SQL, esquemas vectoriais (pgvector) e seeds.
- \docs/\: Documentação de arquitectura, fluxos de agentes e especificações.
- \infrastructure/\: Contentores Docker e modelos de variáveis de ambiente.
- \scripts/\: Automação de ambiente e tarefas de manutenção.
