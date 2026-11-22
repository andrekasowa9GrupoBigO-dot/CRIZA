import { cloneVoiceProfile, getVoiceProfiles, deleteVoiceProfile } from '../../services/api/voiceProfileService.js';
import { voiceStore } from '../../stores/voice/voiceStore.js';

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
    <section class="page settings-page">
      <header class="page-header"><div><p class="eyebrow">Preferências</p><h1>Configurações e perfil</h1></div></header>
      <article class="card voice-profile-panel" id="voice-cloning-panel">
        <header><p class="eyebrow">AUDIO PROFILE</p><h2>Clonagem de Voz Personalizada (Português Angolano)</h2></header>
        <form class="voice-profile-form">
          <label>Nome do Perfil Vocal<input name="voiceName" required maxlength="80" placeholder="Voz Tutor Angola" /></label>
          <label>Voice ID Manual (Opcional — ElevenLabs / Fish Audio)<input name="manualVoiceId" maxlength="120" placeholder="Cole aqui o Voice ID da sua conta" /></label>
          <div class="record-controls">
            <button type="button" class="button button-accent" data-record-sample>Gravar Amostra (20s)</button>
            <button type="button" class="button" data-stop-recording disabled>Parar Gravação</button>
            <strong data-record-counter>00:00 / 00:20</strong>
          </div>
          <audio data-record-preview controls hidden></audio>
          <label>Carregar Ficheiro de Áudio (.wav, .mp3, .webm, .ogg)<input name="voiceFile" type="file" accept=".wav,.mp3,.webm,.ogg,audio/wav,audio/mpeg,audio/webm,audio/ogg" /></label>
          <label class="consent-check"><input name="consent" type="checkbox" required /><span>Confirmo que tenho autorização explícita desta pessoa para utilizar a sua voz.</span></label>
          <button class="button button-accent" type="submit">Guardar e Clonar Voz</button>
          <p class="voice-form-result" data-voice-result aria-live="polite"></p>
        </form>
        <div class="profile-list-section"><h3>Perfis Disponíveis</h3><div class="profile-list" data-profile-list></div></div>
      </article>
    </section>`;

  const form = rootElement.querySelector('.voice-profile-form');
  const result = rootElement.querySelector('[data-voice-result]');
  const list = rootElement.querySelector('[data-profile-list]');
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

  async function loadProfiles() {
    try {
      const data = await getVoiceProfiles();
      list.innerHTML = '';
      if (!data.profiles?.length) {
        list.innerHTML = '<p>Nenhum perfil vocal guardado.</p>';
        return;
      }
      data.profiles.forEach((profile) => {
        const card = document.createElement('article');
        card.className = 'profile-card';
        card.innerHTML = `
          <div>
            <b>${profile.name}</b>
            <small>${profile.accent || 'Português Angolano'} · ${profile.status}</small>
            ${profile.provider_message ? `<small class="provider-message">${profile.provider_message}</small>` : ''}
          </div>
          <div class="profile-actions">
            <button type="button" class="button" data-profile-id="${profile.id}">Activar no Assistente</button>
            <button type="button" class="button delete-profile" data-delete-profile-id="${profile.id}">Eliminar</button>
          </div>`;
        list.append(card);
      });
      list.querySelectorAll('[data-profile-id]').forEach((button) => {
        button.addEventListener('click', () => {
          const profile = data.profiles.find((item) => item.id === button.dataset.profileId);
          voiceStore.setVoiceProfile(profile);
          result.textContent = `Voz activa: ${profile.name}`;
        });
      });

      list.querySelectorAll('[data-delete-profile-id]').forEach((button) => {
        button.addEventListener('click', async () => {
          try {
            await deleteVoiceProfile(button.dataset.deleteProfileId);
            if (voiceStore.getState().voiceProfileId === button.dataset.deleteProfileId) {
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
      list.innerHTML = `<p>${error.message}</p>`;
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
}