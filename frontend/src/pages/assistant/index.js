import './assistant.css';
import { API_BASE_URL } from '../../config/env.js';
import { renderVoiceCore } from '../../components/voice-core/VoiceCore.js';
import { sendImageMessage } from '../../services/api/chatService.js';
import { getVoiceProfiles } from '../../services/api/voiceProfileService.js';
import { voiceStore, VoiceStates } from '../../stores/voice/voiceStore.js';
import { authStore } from '../../stores/auth/authStore.js';
import { getDisplayName } from '../../services/api/authService.js';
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
  removeConversation,
  touchConversation,
} from '../../stores/session/conversationIndexStore.js';
import { ingestPdf, sendAgentFeedback } from '../../services/trainingApi.js';
import { consumePrompt } from '../../stores/session/handoffStore.js';
import { consumeLabFocus, setLabFocus } from '../../stores/lab/labFocusStore.js';
import {
  AGENT_OPTIONS,
  MASTER_AGENT_LABEL,
  MASTER_AGENT_SHORT,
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

function resolveGreetingName() {
  return getDisplayName();
}

const CONVERSATIONS_KEY = 'criza.assistant.conversations';

function renameConversation(id, title) {
  const nextTitle = String(title || '').trim();
  if (!nextTitle) return false;
  try {
    const items = listConversations().map((item) => (
      item.id === id ? { ...item, title: nextTitle, updatedAt: Date.now() } : item
    ));
    localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(items));
    return true;
  } catch (_) {
    return false;
  }
}

function feedbackAgentFor(result, outputs, selectedAgent) {
  if (VALID_FEEDBACK_AGENTS.includes(selectedAgent)) return selectedAgent;
  if (VALID_FEEDBACK_AGENTS.includes(result?.agent)) return result.agent;
  for (const key of Object.keys(outputs || {})) {
    if (VALID_FEEDBACK_AGENTS.includes(key)) return key;
  }
  return 'global';
}

const THUMB_UP_PATH = 'M7 10v10H4V10h3Zm3 0 4-7c1.1 0 2 .9 2 2 0 .4-.1.8-.3 1.1L14 9h5c1.1 0 2 .9 2 2l-1.4 7c-.2 1-1 1.7-2 1.7H10V10Z';
const THUMB_DOWN_PATH = 'M7 14V4H4v10h3Zm3 0 4 7c1.1 0 2-.9 2-2 0-.4-.1-.8-.3-1.1L14 15h5c1.1 0 2-.9 2-2l-1.4-7c-.2-1-1-1.7-2-1.7H10V14Z';

function makeIconButton(className, label, path) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.title = label;
  button.setAttribute('aria-label', label);
  button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
  return button;
}

function attachFeedbackControls(element, feedback) {
  const actions = document.createElement('div');
  actions.className = 'feedback-actions';

  const like = makeIconButton('feedback-icon feedback-like', 'Resposta útil', THUMB_UP_PATH);
  const dislike = makeIconButton('feedback-icon feedback-dislike', 'Corrigir resposta', THUMB_DOWN_PATH);
  const status = document.createElement('span');
  status.className = 'feedback-status';
  actions.append(like, dislike, status);
  element.append(actions);

  let resolved = false;
  let correctionBox = null;

  const markResolved = (message, className) => {
    resolved = true;
    like.disabled = true;
    dislike.disabled = true;
    element.classList.add(className);
    status.textContent = message;
    correctionBox?.remove();
    correctionBox = null;
  };

  const submitFeedback = async (rating, correctedResponse) => {
    if (resolved) return;
    like.disabled = true;
    dislike.disabled = true;
    status.textContent = 'A registar…';
    try {
      await sendAgentFeedback({
        sessionId: feedback.sessionId,
        agentName: feedback.agentName,
        userQuery: feedback.userQuery,
        agentResponse: feedback.agentResponse,
        rating,
        correctedResponse,
      });
      markResolved('Registado', rating > 0 ? 'is-approved' : 'is-corrected');
    } catch (error) {
      like.disabled = false;
      dislike.disabled = false;
      status.textContent = error?.message || 'Falha ao registar.';
    }
  };

  like.addEventListener('click', () => submitFeedback(1, null));

  dislike.addEventListener('click', () => {
    if (resolved || correctionBox) return;
    dislike.disabled = true;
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
      dislike.disabled = false;
      status.textContent = '';
    });
  });
}

const typewriterFrames = new Set();

function cancelTypewriters() {
  typewriterFrames.forEach((frame) => cancelAnimationFrame(frame));
  typewriterFrames.clear();
}

function typewriteText(element, text, onDone) {
  const fullText = String(text || '');
  if (!fullText || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    element.innerHTML = renderMarkdown(fullText);
    onDone?.();
    return () => {};
  }
  let start = 0;
  let shown = 0;
  let frame = 0;
  let cancelled = false;
  const stop = () => {
    cancelled = true;
    if (frame) cancelAnimationFrame(frame);
    typewriterFrames.delete(frame);
  };
  const step = (now) => {
    typewriterFrames.delete(frame);
    if (cancelled || !element.isConnected) return;
    if (!start) start = now;
    const target = Math.min(fullText.length, Math.floor((now - start) / 12));
    if (target !== shown) {
      shown = target;
      element.textContent = fullText.slice(0, shown);
    }
    if (shown < fullText.length) {
      frame = requestAnimationFrame(step);
      typewriterFrames.add(frame);
    } else {
      element.innerHTML = renderMarkdown(fullText);
      onDone?.();
    }
  };
  frame = requestAnimationFrame(step);
  typewriterFrames.add(frame);
  return stop;
}

function appendAssistantMessage(messages, { agentName, text, disclaimer, badge, knowledgeSources = [], uiActions = [], feedback = null, animate = false, onTypeStart = null, onTypeDone = null }) {
  const assistantMessage = document.createElement('div');
  assistantMessage.className = 'chat-message assistant';

  const header = document.createElement('strong');
  header.textContent = agentName;
  const body = document.createElement('div');
  body.className = 'chat-markdown';
  if (animate) {
    const stop = typewriteText(body, text, () => onTypeDone?.());
    onTypeStart?.(stop);
  } else {
    body.innerHTML = renderMarkdown(text);
  }
  assistantMessage.append(header, body);

  if (disclaimer) {
    const small = document.createElement('small');
    small.textContent = disclaimer;
    assistantMessage.append(small);
  }

  const sources = uniqueStrings(knowledgeSources);
  if (sources.length) {
    const sourcesElement = document.createElement('div');
    sourcesElement.className = 'source-list';
    sourcesElement.title = sources.join(', ');
    const sourcesLabel = document.createElement('span');
    sourcesLabel.textContent = `Fontes: ${sources.length} referência${sources.length === 1 ? '' : 's'}`;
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

  appendAnatomyCard(assistantMessage, uiActions);

  const actions = document.createElement('div');
  actions.className = 'assistant-actions';
  attachMessageActions(actions, text);
  if (actions.childElementCount) assistantMessage.append(actions);

  if (feedback) attachFeedbackControls(assistantMessage, feedback);

  messages.append(assistantMessage);
  return assistantMessage;
}

function attachMessageActions(container, text) {
  const cleanText = String(text || '').trim();
  if (!cleanText) return;

  if (canSpeak(cleanText)) {
    const listen = makeIconButton(
      'message-icon listen-button',
      'Ouvir resposta',
      'M4 9h4l5-4v14l-5-4H4V9Zm13-1c1.2 1 2 2.5 2 4s-.8 3-2 4',
    );
    listen.addEventListener('click', async () => {
      if (!('speechSynthesis' in window)) {
        listen.title = 'Voz não suportada';
        listen.disabled = true;
        return;
      }
      let started = false;
      const unsubscribe = voiceStore.subscribe((state) => {
        if (started && state.status !== VoiceStates.SPEAKING) {
          listen.title = 'Ouvir resposta';
          listen.classList.remove('is-active');
          started = false;
          unsubscribe();
        }
      });
      const reset = () => {
        if (!started) return;
        listen.title = 'Ouvir resposta';
        listen.classList.remove('is-active');
        started = false;
        unsubscribe();
      };
      try {
        voiceStore.setStatus(VoiceStates.SPEAKING);
        listen.title = 'A ouvir…';
        listen.classList.add('is-active');
        started = true;
        await voiceEngine.speak(cleanText);
        if (voiceStore.getState().status !== VoiceStates.SPEAKING) reset();
      } catch (error) {
        listen.title = 'Falha ao reproduzir';
        voiceStore.setError(error);
        started = false;
        unsubscribe();
      }
    });
    container.append(listen);
  }

  const copy = makeIconButton(
    'message-icon copy-button',
    'Copiar resposta',
    'M9 9h10v11H9V9Zm-4 6H4V4h11v3',
  );
  copy.addEventListener('click', async () => {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(cleanText);
      else {
        const helper = document.createElement('textarea');
        helper.value = cleanText;
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.append(helper);
        helper.select();
        document.execCommand('copy');
        helper.remove();
      }
      copy.title = 'Copiado!';
      copy.classList.add('is-copied');
      window.setTimeout(() => {
        copy.title = 'Copiar resposta';
        copy.classList.remove('is-copied');
      }, 1400);
    } catch (_) {
      copy.title = 'Não foi possível copiar';
    }
  });
  container.append(copy);
}

function appendAnatomyCard(container, actions) {
  actions.filter((action) => action?.type === 'focus_organ').forEach((action) => {
    const target = String(action?.target || '').trim();
    const label = String(action?.label || target).trim();
    if (!target || !label) return;

    const card = document.createElement('div');
    card.className = 'anatomy-card';
    card.innerHTML = `
      <span class="anatomy-card__visual" aria-hidden="true">
        <svg viewBox="0 0 64 64"><path d="M32 6c-7 0-11 5-11 11 0 4 2 6 2 9-6 2-10 7-10 14 0 9 7 16 19 18 12-2 19-9 19-18 0-7-4-12-10-14 0-3 2-5 2-9 0-6-4-11-11-11Z"/><path d="M32 17v32M22 30h20"/></svg>
      </span>
      <span class="anatomy-card__info"><small>Strutura anatómica</small><strong>${escapeHtml(label)}</strong></span>
      <button type="button" class="anatomy-card__button">Ver Detalhes <span aria-hidden="true">→</span></button>`;
    card.querySelector('.anatomy-card__button').addEventListener('click', () => {
      setLabFocus({ target, label });
      const router = window.criza?.router;
      if (router && typeof router.navigate === 'function') router.navigate('/laboratory');
      else window.location.href = '/laboratory';
    });
    container.append(card);
  });
}

export default function renderAssistant(rootElement) {
  rootElement._crizaAbortAssistant?.();

  rootElement.innerHTML = `
    <div class="page assistant-page voice-page criza-assistant" data-view="welcome">
      <section class="assistant-welcome" data-welcome aria-labelledby="assistant-welcome-title">
        <div class="criza-brand-lockup criza-brand-lockup--lg assistant-welcome__brand">
          <img class="criza-brand-lockup__img" src="/criza-logo.png" alt="Logótipo CRIZA AI" />
          <h1 class="assistant-welcome__title" id="assistant-welcome-title">CRIZA <span>AI</span></h1>
        </div>
        <p class="assistant-welcome__tagline">Seu Assistente de Estudo em Medicina</p>
        <div class="assistant-welcome__prompt">
          <h2>Como prefere interagir com o Assistente?</h2>
          <p>Escolha o modo de consulta ideal para este momento.</p>
        </div>
        <div class="assistant-welcome__cards">
          <article class="welcome-card welcome-card--voice">
            <span class="welcome-card__icon" aria-hidden="true"><svg viewBox="0 0 32 32"><rect x="12" y="5" width="8" height="14" rx="4"/><path d="M8 15a8 8 0 0 0 16 0M16 23v4M11 27h10"/></svg></span>
            <h3>Conversar por Voz</h3>
            <p>Diálogo natural por áudio com transcrição ao vivo e respostas faladas.</p>
            <button type="button" class="welcome-card__cta" data-start-mode="voice">Iniciar por Voz <span aria-hidden="true">→</span></button>
          </article>
          <article class="welcome-card welcome-card--text">
            <span class="welcome-card__icon" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M5 7h22v15H15l-6 5v-5H5Z"/><path d="M11 13h10M11 17h7"/></svg></span>
            <h3>Conversar por Texto</h3>
            <p>Escreva dúvidas médicas, anexe imagens/PDFs e explore respostas.</p>
            <button type="button" class="welcome-card__cta" data-start-mode="text">Iniciar por Texto <span aria-hidden="true">→</span></button>
          </article>
        </div>
      </section>

      <div class="assistant-workspace" data-workspace hidden>
        <button type="button" class="assistant-topbar-tab" data-topbar-tab hidden aria-label="Mostrar barra de controlos">Mostrar controlos <span aria-hidden="true">▲</span></button>
        <header class="assistant-topbar">
          <div class="assistant-topbar__tools">
            <button type="button" class="assistant-tool" data-new-chat title="Nova conversa">+ Nova</button>
            <button type="button" class="assistant-tool" data-sessions-toggle aria-expanded="false" title="Histórico e vozes">Conversas &amp; Voz</button>
          </div>
          <div class="assistant-topbar__modes" role="group" aria-label="Modo de interacção">
            <button type="button" class="assistant-mode-btn" data-view-mode="voice" aria-pressed="false">Voz</button>
            <button type="button" class="assistant-mode-btn" data-view-mode="text" aria-pressed="false">Texto</button>
            <button type="button" class="assistant-mode-btn" data-view-mode="split" aria-pressed="false">Dividido</button>
          </div>
          <div class="assistant-topbar__side">
            <button type="button" class="assistant-switch" data-change-mode>Trocar modo</button>
            <button type="button" class="assistant-topbar__collapse" data-topbar-toggle aria-expanded="true" title="Recolher barra" aria-label="Recolher barra">▲</button>
          </div>
          <div class="assistant-popover assistant-sessions" data-sessions-panel hidden>
            <div class="assistant-popover__section">
              <span class="assistant-popover__label">Perfis de Voz</span>
              <div class="voice-profile-grid" data-voice-row></div>
              <strong class="voice-avatars__engine" data-active-voice-engine>Voz do sistema (pt-PT)</strong>
            </div>
            <div class="assistant-popover__section">
              <span class="assistant-popover__label">Histórico de Conversas</span>
              <div class="chat-session-list" data-session-list></div>
            </div>
            <div class="assistant-popover__section assistant-popover__details">
              <span class="chat-avatar" aria-hidden="true"><span data-chat-avatar-mark>✦</span></span>
              <div class="assistant-detail-popover__info">
                <small>Conversa de texto</small>
                <strong><span data-agent-icon>✦</span> <span data-agent-display>${MASTER_AGENT_SHORT}</span></strong>
                <small data-agent-specialty>Equipa completa • 12 especialistas</small>
              </div>
            </div>
          </div>
        </header>

        <main class="assistant-stage">
          <section class="assistant-pane assistant-pane--voice" data-pane="voice" aria-label="Assistente de Voz">
            <span class="assistant-pane__label">Assistente de Voz</span>
            <div class="voice-hud-shell" id="voice-core-mount"></div>
            <div class="voice-stage__overlay">
              <p class="voice-stage__status" data-voice-status>Estou a ouvir...</p>
              <p class="voice-stage__transcript" data-voice-transcript hidden></p>
              <p class="voice-stage__legend">Fale agora, ou use o chat de texto se preferir</p>
              <button type="button" class="voice-stage__chat" data-open-chat>Abrir Chat de Texto <span aria-hidden="true">→</span></button>
            </div>
          </section>
          <section class="assistant-pane assistant-pane--text" data-pane="text" aria-label="Chat Clínico">
            <span class="assistant-pane__label">Chat Clínico</span>
            <aside class="card chat-panel">
              <header class="chat-fixed-header">
                <div class="chat-header-title">
                  <strong data-chat-name title="Duplo clique para renomear">Nova conversa</strong>
                  <button type="button" class="chat-rename-button" data-rename-chat title="Renomear conversa" aria-label="Renomear conversa">✎</button>
                </div>
              </header>
              <div class="chat-body chat-messages-area">
                <div class="chat-messages"></div>
                <div class="text-hero" data-text-hero>
                  <div class="criza-brand-lockup criza-brand-lockup--sm text-hero__brand">
                    <img class="criza-brand-lockup__img" src="/criza-logo.png" alt="Logótipo CRIZA AI" />
                    <span class="criza-brand-lockup__name">CRIZA <span>AI</span></span>
                  </div>
                  <h1 class="text-hero__greeting">Olá, <span data-greeting-name>${escapeHtml(resolveGreetingName())}</span>!</h1>
                  <p class="text-hero__subtitle">O seu copiloto inteligente para estudar medicina, explorar o corpo humano em 3D, discutir casos clínicos e acelerar a sua investigação.</p>
                  <div class="text-hero__composer" data-composer-slot></div>
                  <div class="text-hero__suggestions" aria-label="Sugestões rápidas">
                    <button type="button" class="suggestion-pill" data-suggestion="Explique a fisiologia cardíaca e o ciclo cardíaco de forma simples.">Fisiologia Cardíaca</button>
                    <button type="button" class="suggestion-pill" data-suggestion="Faça um resumo científico sobre os principais mecanismos de ação dos antibióticos beta-lactâmicos.">Resumo Científico</button>
                    <button type="button" class="suggestion-pill" data-suggestion="Apresente um caso clínico de dor torácica e ajude-me a construir o diagnóstico diferencial.">Caso Clínico</button>
                    <button type="button" class="suggestion-pill" data-suggestion="Crie um quiz de anatomia sobre o coração com 5 perguntas e respostas.">Quiz de Anatomia</button>
                  </div>
                </div>
              </div>
              <div class="realtime-status" data-realtime-status hidden></div>
            </aside>
          </section>
        </main>

        <div class="assistant-composer-dock composer-wrapper" data-composer-dock>
          <form class="chat-form assistant-composer" data-composer>
            <div class="image-preview" data-image-preview hidden>
              <img data-preview-thumb alt="Pré-visualização da imagem" />
              <span data-preview-name></span>
              <button type="button" data-remove-image aria-label="Remover imagem">×</button>
            </div>
            <input type="file" accept="image/jpeg,image/png,image/webp" hidden data-image-input />
            <input type="file" accept=".pdf,application/pdf" hidden data-pdf-input />
            <textarea name="message" rows="2" placeholder="Digite sua mensagem..." aria-label="Mensagem"></textarea>
            <div class="assistant-composer__toolbar">
              <div class="assistant-composer__tools">
                <div class="assistant-plus">
                  <button type="button" class="assistant-plus__button" data-plus-toggle aria-expanded="false" aria-label="Opções de anexo">+</button>
                  <div class="assistant-plus__menu" data-plus-menu hidden>
                    <button type="button" data-plus-action="image"><span>▧</span> Anexar Imagem / Exame</button>
                    <button type="button" data-plus-action="pdf"><span>▤</span> Carregar PDF Clínico</button>
                    <button type="button" data-plus-action="organ"><span>◈</span> Importar Estrutura 3D</button>
                    <button type="button" data-plus-action="case"><span>✚</span> Colar Caso Clínico Estruturado</button>
                  </div>
                </div>
                <button type="button" class="assistant-mic" data-mic-toggle aria-label="Alternar microfone" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6"/></svg></button>
                <div class="agent-picker" data-agent-picker>
                  <button type="button" class="agent-picker__trigger" data-agent-trigger aria-expanded="false" aria-label="Escolher especialista">
                    <span class="agent-picker__icon" data-agent-trigger-icon>✦</span>
                    <span class="agent-picker__label" data-agent-trigger-label>${MASTER_AGENT_LABEL}</span>
                    <span class="agent-picker__chevron" aria-hidden="true">⌃</span>
                  </button>
                  <div class="agent-picker__menu" data-agent-menu hidden>
                    <input type="search" class="agent-picker__search" data-agent-search placeholder="Pesquisar especialista..." aria-label="Pesquisar especialista" />
                    <div class="agent-picker__list" data-agent-list></div>
                  </div>
                  <select class="assistant-composer__agent" data-agent-select aria-label="Especialista" hidden>
                    <option value="">${MASTER_AGENT_LABEL}</option>
                    ${AGENT_OPTIONS.map((option) => `<option value="${option.value}">${option.label}</option>`).join('')}
                  </select>
                </div>
              </div>
              <button class="assistant-send" type="submit" data-send-button aria-label="Enviar mensagem">Enviar <span aria-hidden="true">→</span></button>
            </div>
            <div class="assistant-composer__hint" hidden><span data-voice-fallback></span></div>
          </form>
        </div>
      </div>
    </div>`;

  const pageEvents = new AbortController();
  const page = rootElement.querySelector('.assistant-page');
  const welcome = rootElement.querySelector('[data-welcome]');
  const workspace = rootElement.querySelector('[data-workspace]');
  const composer = rootElement.querySelector('[data-composer]');
  const messageInput = composer.elements.message;
  const chatMessages = rootElement.querySelector('.chat-messages');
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
  const voiceFallback = rootElement.querySelector('[data-voice-fallback]');
  const voiceStatus = rootElement.querySelector('[data-voice-status]');
  const voiceTranscript = rootElement.querySelector('[data-voice-transcript]');
  const micButton = rootElement.querySelector('[data-mic-toggle]');
  const heroSlot = rootElement.querySelector('[data-composer-slot]');
  const composerDock = rootElement.querySelector('[data-composer-dock]');
  const greetingName = rootElement.querySelector('[data-greeting-name]');
  const sendButton = rootElement.querySelector('[data-send-button]');
  const topbar = rootElement.querySelector('.assistant-topbar');
  const topbarToggle = rootElement.querySelector('[data-topbar-toggle]');
  const topbarTab = rootElement.querySelector('[data-topbar-tab]');
  const renameChatButton = rootElement.querySelector('[data-rename-chat]');
  const agentTrigger = rootElement.querySelector('[data-agent-trigger]');
  const agentTriggerLabel = rootElement.querySelector('[data-agent-trigger-label]');
  const agentTriggerIcon = rootElement.querySelector('[data-agent-trigger-icon]');
  const agentMenu = rootElement.querySelector('[data-agent-menu]');
  const agentSearch = rootElement.querySelector('[data-agent-search]');
  const agentList = rootElement.querySelector('[data-agent-list]');

  const disposeVoice = renderVoiceCore(rootElement.querySelector('#voice-core-mount'));

  const viewButtons = [...rootElement.querySelectorAll('[data-view-mode]')];
  let currentView = 'welcome';

  const isEmptyConversation = () => chatMessages.childElementCount === 0;

  const syncEmptyState = () => {
    const showHero = currentView === 'text' && isEmptyConversation();
    page.dataset.empty = String(showHero);
    if (showHero) heroSlot.append(composer);
    else composerDock.append(composer);
    resizeComposer();
  };

  greetingName.textContent = resolveGreetingName();

  let topbarCollapsed = false;
  const setTopbarCollapsed = (collapsed) => {
    topbarCollapsed = Boolean(collapsed);
    page.dataset.topbarCollapsed = String(topbarCollapsed);
    topbarTab.hidden = !topbarCollapsed;
    topbarToggle.textContent = topbarCollapsed ? '▼' : '▲';
    topbarToggle.title = topbarCollapsed ? 'Expandir barra' : 'Recolher barra';
    topbarToggle.setAttribute('aria-expanded', String(!topbarCollapsed));
    if (topbarCollapsed) sessionsPanel.hidden = true;
  };
  topbarToggle.addEventListener('click', () => setTopbarCollapsed(!topbarCollapsed));
  topbarTab.addEventListener('click', () => setTopbarCollapsed(false));

  const syncVoiceUi = (state) => {
    const listening = [VoiceStates.LISTENING, VoiceStates.WAKE_DETECTED].includes(state.status);
    micButton.classList.toggle('is-active', listening);
    micButton.setAttribute('aria-pressed', String(listening));
    if (listening) voiceStatus.textContent = 'Estou a ouvir...';
    else if (state.status === VoiceStates.THINKING) voiceStatus.textContent = 'A pensar...';
    else if (state.status === VoiceStates.SPEAKING) voiceStatus.textContent = 'A responder...';
    else voiceStatus.textContent = 'Pronta para ouvir';
    voiceTranscript.textContent = listening ? String(state.transcript || '') : '';
    voiceTranscript.hidden = !voiceTranscript.textContent;
  };

  const setView = (mode, { listen = false } = {}) => {
    if (!['welcome', 'voice', 'text', 'split'].includes(mode)) return;
    currentView = mode;
    page.dataset.view = mode;
    welcome.hidden = mode !== 'welcome';
    workspace.hidden = mode === 'welcome';
    viewButtons.forEach((button) => {
      const active = button.dataset.viewMode === mode;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    window.dispatchEvent(new CustomEvent('criza:assistant-chat-state', {
      detail: { open: mode === 'text' || mode === 'split' },
    }));
    if (mode === 'welcome') {
      voiceEngine.stopListening();
      return;
    }
    if (mode !== 'text' && listen) Promise.resolve(voiceEngine.startListening()).catch(() => {});
    syncEmptyState();
    if (mode === 'text') messageInput.focus();
  };

  const ensureActiveView = (mode = 'text') => {
    if (currentView === 'welcome') setView(mode);
  };

  rootElement.querySelectorAll('[data-start-mode]').forEach((button) => {
    button.addEventListener('click', () => {
      const mode = button.dataset.startMode === 'voice' ? 'voice' : 'text';
      setView(mode, { listen: mode === 'voice' });
    });
  });
  viewButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const mode = button.dataset.viewMode;
      setView(mode, { listen: mode !== 'text' });
    });
  });
  rootElement.querySelectorAll('[data-suggestion]').forEach((button) => {
    button.addEventListener('click', () => {
      messageInput.value = button.dataset.suggestion;
      resizeComposer();
      if (typeof composer.requestSubmit === 'function') composer.requestSubmit();
      else composer.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
  });
  rootElement.querySelector('[data-change-mode]').addEventListener('click', () => setView('welcome'));
  rootElement.querySelector('[data-open-chat]').addEventListener('click', () => setView('split'));
  micButton.addEventListener('click', () => {
    const status = voiceStore.getState().status;
    if (status === VoiceStates.SPEAKING) voiceEngine.interruptAndListen();
    else if ([VoiceStates.LISTENING, VoiceStates.WAKE_DETECTED].includes(status)) voiceEngine.stopListening();
    else Promise.resolve(voiceEngine.startListening()).catch(() => {});
  });
  window.addEventListener('criza:assistant-chat-toggle', () => setView('text'), { signal: pageEvents.signal });

  const setRealtimeStatus = (message) => {
    realtimeStatus.textContent = message || '';
    realtimeStatus.hidden = !message;
  };

  let typingBubble = null;
  const setTyping = (active) => {
    if (active) {
      if (typingBubble) return;
      typingBubble = document.createElement('div');
      typingBubble.className = 'chat-message assistant typing-indicator';
      typingBubble.setAttribute('role', 'status');
      typingBubble.setAttribute('aria-label', 'A preparar resposta');
      typingBubble.innerHTML = '<span class="typing-dot">•</span><span class="typing-dot">•</span><span class="typing-dot">•</span>';
      chatMessages.append(typingBubble);
      scrollMessages();
      return;
    }
    typingBubble?.remove();
    typingBubble = null;
  };

  let isBusy = false;
  let isCancelled = false;
  let isTypingResponse = false;
  let requestController = null;
  let cancelTyping = null;

  const setBusy = (busy) => {
    isBusy = Boolean(busy);
    sendButton.classList.toggle('is-cancelling', isBusy);
    sendButton.title = isBusy ? 'Cancelar resposta' : 'Enviar mensagem';
    sendButton.setAttribute('aria-label', isBusy ? 'Cancelar resposta' : 'Enviar mensagem');
    sendButton.innerHTML = isBusy
      ? '<span class="stop-icon" aria-hidden="true">■</span> Parar'
      : 'Enviar <span aria-hidden="true">→</span>';
  };

  const appendCancelledNote = (message) => {
    const note = document.createElement('div');
    note.className = 'chat-message assistant cancelled-note';
    note.textContent = message;
    chatMessages.append(note);
    scrollMessages();
  };

  const finishResponse = () => {
    if (isCancelled) return;
    setBusy(false);
    requestController = null;
  };

  const cancelCurrentResponse = () => {
    if (!isBusy) return;
    isCancelled = true;
    requestController?.abort();
    requestController = null;
    cancelTyping?.();
    cancelTyping = null;
    setTyping(false);
    setRealtimeStatus('');
    if (isTypingResponse && chatMessages.lastElementChild?.classList.contains('assistant')) {
      const mark = document.createElement('span');
      mark.className = 'interrupted-mark';
      mark.textContent = ' [interrompido]';
      chatMessages.lastElementChild.querySelector('.chat-markdown')?.append(mark);
    } else {
      appendCancelledNote('Resposta cancelada pelo utilizador.');
    }
    isTypingResponse = false;
    setBusy(false);
    voiceStore.setStatus(VoiceStates.IDLE);
  };

  const scrollMessages = () => {
    chatMessages.scrollTop = chatMessages.scrollHeight;
  };

  const resizeComposer = () => {
    messageInput.style.height = 'auto';
    messageInput.style.height = `${Math.min(120, Math.max(38, messageInput.scrollHeight))}px`;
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
    syncEmptyState();
  };

  let sessionId = resolveSessionId();
  let historyToken = 0;

  const updateChatHeader = () => {
    const active = listConversations().find((item) => item.id === sessionId);
    chatName.textContent = active?.title || 'Nova conversa';
  };

  const startHeaderRename = () => {
    if (chatName.parentElement.querySelector('.chat-rename-input')) return;
    const current = chatName.textContent.trim() || 'Nova conversa';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'chat-rename-input';
    input.value = current;
    input.setAttribute('aria-label', 'Novo título da conversa');
    chatName.hidden = true;
    chatName.parentElement.insertBefore(input, renameChatButton);
    input.focus();
    input.select();
    let done = false;
    const commit = () => {
      if (done) return;
      done = true;
      const next = input.value.trim();
      if (next) {
        renameConversation(sessionId, next);
        chatName.textContent = next;
        renderSessions();
      }
      input.remove();
      chatName.hidden = false;
    };
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') { event.preventDefault(); commit(); }
      if (event.key === 'Escape') { done = true; input.remove(); chatName.hidden = false; }
    });
    input.addEventListener('blur', commit, { once: true });
  };

  renameChatButton.addEventListener('click', startHeaderRename);
  chatName.addEventListener('dblclick', startHeaderRename);

  const renameItemInline = (item, id, currentTitle) => {
    const text = item.querySelector('.chat-session-item__text');
    if (!text) return;
    text.innerHTML = `<input class="chat-session-item__input" type="text" value="${escapeHtml(currentTitle)}" aria-label="Novo título da conversa" />`;
    const input = text.querySelector('input');
    input.focus();
    input.select();
    let done = false;
    const commit = () => {
      if (done) return;
      done = true;
      const next = input.value.trim();
      if (next && next !== currentTitle) {
        renameConversation(id, next);
        updateChatHeader();
      }
      renderSessions();
    };
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') { event.preventDefault(); commit(); }
      if (event.key === 'Escape') { done = true; renderSessions(); }
    });
    input.addEventListener('blur', commit, { once: true });
  };

  const deleteSession = async (id) => {
    removeConversation(id);
    try { await clearSessionHistory(id); } catch (_) {}
    if (id === sessionId) {
      sessionId = createSessionId();
      storeSessionId(sessionId);
      chatMessages.innerHTML = '';
      setRealtimeStatus('');
      setTyping(false);
      syncEmptyState();
    }
    updateChatHeader();
    renderSessions();
  };

  const renderSessions = () => {
    const conversations = listConversations().slice(0, 30);
    const groups = [
      { label: 'Hoje', items: conversations.filter((item) => dayGroup(item.updatedAt) === 'Hoje') },
      { label: 'Anteriores', items: conversations.filter((item) => dayGroup(item.updatedAt) !== 'Hoje') },
    ];
    sessionListElement.innerHTML = groups.filter((group) => group.items.length).map((group) => `
      <div class="chat-session-group">
        <span class="chat-session-group__label">${group.label}</span>
        ${group.items.map((item) => `
          <div class="chat-session-item${item.id === sessionId ? ' is-active' : ''}">
            <button type="button" class="chat-session-item__open" data-session-open="${escapeHtml(item.id)}">
              <span class="chat-session-item__text"><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(formatSessionTime(item.updatedAt))}</small></span>
            </button>
            <button type="button" class="chat-session-item__action" data-session-rename="${escapeHtml(item.id)}" title="Renomear" aria-label="Renomear conversa">✎</button>
            <button type="button" class="chat-session-item__action" data-session-delete="${escapeHtml(item.id)}" title="Apagar" aria-label="Apagar conversa">🗑</button>
          </div>`).join('')}
      </div>`).join('') || '<p class="chat-session-empty">Sem conversas guardadas.</p>';

    sessionListElement.querySelectorAll('[data-session-open]').forEach((button) => {
      button.addEventListener('click', () => switchConversation(button.dataset.sessionOpen));
    });
    sessionListElement.querySelectorAll('[data-session-rename]').forEach((button) => {
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        const id = button.dataset.sessionRename;
        const item = listConversations().find((entry) => entry.id === id);
        renameItemInline(button.closest('.chat-session-item'), id, item?.title || 'Nova conversa');
      });
    });
    sessionListElement.querySelectorAll('[data-session-delete]').forEach((button) => {
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        deleteSession(button.dataset.sessionDelete);
      });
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
    syncEmptyState();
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
      ensureActiveView('text');
      return;
    }
    sessionId = id;
    storeSessionId(id);
    chatMessages.innerHTML = '';
    setRealtimeStatus('');
    setTyping(false);
    updateChatHeader();
    renderSessions();
    syncEmptyState();
    ensureActiveView('text');
    await loadConversation(id);
  }

  sessionsToggle.addEventListener('click', () => {
    const open = sessionsPanel.hidden;
    sessionsPanel.hidden = !open;
    sessionsToggle.setAttribute('aria-expanded', String(open));
    if (open) renderSessions();
  });

  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('[data-sessions-panel]') && !event.target.closest('[data-sessions-toggle]')) {
      sessionsPanel.hidden = true;
      sessionsToggle.setAttribute('aria-expanded', 'false');
    }
    if (!event.target.closest('[data-agent-picker]')) setAgentMenuOpen(false);
  }, { signal: pageEvents.signal });

  rootElement.querySelector('[data-new-chat]').addEventListener('click', async () => {
    try { await clearSessionHistory(sessionId); } catch (_) {}
    conversationStore.clear();
    sessionId = createSessionId();
    storeSessionId(sessionId);
    touchConversation(sessionId, 'Nova conversa');
    chatMessages.innerHTML = '';
    setRealtimeStatus('');
    setTyping(false);
    updateChatHeader();
    renderSessions();
    syncEmptyState();
    messageInput.focus();
  });

  touchConversation(sessionId);
  updateChatHeader();
  renderSessions();
  loadConversation(sessionId);

  const handleProgress = (event) => {
    if (!event || !['status', 'plan'].includes(event.type)) return;
    setTyping(true);
  };

  const appendAgentResult = (result, query, shouldSpeak = true) => {
    const outputs = result.agent_outputs || {};
    const specialists = Object.values(outputs)
      .map((output) => output?.display_name || output?.agent)
      .filter(Boolean);
    const isDirect = result.mode === 'direct';
    const agentName = isDirect
      ? (specialists[0] || result.agent || 'Especialista')
      : MASTER_AGENT_SHORT;

    updateAgentLabel(agentName);
    appendAssistantMessage(chatMessages, {
      agentName,
      text: result.response,
      disclaimer: '',
      uiActions: collectUiActions(result),
      badge: {
        label: isDirect
          ? `Especialidade: ${specialists.join(', ') || agentName}`
          : 'Equipa Clínica CRIZA',
        validation: [
          ...(result.validation_notes || []),
          !isDirect && specialists.length ? `Especialistas: ${specialists.join(', ')}` : '',
        ].filter(Boolean).join(' '),
      },
      knowledgeSources: collectKnowledgeSources(result),
      feedback: {
        sessionId: result.session_id || sessionId,
        agentName: feedbackAgentFor(result, outputs, agentSelect.value),
        userQuery: query,
        agentResponse: String(result.response || ''),
      },
      animate: true,
      onTypeStart: (stop) => { cancelTyping = stop; isTypingResponse = true; },
      onTypeDone: () => { cancelTyping = null; isTypingResponse = false; finishResponse(); },
    });
    conversationStore.addMessage('assistant', result.response);
    scrollMessages();
    if (shouldSpeak) speak(result.response);
  };

  window.addEventListener('criza:voice-user-message', (event) => {
    const text = String(event.detail?.text || '').trim();
    if (!text) return;
    ensureActiveView('split');
    appendUserNote(text);
    conversationStore.addMessage('user', text);
    setTyping(true);
  }, { signal: pageEvents.signal });

  window.addEventListener('criza:voice-progress', (event) => {
    ensureActiveView('split');
    handleProgress(event.detail);
  }, { signal: pageEvents.signal });

  window.addEventListener('criza:voice-result', (event) => {
    ensureActiveView('split');
    setRealtimeStatus('');
    setTyping(false);
    const { result, query } = event.detail || {};
    if (!result) return;
    appendAgentResult(result, query || '', false);
  }, { signal: pageEvents.signal });

  window.addEventListener('criza:voice-error', (event) => {
    const message = String(event.detail?.message || 'Não foi possível completar o pedido por voz.');
    ensureActiveView('split');
    setRealtimeStatus(message);
    setTyping(false);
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
      ? `Voz clonada: ${profileName}`
      : `Voz do sistema (${String(state.voiceLocale || 'pt-PT')})`;
  };

  const renderVoiceOptions = (profiles = []) => {
    voiceOptions = [
      { key: 'system', label: 'Sistema', short: 'PT', title: 'Voz do sistema • pt-PT', locale: 'pt-PT', profileId: null },
      { key: 'pt-pt', label: 'Português', short: 'PT', title: 'Priorizar pt-PT', locale: 'pt-PT', profileId: null },
      { key: 'pt-br', label: 'Brasil', short: 'BR', title: 'Priorizar pt-BR', locale: 'pt-BR', profileId: null },
      { key: 'pt-ao', label: 'Angola', short: 'AO', title: 'Priorizar pt-AO', locale: 'pt-AO', profileId: null },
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
      <button type="button" class="voice-profile${option.profileId ? ' is-clone' : ''}" data-voice-key="${escapeHtml(option.key)}" title="${escapeHtml(option.title)}" aria-label="${escapeHtml(option.title)}">
        <span class="voice-profile__circle"><span>${escapeHtml(option.short)}</span></span>
        <span class="voice-profile__name">${escapeHtml(option.label)}</span>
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
    syncVoiceUi(state);
  });
  syncVoiceUi(voiceStore.getState());

  const updateAgentMeta = () => {
    const value = agentSelect.value;
    const option = AGENT_OPTIONS.find((item) => item.value === value);
    const icon = value ? (AGENT_ICONS[value] || '✚') : '✦';
    agentIcon.textContent = icon;
    chatAvatarMark.textContent = icon;
    agentDisplay.textContent = option?.label || MASTER_AGENT_SHORT;
    agentSpecialty.textContent = value
      ? (AGENT_SPECIALTIES[value] || 'Especialista activo')
      : 'Equipa completa • 12 especialistas';
    agentTriggerIcon.textContent = icon;
    agentTriggerLabel.textContent = option?.label || MASTER_AGENT_LABEL;
  };

  const renderAgentOptions = (filter = '') => {
    const options = [
      { value: '', label: MASTER_AGENT_LABEL, description: 'Coordena os 12 especialistas', icon: '✦' },
      ...AGENT_OPTIONS.map((option) => ({
        ...option,
        description: AGENT_SPECIALTIES[option.value] || 'Especialista clínico',
        icon: AGENT_ICONS[option.value] || '✚',
      })),
    ];
    const term = String(filter || '').trim().toLowerCase();
    const visible = options.filter((option) => (
      !term || `${option.label} ${option.description}`.toLowerCase().includes(term)
    ));
    agentList.innerHTML = visible.length
      ? visible.map((option) => `
          <button type="button" class="agent-picker__option${option.value === agentSelect.value ? ' is-active' : ''}" data-agent-value="${escapeHtml(option.value)}">
            <span class="agent-picker__option-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><text x="12" y="16" text-anchor="middle">${escapeHtml(option.icon)}</text></svg></span>
            <span class="agent-picker__option-text"><strong>${escapeHtml(option.label)}</strong><small>${escapeHtml(option.description)}</small></span>
          </button>`).join('')
      : '<p class="agent-picker__empty">Sem especialistas para esta pesquisa.</p>';

    agentList.querySelectorAll('[data-agent-value]').forEach((button) => {
      button.addEventListener('click', () => {
        agentSelect.value = button.dataset.agentValue;
        agentSelect.dispatchEvent(new Event('change', { bubbles: true }));
        setAgentMenuOpen(false);
      });
    });
  };

  const setAgentMenuOpen = (open) => {
    agentMenu.hidden = !open;
    agentTrigger.setAttribute('aria-expanded', String(Boolean(open)));
    if (open) {
      agentSearch.value = '';
      renderAgentOptions();
      agentSearch.focus();
    }
  };

  agentTrigger.addEventListener('click', () => setAgentMenuOpen(agentMenu.hidden));
  agentSearch.addEventListener('input', () => renderAgentOptions(agentSearch.value));

  const initialAgent = getSelectedAgent();
  if (initialAgent) agentSelect.value = initialAgent;
  updateAgentMeta();

  agentSelect.addEventListener('change', () => {
    if (agentSelect.value) setSelectedAgent(agentSelect.value);
    else clearSelectedAgent();
    updateAgentMeta();
    renderAgentOptions(agentSearch.value);
  });

  const updateAgentLabel = (agentName) => {
    agentDisplay.replaceChildren(document.createTextNode(String(agentName)));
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
    appendUserNote(`Carreguei o PDF ${file.name} para a base de conhecimento.`);
    setTyping(true);
    try {
      const result = await ingestPdf({
        agentName,
        file,
        onProgress: () => setTyping(true),
      });
      setTyping(false);
      const chunks = Number(result?.chunks) || 0;
      const target = agentName === 'global' ? 'base global' : agentLabel(agentName);
      appendAssistantMessage(chatMessages, {
        agentName: 'CRIZA',
        text: `PDF indexado com sucesso: ${chunks} ${chunks === 1 ? 'bloco adicionado' : 'blocos adicionados'} à ${target}. O conhecimento já está disponível para o ${agentName === 'global' ? MASTER_AGENT_SHORT : 'especialista'}.`,
        disclaimer: '',
        knowledgeSources: [],
        uiActions: [],
        feedback: null,
      });
      scrollMessages();
    } catch (error) {
      setTyping(false);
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
      setAgentMenuOpen(false);
      sessionsPanel.hidden = true;
      sessionsToggle.setAttribute('aria-expanded', 'false');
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
    if (isBusy) {
      cancelCurrentResponse();
      return;
    }
    const text = messageInput.value.trim();
    if (!text && !selectedImage) return;

    ensureActiveView('text');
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
    syncEmptyState();

    const sentImage = selectedImage;
    clearImage();
    isCancelled = false;
    requestController = new AbortController();
    setBusy(true);
    voiceStore.setStatus(VoiceStates.THINKING);
    setTyping(true);

    try {
      if (sentImage) {
        const result = await sendImageMessage({
          file: sentImage,
          message: text || 'Analise esta imagem para estudo.',
          conversationId: 'criza-assistant',
          communicationStyle: 'didactic',
          signal: requestController.signal,
        });
        if (isCancelled) return;
        const metadata = result.metadata || {};
        const agentName = metadata.agent_name || MASTER_AGENT_SHORT;
        const agentResponse = String(result.response || '');
        updateAgentLabel(agentName);
        setTyping(false);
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
          animate: true,
          onTypeStart: (stop) => { cancelTyping = stop; isTypingResponse = true; },
          onTypeDone: () => { cancelTyping = null; isTypingResponse = false; finishResponse(); },
        });
        conversationStore.addMessage('assistant', result.response);
        scrollMessages();
        speak(result.response);
      } else {
        const result = await askMultiAgentRealtime({
          query: text,
          sessionId,
          targetAgent: agentSelect.value || null,
          context: {},
          onProgress: handleProgress,
          signal: requestController.signal,
        });
        if (isCancelled) return;
        setRealtimeStatus('');
        setTyping(false);
        appendAgentResult(result, text);
      }
    } catch (error) {
      if (isCancelled) return;
      setBusy(false);
      requestController = null;
      setRealtimeStatus('');
      setTyping(false);
      const assistantMessage = document.createElement('div');
      assistantMessage.className = 'chat-message assistant is-error';
      assistantMessage.textContent = error?.message
        || `Não foi possível completar o pedido. Confirme que o FastAPI está disponível em ${API_BASE_URL}.`;
      chatMessages.append(assistantMessage);
      voiceStore.setError(error);
      scrollMessages();
    }
  });

  resizeComposer();
  setBusy(false);
  syncEmptyState();
  const pendingPrompt = consumePrompt();
  if (pendingPrompt) {
    setView('text');
    messageInput.value = pendingPrompt;
    resizeComposer();
    composer.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  } else if (getSelectedAgent()) {
    setView('text');
  }

  rootElement._crizaAbortAssistant = () => {
    pageEvents.abort();
    unsubscribeVoiceUi();
    cancelTypewriters();
    disposeVoice?.();
  };
}
