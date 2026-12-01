import { API_BASE_URL } from '../../config/env.js';

const USERS_DB_KEY = 'criza_users_db';
const CURRENT_USER_KEY = 'criza_current_user';
const USER_KEY_PREFIX = 'criza_user_';

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof payload?.detail === 'string' ? payload.detail : 'Falha na autenticação.');
  }
  return payload;
}

function bearer(token) {
  return { Authorization: `Bearer ${token}` };
}

function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; } catch (_) { return fallback; }
}

function writeJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
}

function readUsersDb() {
  const users = readJson(USERS_DB_KEY, []);
  return Array.isArray(users) ? users : [];
}

function writeUsersDb(users) {
  writeJson(USERS_DB_KEY, users);
}

function userStorageKey(userId) {
  return `${USER_KEY_PREFIX}${userId || 'demo'}`;
}

function normalizeOnboarding(raw) {
  const base = emptyOnboarding();
  const source = raw && typeof raw === 'object' ? raw : {};
  return {
    completed: Boolean(source.completed),
    currentStep: Math.min(10, Math.max(1, Number(source.currentStep) || 1)),
    consent: Boolean(source.consent),
    termsAccepted: Boolean(source.termsAccepted),
    data: { ...base.data, ...(source.data && typeof source.data === 'object' ? source.data : {}) },
    structuredProfile: source.structuredProfile || null,
  };
}

function withOnboarding(user) {
  const source = user || {};
  const id = String(source.id || 'demo');
  const stored = readJson(userStorageKey(id), null);
  return { ...source, id, onboarding: normalizeOnboarding(stored?.onboarding || source.onboarding) };
}

function syncDbUser(user) {
  const users = readUsersDb().filter((item) => String(item.id) !== String(user.id));
  users.push(user);
  writeUsersDb(users);
  writeJson(userStorageKey(user.id), user);
  return user;
}

function setCurrentUser(user) {
  const normalized = withOnboarding(user);
  writeJson(CURRENT_USER_KEY, normalized);
  writeJson(userStorageKey(normalized.id), normalized);
  window.dispatchEvent(new CustomEvent('criza:user-changed'));
  return normalized;
}

function simulatedResponse(user) {
  return {
    access_token: `sim-${user.id}-${Date.now()}`,
    user_id: user.id,
    email: user.email,
    name: user.name,
    user,
  };
}

export function emptyOnboarding() {
  return {
    completed: false,
    currentStep: 1,
    consent: false,
    termsAccepted: false,
    data: {
      personal: {},
      academic: {},
      trajectory: {},
      skills: {},
      learningStyle: {},
      goals: {},
      interaction: {},
      interests: {},
    },
    structuredProfile: null,
  };
}

export function getCurrentUser() {
  const stored = readJson(CURRENT_USER_KEY, null);
  return stored && typeof stored === 'object' && stored.id ? withOnboarding(stored) : null;
}

export function getCurrentStoredUser() {
  return getCurrentUser() || {
    id: 'demo',
    name: 'Utilizador CRIZA',
    email: 'convidado@criza.ai',
    onboarding: emptyOnboarding(),
  };
}

export function getDisplayName() {
  const user = getCurrentUser();
  const preferred = String(user?.onboarding?.data?.personal?.preferredName || '').trim();
  const name = String(user?.name || '').trim();
  return preferred || name || 'Estudante';
}

export function getOnboarding(userId) {
  const user = userId
    ? withOnboarding(readUsersDb().find((item) => String(item.id) === String(userId)) || { id: userId })
    : getCurrentUser();
  return user?.onboarding || emptyOnboarding();
}

export function saveOnboarding(userId, onboarding) {
  const id = String(userId || getCurrentStoredUser().id);
  const current = getCurrentUser() || getCurrentStoredUser();
  const next = { ...current, id, onboarding: normalizeOnboarding(onboarding) };
  const dbUser = readUsersDb().find((item) => String(item.id) === id) || next;
  syncDbUser({ ...dbUser, onboarding: next.onboarding });
  setCurrentUser(next);
  syncOnboarding(id, next.onboarding);
  return next.onboarding;
}

export function syncOnboarding(userId, onboarding) {
  const id = String(userId || getCurrentStoredUser().id);
  const users = readUsersDb();
  const index = users.findIndex((item) => String(item.id) === id);
  if (index >= 0) {
    users[index] = { ...users[index], onboarding: normalizeOnboarding(onboarding) };
    writeUsersDb(users);
  }
  return Promise.resolve({ ok: true });
}

export function updateUserProfile(patch = {}) {
  const current = getCurrentUser();
  if (!current) return null;
  const next = { ...current, ...patch, onboarding: patch.onboarding ? normalizeOnboarding(patch.onboarding) : current.onboarding };
  syncDbUser(next);
  setCurrentUser(next);
  return next;
}

export async function registerAccount({ name, email, password, provider = 'local' }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) throw new Error('Indique um email válido.');
  const users = readUsersDb();
  const existing = users.find((item) => String(item.email || '').toLowerCase() === cleanEmail);
  if (existing) {
    setCurrentUser(existing);
    return simulatedResponse(withOnboarding(existing));
  }
  const id = String(Date.now());
  const user = {
    id,
    name: String(name || cleanEmail.split('@')[0]).trim(),
    email: cleanEmail,
    password: String(password || ''),
    provider,
    avatarUrl: '',
    onboarding: emptyOnboarding(),
  };
  syncDbUser(user);
  setCurrentUser(user);
  return simulatedResponse(user);
}

export async function loginAccount({ email, password }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const user = readUsersDb().find((item) => String(item.email || '').toLowerCase() === cleanEmail);
  if (!user) throw new Error('Conta não encontrada. Crie uma conta para continuar.');
  if (user.password && String(password || '') !== String(user.password)) throw new Error('Palavra-passe incorrecta.');
  setCurrentUser(user);
  return simulatedResponse(withOnboarding(user));
}

export async function loginWithGoogleSimulated({ name, email }) {
  const cleanEmail = String(email || '').trim().toLowerCase() || 'utilizador@google.com';
  const user = readUsersDb().find((item) => String(item.email || '').toLowerCase() === cleanEmail)
    || {
      id: String(Date.now()),
      name: String(name || 'Utilizador Google').trim(),
      email: cleanEmail,
      password: '',
      provider: 'google',
      avatarUrl: '',
      onboarding: emptyOnboarding(),
    };
  syncDbUser(user);
  setCurrentUser(user);
  return simulatedResponse(withOnboarding(user));
}

export async function register(data) {
  return registerAccount(data);
}

export async function login(data) {
  return loginAccount(data);
}

export async function getAuthProfiles(token) {
  return { profiles: readUsersDb().map((item) => ({ id: item.id, name: item.name, email: item.email })) };
}

export async function getCurrentUserProfile(token) {
  return getCurrentUser();
}

export async function logout(token) {
  try { localStorage.removeItem(CURRENT_USER_KEY); } catch (_) {}
  window.dispatchEvent(new CustomEvent('criza:user-changed'));
  return { ok: true };
}
