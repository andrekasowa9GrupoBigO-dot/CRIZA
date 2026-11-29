import { API_URL } from './api/apiClient.js';

const DEFAULT_TIMEOUT_MS = 120000;

function networkErrorMessage() {
  return `Não foi possível contactar o servidor CRIZA em ${API_URL}. Confirme que o backend FastAPI está em execução (porta 8000) e que o Ollama está activo.`;
}

export async function askMultiAgent({
  query,
  sessionId = 'default',
  targetAgent = null,
  context = {},
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  const cleanQuery = String(query ?? '').trim();
  if (!cleanQuery) {
    throw new Error('Escreva uma pergunta antes de enviar ao sistema multiagente.');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${API_URL}/api/agents/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        query: cleanQuery,
        session_id: sessionId || 'default',
        target_agent: targetAgent || null,
        context: context || {},
      }),
    });

    if (!response.ok) {
      let detail = '';
      try {
        const body = await response.json();
        detail = typeof body?.detail === 'string' ? body.detail : JSON.stringify(body?.detail ?? '');
      } catch (_) {
        detail = '';
      }
      throw new Error(
        `O servidor respondeu com erro ${response.status}.${detail ? ` Detalhe: ${detail}` : ''}`,
      );
    }

    return await response.json();
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new Error(
        `O pedido ao Master Agent excedeu o tempo limite (${Math.round(timeoutMs / 1000)}s). Tente novamente ou verifique se o Ollama está a responder.`,
      );
    }
    if (error instanceof TypeError) {
      throw new Error(networkErrorMessage());
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function wsUrl(sessionId) {
  const base = API_URL.replace(/^http/, 'ws');
  return `${base}/ws/agents/${encodeURIComponent(sessionId || 'default')}`;
}

async function httpJson(path, options = {}) {
  try {
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    });
    if (!response.ok) {
      let detail = '';
      try {
        const body = await response.json();
        detail = typeof body?.detail === 'string' ? body.detail : JSON.stringify(body?.detail ?? '');
      } catch (_) {
        detail = '';
      }
      throw new Error(`O servidor respondeu com erro ${response.status}.${detail ? ` Detalhe: ${detail}` : ''}`);
    }
    return await response.json();
  } catch (error) {
    if (error instanceof TypeError) throw new Error(networkErrorMessage());
    throw error;
  }
}

export async function askMultiAgentRealtime({
  query,
  sessionId = 'default',
  targetAgent = null,
  context = {},
  onProgress = null,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  const cleanQuery = String(query ?? '').trim();
  if (!cleanQuery) {
    throw new Error('Escreva uma pergunta antes de enviar ao sistema multiagente.');
  }

  return new Promise((resolve, reject) => {
    let socket = null;
    let settled = false;
    let timer = null;

    const settleWithFallback = () => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      try { socket?.close(); } catch (_) {}
      askMultiAgent({ query: cleanQuery, sessionId, targetAgent, context, timeoutMs })
        .then(resolve)
        .catch(reject);
    };

    try {
      socket = new WebSocket(wsUrl(sessionId));
    } catch (_) {
      settleWithFallback();
      return;
    }

    timer = setTimeout(settleWithFallback, timeoutMs);

    socket.onopen = () => {
      socket.send(JSON.stringify({
        query: cleanQuery,
        target_agent: targetAgent || null,
        context: context || {},
      }));
    };

    socket.onmessage = (event) => {
      let payload = null;
      try { payload = JSON.parse(event.data); } catch (_) { return; }
      if (!payload || typeof payload !== 'object') return;
      if (payload.type === 'result') {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        try { socket.close(); } catch (_) {}
        resolve(payload.data);
        return;
      }
      if (payload.type === 'error') {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        try { socket.close(); } catch (_) {}
        reject(new Error(payload.message || 'Falha na comunicação em tempo real.'));
        return;
      }
      if (typeof onProgress === 'function') onProgress(payload);
    };

    socket.onerror = () => settleWithFallback();
    socket.onclose = () => settleWithFallback();
  });
}

export function getSessionHistory(sessionId) {
  return httpJson(`/api/agents/history/${encodeURIComponent(sessionId || 'default')}`, {
    method: 'GET',
  });
}

export function clearSessionHistory(sessionId) {
  return httpJson(`/api/agents/history/${encodeURIComponent(sessionId || 'default')}`, {
    method: 'DELETE',
  });
}
