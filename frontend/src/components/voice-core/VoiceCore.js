import { VoiceStates, voiceStore } from '../../stores/voice/voiceStore.js';
import { voiceEngine } from '../../services/voice/voiceEngine.js';

export function renderVoiceCore(rootElement) {
  rootElement.innerHTML = `
    <section class="voice-hud" data-state="IDLE">
      <canvas class="voice-canvas" aria-label="Núcleo holográfico JARVIS"></canvas>
      <div class="hud-axis"></div>
      <div class="hud-tl hud-panel"><b>● CRIZA // ACTIVE</b><span>CONVERSATIONAL INTERFACE</span><small>VOICE LINK ENGAGED</small></div>
      <div class="hud-tm"><span>AGENT ACTIVE</span><b>MEDICAL TUTOR</b></div>
      <div class="hud-tr hud-panel"><time data-hud-clock>00:00:00</time><div class="voice-toggle-row"><button type="button" data-wake-toggle>WAKE OFF</button><button type="button" data-tts-toggle>TTS ON</button><button type="button" data-toggle-chat>CHAT</button></div></div>
      <div class="hud-bl hud-panel"><b>LINK STATUS: SECURE</b><div class="signal-bars"><i></i><i></i><i></i><i></i><i></i></div><span>LATENCY: 12.4 MS</span><small>CORE SYSTEMS: NOMINAL</small></div>
      <div class="hud-br hud-panel"><b>AUDIO INPUT</b><span data-audio-status>MUTED</span></div>
      <div class="voice-transcript" data-voice-transcript aria-live="polite"></div>
      <div class="voice-controls">
        <div class="state-pills">${Object.entries(VoiceStates).map(([label, value]) => `<button type="button" data-voice-state="${value}">${label}</button>`).join('')}</div>
        <button type="button" class="mic-button" aria-label="Alternar captura de voz"><svg viewBox="0 0 24 24"><rect x="8" y="3" width="8" height="12" rx="4"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6"/></svg></button>
        <span class="current-state" data-voice-status>IDLE</span>
      </div>
    </section>`;

  const canvas = rootElement.querySelector('.voice-canvas');
  const hud = rootElement.querySelector('.voice-hud');
  const status = rootElement.querySelector('[data-voice-status]');
  const audioStatus = rootElement.querySelector('[data-audio-status]');
  const ctx = canvas.getContext('2d');
  let width = 0, height = 0, frame = 0, currentState = VoiceStates.IDLE;
  let stars = [], particles = [], observer;

  const factors = {
    IDLE:{speed:.12,amp:.06,color:'#20B8A6'},WAKE_DETECTED:{speed:.32,amp:.10,color:'#64FFDA'},
    LISTENING:{speed:.48,amp:.18,color:'#20B8A6'},THINKING:{speed:.92,amp:.12,color:'#86EAF0'},
    SPEAKING:{speed:.68,amp:.22,color:'#64FFDA'},SLEEPING:{speed:.04,amp:.025,color:'#607D86'},ERROR:{speed:.38,amp:.28,color:'#E05263'}
  };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, rect.width); height = Math.max(1, rect.height);
    canvas.width = Math.round(width*dpr); canvas.height = Math.round(height*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    stars = Array.from({length:180},()=>({x:Math.random()*width,y:Math.random()*height,r:Math.random()*1.1+.15,a:Math.random()*.55+.12,p:Math.random()*6.28}));
    particles = Array.from({length:24},(_,i)=>({angle:(i/24)*Math.PI*2,radius:Math.random()*18+5,speed:.003+Math.random()*.004,p:Math.random()*6.28}));
  }

  function drawGrid(cx, cy) {
    ctx.save();ctx.strokeStyle='rgba(56,214,195,.035)';ctx.lineWidth=.5;
    for(let x=cx%44;x<width;x+=44){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,height);ctx.stroke()}
    for(let y=cy%44;y<height;y+=44){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(width,y);ctx.stroke()}
    ctx.restore();
  }

  function draw(time) {
    ctx.clearRect(0,0,width,height);
    const cx=width/2, cy=height/2;
    const factor=factors[currentState]||factors.IDLE;
    const pulse=1+Math.sin(time*.003*factor.speed)*.018;
    const audioLevel=voiceStore.getState().audioLevel||0;
    const radius=Math.max(180,Math.min(220,Math.min(width*.29,height*.34)*(pulse+(audioLevel*.105))));

    stars.forEach((star)=>{const twinkle=.6+.4*Math.sin(time*.001+star.p);ctx.globalAlpha=star.a*twinkle;ctx.fillStyle='#BEEDE8';ctx.beginPath();ctx.arc(star.x,star.y,star.r,0,Math.PI*2);ctx.fill()});
    ctx.globalAlpha=1;drawGrid(cx,cy);

    ctx.save();ctx.translate(cx,cy);

    for(let ring=0;ring<5;ring++){
      const ringRadius=radius*(1.18+ring*.16);
      ctx.save();ctx.rotate(time*.00012*factor.speed*(ring%2?-1:1)*(ring+1));ctx.setLineDash(ring%2?[ring*5+4,10+ring*3]:[18,7,3,7]);ctx.lineWidth=ring===0?2.2:1;
      ctx.strokeStyle=ring===0?'rgba(100,255,218,.68)':`rgba(32,184,166,${.42-ring*.055})`;
      ctx.beginPath();ctx.arc(0,0,ringRadius,ring*.48,ring*.48+Math.PI*(1.18+(ring%3)*.38));ctx.stroke();ctx.restore();

      for(let mark=0;mark<12;mark+=3){const angle=time*.00008*factor.speed*(ring%2?-1:1)+mark*Math.PI/6+ring*.32;const x=Math.cos(angle)*ringRadius,y=Math.sin(angle)*ringRadius;
        ctx.fillStyle=factor.color;ctx.shadowBlur=10;ctx.shadowColor=factor.color;ctx.beginPath();ctx.arc(x,y,ring===0?2.8:1.5,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0}
    }

    ctx.setLineDash([]);ctx.lineWidth=1.4;
    ctx.beginPath();ctx.moveTo(-radius*1.72,0);ctx.lineTo(-radius*.72,0);ctx.moveTo(radius*.72,0);ctx.lineTo(radius*1.72,0);ctx.strokeStyle='rgba(100,255,218,.22)';ctx.stroke();

    ctx.beginPath();
    for(let x=-radius*1.55;x<=radius*1.55;x+=3){const y=Math.sin(x*.018+time*.004)*radius*factor.amp*(.7+Math.sin(time*.0018+x*.01)*.3);if(x===-radius*1.55)ctx.moveTo(x,y);else ctx.lineTo(x,y)}
    ctx.strokeStyle=factor.color;ctx.shadowBlur=16;ctx.shadowColor=factor.color;ctx.stroke();ctx.shadowBlur=0;

    const halo=ctx.createRadialGradient(-radius*.18,-radius*.22,radius*.08,0,0,radius*1.45);
    halo.addColorStop(0,'rgba(238,255,252,.98)');halo.addColorStop(.06,'#64FFDA');halo.addColorStop(.23,'rgba(32,184,166,.92)');halo.addColorStop(.48,'rgba(17,89,96,.78)');halo.addColorStop(.72,'rgba(11,25,38,.96)');halo.addColorStop(1,'rgba(7,13,20,.1)');
    ctx.fillStyle=halo;ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.fill();

    ctx.save();ctx.beginPath();ctx.arc(0,0,radius*.82,0,Math.PI*2);ctx.clip();
    for(let line=0;line<9;line++){
      ctx.beginPath();const offset=(line-4)*radius*.13;
      for(let y=-radius*.9;y<=radius*.9;y+=4){const x=offset+Math.sin(y*.022+time*.002*(line%2?1:-1)+line)*radius*.18*(.5+factor.amp*2);if(y===-radius*.9)ctx.moveTo(x,y);else ctx.lineTo(x,y)}
      ctx.strokeStyle=line%3===0?'rgba(180,255,244,.62)':'rgba(32,184,166,.38)';ctx.lineWidth=line%3===0?1.2:.7;ctx.stroke();
    }
    ctx.restore();

    const core=ctx.createRadialGradient(-radius*.16,-radius*.18,radius*.01,0,0,radius*.32);
    core.addColorStop(0,'#FFFFFF');core.addColorStop(.12,'#CFFFF7');core.addColorStop(.48,'#64FFDA');core.addColorStop(.72,'#20B8A6');core.addColorStop(1,'rgba(11,25,38,.1)');
    ctx.fillStyle=core;ctx.shadowBlur=28;ctx.shadowColor='#64FFDA';ctx.beginPath();ctx.arc(0,0,radius*.28,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;

    particles.forEach((orbit,index)=>{const angle=orbit.angle+time*orbit.speed*(index%2?-1:1);const x=Math.cos(angle)*(radius*.72+orbit.radius);const y=Math.sin(angle)*(radius*.72+orbit.radius)*.58;ctx.fillStyle=factor.color;ctx.beginPath();ctx.arc(x,y,index%4===0?2.4:1.2,0,Math.PI*2);ctx.fill()});
    ctx.restore();

    frame=requestAnimationFrame(draw);
  }

  function updateVoice(stateValue) {
    const state = stateValue.status;
    currentState = state;
    hud.dataset.state = state;
    status.textContent = state;

    const micStatus = voiceStore.getState().micStatus;
    audioStatus.textContent = micStatus;

    const transcript = rootElement.querySelector('[data-voice-transcript]');
    transcript.textContent = voiceStore.getState().transcript || '';

    const wakeButton = rootElement.querySelector('[data-wake-toggle]');
    wakeButton.textContent = voiceStore.getState().wakeWordEnabled ? 'WAKE ON' : 'WAKE OFF';
    wakeButton.classList.toggle('is-active', voiceStore.getState().wakeWordEnabled);

    const ttsButton = rootElement.querySelector('[data-tts-toggle]');
    ttsButton.textContent = voiceStore.getState().ttsEnabled ? 'TTS ON' : 'TTS OFF';
    ttsButton.classList.toggle('is-active', voiceStore.getState().ttsEnabled);
  }

  rootElement.querySelectorAll('[data-voice-state]').forEach((button) => button.addEventListener('click', () => voiceStore.setStatus(button.dataset.voiceState)));

  rootElement.querySelector('.mic-button').addEventListener('click', () => {
    if (voiceStore.getState().status === VoiceStates.SPEAKING) {
      voiceEngine.interruptAndListen();
    } else if ([VoiceStates.LISTENING, VoiceStates.WAKE_DETECTED].includes(voiceStore.getState().status)) {
      voiceEngine.stopListening();
    } else {
      voiceEngine.startListening();
    }
  });

  rootElement.querySelector('[data-wake-toggle]').addEventListener('click', () => {
    voiceEngine.enableWakeWord(!voiceStore.getState().wakeWordEnabled);
  });

  rootElement.querySelector('[data-tts-toggle]').addEventListener('click', () => {
    voiceStore.setTtsEnabled(!voiceStore.getState().ttsEnabled);
  });

  rootElement.querySelector('[data-toggle-chat]').addEventListener('click', () => rootElement.closest('.assistant-page')?.querySelector('.chat-panel')?.classList.toggle('is-drawer-open'));

  const clock=rootElement.querySelector('[data-hud-clock]');
  setInterval(()=>{clock.textContent=new Date().toLocaleTimeString('pt-PT',{hour12:false})},1000);
  voiceStore.subscribe(updateVoice);updateVoice(voiceStore.getState());
  resize();observer=new ResizeObserver(resize);observer.observe(canvas);frame=requestAnimationFrame(draw);

  canvas.addEventListener('click', () => {
    if (voiceStore.getState().status === VoiceStates.SPEAKING) {
      voiceEngine.interruptAndListen();
    } else if (voiceStore.getState().status === VoiceStates.LISTENING) {
      voiceEngine.stopListening();
    } else {
      voiceEngine.startListening();
    }
  });

  return ()=>{cancelAnimationFrame(frame);observer?.disconnect()};
}
