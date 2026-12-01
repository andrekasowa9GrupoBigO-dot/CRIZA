import './laboratory.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { sendChatMessage } from '../../services/api/chatService.js';
import { consumeLabFocus } from '../../stores/lab/labFocusStore.js';

const METADATA_URL = '/models/anatomy/metadata/z_anatomy_index.json';
const COMPLETE_MODEL_URL = '/models/z-anatomy-complete.glb';
const CYAN = 0x00d2ff;
const SUBSYSTEMS = [
  { id: 'skeletal', label: 'Esquelético', icon: '🦴', files: ['/models/anatomy/skeletal/skeleton_axial.glb', '/models/anatomy/skeletal/skeleton_appendicular.glb'] },
  { id: 'muscular', label: 'Muscular', icon: '💪', files: ['/models/anatomy/muscular/muscles_trunk.glb', '/models/anatomy/muscular/muscles_limbs.glb', '/models/anatomy/muscular/muscles_head_neck.glb'] },
  { id: 'nervous', label: 'Nervoso', icon: '🧠', files: ['/models/anatomy/nervous/brain_cortex.glb', '/models/anatomy/nervous/peripheral_nerves.glb'] },
  { id: 'cardiovascular', label: 'Cardiovascular', icon: '🫀', files: ['/models/anatomy/cardiovascular/heart_detailed.glb', '/models/anatomy/cardiovascular/systemic_vessels.glb'] },
  { id: 'visceral', label: 'Visceral / Órgãos', icon: '🫁', files: ['/models/anatomy/visceral/digestive_tract.glb', '/models/anatomy/visceral/respiratory_system.glb', '/models/anatomy/visceral/urogenital_system.glb'] },
];
const SUBSYSTEM_LABEL = Object.fromEntries(SUBSYSTEMS.map((s) => [s.id, s.label]));
const FILES_BY_GROUP = Object.fromEntries(SUBSYSTEMS.map((s) => [s.id, s.files]));

const SYSTEMS = [
  { id: 'skeletal', number: '1', label: 'Esquelético', color: '#e8dec8', icon: '<path d="M8 32a12 12 0 0 1 12-12h4l6-6 6 6h4a12 12 0 0 1 12 12v4H8z"/><path d="M8 36h48v10H8zM16 46l-4 8M48 46l4 8"/>', groups: ['skeletal'], match: null, description: 'O sistema esquelético dá suporte estrutural, protege órgãos e serve de alavanca para o movimento. Inclui ossos axiais e apendiculares.' },
  { id: 'insertions', number: '2', label: 'Inserções Musculares', color: '#f4c7a1', icon: '<path d="M10 52 38 24l8 8-28 28z"/><path d="M38 24l6-10 12 12-10 6"/><path d="m52 18 6-6"/>', groups: ['skeletal'], match: /tendon|insertion|aponeurosis|fascia|ligament|enthesis/i, description: 'Pontos de fixação dos tendões e ligamentos ao osso. São essenciais para transmitir força e estabilizar as articulações.' },
  { id: 'joints', number: '3', label: 'Articulações', color: '#7dd3fc', icon: '<circle cx="20" cy="32" r="12"/><circle cx="44" cy="32" r="12"/><path d="M30 26h4v12h-4z"/>', groups: ['skeletal'], match: /joint|articulation|condyle|synov|ligament|capsule/i, description: 'Estruturas que unem ossos e permitem movimento controlado, com cápsula, ligamentos e superfícies articulares.' },
  { id: 'muscular', number: '4', label: 'Muscular', color: '#f87171', icon: '<path d="M10 38c8-14 18-18 24-12s8 18 20 12"/><path d="M12 48c10-10 18-8 24-2s12 4 18-2"/>', groups: ['muscular'], match: null, description: 'O sistema muscular permite o movimento, mantém a postura e participa na termogénese e na circulação de retorno.' },
  { id: 'cardiovascular', number: '5', label: 'Cardiovascular', color: '#ef4444', icon: '<path d="M32 54S10 42 10 25a12 12 0 0 1 22-6 12 12 0 0 1 22 6c0 17-22 29-22 29z"/><path d="M14 28h10l5-8 7 16 5-9h9"/>', groups: ['cardiovascular'], match: null, description: 'Coração e vasos responsáveis pelo transporte de sangue, oxigénio e nutrientes para todos os tecidos.' },
  { id: 'lymphatic', number: '6', label: 'Linfático', color: '#a78bfa', icon: '<circle cx="22" cy="22" r="7"/><circle cx="42" cy="34" r="9"/><circle cx="20" cy="44" r="6"/><path d="M28 26 36 31M26 40l9-4"/>', groups: ['cardiovascular'], match: /lymph|linfa|node|nodule|thymus|spleen|baço/i, description: 'Rede de vasos e nódulos linfáticos que drena fluido intersticial, filtra agentes patogénicos e apoia a imunidade.' },
  { id: 'nervous', number: '7', label: 'Nervoso e Sentidos', color: '#facc15', icon: '<path d="M32 8a10 10 0 0 0-10 10 9 9 0 0 0-4 17 9 9 0 0 0 6 13 9 9 0 0 0 16 0 9 9 0 0 0 6-13 9 9 0 0 0-4-17A10 10 0 0 0 32 8z"/><path d="M32 18v28M22 26l8 6M42 26l-8 6"/>', groups: ['nervous'], match: null, description: 'Cérebro, medula e nervos periféricos: coordenação, percepção sensorial e controlo motor integrado.' },
  { id: 'visceral', number: '8', label: 'Visceral', color: '#34d399', icon: '<path d="M18 20h28a8 8 0 0 1 8 8v20a8 8 0 0 1-8 8H18a8 8 0 0 1-8-8V28a8 8 0 0 1 8-8z"/><path d="M20 28c6 6 18 6 24 0M20 44c6-6 18-6 24 0"/>', groups: ['visceral'], match: null, description: 'Órgãos internos dos sistemas digestivo, respiratório e urogenital, incluindo fígado, pulmões, estômago e rins.' },
  { id: 'regions', number: '9', label: 'Regiões do Corpo', color: '#38bdf8', icon: '<path d="M32 8a6 6 0 1 1 0 12 6 6 0 0 1 0-12z"/><path d="M24 22h16l6 14-6 4 4 16H26l4-16-6-4z"/>', groups: [], match: /region|região|cavity|cavidade/i, description: 'Divisões topográficas do corpo e referências anatómicas de superfície usadas para localizar estruturas.' },
];

const SYSTEM_BY_ID = Object.fromEntries(SYSTEMS.map((system) => [system.id, system]));
const SYSTEM_LABEL = Object.fromEntries(SYSTEMS.map((system) => [system.id, system.label]));

function _systemsForMesh(mesh) {
  if (mesh?.userData?.systemId) return [mesh.userData.systemId];
  const group = String(mesh?.userData?.subsystem || '');
  const name = String(mesh?.name || '');
  const ids = SYSTEMS
    .filter((system) => system.groups.includes(group) || (system.match && system.match.test(name)))
    .map((system) => system.id);
  return ids.length ? ids : ['uncategorized'];
}

function _filesForSystem(id) {
  const system = SYSTEM_BY_ID[id];
  if (!system) return [];
  return [...new Set(system.groups.flatMap((group) => FILES_BY_GROUP[group] || []))];
}
const ESSENTIAL = [
  '/models/anatomy/cardiovascular/heart_detailed.glb',
  '/models/anatomy/visceral/digestive_tract.glb',
  '/models/anatomy/visceral/respiratory_system.glb',
  '/models/anatomy/visceral/urogenital_system.glb',
  '/models/anatomy/nervous/brain_cortex.glb',
  '/models/anatomy/muscular/muscles_trunk.glb',
];
const FALLBACK_URLS = [...new Set([...ESSENTIAL, ...FILES_BY_GROUP.skeletal])];

const MATERIALS = new Map();
function _material(sub, name) {
  const n = String(name || '').toLowerCase();
  let key = 'default';
  let color = 0xbfc7d1;
  if (sub === 'muscular') {
    key = /(fascia|tendon|aponeurosis|retinaculum)/.test(n) ? 'fascia' : 'muscle';
    color = key === 'fascia' ? 0xe6d8c3 : 0xb8322a;
  } else if (sub === 'skeletal') { key = 'bone'; color = 0xe8dec8; }
  else if (sub === 'insertions') { key = 'insertion'; color = 0xf4c7a1; }
  else if (sub === 'joints') { key = 'joint'; color = 0x7dd3fc; }
  else if (sub === 'lymphatic') { key = 'lymph'; color = 0xa78bfa; }
  else if (sub === 'regions') { key = 'region'; color = 0x38bdf8; }
  else if (sub === 'cardiovascular') {
    key = /(vein|vena|venous)/.test(n) ? 'vein' : 'artery';
    color = key === 'vein' ? 0x1d4ed8 : 0xc1121f;
  } else if (sub === 'nervous') {
    key = /(cortex|cerebr|cerebell|brain|lobe|encephal)/.test(n) ? 'cortex' : 'nerve';
    color = key === 'cortex' ? 0xd8b4a0 : 0xeab308;
  } else if (sub === 'visceral') {
    if (/(liver|hepat)/.test(n)) { key = 'liver'; color = 0x7f1d1d; }
    else if (/(kidney|renal|adrenal)/.test(n)) { key = 'kidney'; color = 0x8b3a3a; }
    else if (/(lung|bronch|trachea)/.test(n)) { key = 'lung'; color = 0xd9777f; }
    else if (/(stomach|gaster|intestin|colon|rectum)/.test(n)) { key = 'gut'; color = 0xc97a72; }
    else { key = 'organ'; color = 0xc06a5a; }
  }
  if (!MATERIALS.has(key)) {
    MATERIALS.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide }));
  }
  return { key, material: MATERIALS.get(key) };
}

function _cloneMaterial(m) {
  if (Array.isArray(m)) return m.map((x) => (x && typeof x.clone === 'function' ? x.clone() : x));
  return m && typeof m.clone === 'function' ? m.clone() : m;
}

function _normalizeName(raw) {
  return String(raw || '')
    .replace(/\.(r|l|j|o|i|t|g|or|ol|ir|il|er|el|s)$/i, '')
    .replace(/(?:_\d+|\.\d+)$/, '')
    .replace(/\s/g, '_')
    .replace(/[\[\]\.:\/]/g, '')
    .toLowerCase();
}

function _sanitizeName(raw) {
  return String(raw || '').replace(/\s/g, '_').replace(/[\[\]\.:\/]/g, '').toLowerCase();
}

function _candidateKeys(raw) {
  const s = String(raw || '');
  const out = new Set();
  const push = (v) => { if (v) out.add(v); };
  push(_normalizeName(s));
  push(_sanitizeName(s));
  const noSide = s.replace(/[._](r|l|j|g|s)$/i, '');
  push(_normalizeName(noSide));
  push(_sanitizeName(noSide));
  const noNum = s.replace(/(?:_\d+|\.\d+)$/, '');
  push(_normalizeName(noNum));
  push(_sanitizeName(noNum));
  const noBoth = noSide.replace(/(?:_\d+|\.\d+)$/, '');
  push(_normalizeName(noBoth));
  push(_sanitizeName(noBoth));
  return out;
}

function _el(tag, styles = {}, html = '') {
  const e = document.createElement(tag);
  const { class: className, className: altClassName, ...css } = styles;
  const resolved = className || altClassName;
  if (resolved) e.className = resolved;
  Object.assign(e.style, css);
  if (html) e.innerHTML = html;
  return e;
}

function _button(label, styles = {}) {
  return _el('button', {
    padding: '0.5rem 0.65rem',
    border: '1px solid #24445e',
    borderRadius: '6px',
    background: 'rgba(0,210,255,0.06)',
    color: '#cfe6f5',
    fontSize: '0.8rem',
    cursor: 'pointer',
    transition: 'all 0.15s',
    ...styles,
  }, label);
}

function _sectionTitle(text) {
  return _el('h3', { margin: '0 0 0.5rem', fontSize: '0.75rem', letterSpacing: '0.08em', textTransform: 'uppercase', color: '#5d8ba8' }, text);
}

function _safeText(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

export default function render(root) {
  const state = {
    metadata: null,
    indexByName: new Map(),
    entries: [],
    meshes: [],
    meshByName: new Map(),
    loaded: new Set(),
    subsystems: {},
    selectedMesh: null,
    selectedInfo: null,
    mode: 'normal',
    expansion: 0,
    clipAxis: 'axial',
    running: false,
    disposed: false,
    recognition: null,
    listening: false,
    sprite: null,
    activeSystem: 'skeletal',
    outlinerExpanded: new Set(['skeletal']),
    labelsEnabled: true,
    transparency: false,
    dynamicLighting: true,
    clipBounds: null,
    showAllSubstructures: false,
    visibleSystems: new Set(['skeletal']),
    completeModel: false,
  };

  root.classList.add('criza-lab');
  root.style.cssText = 'display:flex;flex-direction:column;width:100%;height:calc(100vh - 1rem);overflow:hidden;background:#070d16;color:#e2e8f0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;';
  root.innerHTML = '';

  try {
    const topbar = _el('header', { class: 'lab-topbar' }, `
      <div class="lab-topbar__title">
        <span class="lab-topbar__mark" aria-hidden="true">◇</span>
        <h1>Laboratório 3D</h1>
        <small data-topbar-structures>0 estruturas</small>
      </div>
      <div class="lab-topbar__actions">
        <button type="button" class="is-active" data-toggle-panel="left">◧ Corpo</button>
        <button type="button" class="is-active" data-toggle-panel="right">◨ Inspetor</button>
      </div>`);

    const mainRow = _el('div', { class: 'lab-main-row' });
    const footer = _el('footer', { class: 'lab-footer' }, `
      <span class="lab-footer__status">● <span data-footer-model>A carregar modelo Z-Anatomy...</span></span>
      <span><strong data-footer-systems>1</strong> / 9 Sistemas</span>
      <span><strong data-footer-structures>0</strong> Estruturas visíveis</span>
      <span>● Modo Interativo</span>
      <small>Z-Anatomy &amp; BodyParts3D (CC BY-SA 4.0)</small>`);

    const left = _el('aside', { class: 'lab-left' });
    const center = _el('section', { class: 'lab-center' });
    const right = _el('aside', { class: 'lab-right' });
    root.append(topbar, mainRow, footer);
    mainRow.append(left, center, right);

    function setPanelCollapsed(side, collapsed) {
      root.classList.toggle(`is-${side}-collapsed`, collapsed);
      topbar.querySelector(`[data-toggle-panel="${side}"]`)?.classList.toggle('is-active', !collapsed);
    }

    topbar.querySelectorAll('[data-toggle-panel]').forEach((button) => {
      button.addEventListener('click', () => {
        const side = button.dataset.togglePanel;
        setPanelCollapsed(side, !root.classList.contains(`is-${side}-collapsed`));
      });
    });

    /* ── Esquerda: pesquisa ───────────────────────────────────────────── */
    left.appendChild(_sectionTitle('Pesquisa'));
    const searchInput = _el('input', { width: '100%', boxSizing: 'border-box', padding: '0.5rem 0.6rem', borderRadius: '6px', border: '1px solid #24445e', background: '#071522', color: '#e2e8f0', fontSize: '0.8rem' });
    searchInput.type = 'search';
    searchInput.placeholder = 'Pesquisar estruturas...';
    searchInput.setAttribute('list', 'criza-lab-structures');
    const datalist = _el('datalist');
    datalist.id = 'criza-lab-structures';
    const searchResults = _el('div', { display: 'flex', flexDirection: 'column', gap: '0.25rem', maxHeight: '150px', overflowY: 'auto' });
    left.append(searchInput, datalist, searchResults);

    /* ── Esquerda: constituição do corpo ──────────────────────────────── */
    left.appendChild(_sectionTitle('Constituição do Corpo'));
    const assembly = _el('div', { class: 'lab-assembly' });
    const assemblyHead = _el('div', { class: 'lab-assembly__head' }, `
      <span class="lab-assembly__count" data-assembly-count>1 / 9</span>
      <span class="lab-assembly__label" data-assembly-label>sistema visível</span>`);
    const assemblyBar = _el('div', { class: 'lab-assembly__bar' }, '<span data-assembly-fill style="width:11.1%"></span>');
    const assemblyActions = _el('div', { class: 'lab-assembly__actions' });
    const btnSkeleton = _button('Só esqueleto', { flex: '1', padding: '0.38rem 0.4rem', fontSize: '0.68rem' });
    const btnAll = _button('Montar tudo', { flex: '1', padding: '0.38rem 0.4rem', fontSize: '0.68rem' });
    assemblyActions.append(btnSkeleton, btnAll);
    assembly.append(assemblyHead, assemblyBar, assemblyActions);
    assembly.appendChild(_el('p', { class: 'lab-assembly__hint' }, 'Clique no nome ou no + para adicionar/remover; use a seta para expandir.'));
    left.appendChild(assembly);
    const systemsBox = _el('div', { display: 'flex', flexDirection: 'column', gap: '0.3rem' });
    left.appendChild(systemsBox);

    const clipDetails = _el('details', { class: 'lab-clip-details' });
    clipDetails.appendChild(_el('summary', {}, 'Corte Anatómico · Axial / Sagital / Coronal'));
    clipDetails.appendChild(_el('div', { class: 'lab-clip-axes' }, `
      <button type="button" class="is-active" data-clip-axis="axial">Axial <small>Y</small></button>
      <button type="button" data-clip-axis="sagital">Sagital <small>X</small></button>
      <button type="button" data-clip-axis="coronal">Coronal <small>Z</small></button>`));
    const sliderRow = _el('div', { display: 'flex', alignItems: 'center', gap: '0.5rem' });
    const slider = _el('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '100';
    slider.value = '0';
    slider.style.cssText = 'flex:1;accent-color:#00d2ff;';
    const sliderValue = _el('span', { fontSize: '0.75rem', color: '#00d2ff', minWidth: '38px', textAlign: 'right' }, '0%');
    sliderRow.append(slider, sliderValue);
    clipDetails.append(_el('label', { fontSize: '0.75rem', color: '#8fa9bd' }, 'Profundidade do corte (0%–100%)'), sliderRow);

    const modes = _el('div', { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.3rem' });
    const btnNormal = _button('Normal');
    const btnXray = _button('Raio-X');
    const btnIsolate = _button('Isolar');
    const btnHome = _button('Vista Inicial');
    modes.append(btnNormal, btnXray, btnIsolate, btnHome);
    clipDetails.appendChild(modes);
    left.appendChild(clipDetails);

    /* ── Centro: canvas + overlay + etiqueta + barra ──────────────────── */
    const canvas = _el('canvas', { width: '100%', height: '100%', display: 'block' });
    center.appendChild(canvas);
    const overlay = _el('div', { position: 'absolute', inset: '0', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '0.6rem', background: 'radial-gradient(circle at 50% 45%, #071d2e 0%, #030B17 70%)', zIndex: '5', color: '#8fa9bd', fontSize: '0.85rem' });
    const loadingText = _el('div', {}, 'A inicializar laboratório 3D...');
    const loadingBar = _el('div', { width: '220px', height: '4px', borderRadius: '4px', background: '#12283a', overflow: 'hidden' });
    const loadingFill = _el('div', { width: '10%', height: '100%', background: '#00d2ff', transition: 'width 0.25s' });
    loadingBar.appendChild(loadingFill);
    overlay.append(loadingText, loadingBar);
    center.appendChild(overlay);

    const label = _el('div', { position: 'absolute', left: '0', top: '0', padding: '0.45rem 0.7rem', borderRadius: '8px', border: '1px solid rgba(0,210,255,0.45)', background: 'rgba(3,11,23,0.88)', color: '#e2e8f0', pointerEvents: 'none', zIndex: '4', display: 'none', transform: 'translate(-50%, -120%)', whiteSpace: 'nowrap', boxShadow: '0 6px 24px rgba(0,0,0,0.45)' });
    center.appendChild(label);

    const bottom = _el('div', { position: 'absolute', left: '50%', bottom: '1rem', transform: 'translateX(-50%)', width: 'min(680px, calc(100% - 2rem))', display: 'flex', gap: '0.4rem', alignItems: 'center', padding: '0.45rem', borderRadius: '999px', border: '1px solid #1c3d54', background: 'rgba(3,11,23,0.9)', backdropFilter: 'blur(8px)', zIndex: '6' });
    const chatInput = _el('input', { flex: '1', minWidth: '0', padding: '0.55rem 0.8rem', borderRadius: '999px', border: '1px solid #24445e', background: '#071522', color: '#e2e8f0', fontSize: '0.82rem', outline: 'none' });
    chatInput.placeholder = 'Pergunte sobre a estrutura seleccionada...';
    const sendBtn = _button('Enviar', { borderRadius: '999px', background: '#00d2ff', color: '#03121d', fontWeight: '600', borderColor: '#00d2ff' });
    const micBtn = _button('🎤', { borderRadius: '999px', minWidth: '42px', fontSize: '1rem' });
    const voiceHint = _el('div', { position: 'absolute', left: '50%', bottom: '3.6rem', transform: 'translateX(-50%)', fontSize: '0.72rem', color: '#00d2ff', pointerEvents: 'none', display: 'none' });
    bottom.append(chatInput, sendBtn, micBtn);
    center.append(bottom, voiceHint);

    const dpad = _el('div', { class: 'lab-dpad' }, `
      <button type="button" data-orbit="up" aria-label="Rodar para cima">^</button>
      <button type="button" data-orbit="left" aria-label="Rodar para a esquerda">&lt;</button>
      <button type="button" data-orbit="home" aria-label="Vista inicial" title="Home / Reset">⌂</button>
      <button type="button" data-orbit="right" aria-label="Rodar para a direita">&gt;</button>
      <button type="button" data-orbit="down" aria-label="Rodar para baixo">v</button>`);
    const quickViewport = _el('div', { class: 'lab-quick' }, `
      <button type="button" data-quick="fullscreen" title="Tela Cheia">⛶</button>
      <button type="button" data-quick="focus" title="Focar Estrutura">◎</button>
      <button type="button" data-quick="xray" title="Modo Raio-X">◉</button>
      <button type="button" data-quick="center" title="Centralizar">⊕</button>`);
    const modeBar = _el('div', { class: 'lab-modebar' }, `
      <button type="button" class="is-active" data-tool="rotate">Girar</button>
      <button type="button" data-tool="zoom">Zoom</button>
      <button type="button" data-tool="pan">Mover</button>
      <button type="button" data-tool="reset">Reset</button>`);
    center.append(dpad, quickViewport, modeBar);

    /* ── Direita: inspector ───────────────────────────────────────────── */
    right.innerHTML = `
      <div class="lab-inspector-head">
        <span class="lab-inspector-icon" data-insp-icon>◎</span>
        <div><h2 data-insp-name>Nenhuma estrutura seleccionada</h2></div>
        <span class="lab-inspector-badge" data-insp-badge>● Inactivo</span>
      </div>
      <p class="lab-inspector-desc" data-insp-description>Selecione uma estrutura no modelo 3D, numa das 9 coleções ou use a pesquisa para começar.</p>
      <div class="lab-inspector-section">
        <h3>Controlos Rápidos</h3>
        <label class="lab-switch"><span>Mostrar Nomes Anatómicos</span><input type="checkbox" data-toggle-labels checked /></label>
        <label class="lab-switch"><span>Modo de Transparência</span><input type="checkbox" data-toggle-transparency /></label>
        <label class="lab-switch"><span>Iluminação Dinâmica</span><input type="checkbox" data-toggle-lighting checked /></label>
      </div>
      <div class="lab-inspector-section lab-ai-section">
        <h3>Análise Clínica</h3>
        <div class="lab-ai-actions">
          <button type="button" data-ai="explain">Explicar Estrutura</button>
          <button type="button" data-ai="function">Função Principal</button>
          <button type="button" data-ai="quiz">Quiz Prático 3D</button>
        </div>
        <div class="lab-ai-box" data-ai-box>Selecione uma estrutura no modelo 3D ou use a pesquisa para começar.</div>
      </div>`;

    const inspName = right.querySelector('[data-insp-name]');
    const inspLatin = right.querySelector('[data-insp-latin]');
    const inspMeta = right.querySelector('[data-insp-meta]');
    const inspBadge = right.querySelector('[data-insp-badge]');
    const inspIcon = right.querySelector('[data-insp-icon]');
    const inspDescription = right.querySelector('[data-insp-description]');
    const inspSubstructures = right.querySelector('[data-insp-substructures]');
    const inspCount = right.querySelector('[data-insp-count]');
    const aiBox = right.querySelector('[data-ai-box]');
    const btnExplain = right.querySelector('[data-ai="explain"]');
    const btnFunction = right.querySelector('[data-ai="function"]');
    const btnQuiz = right.querySelector('[data-ai="quiz"]');

    /* ── Three.js ─────────────────────────────────────────────────────── */
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.localClippingEnabled = true;

    const clipPlanes = {
      axial: new THREE.Plane(new THREE.Vector3(0, -1, 0), 100),
      sagital: new THREE.Plane(new THREE.Vector3(-1, 0, 0), 100),
      coronal: new THREE.Plane(new THREE.Vector3(0, 0, -1), 100),
    };

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x030b17);
    scene.fog = new THREE.FogExp2(0x030b17, 0.012);
    const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 100);
    camera.position.set(0, 1.0, 2.7);
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.1;
    controls.minDistance = 0.3;
    controls.maxDistance = 9;
    controls.target.set(0, 1.0, 0);
    controls.update();

    let needsRender = true;
    const cameraTransition = {
      active: false,
      startTime: 0,
      duration: 450,
      startPos: new THREE.Vector3(),
      targetPos: new THREE.Vector3(),
      startLookAt: new THREE.Vector3(),
      targetLookAt: new THREE.Vector3(),
    };
    controls.addEventListener('start', () => {
      cameraTransition.active = false;
      controls.enableDamping = true;
      needsRender = true;
    });
    controls.addEventListener('change', () => { needsRender = true; });

    scene.add(new THREE.HemisphereLight(0xf2f8ff, 0x14283a, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(2.5, 4, 3.5);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xc7e6ff, 0.65);
    fill.position.set(-3.5, 2, 1.5);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(CYAN, 1.1);
    rim.position.set(-2, 2.5, -3.5);
    scene.add(rim);

    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const room = new RoomEnvironment();
      scene.environment = pmrem.fromScene(room, 0.04).texture;
      pmrem.dispose();
    } catch (err) {
      console.warn('[Lab] Ambiente PMREM indisponível:', err);
    }

    const platform = new THREE.Group();
    platform.name = 'holographic-platform';
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 1.32, 96), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    platform.add(ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.32, 96), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.055, side: THREE.DoubleSide, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2;
    platform.add(disc);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(0.42, 64), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.002;
    platform.add(inner);
    scene.add(platform);

    const bodyGroup = new THREE.Group();
    bodyGroup.name = 'z-anatomy-body';
    bodyGroup.rotation.set(0, 0, -Math.PI / 2);
    scene.add(bodyGroup);
    for (const s of SUBSYSTEMS) {
      const g = new THREE.Group();
      g.name = `subsystem-${s.id}`;
      state.subsystems[s.id] = g;
      bodyGroup.add(g);
    }

    const draco = new DRACOLoader();
    draco.setDecoderPath('/draco/');
    draco.preload();
    const loader = new GLTFLoader();
    loader.setDRACOLoader(draco);

    function _setProgress(pct, text) {
      loadingFill.style.width = `${Math.min(100, Math.max(4, pct))}%`;
      if (text) loadingText.textContent = text;
    }

    function _subsystemForUrl(url) {
      return SUBSYSTEMS.find((s) => String(url).includes(`/${s.id}/`))?.id || 'visceral';
    }

    function _registerMesh(mesh, url) {
      if (!mesh || !mesh.isMesh) return;
      const sub = _subsystemForUrl(url);
      mesh.userData.subsystem = sub;
      mesh.userData.isFascia = /fascia|tendon|aponeurosis|retinaculum/i.test(mesh.name);
      if (!mesh.userData.originalMaterial) mesh.userData.originalMaterial = _cloneMaterial(mesh.material);
      const spec = _material(sub, mesh.name);
      mesh.material = spec.material.clone();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => { if (m && m.emissive) m.emissiveIntensity = 0; });
      mesh.visible = true;
      state.meshes.push(mesh);
      _candidateKeys(mesh.name).forEach((k) => { if (!state.meshByName.has(k)) state.meshByName.set(k, mesh); });
    }

    const EXTERNAL_VISCERAL = /penis|scrotum|testis|testicle|vulva|clitoris|labium|perineum|pudend/i;

    function _registerCompleteMesh(mesh) {
      if (!mesh || !mesh.isMesh) return;
      const extras = mesh.userData || {};
      const systemIndex = Number(extras.system_index || 0);
      const system = SYSTEMS.find((item) => Number(item.number) === systemIndex);
      const systemId = system?.id || 'uncategorized';
      const subsystem = extras.system_subsystem || system?.groups?.[0] || 'visceral';
      const sourceName = String(extras.source_name || mesh.name || 'Estrutura').trim();
      mesh.userData.systemId = systemId;
      mesh.userData.systemIndex = systemIndex;
      mesh.userData.subsystem = subsystem;
      mesh.userData.sourceName = sourceName;
      mesh.userData.isFascia = /fascia|tendon|aponeurosis|retinaculum/i.test(sourceName);
      mesh.name = sourceName;
      const spec = _material(subsystem, sourceName);
      mesh.material = spec.material.clone();
      mesh.userData.originalMaterial = spec.material;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => { if (m && m.emissive) m.emissiveIntensity = 0; });
      mesh.visible = state.visibleSystems.has(systemId);
      if (systemId === 'visceral' && EXTERNAL_VISCERAL.test(sourceName)) {
        mesh.userData.externalVisceral = true;
        mesh.visible = false;
      }
      state.meshes.push(mesh);
      _candidateKeys(sourceName).forEach((k) => { if (!state.meshByName.has(k)) state.meshByName.set(k, mesh); });
    }

    async function _isValidBinaryAsset(url) {
      try {
        const resp = await fetch(url, { method: 'HEAD' });
        if (!resp.ok) return false;
        const ct = String(resp.headers.get('content-type') || '').toLowerCase();
        return !ct.includes('text/html');
      } catch {
        return false;
      }
    }

    async function loadCompleteModel() {
      if (state.loaded.has(COMPLETE_MODEL_URL)) return true;
      try {
        let completeAvailable = null;
        try {
          const manifestResp = await fetch('/api/anatomy/manifest');
          if (manifestResp.ok) {
            const ct = String(manifestResp.headers.get('content-type') || '').toLowerCase();
            if (ct.includes('application/json')) {
              const manifest = await manifestResp.json();
              completeAvailable = Boolean(manifest?.completeModel);
            }
          }
        } catch {
          completeAvailable = null;
        }

        if (completeAvailable === false) return false;
        if (completeAvailable === null && !(await _isValidBinaryAsset(COMPLETE_MODEL_URL))) {
          return false;
        }

        const gltf = await new Promise((resolve, reject) => {
          loader.load(COMPLETE_MODEL_URL, resolve, (xhr) => {
            if (xhr.total) _setProgress(Math.round((xhr.loaded / xhr.total) * 100), 'A carregar corpo anatómico completo...');
          }, reject);
        });
        const sceneObj = gltf?.scene || gltf;
        if (!sceneObj || typeof sceneObj.traverse !== 'function') return false;
        bodyGroup.add(sceneObj);
        sceneObj.updateMatrixWorld(true);
        let nodes = 0;
        let meshes = 0;
        sceneObj.traverse((node) => {
          nodes += 1;
          node.visible = true;
          if (node.isMesh) {
            meshes += 1;
            _registerCompleteMesh(node);
          }
        });
        state.loaded.add(COMPLETE_MODEL_URL);
        state.completeModel = true;
        console.info(`[Lab] ${COMPLETE_MODEL_URL}: ${nodes} nós, ${meshes} malhas completas.`);
        return true;
      } catch (err) {
        console.warn('[Lab] Modelo completo indisponível; a usar módulos anatómicos:', err?.message || err);
        return false;
      }
    }

    async function addModel(url) {
      if (state.loaded.has(url)) return true;
      try {
        if (!(await _isValidBinaryAsset(url))) {
          console.warn('[Lab] Ficheiro de modelo indisponível:', url);
          return false;
        }
        const gltf = await new Promise((resolve, reject) => {
          loader.load(url, resolve, (xhr) => {
            if (xhr.total) _setProgress(Math.round((xhr.loaded / xhr.total) * 100), 'A carregar anatomia...');
          }, reject);
        });
        const sceneObj = gltf?.scene || gltf;
        if (!sceneObj || typeof sceneObj.traverse !== 'function') return false;
        bodyGroup.add(sceneObj);
        sceneObj.updateMatrixWorld(true);
        let nodes = 0;
        let meshes = 0;
        sceneObj.traverse((node) => {
          nodes += 1;
          node.visible = true;
          if (node.isMesh) {
            meshes += 1;
            _registerMesh(node, url);
          }
        });
        console.info(`[Lab] ${url}: ${nodes} nós, ${meshes} malhas indexadas.`);
        state.subsystems[_subsystemForUrl(url)].add(sceneObj);
        state.loaded.add(url);
        return true;
      } catch (err) {
        console.warn('[Lab] Falha ao carregar módulo anatómico:', url, err);
        return false;
      }
    }

    function fitBodyGroupToPlatform() {
      const angles = [0, Math.PI / 2, -Math.PI / 2, Math.PI];
      const markers = state.metadata?.markers || {};
      const isHead = /^(root of nose|upper lip|upper eyelid|zygomatic process of frontal bone|squamous part of frontal bone|superior temporal line)/i;
      const isFoot = /^(tuberosity of distal phalanx of foot|tuberosity of navicular bone|tuberosity of cuboid bone|talar sulcus|sustentaculum tali|tarsal sinus)/i;
      const isFront = /^(root of nose|upper lip|upper eyelid|sternal angle|xiphoid process)/i;
      const isBack = /^(spinous process|supreme nuchal line|superior nuchal line|posterior surface of)/i;
      const refs = { head: [], foot: [], front: [], back: [] };
      Object.entries(markers).forEach(([name, m]) => {
        const p = m?.position;
        if (!Array.isArray(p) || p.length < 3) return;
        if (Math.abs(p[0]) + Math.abs(p[1]) + Math.abs(p[2]) < 0.01) return;
        const v = new THREE.Vector3(p[0], p[1], p[2]);
        if (isHead.test(name)) refs.head.push(v);
        if (isFoot.test(name)) refs.foot.push(v);
        if (isFront.test(name)) refs.front.push(v);
        if (isBack.test(name)) refs.back.push(v);
      });
      const axis = (arr, euler, component) => {
        if (!arr.length) return null;
        let sum = 0;
        arr.forEach((v) => { sum += v.clone().applyEuler(euler)[component]; });
        return sum / arr.length;
      };

      let best = null;
      for (const rx of angles) {
        for (const ry of angles) {
          for (const rz of angles) {
            bodyGroup.rotation.set(rx, ry, rz);
            bodyGroup.updateMatrixWorld(true);
            const box = new THREE.Box3().setFromObject(bodyGroup);
            if (box.isEmpty()) continue;
            const candidate = box.getSize(new THREE.Vector3());
            if (!(candidate.y > candidate.x && candidate.y > candidate.z)) continue;
            const euler = new THREE.Euler(rx, ry, rz);
            const headY = axis(refs.head, euler, 'y');
            const footY = axis(refs.foot, euler, 'y');
            const frontZ = axis(refs.front, euler, 'z');
            const backZ = axis(refs.back, euler, 'z');
            let score = candidate.y;
            if (headY != null && footY != null) score += headY > footY ? 100 : -100;
            if (frontZ != null && backZ != null) score += frontZ > backZ ? 10 : -10;
            if (!best || score > best.score) best = { rx, ry, rz, score };
          }
        }
      }
      if (!best) best = { rx: -Math.PI / 2, ry: 0, rz: 0 };

      bodyGroup.rotation.set(best.rx, best.ry, best.rz);
      bodyGroup.rotation.z += Math.PI;
      bodyGroup.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(bodyGroup);
      if (box.isEmpty()) return;
      const rawSize = box.getSize(new THREE.Vector3());
      const scale = 2.0 / Math.max(rawSize.x, rawSize.y, rawSize.z);
      bodyGroup.scale.setScalar(scale);
      bodyGroup.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(bodyGroup);
      const center = scaledBox.getCenter(new THREE.Vector3());
      bodyGroup.position.set(-center.x, -scaledBox.min.y, -center.z);
      bodyGroup.updateMatrixWorld(true);
      state.clipBounds = new THREE.Box3().setFromObject(bodyGroup).clone();
      camera.position.set(0, 1.0, 2.7);
      controls.target.set(0, 1.0, 0);
      controls.update();
      const size = scaledBox.getSize(new THREE.Vector3());
      console.log('[FIT]', size);
    }

    function fitCompleteModel() {
      bodyGroup.rotation.set(0, 0, 0);
      bodyGroup.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(bodyGroup);
      if (box.isEmpty()) return;
      const rawSize = box.getSize(new THREE.Vector3());
      const scale = 2.0 / Math.max(rawSize.x, rawSize.y, rawSize.z);
      bodyGroup.scale.setScalar(scale);
      bodyGroup.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(bodyGroup);
      const center = scaledBox.getCenter(new THREE.Vector3());
      bodyGroup.position.set(-center.x, -scaledBox.min.y, -center.z);
      bodyGroup.updateMatrixWorld(true);
      state.clipBounds = new THREE.Box3().setFromObject(bodyGroup).clone();
      camera.position.set(0, 1.0, 2.7);
      controls.target.set(0, 1.0, 0);
      controls.update();
      console.log('[FIT-COMPLETE]', scaledBox.getSize(new THREE.Vector3()));
    }

    function updateAssembly() {
      const visible = state.completeModel
        ? SYSTEMS.filter((system) => state.visibleSystems.has(system.id)).length
        : SYSTEMS.filter((system) => _collectionMeshes(system.id).some((mesh) => mesh.visible)).length;
      const count = root.querySelector('[data-assembly-count]');
      const label = root.querySelector('[data-assembly-label]');
      const fill = root.querySelector('[data-assembly-fill]');
      if (count) count.textContent = `${visible} / ${SYSTEMS.length}`;
      if (label) label.textContent = visible === 1 ? 'sistema visível' : 'sistemas visíveis';
      if (fill) fill.style.width = `${(visible / SYSTEMS.length) * 100}%`;
    }

    function _applyVisibility() {
      if (state.mode === 'isolated' && state.selectedMesh) {
        state.meshes.forEach((mesh) => { mesh.visible = !mesh.userData.externalVisceral && mesh === state.selectedMesh; });
        needsRender = true;
        return;
      }
      state.meshes.forEach((mesh) => {
        if (mesh.userData.externalVisceral) {
          mesh.visible = false;
          return;
        }
        const systemId = mesh.userData.systemId;
        if (systemId) {
          mesh.visible = state.visibleSystems.has(systemId);
        } else {
          const ids = _systemsForMesh(mesh);
          mesh.visible = ids.some((id) => state.visibleSystems.has(id));
        }
      });
      SUBSYSTEMS.forEach((item) => {
        const group = state.subsystems[item.id];
        if (!group) return;
        group.visible = SYSTEMS.some((system) => state.visibleSystems.has(system.id) && system.groups.includes(item.id));
      });
      needsRender = true;
    }

    function setSystemVisible(id, visible) {
      if (!SYSTEM_BY_ID[id]) return;
      if (visible) {
        if (id === 'muscular') state.visibleSystems.delete('regions');
        state.visibleSystems.add(id);
      } else state.visibleSystems.delete(id);
      if (!visible && state.activeSystem === id) {
        state.activeSystem = SYSTEMS.find((system) => state.visibleSystems.has(system.id))?.id || 'all';
      }
      if (!visible && state.selectedMesh?.userData?.systemId === id) {
        const cleared = state.selectedMesh;
        state.selectedMesh = null;
        state.selectedInfo = null;
        label.style.display = 'none';
        const mats = Array.isArray(cleared.material) ? cleared.material : [cleared.material];
        mats.forEach((m) => { if (m?.emissive) m.emissive.setHex(0x000000); });
      }
      _applyVisibility();
      renderOutliner();
      updateAssembly();
      updateFooter();
    }

    function showOnlySkeleton() {
      state.visibleSystems = new Set(['skeletal']);
      state.outlinerExpanded.add('skeletal');
      state.selectedMesh = null;
      state.selectedInfo = null;
      selectSystem('skeletal');
    }

    function showAllSystems() {
      if (state.mode === 'isolated') _setMode('normal');
      state.visibleSystems = new Set(SYSTEMS.filter((system) => system.id !== 'regions').map((system) => system.id));
      state.outlinerExpanded = new Set(SYSTEMS.map((system) => system.id));
      _applyVisibility();
      renderOutliner();
      updateAssembly();
      updateFooter();
    }

    btnSkeleton.addEventListener('click', () => { showOnlySkeleton(); });
    btnAll.addEventListener('click', () => { showAllSystems(); });

    function _activeClippingPlanes() {
      return state.expansion > 0 && state.clipBounds ? [clipPlanes[state.clipAxis]] : [];
    }

    function _updateClipping(forceApply = false) {
      const box = state.clipBounds;
      if (!box) return;
      const amount = state.expansion / 100;
      clipPlanes.axial.constant = box.max.y - (box.max.y - box.min.y) * amount;
      clipPlanes.sagital.constant = box.max.x - (box.max.x - box.min.x) * amount;
      clipPlanes.coronal.constant = box.max.z - (box.max.z - box.min.z) * amount;
      const planes = _activeClippingPlanes();
      const sample = state.meshes.find((mesh) => mesh.material);
      const sampleMat = sample ? (Array.isArray(sample.material) ? sample.material[0] : sample.material) : null;
      const hasPlanes = Boolean(sampleMat?.clippingPlanes?.length);
      if (forceApply || (planes.length > 0) !== hasPlanes) _applyMaterials();
      needsRender = true;
    }

    function _applyMaterials() {
      const clippingPlanes = _activeClippingPlanes();
      state.meshes.forEach((mesh) => {
        const base = mesh.userData.originalMaterial;
        if (!base) return;
        const src = Array.isArray(base) ? base : [base];
        let mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        if (mats.length !== src.length) {
          mesh.material = _cloneMaterial(base);
          mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        }
        const selected = state.selectedMesh === mesh;
        mats.forEach((m, i) => {
          const original = src[i] || src[0];
          if (!m || !original) return;
          if ('color' in m && 'color' in original) m.color.copy(original.color);
          if (m.emissive) m.emissive.setHex(0x000000);
          m.transparent = state.transparency;
          m.opacity = state.transparency ? 0.32 : 1;
          m.depthWrite = !state.transparency;
          m.clippingPlanes = clippingPlanes;
          m.clipShadows = true;
          m.needsUpdate = true;
        });
      });
      _applyVisibility();
      if (state.mode === 'xray' || state.transparency) {
        state.meshes.forEach((m) => {
          if (m === state.selectedMesh || !m.visible) return;
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          mats.forEach((x) => {
            if (!x) return;
            x.transparent = true;
            x.opacity = state.mode === 'xray' ? 0.12 : 0.32;
            x.depthWrite = false;
            x.needsUpdate = true;
          });
        });
        if (state.selectedMesh) {
          const mats = Array.isArray(state.selectedMesh.material) ? state.selectedMesh.material : [state.selectedMesh.material];
          mats.forEach((m) => {
            if (!m || !m.emissive) return;
            m.emissive.setHex(CYAN);
            m.emissiveIntensity = 0.5;
          });
        }
      }
    }

    function _applyExpansion() {
      const alpha = Math.max(0.06, 1 - (state.expansion / 100) * 0.92);
      state.meshes.forEach((mesh) => {
        if (!['muscular', 'skeletal'].includes(mesh.userData.subsystem)) return;
        if (!mesh.visible) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          if (!m) return;
          m.transparent = true;
          m.opacity = alpha;
          m.depthWrite = false;
          m.needsUpdate = true;
        });
      });
    }

    function _polygons(mesh) {
      if (!mesh?.geometry) return 0;
      const g = mesh.geometry;
      const n = g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0);
      return Math.round(n / 3).toLocaleString('pt-PT');
    }

    function _resolveInfo(mesh) {
      const raw = mesh?.name || '';
      const keys = [..._candidateKeys(raw)];
      for (const k of keys) {
        const found = state.indexByName.get(k);
        if (found) return found;
      }
      for (const k of keys) {
        if (k.length < 5) continue;
        for (const [idxKey, entry] of state.indexByName) {
          if (idxKey === k || idxKey.startsWith(k) || k.startsWith(idxKey)) return entry;
        }
      }
      const clean = raw.replace(/[._](r|l|j|o|i|t|g)$/i, '').replace(/(?:_\d+|\.\d+)$/, '').replace(/_/g, ' ').trim();
      return { name_pt: clean, name_la: clean, name_en: raw, ta2_id: '—', subsystem: mesh?.userData?.subsystem || 'visceral', module: '' };
    }

    function _renderSubstructureList(meshes) {
      if (!inspSubstructures) return;
      const list = state.showAllSubstructures ? meshes : meshes.slice(0, 6);
      inspSubstructures.innerHTML = list.length
        ? list.map((mesh, index) => `<button type="button" data-sub-mesh="${index}"><span>◇</span>${_safeText(mesh.name || 'Estrutura')}</button>`).join('')
        : '<p class="lab-substructures-empty">Sem subestruturas carregadas nesta coleção.</p>';
      inspSubstructures.querySelectorAll('[data-sub-mesh]').forEach((button) => {
        button.addEventListener('click', () => {
          const mesh = list[Number(button.dataset.subMesh)];
          if (!mesh) return;
          _showInfo(_resolveInfo(mesh), mesh);
          focusOnObject(mesh);
        });
      });
    }

    function _showInfo(info, mesh) {
      const previous = state.selectedMesh;
      state.selectedInfo = info;
      state.selectedMesh = mesh || null;
      inspName.textContent = info?.name_pt || 'Estrutura';
      inspBadge.textContent = mesh ? '● Ativo' : '● Inactivo';
      inspBadge.classList.toggle('is-active', Boolean(mesh));
      inspIcon.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2">${SYSTEM_BY_ID[mesh?.userData?.subsystem]?.icon || SYSTEMS[0].icon}</svg>`;
      const system = mesh ? SYSTEMS.find((item) => item.id === mesh.userData.systemId) : null;
      inspDescription.textContent = mesh
        ? `${info?.name_pt || 'Estrutura'} — ${system?.description || 'Estrutura anatómica do corpo humano.'}`
        : 'Selecione uma estrutura no modelo 3D ou numa coleção para ver a descrição anatómica e funcional.';
      if (previous !== state.selectedMesh && (state.mode === 'xray' || state.mode === 'isolated' || state.transparency)) _applyMaterials();
    }

    function focusOnObject(mesh) {
      if (!mesh) return;
      const box = new THREE.Box3().setFromObject(mesh);
      if (box.isEmpty()) return;
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.08);
      const distance = Math.min(Math.max(maxDim * 2.8, 0.35), 2.2);

      const dir = new THREE.Vector3().subVectors(camera.position, controls.target).normalize();
      if (dir.lengthSq() < 0.001) dir.set(0, 0, 1);

      cameraTransition.startTime = performance.now();
      cameraTransition.startPos.copy(camera.position);
      cameraTransition.startLookAt.copy(controls.target);
      cameraTransition.targetLookAt.copy(center);
      cameraTransition.targetPos.copy(center).addScaledVector(dir, distance);
      cameraTransition.active = true;
      controls.enableDamping = false;
      needsRender = true;
    }

    function _setMode(mode) {
      state.mode = state.mode === mode ? 'normal' : mode;
      const active = { background: 'rgba(0,210,255,0.2)', borderColor: '#00d2ff', color: '#ffffff' };
      [btnNormal, btnXray, btnIsolate].forEach((b) => Object.assign(b.style, { background: 'rgba(0,210,255,0.06)', borderColor: '#24445e', color: '#cfe6f5' }));
      if (state.mode === 'xray') Object.assign(btnXray.style, active);
      if (state.mode === 'isolated') Object.assign(btnIsolate.style, active);
      if (state.mode === 'normal') Object.assign(btnNormal.style, active);
      _applyMaterials();
      needsRender = true;
    }

    /* ── Pesquisa TA2 ─────────────────────────────────────────────────── */
    state.metadataReady = (async () => {
      try {
        const resp = await fetch(METADATA_URL);
        const contentType = String(resp.headers.get('content-type') || '').toLowerCase();
        if (resp.ok && !contentType.includes('text/html')) {
          state.metadata = await resp.json();
          const registerIndex = (name, entry) => {
            _candidateKeys(name).forEach((k) => { if (!state.indexByName.has(k)) state.indexByName.set(k, entry); });
          };
          const organs = state.metadata.organs || {};
          Object.entries(organs).forEach(([name, info]) => {
            const entry = { ...info, name_en: info.name_en || name };
            state.entries.push(entry);
            registerIndex(name, entry);
            registerIndex(info.name_en || name, entry);
          });
          const markers = state.metadata.markers || {};
          Object.entries(markers).forEach(([name, m]) => {
            const entry = { name_pt: m.label_pt, name_la: m.label_la, name_en: m.target || name, ta2_id: '—', subsystem: 'visceral', module: '' };
            registerIndex(name, entry);
            registerIndex(m.target, entry);
          });
          state.entries.slice(0, 4000).forEach((e) => {
            const opt = document.createElement('option');
            opt.value = `${e.name_pt} — ${e.name_la}`;
            datalist.appendChild(opt);
          });
        }
      } catch (err) {
        console.warn('[Lab] Índice TA2 indisponível:', err);
      }
    })();

    function _runSearch(query) {
      const q = String(query || '').trim().toLowerCase();
      searchResults.innerHTML = '';
      if (!q || q.length < 2) return;
      const hits = state.entries.filter((e) => `${e.name_pt} ${e.name_la} ${e.name_en}`.toLowerCase().includes(q)).slice(0, 12);
      hits.forEach((entry) => {
        const item = _el('button', { textAlign: 'left', padding: '0.35rem 0.45rem', border: 'none', borderRadius: '4px', background: 'rgba(0,210,255,0.05)', color: '#b9cfdf', fontSize: '0.72rem', cursor: 'pointer' }, `${_safeText(entry.name_pt)} · ${_safeText(entry.name_la)}`);
        item.addEventListener('click', async () => {
          if (!state.completeModel) {
            const sub = SUBSYSTEMS.find((s) => entry.module?.includes(`/${s.id}/`));
            if (sub && (!state.loaded.has(sub.files[0]) || !state.subsystems[sub.id].visible)) {
              for (const f of sub.files) await addModel(f);
              SYSTEMS.filter((system) => system.groups.includes(sub.id)).forEach((system) => state.visibleSystems.add(system.id));
              _applyVisibility();
              _applyMaterials();
              renderOutliner();
              updateAssembly();
              updateFooter();
            }
          }
          let mesh = null;
          for (const k of _candidateKeys(entry.name_en || entry.name_pt)) {
            mesh = state.meshByName.get(k);
            if (mesh) break;
          }
          if (!mesh) mesh = state.meshes.find((m) => _sanitizeName(m.name).startsWith(_sanitizeName(entry.name_en || '').slice(0, 8)));
          if (mesh?.userData?.systemId && !state.visibleSystems.has(mesh.userData.systemId)) {
            const systemId = mesh.userData.systemId;
            state.visibleSystems.add(systemId);
            state.activeSystem = systemId;
            state.outlinerExpanded.add(systemId);
            _applyVisibility();
            _applyMaterials();
            renderOutliner();
            updateAssembly();
            updateFooter();
          }
          _showInfo(entry, mesh);
          if (mesh) focusOnObject(mesh);
          searchResults.innerHTML = '';
          searchInput.value = '';
        });
        searchResults.appendChild(item);
      });
    }
    searchInput.addEventListener('input', (e) => _runSearch(e.target.value));

    async function _focusFromAction() {
      const action = consumeLabFocus();
      if (!action) return false;
      const wanted = String(action.label || action.target || '').trim();
      const target = String(action.target || '').trim();
      if (!wanted) return false;
      const exact = _sanitizeName(wanted);
      let entry = state.entries.find((item) => (
        [item.name_pt, item.name_la, item.name_en, target]
          .some((value) => _sanitizeName(value) === exact)
      ));
      if (!entry && wanted.length > 2) {
        entry = state.entries.find((item) => (
          `${item.name_pt} ${item.name_la} ${item.name_en}`.toLowerCase().includes(wanted.toLowerCase())
        )) || null;
      }
      if (!state.completeModel && entry?.module) {
        const sub = SUBSYSTEMS.find((s) => entry.module.includes(`/${s.id}/`));
        if (sub) {
          for (const file of sub.files) await addModel(file);
          SYSTEMS.filter((system) => system.groups.includes(sub.id)).forEach((system) => state.visibleSystems.add(system.id));
          _applyVisibility();
          _applyMaterials();
          renderOutliner();
          updateAssembly();
          updateFooter();
        }
      }
      const keys = entry
        ? [..._candidateKeys(entry.name_en || ''), ..._candidateKeys(entry.name_pt || ''), ..._candidateKeys(target)]
        : _candidateKeys(target);
      let mesh = null;
      for (const key of keys) {
        if (state.meshByName.has(key)) { mesh = state.meshByName.get(key); break; }
      }
      if (!mesh && target) {
        const stub = _sanitizeName(target).slice(0, 6);
        mesh = state.meshes.find((item) => _sanitizeName(item.name).includes(stub)) || null;
      }
      if (mesh?.userData?.systemId && !state.visibleSystems.has(mesh.userData.systemId)) {
        const systemId = mesh.userData.systemId;
        state.visibleSystems.add(systemId);
        state.activeSystem = systemId;
        state.outlinerExpanded.add(systemId);
        _applyVisibility();
        _applyMaterials();
        renderOutliner();
        updateAssembly();
        updateFooter();
      }
      const info = entry || { name_pt: wanted, name_la: '', name_en: target, ta2_id: '—', subsystem: '' };
      _showInfo(info, mesh);
      searchInput.value = info.name_pt || wanted;
      if (mesh) focusOnObject(mesh);
      else aiBox.textContent = `Estrutura "${wanted}" não encontrada nos modelos carregados.`;
      return true;
    }

    /* ── Outliner das 9 coleções Z-Anatomy ────────────────────────────── */
    function _meshesForSystem(id) {
      return state.meshes.filter((mesh) => _systemsForMesh(mesh).includes(id));
    }

    function _collectionMeshes(id) {
      const system = SYSTEM_BY_ID[id];
      const direct = _meshesForSystem(id);
      if (direct.length || !system?.groups.length) return direct;
      return state.meshes.filter((mesh) => system.groups.includes(mesh.userData.subsystem));
    }

    function renderOutliner() {
      systemsBox.innerHTML = '';
      const ids = [...SYSTEMS.map((system) => system.id), 'uncategorized'];
      ids.forEach((id) => {
        const system = SYSTEM_BY_ID[id];
        const meshes = _collectionMeshes(id);
        if (id === 'uncategorized' && !meshes.length) return;
        const visible = state.visibleSystems.has(id) && (state.completeModel || meshes.some((mesh) => mesh.visible));
        const rowLabel = system ? `${system.number}. ${system.label}` : 'Outras / Não classificadas';
        const color = system?.color || '#94a3b8';
        const group = _el('div', { class: 'lab-outliner-group' });
        group.dataset.system = id;
        group.classList.toggle('is-selected', state.activeSystem === id);
        group.classList.toggle('is-visible', visible);
        group.classList.toggle('is-hidden', !visible);
        const head = _el('button', { type: 'button', class: 'lab-outliner-head' }, `
          <span class="lab-outliner-caret">${state.outlinerExpanded.has(id) ? '▾' : '▸'}</span>
          <span class="lab-outliner-dot" style="background:${color}"></span>
          <span class="lab-outliner-label" title="${system ? 'Adicionar ou remover do corpo' : 'Mostrar ou ocultar'}">${_safeText(rowLabel)}</span>
          <span class="lab-outliner-count">${meshes.length}</span>`);
        const eye = _el('button', { type: 'button', class: `lab-outliner-eye${visible ? ' is-on' : ''}` }, visible ? '✓' : '＋');
        eye.title = visible ? 'Remover do corpo' : 'Adicionar ao corpo';
        eye.setAttribute('aria-pressed', visible ? 'true' : 'false');
        const bar = _el('div', { class: 'lab-outliner-bar' });
        if (system) {
          const select = _el('button', { type: 'button', class: 'lab-outliner-select' }, '◎');
          select.title = 'Destacar sistema no modelo';
          select.addEventListener('click', (event) => {
            event.stopPropagation();
            selectSystem(id);
          });
          bar.append(head, select, eye);
        } else {
          bar.append(head, eye);
        }
        group.appendChild(bar);

        if (state.outlinerExpanded.has(id)) {
          const list = _el('div', { class: 'lab-outliner-list' });
          const shown = state.showAllSubstructures ? meshes : meshes.slice(0, 10);
          shown.forEach((mesh) => {
            const row = _el('div', { class: 'lab-outliner-item' });
            const name = _el('button', { type: 'button', class: 'lab-outliner-item__name' }, _safeText(mesh.name || 'Estrutura'));
            name.addEventListener('click', () => {
              _showInfo(_resolveInfo(mesh), mesh);
              focusOnObject(mesh);
            });
            const itemEye = _el('button', { type: 'button', class: 'lab-outliner-item__eye' }, mesh.visible ? '👁' : '🚫');
            itemEye.title = 'Visibilidade';
            itemEye.addEventListener('click', (event) => {
              event.stopPropagation();
              mesh.visible = !mesh.visible;
              itemEye.textContent = mesh.visible ? '👁' : '🚫';
              needsRender = true;
              updateFooter();
            });
            row.append(name, itemEye);
            list.appendChild(row);
          });
          if (!meshes.length) {
            list.appendChild(_el('p', { class: 'lab-substructures-empty' }, 'Sem malhas carregadas para este sistema.'));
          }
          if (meshes.length > shown.length) {
            const more = _el('button', { type: 'button', class: 'lab-link' }, `Ver mais (${meshes.length - shown.length})`);
            more.addEventListener('click', () => { state.showAllSubstructures = true; renderOutliner(); });
            list.appendChild(more);
          }
          group.appendChild(list);
        }

        head.addEventListener('click', () => {
          if (state.outlinerExpanded.has(id)) state.outlinerExpanded.delete(id);
          else state.outlinerExpanded.add(id);
          renderOutliner();
        });
        const labelButton = head.querySelector('.lab-outliner-label');
        if (labelButton) {
          labelButton.addEventListener('click', (event) => {
            event.stopPropagation();
            eye.click();
          });
        }
        eye.addEventListener('click', async (event) => {
          event.stopPropagation();
          if (id === 'uncategorized') {
            const shouldShow = !state.visibleSystems.has(id);
            if (shouldShow) state.visibleSystems.add(id);
            else state.visibleSystems.delete(id);
            _applyVisibility();
            renderOutliner();
            updateFooter();
            return;
          }
          const shouldShow = !state.visibleSystems.has(id);
          let loadedMissing = false;
          if (!state.completeModel && shouldShow) {
            const missing = _filesForSystem(id).filter((file) => !state.loaded.has(file));
            if (missing.length) {
              for (const file of missing) await addModel(file);
              loadedMissing = true;
              SYSTEMS
                .filter((item) => item.groups.some((group) => system.groups.includes(group)))
                .forEach((item) => state.visibleSystems.add(item.id));
            }
          }
          setSystemVisible(id, shouldShow);
          if (loadedMissing) _applyMaterials();
        });
        systemsBox.appendChild(group);
      });
    }

    async function selectSystem(id) {
      const system = SYSTEM_BY_ID[id];
      if (!system) return;
      if (state.mode === 'isolated') _setMode('normal');
      state.activeSystem = id;
      state.outlinerExpanded.add(id);
      state.visibleSystems.add(id);
      if (!state.completeModel) {
        for (const file of _filesForSystem(id)) await addModel(file);
        SYSTEMS
          .filter((item) => item.groups.some((group) => system.groups.includes(group)))
          .forEach((item) => state.visibleSystems.add(item.id));
      }
      if (state.completeModel) _applyVisibility();
      else _applyMaterials();
      renderOutliner();
      updateAssembly();
      updateFooter();
      inspName.textContent = `${system.number}. ${system.label}`;
      inspBadge.textContent = '● Ativo';
      inspBadge.classList.add('is-active');
      inspIcon.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2">${system.icon}</svg>`;
      inspDescription.textContent = system.description;
      aiBox.textContent = `Sistema ${system.label} adicionado ao corpo. Pergunte sobre uma estrutura específica.`;
      needsRender = true;
    }

    root.querySelectorAll('[data-clip-axis]').forEach((button) => {
      button.addEventListener('click', () => {
        state.clipAxis = button.dataset.clipAxis;
        root.querySelectorAll('[data-clip-axis]').forEach((item) => {
          item.classList.toggle('is-active', item === button);
        });
        _updateClipping(true);
      });
    });

    slider.addEventListener('input', (e) => {
      state.expansion = Number(e.target.value);
      sliderValue.textContent = `${state.expansion}%`;
      _updateClipping();
    });
    btnNormal.addEventListener('click', () => _setMode('normal'));
    btnXray.addEventListener('click', () => _setMode('xray'));
    btnIsolate.addEventListener('click', () => _setMode('isolated'));
    btnHome.addEventListener('click', () => {
      cameraTransition.startTime = performance.now();
      cameraTransition.startPos.copy(camera.position);
      cameraTransition.startLookAt.copy(controls.target);
      cameraTransition.targetLookAt.set(0, 1.0, 0);
      cameraTransition.targetPos.set(0, 1.0, 2.7);
      cameraTransition.active = true;
      controls.enableDamping = false;
      needsRender = true;
    });

    function resetView() {
      cameraTransition.startTime = performance.now();
      cameraTransition.startPos.copy(camera.position);
      cameraTransition.startLookAt.copy(controls.target);
      cameraTransition.targetLookAt.set(0, 1.0, 0);
      cameraTransition.targetPos.set(0, 1.0, 2.7);
      cameraTransition.active = true;
      controls.enableDamping = false;
      needsRender = true;
    }

    function orbitBy(dTheta, dPhi) {
      const offset = camera.position.clone().sub(controls.target);
      const spherical = new THREE.Spherical().setFromVector3(offset);
      spherical.theta += dTheta;
      spherical.phi = Math.max(0.08, Math.min(Math.PI - 0.08, spherical.phi + dPhi));
      camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(spherical));
      controls.update();
      needsRender = true;
    }

    root.querySelectorAll('[data-orbit]').forEach((button) => {
      button.addEventListener('click', () => {
        const action = button.dataset.orbit;
        if (action === 'home') { resetView(); return; }
        if (action === 'up') orbitBy(0, -0.16);
        if (action === 'down') orbitBy(0, 0.16);
        if (action === 'left') orbitBy(-0.16, 0);
        if (action === 'right') orbitBy(0.16, 0);
      });
    });

    root.querySelectorAll('[data-quick]').forEach((button) => {
      button.addEventListener('click', () => {
        const action = button.dataset.quick;
        if (action === 'fullscreen') {
          if (document.fullscreenElement) document.exitFullscreen?.();
          else center.requestFullscreen?.();
        } else if (action === 'focus') {
          if (state.selectedMesh) focusOnObject(state.selectedMesh);
          else aiBox.textContent = 'Selecione primeiro uma estrutura no modelo 3D.';
        } else if (action === 'xray') {
          _setMode('xray');
        } else if (action === 'center') {
          resetView();
        }
      });
    });

    root.querySelectorAll('[data-tool]').forEach((button) => {
      button.addEventListener('click', () => {
        const tool = button.dataset.tool;
        if (tool === 'reset') {
          controls.mouseButtons = {
            LEFT: THREE.MOUSE.ROTATE,
            MIDDLE: THREE.MOUSE.DOLLY,
            RIGHT: THREE.MOUSE.PAN,
          };
          resetView();
        } else {
          const mode = tool === 'zoom' ? THREE.MOUSE.DOLLY : tool === 'pan' ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
          controls.mouseButtons = { LEFT: mode, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
        }
        root.querySelectorAll('[data-tool]').forEach((item) => item.classList.toggle('is-active', item === button));
      });
    });

    root.querySelector('[data-toggle-labels]').addEventListener('change', (event) => {
      state.labelsEnabled = event.target.checked;
      if (!state.labelsEnabled) label.style.display = 'none';
    });
    root.querySelector('[data-toggle-transparency]').addEventListener('change', (event) => {
      state.transparency = event.target.checked;
      _applyMaterials();
      needsRender = true;
    });
    root.querySelector('[data-toggle-lighting]').addEventListener('change', (event) => {
      state.dynamicLighting = event.target.checked;
      key.intensity = state.dynamicLighting ? 1.6 : 0.6;
      rim.intensity = state.dynamicLighting ? 1.1 : 0.25;
      needsRender = true;
    });
    right.querySelector('[data-insp-more]')?.addEventListener('click', () => {
      state.showAllSubstructures = !state.showAllSubstructures;
      renderOutliner();
      _renderSubstructureList(state.activeSystem === 'all' ? state.meshes : _collectionMeshes(state.activeSystem));
    });

    function updateFooter() {
      const modelText = root.querySelector('[data-footer-model]');
      modelText.textContent = state.completeModel
        ? 'Corpo anatómico completo carregado'
        : state.loaded.size > 0
          ? 'Modelo Z-Anatomy carregado com sucesso!'
          : 'Falha ao carregar o modelo Z-Anatomy';
      const visibleTotal = state.meshes.filter((mesh) => mesh.visible).length;
      const total = visibleTotal.toLocaleString('pt-PT');
      root.querySelectorAll('[data-footer-structures]').forEach((element) => { element.textContent = total; });
      root.querySelector('[data-topbar-structures]').textContent = `${total} estruturas`;
      const visibleSystems = state.completeModel
        ? SYSTEMS.filter((system) => state.visibleSystems.has(system.id)).length
        : SYSTEMS.filter((system) => _collectionMeshes(system.id).some((mesh) => mesh.visible)).length;
      root.querySelector('[data-footer-systems]').textContent = String(visibleSystems);
    }

    /* ── Raycaster + etiqueta flutuante ───────────────────────────────── */
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downAt = null;

    function _pick() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(state.meshes.filter((m) => m.visible), true);
      return hits.find((h) => {
        let n = h.object;
        while (n) { if (n.visible === false) return false; n = n.parent; }
        return true;
      }) || null;
    }

    function _positionLabel(mesh) {
      if (!mesh || !state.labelsEnabled) { label.style.display = 'none'; return; }
      const box = new THREE.Box3().setFromObject(mesh);
      const c = new THREE.Vector3();
      box.getCenter(c);
      const v = c.project(camera);
      const rect = canvas.getBoundingClientRect();
      label.style.display = 'block';
      label.style.left = `${(v.x * 0.5 + 0.5) * rect.width}px`;
      label.style.top = `${(-v.y * 0.5 + 0.5) * rect.height}px`;
      const info = state.selectedInfo;
      label.innerHTML = `<strong style="color:#00d2ff">${_safeText(info?.name_pt || 'Estrutura')}</strong><br><span style="font-size:0.72rem;font-style:italic;color:#8fa9bd">${_safeText(info?.name_la || '')}</span>`;
    }

    let lastHoverAt = 0;
    canvas.addEventListener('pointermove', (event) => {
      canvas.style.cursor = 'grab';
      if (!state.labelsEnabled || performance.now() - lastHoverAt < 70) return;
      lastHoverAt = performance.now();
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      const hit = _pick();
      if (!hit) { label.style.display = 'none'; return; }
      const info = _resolveInfo(hit.object);
      label.innerHTML = `<strong style="color:#00d2ff">${_safeText(info?.name_pt || 'Estrutura')}</strong><br><span style="font-size:0.72rem;font-style:italic;color:#8fa9bd">${_safeText(info?.name_la || '')}</span>`;
      label.style.display = 'block';
      label.style.left = `${event.clientX - rect.left + 12}px`;
      label.style.top = `${event.clientY - rect.top + 12}px`;
    });
    canvas.addEventListener('pointerleave', () => { label.style.display = 'none'; });
    canvas.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY }; });
    canvas.addEventListener('pointerup', (e) => {
      if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 5) return;
      downAt = null;
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      const hit = _pick();
      if (!hit) return;
      state.selectedMesh = hit.object;
      const info = _resolveInfo(hit.object);
      _showInfo(info, hit.object);
      _positionLabel(hit.object);
      focusOnObject(hit.object);
    });

    /* ── Chat / IA ────────────────────────────────────────────────────── */
    async function ask(prompt) {
      const question = String(prompt || '').trim();
      if (!question) return;
      aiBox.innerHTML = '<em style="color:#5d8ba8">A consultar o CRIZA AI...</em>';
      const info = state.selectedInfo;
      const context = info
        ? `Contexto anatómico — Estrutura: ${info.name_pt}; Nome em Latim (Terminologia Anatomica): ${info.name_la}; Código TA2: ${info.ta2_id || 'n/d'}; Subsistema: ${SUBSYSTEM_LABEL[info.subsystem] || info.subsystem || 'geral'}.\n\nResponde em Português de Portugal, com rigor anatómico e clínico, de forma clara e didática.\n\nPergunta do utilizador: ${question}`
        : `Responde em Português de Portugal, com rigor clínico e de forma clara.\n\nPergunta do utilizador: ${question}`;
      try {
        const result = await sendChatMessage(context, 'criza-lab', null, 120000);
        let text = result?.response || result?.message || (typeof result === 'string' ? result : '');
        text = String(text || '').trim();
        if (!text || /não consegui obter uma resposta do modelo/i.test(text)) {
          text = 'O modelo não devolveu uma resposta neste momento. Tente novamente dentro de alguns instantes.';
        }
        const html = _safeText(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
        const agent = result?.metadata?.agent_name || 'CRIZA AI';
        aiBox.innerHTML = `<div style="color:#00d2ff;font-size:0.7rem;margin-bottom:0.35rem">${_safeText(agent)}</div><div>${html}</div>`;
      } catch (err) {
        console.error('[Lab] Erro ao consultar IA:', err);
        aiBox.innerHTML = `<span style="color:#ff8b8b">Não foi possível contactar o CRIZA AI. ${_safeText(err?.message || '')}</span>`;
      }
    }

    sendBtn.addEventListener('click', () => { const v = chatInput.value; chatInput.value = ''; ask(v); });
    chatInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const v = chatInput.value; chatInput.value = ''; ask(v); } });
    btnExplain.addEventListener('click', () => ask('Explica esta estrutura anatómica de forma clara e didática.'));
    btnFunction.addEventListener('click', () => ask('Qual é a função principal desta estrutura anatómica?'));
    btnQuiz.addEventListener('click', () => ask('Cria um quiz prático de 3 perguntas sobre esta estrutura anatómica.'));

    /* ── Voz (Web Speech API, pt-PT) ──────────────────────────────────── */
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) {
      micBtn.title = 'Perguntar por voz (pt-PT)';
      micBtn.addEventListener('click', () => {
        if (state.listening) { state.recognition?.stop(); return; }
        try {
          const rec = new SR();
          rec.lang = 'pt-PT';
          rec.interimResults = true;
          rec.continuous = false;
          state.recognition = rec;
          rec.onstart = () => {
            state.listening = true;
            micBtn.textContent = '🔴';
            micBtn.style.animation = 'pulse 1s infinite';
            voiceHint.style.display = 'block';
            voiceHint.textContent = 'A ouvir...';
          };
          rec.onresult = (ev) => {
            let txt = '';
            for (let i = 0; i < ev.results.length; i++) txt += ev.results[i][0].transcript;
            voiceHint.textContent = txt;
            if (ev.results[ev.results.length - 1].isFinal) ask(txt);
          };
          rec.onerror = (ev) => { voiceHint.textContent = `Erro de voz: ${ev.error}`; };
          rec.onend = () => {
            state.listening = false;
            micBtn.textContent = '🎤';
            micBtn.style.animation = '';
            setTimeout(() => { voiceHint.style.display = 'none'; }, 1400);
          };
          rec.start();
        } catch (err) {
          console.warn('[Lab] Reconhecimento de voz indisponível:', err);
        }
      });
    } else {
      micBtn.disabled = true;
      micBtn.title = 'Voz não suportada neste navegador';
    }

    /* ── Resize + loop ────────────────────────────────────────────────── */
    function _resize() {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width || center.clientWidth || 800));
      const h = Math.max(1, Math.round(rect.height || center.clientHeight || 600));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      needsRender = true;
    }
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(_resize) : null;
    ro?.observe(center);
    window.addEventListener('resize', _resize);
    _resize();

    function animate(time) {
      if (state.disposed) return;
      requestAnimationFrame(animate);
      if (cameraTransition.active) {
        const elapsed = performance.now() - cameraTransition.startTime;
        const t = Math.min(elapsed / cameraTransition.duration, 1);
        const ease = 1 - Math.pow(1 - t, 3);
        camera.position.lerpVectors(cameraTransition.startPos, cameraTransition.targetPos, ease);
        controls.target.lerpVectors(cameraTransition.startLookAt, cameraTransition.targetLookAt, ease);
        needsRender = true;
        if (t >= 1) {
          cameraTransition.active = false;
          controls.enableDamping = true;
        }
      }
      const prevX = camera.position.x;
      const prevY = camera.position.y;
      const prevZ = camera.position.z;
      controls.update();
      if (
        camera.position.x !== prevX || camera.position.y !== prevY || camera.position.z !== prevZ
      ) needsRender = true;
      if (!needsRender) return;
      needsRender = false;
      renderer.render(scene, camera);
    }

    /* ── Arranque ─────────────────────────────────────────────────────── */
    (async () => {
      _setProgress(10, 'A carregar o corpo anatómico...');
      const completeLoaded = await loadCompleteModel();
      let results = [];
      if (!completeLoaded) {
        results = await Promise.allSettled(FALLBACK_URLS.map((url) => addModel(url)));
      }
      await state.metadataReady;
      if (completeLoaded) {
        fitCompleteModel();
        if (!state.visibleSystems.size) state.visibleSystems.add('skeletal');
        _applyVisibility();
      } else {
        fitBodyGroupToPlatform();
        _applyVisibility();
      }
      const focused = await _focusFromAction();
      if (!focused) await selectSystem('skeletal');
      _setProgress(100, 'Laboratório pronto');
      _updateClipping();
      _applyMaterials();
      renderOutliner();
      updateAssembly();
      updateFooter();
      needsRender = true;
      overlay.style.display = 'none';
      if (!state.running) { state.running = true; requestAnimationFrame(animate); }
      if (!completeLoaded && results.some((r) => r.status === 'rejected' || r.value === false)) {
        console.warn('[Lab] Alguns modelos não foram carregados.');
      }
    })();

    return () => {
      state.disposed = true;
      state.recognition?.stop?.();
      ro?.disconnect();
      window.removeEventListener('resize', _resize);
      controls.dispose();
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
        mats.forEach((m) => m?.dispose?.());
        const orig = o.userData?.originalMaterial;
        if (!state.completeModel && orig) (Array.isArray(orig) ? orig : [orig]).forEach((m) => m?.dispose?.());
      });
      renderer.dispose();
      renderer.forceContextLoss?.();
    };
  } catch (err) {
    console.error('[Lab] Falha crítica na inicialização:', err);
    loadingText.textContent = `Erro ao inicializar o laboratório: ${err?.message || err}`;
    return () => {};
  }
}
