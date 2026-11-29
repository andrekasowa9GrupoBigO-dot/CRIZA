const STORAGE_KEY = 'criza.selectedAgent';

export const AGENT_OPTIONS = Object.freeze([
  { value: 'tutor', label: 'Medical Tutor' },
  { value: 'research', label: 'Medical Research' },
  { value: 'anatomy', label: 'Anatomy & Physiology' },
  { value: 'clinical_skills', label: 'Clinical Skills' },
  { value: 'pharmacology', label: 'Farmacologia' },
  { value: 'obstetrics', label: 'Obstetrícia' },
  { value: 'pathology', label: 'Patologia' },
  { value: 'clinical_reasoning', label: 'Raciocínio Clínico' },
  { value: 'visualization_3d', label: 'Visualização 3D' },
  { value: 'vision', label: 'Vision & Gesture' },
  { value: 'voice', label: 'Voice' },
  { value: 'automation_memory', label: 'Automation & Memory' },
]);

const VALID_AGENTS = AGENT_OPTIONS.map((option) => option.value);

export function setSelectedAgent(agent) {
  if (!VALID_AGENTS.includes(agent)) return;
  try {
    sessionStorage.setItem(STORAGE_KEY, agent);
  } catch (_) {
    /* sessionStorage indisponível */
  }
}

export function getSelectedAgent() {
  try {
    const value = sessionStorage.getItem(STORAGE_KEY);
    return VALID_AGENTS.includes(value) ? value : null;
  } catch (_) {
    return null;
  }
}

export function clearSelectedAgent() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch (_) {
    /* sessionStorage indisponível */
  }
}

export function agentLabel(agent) {
  return AGENT_OPTIONS.find((option) => option.value === agent)?.label || agent;
}
