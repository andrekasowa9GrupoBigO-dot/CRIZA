import { apiRequest, API_URL } from './apiClient.js';
import { conversationStore } from '../../stores/conversation/conversationStore.js';

export function sendChatMessage(message, conversationId = 'default', historyOverride = null, timeoutMs = undefined) {
  const history = historyOverride || conversationStore.getState().messages.slice(-10).map((item) => ({
    role: item.role,
    content: item.content,
  })).filter((item) => item.content);

  return apiRequest('/api/chat/message', {
    method: 'POST',
    body: JSON.stringify({ conversation_id: conversationId, message, history }),
    timeoutMs,
  });
}

export async function sendImageMessage({ file, message, conversationId = 'criza-assistant', communicationStyle = 'didactic' }) {
  const form = new FormData();
  form.append('image', file);
  form.append('message', message);
  form.append('conversation_id', conversationId);
  form.append('communication_style', communicationStyle);

  const response = await fetch(`${API_URL}/api/chat/vision`, {
    method: 'POST',
    body: form,
  });
  if (!response.ok) {
    let detail = 'Não foi possível analisar a imagem.';
    try {
      const body = await response.json();
      if (body.detail) detail = body.detail;
    } catch (_) {}
    throw new Error(detail);
  }
  return response.json();
}
