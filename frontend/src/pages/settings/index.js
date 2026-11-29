import './settings.css';
import { cloneVoiceProfile, getVoiceProfiles, deleteVoiceProfile } from '../../services/api/voiceProfileService.js';
import { getHealth } from '../../services/api/agentService.js';
import { voiceStore } from '../../stores/voice/voiceStore.js';

const ICONS = {
  ollama: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/>',
  api: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 2.5 15.3 0 18M12 3c-2.5 2.7-2.5 15.3 0 18"/>',
  voice: '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/>',
};

function icon(name) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function encodeWav(audioBuffer) {
  const channels = 1;
  const sampleRate = audioBuffer.sampleRate;
  const source = audioBuffer.getChannelData(0);
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const buffer = new ArrayBuffer(44 + source.length * blockAlign);
  const view = new DataView(buffer);

  const writeString = (offset, value) => {
    for (let index = 0; index < value.length; index += 1) view.setUint8(offset + index, value.charCodeAt(index));
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + source.length * blockAlign, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, source.length * blockAlign, true);

  let offset = 44;
  for (let index = 0; index < source.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, source[index]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }

  return new Blob([view], { type: 'audio/wav' });
}

async function convertWebmToWav(blob) {
  const context = new (window.AudioContext || window.webkitAudioContext)();
  const decoded = await context.decodeAudioData(await blob.arrayBuffer());
  const wav = encodeWav(decoded);
  await context.close().catch(() => {});
  return new File([wav], 'criza-voice-sample.wav', { type: 'audio/wav' });
}

export default function renderSettings(rootElement) {
  rootElement.innerHTML = `
    <section class="page criza-settings">
      <header class="criza-settings__hero">
        <div class="criza-settings__hero-copy">
          <p class="criza-settings__eyebrow">CRIZA AI // CONFIGURAÇÕES</p>
          <h1>Configurações e perfil</h1>
          <p class="criza-settings__lead">Personalize a voz do tutor, consulte as integrações e valide o estado do sistema em tempo real.</p>
        </div>
        <div class="criza-settings__status" data-settings-status>
          <span class="criza-settings__status-dot" aria-hidden="true"></span>
          <span data-settings-status-label>A verificar sistema…</span>
        </div>
      </header>

      <div class="criza-settings__grid">
        <article class="criza-settings__card criza-settings__card--voice" id="voice-cloning-panel">
          <header class="criza-settings__card-head">
            <div>
              <p class="criza-settings__eyebrow">AUDIO PROFILE</p>
              <h2>Clonagem de Voz Personalizada</h2>
              <p>Português Angolano · amostra de 20 segundos</p>
            </div>
            <span class="criza-settings__tag">ELEVENLABS / FISH AUDIO</span>
          </header>

          <form class="voice-profile-form">
            <div class="criza-settings__fields">
              <label class="criza-settings__field">
                <span>Nome do Perfil Vocal</span>
                <input name="voiceName" required maxlength="80" placeholder="Voz Tutor Angola" />
              </label>
              <label class="criza-settings__field">
                <span>Voice ID Manual (Opcional)</span>
                <input name="manualVoiceId" maxlength="120" placeholder="Cole aqui o Voice ID da sua conta" />
                <small>ElevenLabs / Fish Audio — dispensa gravação.</small>
              </label>
            </div>

            <div class="criza-settings__record">
              <div class="record-controls">
                <button type="button" class="button button-accent" data-record-sample>Gravar Amostra (20s)</button>
                <button type="button" class="button" data-stop-recording disabled>Parar Gravação</button>
                <strong data-record-counter>00:00 / 00:20</strong>
              </div>
              <audio data-record-preview controls hidden></audio>
            </div>

            <label class="criza-settings__field">
              <span>Carregar Ficheiro de Áudio</span>
              <input name="voiceFile" type="file" accept=".wav,.mp3,.webm,.ogg,audio/wav,audio/mpeg,audio/webm,audio/ogg" />
              <small>.wav, .mp3, .webm ou .ogg</small>
            </label>

            <label class="consent-check">
              <input name="consent" type="checkbox" required />
              <span>Confirmo que tenho autorização explícita desta pessoa para utilizar a sua voz.</span>
            </label>

            <button class="button button-accent criza-settings__submit" type="submit">Guardar e Clonar Voz</button>
            <p class="voice-form-result" data-voice-result aria-live="polite"></p>
          </form>

          <div class="profile-list-section">
            <div class="criza-settings__section-head">
              <h3>Perfis Disponíveis</h3>
              <span data-profile-count>—</span>
            </div>
            <div class="profile-list" data-profile-list></div>
          </div>
        </article>

        <aside class="criza-settings__side">
          <article class="criza-settings__card criza-settings__card--integrations" id="integrations-panel">
            <header class="criza-settings__card-head">
              <div>
                <p class="criza-settings__eyebrow">CONECTIVIDADE</p>
                <h2>Integrações</h2>
              </div>
            </header>
            <div class="integration-list">
              <div class="integration-row">
                <span class="integration-row__icon">${icon('ollama')}</span>
                <div><strong>Ollama</strong><small>Modelo local, chat e embeddings</small></div>
                <span class="integration-row__status" data-integration-ollama>A VERIFICAR</span>
              </div>
              <div class="integration-row">
                <span class="integration-row__icon">${icon('api')}</span>
                <div><strong>APIs médicas</strong><small>Web research e serviços auxiliares</small></div>
                <span class="integration-row__status is-online">DISPONÍVEL</span>
              </div>
              <div class="integration-row">
                <span class="integration-row__icon">${icon('voice')}</span>
                <div><strong>Voz</strong><small>Perfis clonados e síntese por navegador</small></div>
                <span class="integration-row__status">CONFIGURÁVEL ACIMA</span>
              </div>
            </div>
          </article>

          <article class="criza-settings__card criza-settings__card--system">
            <header class="criza-settings__card-head">
              <div>
                <p class="criza-settings__eyebrow">SISTEMA</p>
                <h2>Estado do motor</h2>
              </div>
            </header>
            <div class="criza-settings__system">
              <div><span>Modelo activo</span><strong data-system-model>—</strong></div>
              <div><span>Fornecedor</span><strong data-system-provider>—</strong></div>
              <div><span>Versão da app</span><strong data-system-version>—</strong></div>
            </div>
            <p class="criza-settings__hint" data-system-hint>A contactar o backend FastAPI…</p>
          </article>
        </aside>
      </div>
    </section>`;

  const form = rootElement.querySelector('.voice-profile-form');
  const result = rootElement.querySelector('[data-voice-result]');
  const list = rootElement.querySelector('[data-profile-list]');
  const profileCount = rootElement.querySelector('[data-profile-count]');
  const recordButton = rootElement.querySelector('[data-record-sample]');
  const stopButton = rootElement.querySelector('[data-stop-recording]');
  const counter = rootElement.querySelector('[data-record-counter]');
  const preview = rootElement.querySelector('[data-record-preview]');

  let recordedBlob = null;
  let recorder = null;
  let mediaStream = null;
  let seconds = 0;
  let timer = null;

  function formatSeconds(value) {
    return `00:${String(value).padStart(2, '0')}`;
  }

  function stopRecording() {
    if (recorder?.state === 'recording') recorder.stop();
  }

  async function loadHealth() {
    const status = rootElement.querySelector('[data-settings-status]');
    const statusLabel = rootElement.querySelector('[data-settings-status-label]');
    const ollama = rootElement.querySelector('[data-integration-ollama]');
    const modelEl = rootElement.querySelector('[data-system-model]');
    const providerEl = rootElement.querySelector('[data-system-provider]');
    const versionEl = rootElement.querySelector('[data-system-version]');
    const hintEl = rootElement.querySelector('[data-system-hint]');

    try {
      const health = await getHealth();
      const model = health?.model || {};
      const provider = String(model.provider || 'desconhecido');
      const modelStatus = String(model.status || 'unknown');
      const ollamaOnline = provider === 'ollama' && modelStatus === 'available';

      status?.classList.add('is-online');
      if (statusLabel) statusLabel.textContent = 'Sistema operacional';
      if (ollama) {
        ollama.textContent = ollamaOnline ? 'ONLINE' : provider === 'ollama' ? 'FALLBACK' : 'EM ESPERA';
        ollama.classList.toggle('is-online', ollamaOnline);
        ollama.classList.toggle('is-offline', !ollamaOnline && provider === 'ollama');
      }
      if (modelEl) modelEl.textContent = String(model.model || '—');
      if (providerEl) providerEl.textContent = provider.toUpperCase();
      if (versionEl) versionEl.textContent = `v${health?.version || '—'}`;
      if (hintEl) {
        hintEl.textContent = model.configure
          ? `Configurar: ${model.configure}`
          : 'Todos os serviços essenciais respondem.';
      }
    } catch (_) {
      status?.classList.add('is-offline');
      if (statusLabel) statusLabel.textContent = 'Backend offline';
      if (ollama) {
        ollama.textContent = 'OFFLINE';
        ollama.classList.remove('is-online');
        ollama.classList.add('is-offline');
      }
      if (hintEl) hintEl.textContent = 'Não foi possível contactar o backend FastAPI.';
    }
  }

  async function loadProfiles() {
    try {
      const data = await getVoiceProfiles();
      list.innerHTML = '';
      const profiles = Array.isArray(data.profiles) ? data.profiles : [];
      if (profileCount) profileCount.textContent = `${profiles.length} ${profiles.length === 1 ? 'perfil' : 'perfis'}`;
      if (!profiles.length) {
        list.innerHTML = '<p>Nenhum perfil vocal guardado.</p>';
        return;
      }
      profiles.forEach((profile) => {
        const card = document.createElement('article');
        card.className = 'profile-card';
        card.innerHTML = `
          <div>
            <b>${escapeHtml(profile.name)}</b>
            <small>${escapeHtml(profile.accent || 'Português Angolano')} · ${escapeHtml(profile.status)}</small>
            ${profile.provider_message ? `<small class="provider-message">${escapeHtml(profile.provider_message)}</small>` : ''}
          </div>
          <div class="profile-actions">
            <button type="button" class="button" data-profile-id="${escapeHtml(profile.id)}">Activar no Assistente</button>
            <button type="button" class="button delete-profile" data-delete-profile-id="${escapeHtml(profile.id)}">Eliminar</button>
          </div>`;
        list.append(card);
      });
      list.querySelectorAll('[data-profile-id]').forEach((button) => {
        button.addEventListener('click', () => {
          const profile = profiles.find((item) => String(item.id) === button.dataset.profileId);
          if (!profile) return;
          voiceStore.setVoiceProfile(profile);
          result.textContent = `Voz activa: ${profile.name}`;
        });
      });

      list.querySelectorAll('[data-delete-profile-id]').forEach((button) => {
        button.addEventListener('click', async () => {
          try {
            await deleteVoiceProfile(button.dataset.deleteProfileId);
            if (String(voiceStore.getState().voiceProfileId) === button.dataset.deleteProfileId) {
              voiceStore.setVoiceProfile(null);
            }
            result.textContent = 'Perfil eliminado.';
            await loadProfiles();
          } catch (error) {
            result.textContent = error.message;
          }
        });
      });
    } catch (error) {
      list.innerHTML = `<p>${escapeHtml(error.message)}</p>`;
      if (profileCount) profileCount.textContent = '—';
    }
  }

  recordButton.addEventListener('click', async () => {
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
      const chunks = [];
      recorder = new MediaRecorder(mediaStream);
      recorder.addEventListener('dataavailable', (event) => {
        if (event.data.size) chunks.push(event.data);
      });
      recorder.addEventListener('stop', () => {
        recordedBlob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        preview.src = URL.createObjectURL(recordedBlob);
        preview.hidden = false;
        mediaStream?.getTracks().forEach((track) => track.stop());
        clearInterval(timer);
        stopButton.disabled = true;
        recordButton.disabled = false;
        result.textContent = 'Amostra gravada e pronta para pré-escuta.';
      });

      seconds = 0;
      counter.textContent = '00:00 / 00:20';
      recorder.start();
      recordButton.disabled = true;
      stopButton.disabled = false;
      timer = window.setInterval(() => {
        seconds += 1;
        counter.textContent = `${formatSeconds(seconds)} / 00:20`;
        if (seconds >= 20) stopRecording();
      }, 1000);
    } catch (error) {
      result.textContent = 'Não foi possível iniciar o microfone. Verifique a permissão do navegador.';
    }
  });

  stopButton.addEventListener('click', stopRecording);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const name = data.get('voiceName')?.trim();
    const consentConfirmed = data.get('consent') === 'on';
    const uploadedFile = data.get('voiceFile');
    const manualVoiceId = data.get('manualVoiceId')?.trim() || null;

    if (!name || !consentConfirmed) {
      result.textContent = 'Preencha o nome e confirme o consentimento obrigatório.';
      return;
    }

    let file = uploadedFile instanceof File && uploadedFile.size > 0 ? uploadedFile : null;

    if (!manualVoiceId && !file && recordedBlob) {
      try {
        result.textContent = 'A converter a gravação para WAV PCM 16-bit…';
        file = await convertWebmToWav(recordedBlob);
      } catch (error) {
        result.textContent = 'Não foi possível converter a gravação para WAV.';
        return;
      }
    }

    if (!manualVoiceId && !file) {
      result.textContent = 'Selecione um ficheiro, grave uma amostra ou forneça um Voice ID manual.';
      return;
    }

    try {
      result.textContent = 'A guardar e registar o perfil vocal…';
      const saved = await cloneVoiceProfile({ file, name, consentConfirmed, manualVoiceId });
      voiceStore.setVoiceProfile(saved.profile);
      result.textContent = saved.profile.provider_message || 'Perfil guardado.';
      await loadProfiles();
    } catch (error) {
      result.textContent = error.message;
    }
  });

  loadProfiles();
  loadHealth();
}
