import { sendChatMessage } from '../api/chatService.js';
import { synthesizeVoice } from '../api/voiceProfileService.js';
import { VoiceStates, voiceStore } from '../../stores/voice/voiceStore.js';

class VoiceEngine {
  constructor() {
    this.audioContext = null;
    this.analyser = null;
    this.microphone = null;
    this.stream = null;
    this.levelFrame = null;
    this.recognition = null;
    this.isRecognizing = false;
    this.activeListening = false;
    this.pauseTimer = null;
    this.finalTranscript = '';
    this.conversationId = 'criza-assistant';
    this.clonedSource = null;
    this.currentSpokenText = '';
    this.speechQueue = [];
  }

  supported() {
    return Boolean(navigator.mediaDevices?.getUserMedia)
      && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)
      && 'speechSynthesis' in window;
  }

  createRecognition() {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) throw new Error('Reconhecimento de fala não é suportado neste navegador. Use Chrome ou Edge.');

    const recognition = new Recognition();
    recognition.lang = 'pt-PT';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => { this.isRecognizing = true; };

    recognition.onresult = (event) => {
      if (voiceStore.getState().status === VoiceStates.SPEAKING) return;

      let interim = '';
      let finalText = '';
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const text = event.results[index][0].transcript;
        if (event.results[index].isFinal) finalText += text;
        else interim += text;
      }

      if (finalText) this.finalTranscript = `${this.finalTranscript} ${finalText}`.trim();
      const combined = `${this.finalTranscript} ${interim}`.trim();
      voiceStore.setTranscript(combined);

      if (this.detectWakeWord(combined) && !this.activeListening) {
        this.finalTranscript = '';
        voiceStore.setStatus(VoiceStates.WAKE_DETECTED);
        this.playWakeTone();
        window.setTimeout(() => {
          this.finalTranscript = '';
          this.activeListening = true;
          voiceStore.setStatus(VoiceStates.LISTENING);
        }, 350);
        return;
      }

      if (this.activeListening) {
        clearTimeout(this.pauseTimer);
        this.pauseTimer = window.setTimeout(() => {
          const question = (this.finalTranscript || combined).trim();
          if (question) this.submitTranscribedMessage(question);
        }, 1200);
      }
    };

    recognition.onerror = (event) => {
      this.isRecognizing = false;
      if (event.error === 'aborted' || event.error === 'no-speech') return;
      if (event.error === 'not-allowed') {
        voiceStore.setError('Permissão do microfone negada pelo navegador.');
        voiceStore.setMicStatus('PERMISSION DENIED');
        return;
      }
      voiceStore.setError(`Erro de reconhecimento de fala: ${event.error}`);
    };

    recognition.onend = () => {
      this.isRecognizing = false;
      if (
        this.stream &&
        voiceStore.getState().status !== VoiceStates.SPEAKING &&
        (voiceStore.getState().wakeWordEnabled || this.activeListening)
      ) {
        this.safeStartRecognition();
      }
    };

    return recognition;
  }

  safeStartRecognition() {
    if (this.isRecognizing) return;
    if (voiceStore.getState().status === VoiceStates.SPEAKING) return;
    if (!this.recognition || !this.stream) return;
    try {
      this.recognition.start();
    } catch (_) {
      this.isRecognizing = false;
    }
  }

  safeStopRecognition() {
    if (!this.recognition) return;
    if (this.isRecognizing) {
      try { this.recognition.stop(); } catch (_) {}
    }
    this.isRecognizing = false;
  }

  detectWakeWord(text) {
    if (!voiceStore.getState().wakeWordEnabled) return false;
    const normalized = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return /(ola criza|ola, criza|criza)/.test(normalized);
  }

  async startListening() {
    if (voiceStore.getState().status === VoiceStates.SPEAKING) this.interruptAndListen();

    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Captura de microfone não suportada neste navegador.');

      if (!this.stream) {
        this.stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false,
        });
        this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        this.analyser = this.audioContext.createAnalyser();
        this.analyser.fftSize = 512;
        this.analyser.smoothingTimeConstant = 0.82;
        this.microphone = this.audioContext.createMediaStreamSource(this.stream);
        this.microphone.connect(this.analyser);
        this.measureAudioLevel();
        voiceStore.setMicStatus('MIC ACTIVE');
      }

      if (!this.recognition) this.recognition = this.createRecognition();
      this.finalTranscript = '';
      voiceStore.setTranscript('');
      this.activeListening = true;
      voiceStore.setStatus(VoiceStates.LISTENING);
      this.safeStartRecognition();
    } catch (error) {
      const denied = error?.name === 'NotAllowedError' || error?.name === 'SecurityError';
      voiceStore.setMicStatus(denied ? 'PERMISSION DENIED' : 'MUTED');
      voiceStore.setError(denied ? 'Permissão do microfone negada pelo navegador.' : error.message);
    }
  }

  measureAudioLevel() {
    const data = new Uint8Array(this.analyser.frequencyBinCount);
    const update = () => {
      this.analyser.getByteFrequencyData(data);
      let sum = 0;
      for (let index = 0; index < data.length; index += 1) sum += data[index] * data[index];
      const rms = Math.sqrt(sum / data.length) / 255;
      voiceStore.setAudioLevel(Math.min(1, rms * 2.8));
      this.levelFrame = requestAnimationFrame(update);
    };
    update();
  }

  stopListening() {
    clearTimeout(this.pauseTimer);
    this.activeListening = false;
    this.safeStopRecognition();
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    if (this.microphone) this.microphone.disconnect();
    this.microphone = null;
    if (this.audioContext) this.audioContext.close().catch(() => {});
    this.audioContext = null;
    if (this.levelFrame) cancelAnimationFrame(this.levelFrame);
    this.levelFrame = null;
    voiceStore.setAudioLevel(0);
    voiceStore.setMicStatus('MUTED');
    voiceStore.setStatus(VoiceStates.IDLE);
  }

  enableWakeWord(enabled) {
    voiceStore.setWakeWordEnabled(enabled);
    if (enabled && !this.stream) {
      this.startListening().then(() => {
        this.activeListening = false;
        voiceStore.setStatus(VoiceStates.IDLE);
      });
    } else if (!enabled) {
      this.stopListening();
    }
  }

  async submitTranscribedMessage(text) {
    clearTimeout(this.pauseTimer);
    this.safeStopRecognition();
    this.activeListening = false;
    this.finalTranscript = '';
    voiceStore.setStatus(VoiceStates.THINKING);

    try {
      const result = await sendChatMessage(text, this.conversationId);
      const metadata = result.metadata || {};
      window.dispatchEvent(new CustomEvent('criza:voice-response', { detail: {
        text: result.response,
        agentName: metadata.agent_name || 'Master Agent',
        sources: metadata.sources || [],
        disclaimer: metadata.disclaimer || metadata.limitations,
      } }));
      if (voiceStore.getState().ttsEnabled) await this.speak(result.response);
      else voiceStore.setStatus(VoiceStates.IDLE);
    } catch (error) {
      voiceStore.setError(error.message || 'Não foi possível enviar o pedido ao Master Agent.');
    }
  }

  async speak(text) {
    const cleanText = text.replace(/[*#>`_~-]/g, ' ').replace(/\s+/g, ' ').trim();
    this.safeStopRecognition();
    const profileId = voiceStore.getState().voiceProfileId;

    if (profileId) {
      try {
        const buffer = await synthesizeVoice(cleanText, profileId);
        await this.playClonedAudioBuffer(buffer);
        return;
      } catch (error) {
        voiceStore.setVoiceFallbackNotice(error.code === 'VOICE_PROVIDER_NOT_CONFIGURED'
          ? 'Motor de clonagem não configurado. A voz do navegador foi usada.'
          : 'Motor de clonagem indisponível. A voz do navegador foi usada.');
      }
    }

    this.speakWithBrowser(cleanText);
  }

  speakWithBrowser(text) {
    if (!('speechSynthesis' in window)) {
      voiceStore.setError('Síntese de voz não suportada neste navegador.');
      return;
    }

    this.safeStopRecognition();
    window.speechSynthesis.cancel();
    this.speechQueue = text.replace(/[*#>`_~-]/g, ' ').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).filter(Boolean);

    const speakNext = () => {
      if (this.speechQueue.length === 0) {
        this.currentSpokenText = '';
        voiceStore.setTranscript('');
        voiceStore.setStatus(VoiceStates.IDLE);
        return;
      }
      const sentence = this.speechQueue.shift();
      this.currentSpokenText = sentence;
      const utterance = new SpeechSynthesisUtterance(sentence);
      utterance.lang = 'pt-PT';
      utterance.rate = 1;
      utterance.pitch = 1;
      utterance.onstart = () => {
        this.safeStopRecognition();
        voiceStore.setStatus(VoiceStates.SPEAKING);
        voiceStore.setTranscript(sentence);
      };
      utterance.onend = () => {
        if (voiceStore.getState().status === VoiceStates.SPEAKING) speakNext();
      };
      utterance.onerror = (event) => {
        if (event.error !== 'canceled' && event.error !== 'interrupted') {
          voiceStore.setError(`Erro de síntese de voz: ${event.error}`);
        }
      };
      window.speechSynthesis.speak(utterance);
    };

    speakNext();
  }

  async playClonedAudioBuffer(arrayBuffer) {
    this.safeStopRecognition();
    const context = this.audioContext || new (window.AudioContext || window.webkitAudioContext)();
    this.audioContext = context;
    if (context.state === 'suspended') await context.resume();

    const decoded = await context.decodeAudioData(arrayBuffer.slice(0));
    const source = context.createBufferSource();
    this.clonedSource = source;
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.78;
    source.buffer = decoded;
    source.connect(analyser).connect(context.destination);
    this.analyser = analyser;
    this.measureAudioLevel();

    voiceStore.setStatus(VoiceStates.SPEAKING);
    source.start();
    source.onended = () => {
      if (this.clonedSource === source) this.clonedSource = null;
      if (voiceStore.getState().status === VoiceStates.SPEAKING) {
        voiceStore.setStatus(VoiceStates.IDLE);
        voiceStore.setAudioLevel(0);
      }
    };
  }

  interruptAndListen() {
    this.cancelSpeech();
    voiceStore.setStatus(VoiceStates.LISTENING);
    voiceStore.setTranscript('');
    this.activeListening = true;
    if (this.stream) this.safeStartRecognition();
  }

  cancelSpeech() {
    window.speechSynthesis?.cancel();
    this.speechQueue = [];
    this.currentSpokenText = '';
    if (this.clonedSource) {
      try { this.clonedSource.stop(); } catch (_) {}
      this.clonedSource = null;
    }
    voiceStore.setAudioLevel(0);
  }

  playWakeTone() {
    try {
      const context = this.audioContext || new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(520, context.currentTime);
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.055, context.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.18);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.19);
    } catch (_) {}
  }
}

export const voiceEngine = new VoiceEngine();
