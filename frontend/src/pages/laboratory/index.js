import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const structures = [
  { id:'heart', name:'Heart', system:'Cardiovascular System', complexity:'HARD', position:[0,0.15,0], description:'The heart is a muscular organ responsible for systemic and pulmonary circulation. The myocardium contracts to maintain continuous perfusion.', color:'#C94A5A' },
  { id:'brain', name:'Cérebro', system:'Nervous System', complexity:'HARD', position:[0,2.1,0], description:'The brain coordinates cognition, sensation and autonomous regulation through highly specialised neural networks.', color:'#D2B3A5' },
  { id:'liver', name:'Fígado', system:'Digestive System', complexity:'MEDIUM', position:[1.15,-0.35,0.1], description:'The liver performs metabolic, detoxification and bile-production functions, with an extensive dual vascular supply.', color:'#B85D45' },
  { id:'respiratory', name:'Sistema Respiratório', system:'Respiratory System', complexity:'MEDIUM', position:[0,0.8,0], description:'The respiratory system enables gas exchange through paired lungs and an extensive branching airway network.', color:'#78C9C1' },
];

export default function renderLaboratory(rootElement) {
  rootElement.innerHTML = `
    <div class="lab-studio">
      <aside class="structure-panel">
        <header><p>ANATOMIA HUMANA</p><h1>Sistema Cardiovascular</h1><div class="chapter-progress"><div><span>2/5 CHAPTERS</span><b>60%</b></div><progress value="60" max="100"></progress></div></header>
        <dl class="module-meta"><div><dt>Tipo</dt><dd>Interativo</dd></div><div><dt>Nível</dt><dd>Avançado</dd></div><div><dt>Duração</dt><dd>48 min</dd></div><div><dt>Gerado por IA</dt><dd>CRIZA</dd></div></dl>
        <div class="structure-accordion">
          ${structures.map((item,index)=>`<button type="button" class="structure-row ${index===0?'is-selected':''}" data-structure="${item.id}"><span class="structure-index">${String(index+1).padStart(2,'0')}</span><span><b>${item.name}</b><small>${item.system}</small></span><em>${item.complexity}</em></button>`).join('')}
        </div>
      </aside>

      <main class="anatomy-stage">
        <canvas id="anatomy-canvas" aria-label="Visualização tridimensional anatómica"></canvas>
        <div class="stage-label"><span>MEDICAL 3D ENGINE</span><b>LIVE MODEL</b></div>
        <div class="anatomy-callout" id="anatomy-callout"><div class="callout-rail"></div><article><small>SELECTED STRUCTURE</small><b id="callout-title">Heart</b></article></div>
        <div class="layer-dock">
          <div class="layer-buttons"><button type="button" data-layer="muscular">Muscular</button><button type="button" data-layer="skeletal">Esquelético</button><button type="button" class="is-selected" data-layer="vascular">Vascular / Órgãos</button></div>
          <div class="camera-controls"><button type="button" data-camera="reset">↺</button><button type="button" data-zoom="-">−</button><span data-camera-zoom>100%</span><button type="button" data-zoom="+">+</button></div>
        </div>
      </main>

      <aside class="clinical-inspector">
        <header><p>CLINICAL INSPECTOR</p><h2 id="structure-title">Heart — Cardiovascular System</h2></header>
        <div class="anatomy-views"><button class="is-selected"><span>01</span>ANTERIOR</button><button><span>02</span>AXIAL</button><button><span>03</span>SAGITTAL</button><button><span>04</span>CUTAWAY</button></div>
        <p id="structure-description">The heart is a muscular organ responsible for systemic and pulmonary circulation. The myocardium contracts to maintain continuous perfusion.</p>
        <section class="ai-actions"><h3>AI ACTION</h3><button type="button" data-ai-action="Explicar clinicamente">Explicar clinicamente <span>↗</span></button><button type="button" data-ai-action="Adicionar às notas">Adicionar às notas <span>＋</span></button><button type="button" data-ai-action="Comparar anatomia">Comparar anatomia <span>⇄</span></button><button type="button" data-ai-action="Fazer quiz">Fazer quiz <span>?</span></button></section>
        <div id="ai-response" class="ai-response" aria-live="polite"></div>
        <section class="study-widget"><div class="study-ring"><b>80%</b></div><div><p>META DIÁRIA</p><strong>8/10 Horas</strong></div></section>
        <section class="next-step"><span>PRÓXIMO PASSO</span><b>Revisão: Anatomia ventricular</b><button type="button" data-route="/assistant">Abrir no Assistente →</button></section>
      </aside>
    </div>`;

  initAnatomyScene(rootElement);
}

function initAnatomyScene(rootElement) {
  const canvas=rootElement.querySelector('#anatomy-canvas');
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.15;

  const scene=new THREE.Scene();scene.fog=new THREE.FogExp2(0x071018,.026);
  const camera=new THREE.PerspectiveCamera(38,1,.1,100);camera.position.set(4.5,2.4,7.5);
  const controls=new OrbitControls(camera,canvas);controls.enableDamping=true;controls.dampingFactor=.06;controls.target.set(0,0.4,0);controls.minDistance=4;controls.maxDistance=12;

  scene.add(new THREE.HemisphereLight(0xA9FFF2,0x081019,1.5));
  const key=new THREE.DirectionalLight(0xC8FFF7,4);key.position.set(4,6,5);scene.add(key);
  const rim=new THREE.DirectionalLight(0x20B8A6,3);rim.position.set(-5,2,-4);scene.add(rim);
  const red=new THREE.PointLight(0xC94A5A,5,8);red.position.set(2,-1,3);scene.add(red);

  const grid=new THREE.GridHelper(18,36,0x20B8A6,0x1A3440);grid.position.y=-2.15;grid.material.transparent=true;grid.material.opacity=.25;scene.add(grid);

  const anatomy=new THREE.Group();scene.add(anatomy);

  const heart=new THREE.Group();
  const heartBody=new THREE.Mesh(new THREE.SphereGeometry(.78,48,32),new THREE.MeshPhysicalMaterial({color:0xA93D4D,roughness:.34,metalness:.05,clearcoat:.55,clearcoatRoughness:.25,transmission:.04,emissive:0x26070B,emissiveIntensity:.25}));heartBody.scale.set(.82,1.12,.68);heartBody.rotation.z=-.18;heart.add(heartBody);
  const apex=new THREE.Mesh(new THREE.ConeGeometry(.33,.95,32),heartBody.material);apex.position.set(.18,-.82,.05);apex.rotation.z=-.45;heart.add(apex);
  const arteryMaterial=new THREE.MeshPhysicalMaterial({color:0xD8757C,roughness:.3,clearcoat:.6,emissive:0x5A1018,emissiveIntensity:.12});
  [[-.38,.9,.05,.18,.65],[-.05,1.05,.1,.14,.8],[.32,.92,-.02,.12,.58]].forEach(([x,y,z,r,h])=>{const vessel=new THREE.Mesh(new THREE.CylinderGeometry(r*.72,r,h,24),arteryMaterial);vessel.position.set(x,y,z);vessel.rotation.z=(x*-.7);heart.add(vessel)});
  [-.9,.9].forEach((side)=>{const vein=new THREE.Mesh(new THREE.TorusGeometry(.42,.09,12,40,Math.PI*1.15),new THREE.MeshStandardMaterial({color:0x4DB4A9,roughness:.25,emissive:0x102F2C}));vein.position.set(side*.12,.55,0);vein.rotation.z=side>.0?.8:-.8;heart.add(vein)});
  heart.position.set(0,.15,0);heart.scale.setScalar(.95);anatomy.add(heart);

  const leftLung=new THREE.Mesh(new THREE.SphereGeometry(.72,32,24),new THREE.MeshPhysicalMaterial({color:0x69AFA8,transparent:true,opacity:.18,roughness:.25,side:THREE.DoubleSide}));leftLung.scale.set(.55,1.55,.38);leftLung.position.set(-1.12,.15,.1);anatomy.add(leftLung);
  const rightLung=leftLung.clone();rightLung.position.x=1.12;anatomy.add(rightLung);

  const particlesGeometry=new THREE.BufferGeometry();const particlePositions=[];for(let i=0;i<220;i++){particlePositions.push((Math.random()-0.5)*12,(Math.random()-0.5)*7,(Math.random()-0.5)*8)}particlesGeometry.setAttribute('position',new THREE.Float32BufferAttribute(particlePositions,3));const particles=new THREE.Points(particlesGeometry,new THREE.PointsMaterial({color:0x78DDD0,size:.012,transparent:true,opacity:.4}));scene.add(particles);

  let activeStructure='heart';
  const callout=rootElement.querySelector('#anatomy-callout');
  const title=rootElement.querySelector('#callout-title');
  const inspectorTitle=rootElement.querySelector('#structure-title');
  const description=rootElement.querySelector('#structure-description');

  function resize(){const rect=canvas.getBoundingClientRect();renderer.setSize(rect.width,rect.height,false);camera.aspect=rect.width/rect.height;camera.updateProjectionMatrix()}
  window.addEventListener('resize',resize);resize();

  function projectCallout(){if(!heart.visible)return;const point=new THREE.Vector3();heart.getWorldPosition(point);point.y+=.9;point.project(camera);const rect=canvas.getBoundingClientRect();const x=(point.x*.5+.5)*rect.width;const y=(-point.y*.5+.5)*rect.height;callout.style.left=`${Math.min(rect.width-220,Math.max(80,x))}px`;callout.style.top=`${Math.max(70,Math.min(rect.height-150,y))}px`}

  let zoom=100;
  rootElement.querySelectorAll('[data-structure]').forEach((button)=>button.addEventListener('click',()=>{
    rootElement.querySelectorAll('[data-structure]').forEach((item)=>item.classList.remove('is-selected'));button.classList.add('is-selected');activeStructure=button.dataset.structure;
    const item=structures.find((entry)=>entry.id===activeStructure);if(!item)return;
    title.textContent=item.name;inspectorTitle.textContent=`${item.name} — ${item.system}`;description.textContent=item.description;
    const target=new THREE.Vector3(...item.position);controls.target.copy(target);camera.position.set(target.x+4.2,target.y+2.1,target.z+6.2);
  }));

  rootElement.querySelectorAll('[data-layer]').forEach((button)=>button.addEventListener('click',()=>{
    rootElement.querySelectorAll('[data-layer]').forEach((item)=>item.classList.remove('is-selected'));button.classList.add('is-selected');
    const layer=button.dataset.layer;leftLung.visible=layer==='respiratory'||layer==='vascular';rightLung.visible=leftLung.visible;heart.visible=layer==='vascular'||layer==='muscular';
  }));
  rootElement.querySelector('[data-camera="reset"]').addEventListener('click',()=>{camera.position.set(4.5,2.4,7.5);controls.target.set(0,.4,0);zoom=100;rootElement.querySelector('[data-camera-zoom]').textContent='100%'});
  rootElement.querySelectorAll('[data-zoom]').forEach((button)=>button.addEventListener('click',()=>{zoom=Math.max(60,Math.min(160,zoom+(button.dataset.zoom==='+'?10:-10)));camera.position.multiplyScalar(button.dataset.zoom==='+'?.92:1.08);rootElement.querySelector('[data-camera-zoom]').textContent=`${zoom}%`;}));
  rootElement.querySelectorAll('[data-ai-action]').forEach((button)=>button.addEventListener('click',()=>{rootElement.querySelector('#ai-response').textContent=`${button.dataset.aiAction}: resposta clínica contextual preparada para o módulo ${activeStructure}.`}));

  function animate(time){requestAnimationFrame(animate);heart.rotation.y=Math.sin(time*.00035)*.12;particles.rotation.y=time*.000025;controls.update();projectCallout();renderer.render(scene,camera)}requestAnimationFrame(animate);
}
