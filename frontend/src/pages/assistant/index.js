import './assistant.css';
import { renderVoiceCore } from '../../components/voice-core/VoiceCore.js';
import { sendImageMessage } from '../../services/api/chatService.js';
import { getHealth } from '../../services/api/agentService.js';
import { getVoiceProfiles } from '../../services/api/voiceProfileService.js';
import { voiceStore, VoiceStates } from '../../stores/voice/voiceStore.js';
import { conversationStore } from '../../stores/conversation/conversationStore.js';
import { canSpeak, voiceEngine } from '../../services/voice/voiceEngine.js';
import {
  askMultiAgentRealtime,
  clearSessionHistory,
  getSessionHistory,
} from '../../services/multiagentApi.js';
import {
  createSessionId,
  resolveSessionId,
  storeSessionId,
} from '../../stores/session/sessionStore.js';
import {
  listConversations,
  touchConversation,
} from '../../stores/session/conversationIndexStore.js';
import { ingestPdf, sendAgentFeedback } from '../../services/trainingApi.js';
import { consumePrompt } from '../../stores/session/handoffStore.js';
import { consumeLabFocus, setLabFocus } from '../../stores/lab/labFocusStore.js';
import {
  AGENT_OPTIONS,
  agentLabel,
  clearSelectedAgent,
  getSelectedAgent,
  setSelectedAgent,
} from '../../stores/agent/agentSelectionStore.js';
import { renderMarkdown } from '../../utils/renderMarkdown.js';

const VALID_FEEDBACK_AGENTS = [
  'tutor',
  'research',
  'anatomy',
  'clinical_skills',
  'pharmacology',
  'obstetrics',
  'pathology',
  'clinical_reasoning',
  'visualization_3d',
  'vision',
  'voice',
  'automation_memory',
  'global',
];

const AGENT_SPECIALTIES = {
  tutor: 'Ensino médico e explicações clínicas',
  research: 'Evidência científica e diretrizes',
  anatomy: 'Anatomia, fisiologia e Laboratório 3D',
  clinical_skills: 'Semiologia e exame físico',
  pharmacology: 'Fármacos, posologia e interações',
  obstetrics: 'Saúde materna, fetal e obstetrícia',
  pathology: 'Fisiopatologia e histopatologia',
  clinical_reasoning: 'Diagnóstico diferencial e red flags',
  visualization_3d: 'Visualização anatómica em 3D',
  vision: 'Imagens médicas e gestos',
  voice: 'Explicações optimizadas para voz',
  automation_memory: 'Memória, resumos e flashcards',
};

const AGENT_ICONS = {
  tutor: '✚',
  research: '⌕',
  anatomy: '◈',
  clinical_skills: '✋',
  pharmacology: '⚗',
  obstetrics: '❀',
  pathology: '❖',
  clinical_reasoning: '◎',
  visualization_3d: '◇',
  vision: '◉',
  voice: '♫',
  automation_memory: '◷',
};

const CASE_TEMPLATE = 'Queixa Principal: \nHistória: \nSinais Vitais: PA __/__ mmHg, FC __/min, FR __/min, T __°C, SpO₂ __%';

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function uniqueStrings(values) {
  return [...new Set((values || []).map((value) => String(value).trim()).filter(Boolean))];
}

function collectKnowledgeSources(result) {
  const direct = Array.isArray(result?.knowledge_sources) ? result.knowledge_sources : [];
  if (direct.length) return uniqueStrings(direct);
  const outputs = result?.agent_outputs || {};
  return uniqueStrings(
    Object.values(outputs).flatMap((output) => (
      Array.isArray(output?.knowledge_sources) ? output.knowledge_sources : []
    )),
  );
}

function collectUiActions(result) {
  const outputs = result?.agent_outputs || {};
  const groups = [
    Array.isArray(result?.ui_actions) ? result.ui_actions : [],
    ...Object.values(outputs).map((output) => (
      Array.isArray(output?.ui_actions) ? output.ui_actions : []
    )),
  ];
  const seen = new Set();
  const actions = [];
  groups.flat().forEach((action) => {
    if (!action || typeof action !== 'object') return;
    const key = JSON.stringify(action);
    if (!seen.has(key)) {
      seen.add(key);
      actions.push(action);
    }
  });
  return actions;
}

function dayGroup(timestamp) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return 'Anteriores';
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (date.getTime() >= startToday) return 'Hoje';
  if (date.getTime() >= startToday - 86400000) return 'Ontem';
  return 'Anteriores';
}

function formatSessionTime(timestamp) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
}

function feedbackAgentFor(result, outputs, selectedAgent) {
  if (VALID_FEEDBACK_AGENTS.includes(selectedAgent)) return selectedAgent;
  if (VALID_FEEDBACK_AGENTS.includes(result?.agent)) return result.agent;
  for (const key of Object.keys(outputs || {})) {
    if (VALID_FEEDBACK_AGENTS.includes(key)) return key;
  }
  return 'global';
}

function attachFeedbackControls(element, feedback) {
  const actions = document.createElement('div');
  actions.className = 'feedback-actions';

  const useful = document.createElement('button');
  useful.type = 'button';
  useful.className = 'feedback-button';
  useful.textContent = 'Útil';

  const correct = document.createElement('button');
  correct.type = 'button';
  correct.className = 'feedback-button';
  correct.textContent = 'Corrigir';

  const status = document.createElement('span');
  status.className = 'feedback-status';
  actions.append(useful, correct, status);
  element.append(actions);

  let resolved = false;
  let correctionBox = null;

  const markResolved = (message, className) => {
    resolved = true;
    useful.disabled = true;
    correct.disabled = true;
    element.classList.add(className);
    status.textContent = message;
    correctionBox?.remove();
    correctionBox = null;
  };

  const submitFeedback = async (rating, correctedResponse) => {
    if (resolved) return;
    useful.disabled = true;
    correct.disabled = true;
    status.textContent = 'A registar aprendizado…';
    try {
      await sendAgentFeedback({
        sessionId: feedback.sessionId,
        agentName: feedback.agentName,
        userQuery: feedback.userQuery,
        agentResponse: feedback.agentResponse,
        rating,
        correctedResponse,
      });
      markResolved('Aprendizado registado!', rating > 0 ? 'is-approved' : 'is-corrected');
    } catch (error) {
      useful.disabled = false;
      correct.disabled = false;
      status.textContent = error?.message || 'Falha ao registar aprendizado.';
    }
  };

  useful.addEventListener('click', () => submitFeedback(1, null));

  correct.addEventListener('click', () => {
    if (resolved || correctionBox) return;
    correct.disabled = true;
    correctionBox = document.createElement('div');
    correctionBox.className = 'feedback-correction';

    const textarea = document.createElement('textarea');
    textarea.rows = 3;
    textarea.placeholder = 'Escreva a resposta ideal…';

    const confirm = document.createElement('button');
    confirm.type = 'button';
    confirm.className = 'button button-accent';
    confirm.textContent = 'Registar correção';

    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'button';
    cancel.textContent = 'Cancelar';

    correctionBox.append(textarea, confirm, cancel);
    element.append(correctionBox);
    textarea.focus();

    confirm.addEventListener('click', () => {
      const correctedResponse = textarea.value.trim();
      if (!correctedResponse) {
        status.textContent = 'Escreva a resposta ideal antes de registar.';
        return;
      }
      submitFeedback(-1, correctedResponse);
    });

    cancel.addEventListener('click', () => {
      correctionBox?.remove();
      correctionBox = null;
      correct.disabled = false;
      status.textContent = '';
    });
  });
}

function appendAssistantMessage(messages, { agentName, text, disclaimer, badge, knowledgeSources = [], uiActions = [], feedback = null }) {
  const assistantMessage = document.createElement('div');
  assistantMessage.className = 'chat-message assistant';

  const header = document.createElement('strong');
  header.textContent = agentName;
  const body = document.createElement('div');
  body.className = 'chat-markdown';
  body.innerHTML = renderMarkdown(text);
  assistantMessage.append(header, body);

  if (disclaimer) {
    const small = document.createElement('small');
    small.textContent = disclaimer;
    assistantMessage.append(small);
  }

  const sources = uniqueStrings(knowledgeSources);
  if (sources.length) {
    const sourcesElement = document.createElement('div');
    sourcesElement.className = 'rag-sources';
    const sourcesLabel = document.createElement('span');
    sourcesLabel.textContent = `Fontes RAG: ${sources.join(', ')}`;
    sourcesElement.append(sourcesLabel);
    assistantMessage.append(sourcesElement);
  }

  if (badge?.label) {
    const badgeElement = document.createElement('div');
    badgeElement.className = 'multiagent-badge';
    if (badge.validation) badgeElement.title = badge.validation;
    const dot = document.createElement('span');
    dot.className = 'multiagent-badge__dot';
    const label = document.createElement('span');
    label.textContent = badge.label;
    badgeElement.append(dot, label);
    assistantMessage.append(badgeElement);
  }

  const actions = document.createElement('div');
  actions.className = 'assistant-actions';
  appendLabLink(actions, uiActions);
  attachReadAloud(actions, text);
  if (actions.childElementCount) assistantMessage.append(actions);

  if (feedback) attachFeedbackControls(assistantMessage, feedback);

  messages.append(assistantMessage);
  return assistantMessage;
}

function attachReadAloud(container, text) {
  const cleanText = String(text || '').trim();
  if (!cleanText || !canSpeak(cleanText)) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'listen-button';
  button.textContent = 'Ouvir resposta';
  button.addEventListener('click', async () => {
    if (!('speechSynthesis' in window)) {
      button.textContent = 'Voz não suportada';
      button.disabled = true;
      return;
    }
    try {
      voiceStore.setStatus(VoiceStates.SPEAKING);
      button.textContent = 'A ouvir…';
      await voiceEngine.speak(cleanText);
      window.setTimeout(() => { button.textContent = 'Ouvir resposta'; }, 1200);
    } catch (error) {
      button.textContent = 'Falha ao reproduzir';
      voiceStore.setError(error);
    }
  });
  container.append(button);
}

function appendLabLink(container, actions) {
  actions.filter((action) => action?.type === 'focus_organ').forEach((action) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'lab-link-button';
    button.textContent = `Ver ${action.label || action.target} no Laboratório 3D`;
    button.addEventListener('click', () => {
      const target = String(action?.target || '').trim();
      const label = String(action?.label || target).trim();
      if (!target || !label) return;
      setLabFocus({ target, label });
      const router = window.criza?.router;
      if (router && typeof router.navigate === 'function') router.navigate('/laboratory');
      else window.location.href = '/laboratory';
    });
    container.append(button);
  });
}

export default function renderAssistant(rootElement) {
  rootElement._crizaAbortAssistant?.();

  rootElement.innerHTML = `
    <div class="page assistant-page voice-page criza-assistant is-chat-open" data-layout="balanced">
      <div class="assistant-layout-bar">
        <div class="assistant-layout-bar__brand"><span class="assistant-layout-bar__dot"></span><span>CRIZA // ASSISTENTE MULTIMODAL</span></div>
        <div class="assistant-layout-bar__modes" role="group" aria-label="Largura do painel de chat">
          <button type="button" class="assistant-layout-btn" data-layout-mode="compact">Compacto <small>380px</small></button>
          <button type="button" class="assistant-layout-btn is-active" data-layout-mode="balanced">Equilibrado <small>50%</small></button>
          <button type="button" class="assistant-layout-btn" data-layout-mode="expanded">Expandido <small>100%</small></button>
        </div>
        <span class="assistant-layout-bar__hint">Arraste o divisor para ajustar</span>
      </div>
      <div class="assistant-split" data-split>
        <div class="voice-hud-shell" id="voice-core-mount"></div>
        <div class="assistant-resizer" data-resizer role="separator" aria-orientation="vertical" aria-label="Redimensionar painel de chat" tabindex="0"><span></span></div>
        <aside class="card chat-panel hud-chat-drawer" aria-label="Chat de texto">
          <header class="chat-fixed-header">
            <div class="chat-header-row chat-header-row--primary">
              <div class="chat-header-title"><strong data-chat-name>Nova conversa</strong></div>
              <div class="chat-header-actions">
                <button type="button" class="new-chat-button" data-new-chat>+ Nova</button>
                <button type="button" class="chat-history-button" data-sessions-toggle aria-expanded="false">Conversas</button>
                <button type="button" class="chat-more-button" data-chat-more aria-expanded="false" aria-label="Mais detalhes">⋯</button>
                <button type="button" class="chat-close" data-close-chat aria-label="Ocultar chat">×</button>
              </div>
            </div>
            <div class="chat-header-row chat-header-row--secondary">
              <select class="chat-agent-select" data-agent-select aria-label="Agente responsável">
                <option value="">Master Agent (Equipa Completa)</option>
                ${AGENT_OPTIONS.map((option) => `<option value="${option.value}">${option.label}</option>`).join('')}
              </select>
              <div class="voice-avatars">
                <div class="voice-avatars__row" data-voice-row></div>
              </div>
            </div>
            <div class="chat-tech-menu" data-tech-menu hidden>
              <span class="chat-avatar" aria-hidden="true"><span data-chat-avatar-mark>✦</span></span>
              <div class="chat-tech-menu__info">
                <small>CONVERSATION // TEXT</small>
                <strong><span data-agent-icon>✦</span> <span data-agent-display>Master Agent</span></strong>
                <small data-agent-specialty>Equipa completa • 12 especialistas</small>
              </div>
              <strong class="voice-avatars__engine" data-active-voice-engine>VOZ SISTEMA (PT-PT)</strong>
            </div>
            <div class="chat-sessions" data-sessions-panel hidden>
              <div class="chat-tabs" role="tablist" aria-label="Agrupamento de conversas">
                <button type="button" class="chat-tab is-active" data-session-filter="recentes" role="tab" aria-selected="true">Conversas Recentes</button>
                <button type="button" class="chat-tab" data-session-filter="Hoje" role="tab" aria-selected="false">Hoje</button>
                <button type="button" class="chat-tab" data-session-filter="Ontem" role="tab" aria-selected="false">Ontem</button>
                <button type="button" class="chat-tab" data-session-filter="Anteriores" role="tab" aria-selected="false">Anteriores</button>
              </div>
              <div class="chat-session-list" data-session-list></div>
            </div>
          </header>
          <div class="chat-body">
            <div class="chat-messages"><div class="chat-message assistant">CRIZA core ready. Introduza uma instrução médica ou clínica.</div></div>
            <div class="clinical-thinking" data-thinking hidden>
              <span class="clinical-thinking__pulse"></span>
              <div class="clinical-thinking__content"><strong>Pensamento Clínico</strong><ul data-thinking-steps></ul></div>
            </div>
          </div>
          <div class="realtime-status" data-realtime-status hidden></div>
        </aside>
      </div>
      <form class="chat-form assistant-composer" data-composer>
        <div class="image-preview" data-image-preview hidden>
          <img data-preview-thumb alt="Pré-visualização da imagem" />
          <span data-preview-name></span>
          <button type="button" data-remove-image aria-label="Remover imagem">×</button>
        </div>
        <input type="file" accept="image/jpeg,image/png,image/webp" hidden data-image-input />
        <input type="file" accept=".pdf,application/pdf" hidden data-pdf-input />
        <div class="assistant-composer__row">
          <div class="assistant-plus">
            <button type="button" class="assistant-plus__button" data-plus-toggle aria-expanded="false" aria-label="Opções de anexo">+</button>
            <div class="assistant-plus__menu" data-plus-menu hidden>
              <button type="button" data-plus-action="image"><span>▧</span> Anexar Imagem / Exame</button>
              <button type="button" data-plus-action="pdf"><span>▤</span> Carregar PDF Clínico (RAG rápido)</button>
              <button type="button" data-plus-action="organ"><span>◈</span> Importar Órgão do Laboratório 3D</button>
              <button type="button" data-plus-action="case"><span>✚</span> Colar Caso Clínico Estruturado</button>
            </div>
          </div>
          <textarea name="message" rows="1" placeholder="Digite sua pergunta ou fale com o Master Agent..." aria-label="Mensagem"></textarea>
          <button class="assistant-send" type="submit" aria-label="Enviar mensagem">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.4 11.2 20 4.4l-6.9 16.5-2.4-6.6-7.3-3.1Z"/><path d="m10.7 14.3 9.3-9.9"/></svg>
          </button>
        </div>
        <div class="assistant-composer__hint">Enter para enviar • Shift+Enter para nova linha • <span data-voice-fallback></span></div>
      </form>
    </div>`;

  const pageEvents = new AbortController();
  const page = rootElement.querySelector('.assistant-page');
  const split = rootElement.querySelector('[data-split]');
  const resizer = rootElement.querySelector('[data-resizer]');
  const composer = rootElement.querySelector('[data-composer]');
  const messageInput = composer.elements.message;
  const chatMessages = rootElement.querySelector('.chat-messages');
  const thinkingPanel = rootElement.querySelector('[data-thinking]');
  const thinkingStepsElement = rootElement.querySelector('[data-thinking-steps]');
  const realtimeStatus = rootElement.querySelector('[data-realtime-status]');
  const agentSelect = rootElement.querySelector('[data-agent-select]');
  const voiceRow = rootElement.querySelector('[data-voice-row]');
  const agentIcon = rootElement.querySelector('[data-agent-icon]');
  const agentDisplay = rootElement.querySelector('[data-agent-display]');
  const agentSpecialty = rootElement.querySelector('[data-agent-specialty]');
  const chatAvatarMark = rootElement.querySelector('[data-chat-avatar-mark]');
  const chatName = rootElement.querySelector('[data-chat-name]');
  const sessionListElement = rootElement.querySelector('[data-session-list]');
  const sessionsPanel = rootElement.querySelector('[data-sessions-panel]');
  const sessionsToggle = rootElement.querySelector('[data-sessions-toggle]');
  const techMenu = rootElement.querySelector('[data-tech-menu]');
  const techToggle = rootElement.querySelector('[data-chat-more]');
  const voiceFallback = rootElement.querySelector('[data-voice-fallback]');

  const disposeVoice = renderVoiceCore(rootElement.querySelector('#voice-core-mount'));

  const waveBars = (side) => `<div class="assistant-orb__wave assistant-orb__wave--${side}" aria-hidden="true">
    ${[0, 1, 2, 3, 4, 5].map((index) => `<i style="--bar-index:${index}"></i>`).join('')}
  </div>`;
  rootElement.querySelector('.voice-hud').insertAdjacentHTML('beforeend', `
    <div class="assistant-orb">
      ${waveBars('left')}
      <div class="assistant-orb__rings" aria-hidden="true"><i></i><i></i><i></i></div>
      ${waveBars('right')}
    </div>
    <div class="live-capsule" data-live-capsule aria-live="polite">
      <span class="live-capsule__dots" aria-hidden="true"><i></i><i></i><i></i></span>
      <span data-live-text>Fale agora... estou a ouvir</span>
    </div>`);
  const liveCapsule = rootElement.querySelector('[data-live-capsule]');
  const liveText = rootElement.querySelector('[data-live-text]');

  const setChatOpen = (open) => {
    page.classList.toggle('is-chat-open', Boolean(open));
    window.dispatchEvent(new CustomEvent('criza:assistant-chat-state', { detail: { open: Boolean(open) } }));
  };

  const setRealtimeStatus = (message) => {
    realtimeStatus.textContent = message || '';
    realtimeStatus.hidden = !message;
  };

  let thinkingSteps = [];
  const setThinking = (active, steps = []) => {
    if (active) {
      steps.forEach((step) => {
        if (step && !thinkingSteps.includes(step)) thinkingSteps.push(step);
      });
      thinkingSteps = thinkingSteps.slice(-4);
    } else {
      thinkingSteps = [];
    }
    thinkingPanel.hidden = !active;
    thinkingStepsElement.innerHTML = thinkingSteps
      .map((step) => `<li>${escapeHtml(step)}</li>`)
      .join('');
  };
  const startThinking = (label) => {
    thinkingSteps = [];
    setThinking(true, [label]);
  };

  const scrollMessages = () => {
    chatMessages.scrollTop = chatMessages.scrollHeight;
  };

  const resizeComposer = () => {
    messageInput.style.height = 'auto';
    messageInput.style.height = `${Math.min(180, Math.max(34, messageInput.scrollHeight))}px`;
  };

  const insertAtCursor = (text) => {
    const start = messageInput.selectionStart ?? messageInput.value.length;
    const end = messageInput.selectionEnd ?? start;
    messageInput.value = `${messageInput.value.slice(0, start)}${text}${messageInput.value.slice(end)}`;
    const caret = start + text.length;
    messageInput.focus();
    messageInput.setSelectionRange(caret, caret);
    resizeComposer();
  };

  const appendUserNote = (text) => {
    const bubble = document.createElement('div');
    bubble.className = 'chat-message user';
    bubble.textContent = text;
    chatMessages.append(bubble);
    touchConversation(sessionId, text);
    updateChatHeader();
    renderSessions();
    scrollMessages();
  };

  const layoutButtons = [...rootElement.querySelectorAll('[data-layout-mode]')];
  const syncLayoutButtons = () => {
    layoutButtons.forEach((button) => {
      button.classList.toggle('is-active', button.dataset.layoutMode === page.dataset.layout && !page.style.getPropertyValue('--as-chat-width'));
    });
  };

  const applyLayout = (mode) => {
    if (!['compact', 'balanced', 'expanded'].includes(mode)) return;
    page.dataset.layout = mode;
    page.style.removeProperty('--as-chat-width');
    setChatOpen(true);
    syncLayoutButtons();
  };

  layoutButtons.forEach((button) => {
    button.addEventListener('click', () => applyLayout(button.dataset.layoutMode));
  });

  let dragging = false;
  resizer.addEventListener('pointerdown', (event) => {
    dragging = true;
    if (page.dataset.layout === 'expanded') applyLayout('balanced');
    resizer.setPointerCapture(event.pointerId);
    resizer.classList.add('is-dragging');
    event.preventDefault();
  });
  resizer.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const rect = split.getBoundingClientRect();
    const min = 320;
    const max = Math.max(min, rect.width - 320);
    const width = Math.round(Math.min(max, Math.max(min, rect.right - event.clientX)));
    page.style.setProperty('--as-chat-width', `${width}px`);
    syncLayoutButtons();
  });
  const stopDragging = (event) => {
    if (!dragging) return;
    dragging = false;
    resizer.classList.remove('is-dragging');
    try { resizer.releasePointerCapture(event.pointerId); } catch (_) {}
  };
  resizer.addEventListener('pointerup', stopDragging);
  resizer.addEventListener('pointercancel', stopDragging);
  resizer.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    if (page.dataset.layout === 'expanded') applyLayout('balanced');
    const current = split.getBoundingClientRect().width * (page.dataset.layout === 'compact' ? 0 : 0.5);
    const inline = parseFloat(page.style.getPropertyValue('--as-chat-width'));
    const next = (Number.isFinite(inline) ? inline : current) + (event.key === 'ArrowLeft' ? 24 : -24);
    page.style.setProperty('--as-chat-width', `${Math.max(320, Math.round(next))}px`);
    syncLayoutButtons();
  });

  rootElement.querySelector('[data-close-chat]').addEventListener('click', () => setChatOpen(false));
  window.addEventListener('criza:assistant-chat-toggle', () => {
    setChatOpen(!page.classList.contains('is-chat-open'));
  }, { signal: pageEvents.signal });
  setChatOpen(true);
  syncLayoutButtons();

  getHealth().then(() => {
    const status = rootElement.querySelector('.hud-tl');
    if (status) status.querySelector('b')?.replaceChildren(document.createTextNode('● CRIZA // ONLINE'));
  }).catch(() => {
    const status = rootElement.querySelector('.hud-tl');
    if (status) status.querySelector('b')?.replaceChildren(document.createTextNode('● CRIZA // OFFLINE'));
  });

  let sessionId = resolveSessionId();
  let historyToken = 0;
  let sessionFilter = 'recentes';

  const updateChatHeader = () => {
    const active = listConversations().find((item) => item.id === sessionId);
    chatName.textContent = active?.title || 'Nova conversa';
  };

  const renderSessions = () => {
    const conversations = listConversations();
    const active = conversations.find((item) => item.id === sessionId);
    const matches = conversations.filter((item) => (
      item.id !== sessionId
      && (sessionFilter === 'recentes' || dayGroup(item.updatedAt) === sessionFilter)
    )).slice(0, 6);
    const visible = active ? [active, ...matches] : matches;
    sessionListElement.innerHTML = visible.length
      ? visible.map((item) => `
          <button type="button" class="chat-session-item${item.id === sessionId ? ' is-active' : ''}" data-session-id="${escapeHtml(item.id)}">
            <span class="chat-session-item__icon" aria-hidden="true">${item.id === sessionId ? '●' : '◇'}</span>
            <span class="chat-session-item__text"><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(dayGroup(item.updatedAt))} • ${escapeHtml(formatSessionTime(item.updatedAt))}</small></span>
          </button>`).join('')
      : '<p class="chat-session-empty">Sem conversas neste período.</p>';

    sessionListElement.querySelectorAll('[data-session-id]').forEach((button) => {
      button.addEventListener('click', () => switchConversation(button.dataset.sessionId));
    });
  };

  const renderHistory = (messages) => {
    if (!Array.isArray(messages) || !messages.length) return;
    chatMessages.innerHTML = '';
    messages.forEach((item) => {
      if (item.role === 'user') {
        const bubble = document.createElement('div');
        bubble.className = 'chat-message user';
        bubble.textContent = String(item.content || '');
        chatMessages.append(bubble);
      } else if (item.role === 'assistant') {
        appendAssistantMessage(chatMessages, {
          agentName: 'CRIZA',
          text: String(item.content || ''),
          disclaimer: '',
          knowledgeSources: [],
          uiActions: [],
          feedback: null,
        });
      }
    });
    scrollMessages();
  };

  const loadConversation = async (id) => {
    const token = ++historyToken;
    try {
      const data = await getSessionHistory(id);
      if (token !== historyToken) return;
      renderHistory(data.messages || []);
    } catch (_) {
      if (token === historyToken) setRealtimeStatus('Histórico indisponível neste momento.');
    }
  };

  async function switchConversation(id) {
    if (!id || id === sessionId) {
      setChatOpen(true);
      return;
    }
    sessionId = id;
    storeSessionId(id);
    chatMessages.innerHTML = '<div class="chat-message assistant">Conversa carregada. Em que posso ajudar?</div>';
    setRealtimeStatus('');
    setThinking(false);
    updateChatHeader();
    renderSessions();
    setChatOpen(true);
    await loadConversation(id);
  }

  rootElement.querySelectorAll('[data-session-filter]').forEach((tab) => {
    tab.addEventListener('click', () => {
      sessionFilter = tab.dataset.sessionFilter;
      rootElement.querySelectorAll('[data-session-filter]').forEach((item) => {
        const active = item === tab;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-selected', String(active));
      });
      renderSessions();
    });
  });

  sessionsToggle.addEventListener('click', () => {
    const open = sessionsPanel.hidden;
    sessionsPanel.hidden = !open;
    sessionsToggle.setAttribute('aria-expanded', String(open));
    if (open) renderSessions();
  });

  const setTechOpen = (open) => {
    techMenu.hidden = !open;
    techToggle.setAttribute('aria-expanded', String(Boolean(open)));
  };
  techToggle.addEventListener('click', () => setTechOpen(techMenu.hidden));
  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('.chat-tech-menu') && !event.target.closest('[data-chat-more]')) {
      setTechOpen(false);
    }
  }, { signal: pageEvents.signal });

  rootElement.querySelector('[data-new-chat]').addEventListener('click', async () => {
    try { await clearSessionHistory(sessionId); } catch (_) {}
    conversationStore.clear();
    sessionId = createSessionId();
    storeSessionId(sessionId);
    touchConversation(sessionId, 'Nova conversa');
    chatMessages.innerHTML = '<div class="chat-message assistant">Nova conversa iniciada. Em que posso ajudar?</div>';
    setRealtimeStatus('');
    setThinking(false);
    updateChatHeader();
    renderSessions();
    messageInput.focus();
  });

  touchConversation(sessionId);
  updateChatHeader();
  renderSessions();
  loadConversation(sessionId);

  const handleProgress = (event) => {
    if (!event) return;
    if (event.type === 'status') {
      const message = event.message || '';
      setRealtimeStatus(message);
      setThinking(true, [message || 'Master Agent a trabalhar...']);
    }
    if (event.type === 'plan') {
      const agents = (event.agents || []).map((agent) => agentLabel(agent)).filter(Boolean);
      const label = `Master Agent a coordenar: ${agents.join(', ') || 'equipa completa'}`;
      setRealtimeStatus(label);
      setThinking(true, [label]);
    }
  };

  const appendAgentResult = (result, query, shouldSpeak = true) => {
    const outputs = result.agent_outputs || {};
    const specialists = Object.values(outputs)
      .map((output) => output?.display_name || output?.agent)
      .filter(Boolean);
    const isDirect = result.mode === 'direct';
    const agentName = isDirect
      ? (specialists[0] || result.agent || 'Especialista')
      : 'Master Agent';

    updateAgentLabel(agentName);
    appendAssistantMessage(chatMessages, {
      agentName,
      text: result.response,
      disclaimer: '',
      uiActions: collectUiActions(result),
      badge: {
        label: isDirect
          ? `Consulta directa • Especialista: ${specialists.join(', ') || agentName}`
          : `Coordenado por Master Agent${specialists.length ? ` • Especialistas: ${specialists.join(', ')}` : ''}`,
        validation: (result.validation_notes || []).join(' '),
      },
      knowledgeSources: collectKnowledgeSources(result),
      feedback: {
        sessionId: result.session_id || sessionId,
        agentName: feedbackAgentFor(result, outputs, agentSelect.value),
        userQuery: query,
        agentResponse: String(result.response || ''),
      },
    });
    conversationStore.addMessage('assistant', result.response);
    scrollMessages();
    if (shouldSpeak) speak(result.response);
  };

  window.addEventListener('criza:voice-user-message', (event) => {
    const text = String(event.detail?.text || '').trim();
    if (!text) return;
    setChatOpen(true);
    appendUserNote(text);
    conversationStore.addMessage('user', text);
    startThinking('Master Agent a planear a resposta...');
  }, { signal: pageEvents.signal });

  window.addEventListener('criza:voice-progress', (event) => {
    setChatOpen(true);
    handleProgress(event.detail);
  }, { signal: pageEvents.signal });

  window.addEventListener('criza:voice-result', (event) => {
    setChatOpen(true);
    setRealtimeStatus('');
    setThinking(false);
    const { result, query } = event.detail || {};
    if (!result) return;
    appendAgentResult(result, query || '', false);
  }, { signal: pageEvents.signal });

  window.addEventListener('criza:voice-error', (event) => {
    const message = String(event.detail?.message || 'Não foi possível completar o pedido por voz.');
    setChatOpen(true);
    setRealtimeStatus(message);
    setThinking(false);
    const bubble = document.createElement('div');
    bubble.className = 'chat-message assistant is-error';
    bubble.textContent = message;
    chatMessages.append(bubble);
    scrollMessages();
  }, { signal: pageEvents.signal });

  let voiceOptions = [];

  const syncVoiceButtons = () => {
    const state = voiceStore.getState();
    voiceRow.querySelectorAll('[data-voice-key]').forEach((button) => {
      const option = voiceOptions.find((item) => item.key === button.dataset.voiceKey);
      const active = option
        ? (option.profileId
          ? Boolean(state.voiceProfileId) && state.voiceProfileId === option.profileId
          : !state.voiceProfileId && state.voiceLocale === option.locale && option.key === (option.locale === 'pt-PT' ? 'system' : option.key))
        : false;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    const profileName = state.voiceProfileName && state.voiceProfileId ? state.voiceProfileName : '';
    rootElement.querySelector('[data-active-voice-engine]').textContent = profileName
      ? `VOZ CLONADA: ${profileName}`
      : `VOZ SISTEMA (${String(state.voiceLocale || 'pt-PT').toUpperCase()})`;
  };

  const renderVoiceOptions = (profiles = []) => {
    voiceOptions = [
      { key: 'system', label: 'Sistema PT', short: 'PT', title: 'Voz do sistema • pt-PT', locale: 'pt-PT', profileId: null },
      { key: 'pt-pt', label: 'Português PT', short: 'PT', title: 'Priorizar pt-PT', locale: 'pt-PT', profileId: null },
      { key: 'pt-br', label: 'Português BR', short: 'BR', title: 'Priorizar pt-BR', locale: 'pt-BR', profileId: null },
      { key: 'pt-ao', label: 'Português AO', short: 'AO', title: 'Priorizar pt-AO', locale: 'pt-AO', profileId: null },
      ...profiles.slice(0, 4).map((profile) => ({
        key: `clone-${profile.id}`,
        label: profile.name || 'Voz clonada',
        short: 'CR',
        title: profile.name || 'Voz clonada CRIZA',
        locale: 'pt-PT',
        profileId: profile.id,
      })),
    ].slice(0, 5);

    voiceRow.innerHTML = voiceOptions.map((option) => `
      <button type="button" class="voice-avatar" data-voice-key="${escapeHtml(option.key)}" title="${escapeHtml(option.title)}" aria-label="${escapeHtml(option.title)}">
        <span>${escapeHtml(option.short)}</span>
      </button>`).join('');

    voiceRow.querySelectorAll('[data-voice-key]').forEach((button) => {
      button.addEventListener('click', () => {
        const option = voiceOptions.find((item) => item.key === button.dataset.voiceKey);
        if (!option) return;
        if (option.profileId) {
          voiceStore.setVoiceProfile({ id: option.profileId, name: option.label });
        } else {
          voiceStore.setVoiceProfile(null);
          voiceStore.setVoiceLocale(option.locale);
        }
        syncVoiceButtons();
      });
    });
    syncVoiceButtons();
  };

  renderVoiceOptions();
  getVoiceProfiles().then((data) => renderVoiceOptions(data.profiles || [])).catch(() => {});

  const unsubscribeVoiceUi = voiceStore.subscribe((state) => {
    voiceFallback.textContent = state.voiceFallbackNotice || '';
    syncVoiceButtons();
    const listening = [VoiceStates.LISTENING, VoiceStates.WAKE_DETECTED].includes(state.status);
    liveCapsule.classList.toggle('is-live', listening);
    const transcript = String(state.transcript || '').trim();
    if (listening) liveText.textContent = transcript || 'Fale agora... estou a ouvir';
    else if (state.status === VoiceStates.THINKING) liveText.textContent = 'A processar com o Master Agent...';
    else if (state.status === VoiceStates.SPEAKING) liveText.textContent = transcript || 'A responder...';
    else liveText.textContent = 'Fale agora... estou a ouvir';
  });

  const updateAgentMeta = () => {
    const value = agentSelect.value;
    const option = AGENT_OPTIONS.find((item) => item.value === value);
    const icon = value ? (AGENT_ICONS[value] || '✚') : '✦';
    agentIcon.textContent = icon;
    chatAvatarMark.textContent = icon;
    agentDisplay.textContent = option?.label || 'Master Agent';
    agentSpecialty.textContent = value
      ? (AGENT_SPECIALTIES[value] || 'Especialista activo')
      : 'Equipa completa • 12 especialistas';
  };

  const initialAgent = getSelectedAgent();
  if (initialAgent) agentSelect.value = initialAgent;
  updateAgentMeta();

  agentSelect.addEventListener('change', () => {
    if (agentSelect.value) setSelectedAgent(agentSelect.value);
    else clearSelectedAgent();
    updateAgentMeta();
  });

  const updateAgentLabel = (agentName) => {
    rootElement.querySelector('.hud-tm b')?.replaceChildren(document.createTextNode(String(agentName).toUpperCase()));
  };

  const speak = (text) => {
    if (!canSpeak(text) || !voiceStore.getState().ttsEnabled) {
      voiceStore.setStatus(VoiceStates.IDLE);
      return;
    }
    voiceStore.setStatus(VoiceStates.SPEAKING);
    voiceEngine.speak(text);
  };

  const fileInput = rootElement.querySelector('[data-image-input]');
  const pdfInput = rootElement.querySelector('[data-pdf-input]');
  const preview = rootElement.querySelector('[data-image-preview]');
  const previewThumb = rootElement.querySelector('[data-preview-thumb]');
  const previewName = rootElement.querySelector('[data-preview-name]');
  let selectedImage = null;
  let previewUrl = null;

  const clearImage = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    selectedImage = null;
    fileInput.value = '';
    preview.hidden = true;
  };

  const selectImage = (file) => {
    if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      voiceStore.setError(new Error('Formato de imagem não suportado. Use JPEG, PNG ou WebP.'));
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      voiceStore.setError(new Error('A imagem excede o limite máximo de 8 MB.'));
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    selectedImage = file;
    previewUrl = URL.createObjectURL(file);
    previewThumb.src = previewUrl;
    previewName.textContent = file.name || 'imagem-colada.png';
    preview.hidden = false;
  };

  fileInput.addEventListener('change', () => selectImage(fileInput.files?.[0]));
  rootElement.querySelector('[data-remove-image]').addEventListener('click', clearImage);

  messageInput.addEventListener('paste', (event) => {
    const imageItem = Array.from(event.clipboardData?.items || []).find((item) => item.type?.startsWith('image/'));
    if (!imageItem) return;
    event.preventDefault();
    const file = imageItem.getAsFile();
    if (file) selectImage(file);
  });

  pdfInput.addEventListener('change', async () => {
    const file = pdfInput.files?.[0];
    pdfInput.value = '';
    if (!file) return;
    const agentName = agentSelect.value || 'global';
    appendUserNote(`Carreguei o PDF ${file.name} para treino RAG.`);
    startThinking('A extrair e indexar o PDF na base RAG...');
    try {
      const result = await ingestPdf({
        agentName,
        file,
        onProgress: ({ percent, label }) => setThinking(true, [`${label || 'A indexar conhecimento'} (${percent}%)`]),
      });
      setThinking(false);
      const chunks = Number(result?.chunks) || 0;
      const target = agentName === 'global' ? 'base global' : agentLabel(agentName);
      appendAssistantMessage(chatMessages, {
        agentName: 'CRIZA RAG',
        text: `PDF indexado com sucesso: ${chunks} ${chunks === 1 ? 'bloco adicionado' : 'blocos adicionados'} à ${target}. O conhecimento já está disponível para o ${agentName === 'global' ? 'Master Agent' : 'especialista'}.`,
        disclaimer: '',
        knowledgeSources: [],
        uiActions: [],
        feedback: null,
      });
      scrollMessages();
    } catch (error) {
      setThinking(false);
      const bubble = document.createElement('div');
      bubble.className = 'chat-message assistant is-error';
      bubble.textContent = error?.message || 'Não foi possível indexar o PDF.';
      chatMessages.append(bubble);
      scrollMessages();
    }
  });

  const plusToggle = rootElement.querySelector('[data-plus-toggle]');
  const plusMenu = rootElement.querySelector('[data-plus-menu]');
  const setPlusOpen = (open) => {
    plusMenu.hidden = !open;
    plusToggle.setAttribute('aria-expanded', String(Boolean(open)));
  };

  plusToggle.addEventListener('click', () => setPlusOpen(plusMenu.hidden));
  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('.assistant-plus')) setPlusOpen(false);
  }, { signal: pageEvents.signal });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      setPlusOpen(false);
      setTechOpen(false);
    }
  }, { signal: pageEvents.signal });

  rootElement.querySelectorAll('[data-plus-action]').forEach((button) => {
    button.addEventListener('click', () => {
      const action = button.dataset.plusAction;
      setPlusOpen(false);
      if (action === 'image') {
        fileInput.click();
      } else if (action === 'pdf') {
        pdfInput.click();
      } else if (action === 'organ') {
        const focus = consumeLabFocus();
        insertAtCursor(focus
          ? `Explique ${focus.label} (${focus.target}) e mostre a estrutura no Laboratório 3D. `
          : 'Mostre no Laboratório 3D: ');
      } else if (action === 'case') {
        insertAtCursor(CASE_TEMPLATE);
      }
    });
  });

  messageInput.addEventListener('input', resizeComposer);
  messageInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    if (typeof composer.requestSubmit === 'function') composer.requestSubmit();
    else composer.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });

  composer.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = messageInput.value.trim();
    if (!text && !selectedImage) return;

    setChatOpen(true);
    const userMessage = document.createElement('div');
    userMessage.className = 'chat-message user';

    if (selectedImage && previewUrl) {
      const thumb = document.createElement('img');
      thumb.className = 'chat-image-thumbnail';
      thumb.src = previewUrl;
      thumb.alt = 'Imagem enviada';
      userMessage.append(thumb);
    }
    if (text) {
      const textNode = document.createElement('span');
      textNode.textContent = text;
      userMessage.append(textNode);
    }
    chatMessages.append(userMessage);
    if (text) touchConversation(sessionId, text);
    updateChatHeader();
    renderSessions();
    conversationStore.addMessage('user', text || 'Análise de imagem médica');
    messageInput.value = '';
    resizeComposer();
    scrollMessages();

    const sentImage = selectedImage;
    clearImage();
    voiceStore.setStatus(VoiceStates.THINKING);
    startThinking(sentImage ? 'A analisar imagem médica...' : 'Master Agent a planear a resposta...');

    try {
      if (sentImage) {
        const result = await sendImageMessage({
          file: sentImage,
          message: text || 'Analise esta imagem para estudo.',
          conversationId: 'criza-assistant',
          communicationStyle: 'didactic',
        });
        const metadata = result.metadata || {};
        const agentName = metadata.agent_name || 'Master Agent';
        const agentResponse = String(result.response || '');
        updateAgentLabel(agentName);
        appendAssistantMessage(chatMessages, {
          agentName,
          text: agentResponse,
          disclaimer: metadata.disclaimer || metadata.limitations || '',
          knowledgeSources: [],
          feedback: {
            sessionId: 'criza-assistant',
            agentName: agentSelect.value || 'global',
            userQuery: text || 'Análise de imagem médica',
            agentResponse,
          },
        });
        conversationStore.addMessage('assistant', result.response);
        setThinking(false);
        scrollMessages();
        speak(result.response);
      } else {
        setRealtimeStatus('Master Agent a coordenar...');
        const result = await askMultiAgentRealtime({
          query: text,
          sessionId,
          targetAgent: agentSelect.value || null,
          context: {},
          onProgress: handleProgress,
        });
        setRealtimeStatus('');
        setThinking(false);
        appendAgentResult(result, text);
      }
    } catch (error) {
      setRealtimeStatus('');
      setThinking(false);
      const assistantMessage = document.createElement('div');
      assistantMessage.className = 'chat-message assistant is-error';
      assistantMessage.textContent = error?.message
        || 'Não foi possível completar o pedido. Confirme que o FastAPI está disponível em http://localhost:8000.';
      chatMessages.append(assistantMessage);
      voiceStore.setError(error);
      scrollMessages();
    }
  });

  resizeComposer();
  const pendingPrompt = consumePrompt();
  if (pendingPrompt) {
    messageInput.value = pendingPrompt;
    resizeComposer();
    composer.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }

  rootElement._crizaAbortAssistant = () => {
    pageEvents.abort();
    unsubscribeVoiceUi();
    disposeVoice?.();
  };
}
