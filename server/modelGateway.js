import { GoogleGenAI } from '@google/genai';

const FALLBACK_DISCLAIMER = 'Este resumo é educativo e não substitui avaliação clínica presencial.';

function cleanEnv(val) {
  return typeof val === 'string' ? val.trim() : '';
}

export class ModelGateway {
  resolveProvider() {
    const configured = cleanEnv(process.env.AI_PROVIDER || 'auto').toLowerCase();
    if (configured && configured !== 'auto') return configured;
    if (cleanEnv(process.env.GEMINI_API_KEY)) return 'gemini';
    if (cleanEnv(process.env.GROQ_API_KEY)) return 'groq';
    if (cleanEnv(process.env.OPENAI_API_KEY)) return 'openai';
    return 'fallback';
  }

  async generate(message, { history = [], agentName = 'Tutor Médico', systemPrompt = null, temperature = 0.5, jsonMode = false } = {}) {
    const provider = this.resolveProvider();
    const sys = systemPrompt || (
      'És o CRIZA, mentor inteligente de Medicina em Português. Conversa de forma natural, calorosa e clara. ' +
      'Distingue factos conhecidos de incertezas, evita listas excessivas e faz uma pergunta breve de acompanhamento quando útil. ' +
      `Inclui uma nota clínica breve apenas quando relevante. A tua especialidade nesta resposta é ${agentName}.`
    );

    if (provider === 'gemini' && cleanEnv(process.env.GEMINI_API_KEY)) {
      try {
        return await this._generateGemini(sys, message, history, { temperature, jsonMode });
      } catch (err) {
        console.error('[CRIZA Gemini] error:', err?.message || err);
      }
    }

    if ((provider === 'groq' && cleanEnv(process.env.GROQ_API_KEY)) || (provider === 'openai' && cleanEnv(process.env.OPENAI_API_KEY))) {
      try {
        return await this._generateOpenAICompatible(provider, sys, message, history, { temperature, jsonMode });
      } catch (err) {
        console.error(`[CRIZA ${provider}] error:`, err?.message || err);
      }
    }

    if (provider === 'ollama' && cleanEnv(process.env.OLLAMA_BASE_URL)) {
      try {
        return await this._generateOllama(sys, message, history);
      } catch (err) {
        console.error('[CRIZA Ollama] error:', err?.message || err);
      }
    }

    return null;
  }

  async _generateGemini(systemPrompt, message, history = [], { temperature = 0.5, jsonMode = false } = {}) {
    const apiKey = cleanEnv(process.env.GEMINI_API_KEY);
    const ai = new GoogleGenAI({ apiKey });
    const configuredModel = cleanEnv(process.env.GEMINI_MODEL) || 'gemini-2.5-flash';
    const candidates = [...new Set([configuredModel, 'gemini-2.5-flash', 'gemini-2.0-flash'])];

    const contents = [];
    for (const item of history.slice(-10)) {
      if (!item?.content) continue;
      contents.push({
        role: item.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(item.content) }],
      });
    }
    contents.push({ role: 'user', parts: [{ text: String(message) }] });

    for (const model of candidates) {
      try {
        const config = {
          systemInstruction: systemPrompt,
          temperature,
          topP: 0.92,
          maxOutputTokens: Number(process.env.GEMINI_MAX_OUTPUT_TOKENS) || 2048,
        };
        if (jsonMode) {
          config.responseMimeType = 'application/json';
        }
        const response = await ai.models.generateContent({ model, contents, config });
        const text = response?.text?.trim();
        if (text) return text;
      } catch (err) {
        const msg = String(err?.message || err);
        if (msg.includes('404') || msg.toLowerCase().includes('not found')) {
          continue;
        }
        throw err;
      }
    }
    return null;
  }

  async generateWithImage({ prompt, imageBase64, mimeType, systemInstruction }) {
    const apiKey = cleanEnv(process.env.GEMINI_API_KEY);
    if (!apiKey) {
      return 'Análise visual multimodal: a imagem foi recebida com sucesso. Para análise detalhada por IA, configure `GEMINI_API_KEY` no ambiente do servidor. Enquanto isso, posso ajudar-te a interpretar achados descritos por texto (localização, densidade, bordos, simetria e contexto clínico).';
    }
    try {
      const ai = new GoogleGenAI({ apiKey });
      const model = cleanEnv(process.env.GEMINI_MODEL) || 'gemini-2.5-flash';
      const response = await ai.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              { inlineData: { mimeType, data: imageBase64 } },
            ],
          },
        ],
        config: {
          systemInstruction,
          temperature: 0.5,
          maxOutputTokens: 1200,
        },
      });
      return response?.text?.trim() || 'Não consegui interpretar a imagem neste momento.';
    } catch (err) {
      console.error('[CRIZA Vision] error:', err?.message || err);
      return 'Não consegui analisar a imagem neste momento. Tente novamente mais tarde.';
    }
  }

  async _generateOpenAICompatible(provider, systemPrompt, message, history = [], { temperature = 0.5 } = {}) {
    const isGroq = provider === 'groq';
    const baseUrl = cleanEnv(isGroq ? process.env.GROQ_API_URL : process.env.OPENAI_API_URL)
      || (isGroq ? 'https://api.groq.com/openai/v1' : 'https://api.openai.com/v1');
    const apiKey = cleanEnv(isGroq ? process.env.GROQ_API_KEY : process.env.OPENAI_API_KEY);
    const model = cleanEnv(isGroq ? process.env.GROQ_MODEL : process.env.OPENAI_MODEL)
      || (isGroq ? 'llama-3.3-70b-versatile' : 'gpt-4o-mini');

    const messages = [{ role: 'system', content: systemPrompt }];
    for (const item of history.slice(-10)) {
      if (item?.role === 'user' || item?.role === 'assistant') {
        messages.push({ role: item.role, content: String(item.content || '') });
      }
    }
    messages.push({ role: 'user', content: String(message) });

    const resp = await fetch(`${baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model, messages, temperature }),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    return data?.choices?.[0]?.message?.content?.trim() || null;
  }

  async _generateOllama(systemPrompt, message, history = []) {
    const baseUrl = (cleanEnv(process.env.OLLAMA_BASE_URL) || 'http://localhost:11434').replace(/\/+$/, '');
    const model = cleanEnv(process.env.OLLAMA_MODEL) || 'llama3.2';
    const messages = [{ role: 'system', content: systemPrompt }];
    for (const item of history.slice(-10)) {
      if (item?.role === 'user' || item?.role === 'assistant') {
        messages.push({ role: item.role, content: String(item.content || '') });
      }
    }
    messages.push({ role: 'user', content: String(message) });

    const resp = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, stream: false }),
    });
    if (!resp.ok) throw new Error(`Ollama HTTP ${resp.status}`);
    const data = await resp.json();
    return data?.message?.content?.trim() || null;
  }

  generateFallback(message, agentName = 'Tutor Médico') {
    const cleaned = String(message || '').trim().replace(/\s+/g, ' ').slice(0, 180);
    return (
      `Sobre “${cleaned}”, podemos abordar o tema em duas frentes com o apoio de ${agentName}:\n\n` +
      '1. **Fundamento fisiopatológico / anatómico:** rever os mecanismos principais e as estruturas envolvidas.\n' +
      '2. **Aplicação clínica e estudo guiado:** relacionar sinais, sintomas, prioridades e diagnóstico diferencial.\n\n' +
      `_${FALLBACK_DISCLAIMER}_\n\n` +
      'O que gostaria de aprofundar primeiro: o mecanismo, um exemplo clínico ou uma revisão passo a passo?'
    );
  }

  async healthCheck() {
    const provider = this.resolveProvider();
    if (provider === 'gemini') {
      return {
        provider: 'gemini',
        status: cleanEnv(process.env.GEMINI_API_KEY) ? 'configured' : 'fallback',
        model: cleanEnv(process.env.GEMINI_MODEL) || 'gemini-2.5-flash',
        configure: cleanEnv(process.env.GEMINI_API_KEY) ? null : 'GEMINI_API_KEY',
      };
    }
    if (provider === 'groq') {
      return {
        provider: 'groq',
        status: cleanEnv(process.env.GROQ_API_KEY) ? 'configured' : 'fallback',
        model: cleanEnv(process.env.GROQ_MODEL) || 'llama-3.3-70b-versatile',
        configure: cleanEnv(process.env.GROQ_API_KEY) ? null : 'GROQ_API_KEY',
      };
    }
    if (provider === 'openai') {
      return {
        provider: 'openai',
        status: cleanEnv(process.env.OPENAI_API_KEY) ? 'configured' : 'fallback',
        model: cleanEnv(process.env.OPENAI_MODEL) || 'gpt-4o-mini',
        configure: cleanEnv(process.env.OPENAI_API_KEY) ? null : 'OPENAI_API_KEY',
      };
    }
    return {
      provider: 'fallback',
      status: 'available',
      model: 'conversational-offline',
      configure: 'GEMINI_API_KEY, GROQ_API_KEY ou OPENAI_API_KEY',
    };
  }
}

export const modelGateway = new ModelGateway();
