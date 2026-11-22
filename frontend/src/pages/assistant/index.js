import { renderVoiceCore } from '../../components/voice-core/VoiceCore.js';
import { sendChatMessage, sendImageMessage } from '../../services/api/chatService.js';
import { getHealth } from '../../services/api/agentService.js';
import { getVoiceProfiles } from '../../services/api/voiceProfileService.js';
import { voiceStore, VoiceStates } from '../../stores/voice/voiceStore.js';
import { conversationStore } from '../../stores/conversation/conversationStore.js';
import { voiceEngine } from '../../services/voice/voiceEngine.js';

export default function renderAssistant(rootElement) {
  rootElement.innerHTML = `
    <div class="page assistant-page voice-page">
      <div class="voice-hud-shell" id="voice-core-mount"></div>
      <aside class="card chat-panel hud-chat-drawer" aria-label="Chat de texto">
        <header><h2>CONVERSATION // TEXT</h2><button type="button" data-close-chat aria-label="Fechar chat">×</button></header>
        <div class="voice-profile-selector"><label>Voz activa<select data-assistant-voice><option value="">Voz do sistema</option></select></label><strong data-active-voice-engine>VOZ SISTEMA (FALLBACK)</strong><small data-voice-fallback></small></div>
        <div class="chat-messages"><div class="chat-message assistant">CRIZA core ready. Introduza uma instrução médica ou clínica.</div></div>
        <div class="image-preview" data-image-preview hidden>
          <img data-preview-thumb alt="Pré-visualização da imagem" />
          <span data-preview-name></span>
          <button type="button" data-remove-image aria-label="Remover imagem">×</button>
        </div>
        <form class="chat-form">
          <button class="image-attach-button" type="button" data-attach-image aria-label="Anexar imagem" title="Anexar imagem">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h2l1.2-1.5h4.6L15.5 5h2A2.5 2.5 0 0 1 20 7.5v9A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5v-9Z"/><circle cx="12" cy="12" r="3.2"/></svg>
          </button>
          <input type="file" accept="image/jpeg,image/png,image/webp" hidden data-image-input />
          <input name="message" aria-label="Mensagem" placeholder="Escreva uma mensagem…" />
          <button class="button button-accent" type="submit">SEND</button>
        </form>
      </aside>
    </div>`;

  renderVoiceCore(rootElement.querySelector('#voice-core-mount'));

  getHealth().then(() => {
    const status = rootElement.querySelector('.hud-tl');
    if (status) status.querySelector('b')?.replaceChildren(document.createTextNode('● CRIZA // ONLINE'));
  }).catch(() => {
    const status = rootElement.querySelector('.hud-tl');
    if (status) status.querySelector('b')?.replaceChildren(document.createTextNode('● CRIZA // OFFLINE'));
  });

  const drawer = rootElement.querySelector('.hud-chat-drawer');
  rootElement.querySelector('[data-close-chat]').addEventListener('click', () => drawer.classList.remove('is-drawer-open'));

  const voiceSelect = rootElement.querySelector('[data-assistant-voice]');
  const fallbackNotice = rootElement.querySelector('[data-voice-fallback]');
  const activeEngine = rootElement.querySelector('[data-active-voice-engine]');

  getVoiceProfiles().then((data) => {
    data.profiles.forEach((profile) => {
      const option = document.createElement('option');
      option.value = profile.id;
      option.textContent = `${profile.name} — Angolan Portuguese`;
      voiceSelect.append(option);
    });
  }).catch(() => {});

  voiceSelect.addEventListener('change', () => {
    const selected = voiceSelect.selectedOptions[0];
    if (voiceSelect.value) {
      voiceStore.setVoiceProfile({ id: voiceSelect.value, name: selected.textContent });
      activeEngine.textContent = `VOZ CLONADA: ${selected.textContent}`;
    } else {
      voiceStore.setVoiceProfile(null);
      activeEngine.textContent = 'VOZ SISTEMA (FALLBACK)';
    }
  });

  voiceStore.subscribe((state) => {
    fallbackNotice.textContent = state.voiceFallbackNotice || '';
    if (state.voiceProfileId) activeEngine.textContent = `VOZ CLONADA: ${state.voiceProfileName}`;
    else activeEngine.textContent = 'VOZ SISTEMA (FALLBACK)';
  });

  const fileInput = rootElement.querySelector('[data-image-input]');
  const preview = rootElement.querySelector('[data-image-preview]');
  const previewThumb = rootElement.querySelector('[data-preview-thumb]');
  const previewName = rootElement.querySelector('[data-preview-name]');
  let selectedImage = null;
  let previewUrl = null;

  const clearImage = () => {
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

  rootElement.querySelector('[data-attach-image]').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => selectImage(fileInput.files?.[0]));
  rootElement.querySelector('[data-remove-image]').addEventListener('click', clearImage);

  const messageInput = rootElement.querySelector('[name="message"]');
  messageInput.addEventListener('paste', (event) => {
    const imageItem = Array.from(event.clipboardData?.items || []).find((item) => item.type?.startsWith('image/'));
    if (!imageItem) return;
    event.preventDefault();
    const file = imageItem.getAsFile();
    if (file) selectImage(file);
  });

  rootElement.querySelector('.chat-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = event.currentTarget.elements.message;
    const text = input.value.trim();
    if (!text && !selectedImage) return;

    const messages = rootElement.querySelector('.chat-messages');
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
    messages.append(userMessage);
    conversationStore.addMessage('user', text || 'Análise de imagem médica');
    input.value = '';

    const sentImage = selectedImage;
    clearImage();
    voiceStore.setStatus(VoiceStates.THINKING);

    try {
      const result = sentImage
        ? await sendImageMessage({ file: sentImage, message: text || 'Analise esta imagem para estudo.', conversationId: 'criza-assistant', communicationStyle: 'didactic' })
        : await sendChatMessage(text, 'criza-assistant');
      const metadata = result.metadata || {};
      const detail = {
        text: result.response,
        agentName: metadata.agent_name || 'Master Agent',
        sources: metadata.sources || [],
        disclaimer: metadata.disclaimer || metadata.limitations,
      };

      rootElement.querySelector('.hud-tm b')?.replaceChildren(document.createTextNode(detail.agentName.toUpperCase()));
      const assistantMessage = document.createElement('div');
      assistantMessage.className = 'chat-message assistant';
      assistantMessage.innerHTML = `<strong>${detail.agentName}</strong><p>${detail.text}</p><small>${detail.disclaimer}</small>`;
      messages.append(assistantMessage);
      conversationStore.addMessage('assistant', detail.text);

      voiceStore.setStatus(VoiceStates.SPEAKING);
      if (voiceStore.getState().ttsEnabled) voiceEngine.speak(detail.text);
      else voiceStore.setStatus(VoiceStates.IDLE);
    } catch (error) {
      const assistantMessage = document.createElement('div');
      assistantMessage.className = 'chat-message assistant';
      assistantMessage.textContent = 'Não foi possível completar a análise. Verifique o ficheiro e confirme que o FastAPI está disponível em http://127.0.0.1:8000.';
      messages.append(assistantMessage);
      voiceStore.setError(error);
    }
  });
}
