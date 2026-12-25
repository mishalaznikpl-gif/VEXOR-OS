'use strict';
// Browser microphone access is opt-in. No recordings are stored by this page.
(() => {
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  const synth=window.speechSynthesis;
  const wave=$('wave'), mic=$('pttBtn'), wake=$('wakeToggle'), voiceStatus=$('voiceStatus');
  const idle='Натисніть, щоб говорити';
  const unavailable='Голосовий ввід недоступний у цьому браузері.';
  const word=/^(?:вексора?|vexor|vex)(?=$|[\s,.:;!?–—-])[\s,.:;!?–—-]*/iu;
  const prefix=/^(?:(?:поїхали|їдемо|маршрут) до|знайди|покажи)\s+/iu;
  let active=null, restart, stalled=0, allowed=false, speaking=false, speechTimer;
  const bars=[4,6,9,5,11,15,7,5,11,20,13,7,15,26,17,31,16,8,13,8,19,10,5,8,13,23,11,26,15,9,17,7,13,23,11,6,10,5,8,4,6,12,8,5,4,6,4];
  for (const [i,h] of bars.entries()){
    const bar=el('i');
    bar.style.height=h+'px';
    bar.style.opacity=String(.4+h/54);
    bar.style.animationDelay=-(i*347%900)+'ms';
    wave.append(bar);
  }
  function display(text,listening=false) {
    voiceStatus.textContent=text;
    mic.setAttribute('aria-pressed',String(listening));
    mic.title=listening?'Зупинити мікрофон':'Говорити зараз';
    mic.setAttribute('aria-label',mic.title);
    wave.classList.toggle('listening',listening);
  }
  function stop(message=idle,clear=true) {
    clearTimeout(restart);
    if(clear)wake.checked=false;
    const prev=active;
    active=null;
    try{prev?.abort();}catch{}
    display(message);
  }
  function voiceInput(text,needsWake) {
    let q=text.trim();
    if(needsWake && !word.test(q))return;
    q=q.replace(word,'').replace(prefix,'').trim().replace(/[.!?]$/u,'');
    if(!q){status('Скажіть «Вексор, маршрут до…» та назвіть місце.');return;}
    log('Голос: '+q);
    switch(q.toLocaleLowerCase('uk-UA')) {
      case 'моя позиція': case 'де я': case 'моє місце': locate();break;
      case 'очисти маршрут': case 'скинь маршрут': reset();break;
      case 'поміняй місцями': swap();break;
      case 'побудуй маршрут': build();break;
      case 'вимкни мікрофон': stop();break;
      default: destination(q,true);
    }
  }
  function later() {
    clearTimeout(restart);
    if(!wake.checked || speaking || document.hidden)return;
    restart=setTimeout(()=>start(true),1000);
  }
  function start(continuous) {
    if(!Recognition || document.hidden || active)return;
    clearTimeout(restart);
    if (!allowed){
      if (!window.confirm('Розпізнавання може надсилати аудіо до сервісу браузера. У режимі очікування мікрофон слухає всю фразу, а не лише слово «Вексор». Увімкнути?')){
        stop();return;
      }
      allowed=true;
    }
    cancelSpeech();
    const rec = new Recognition();
    rec.lang='uk-UA';
    rec.interimResults=false;
    rec.continuous=continuous;
    rec.maxAlternatives=1;
    active=rec;
    display('Запитую доступ…',true);
    let began=Date.now();
    rec.onstart=()=>{
      if(active!==rec)return;
      began=Date.now();
      display(continuous?'Чекаю «Вексор»…':'Слухаю команду…',true);
    };
    rec.onresult=e=>{
      if(active!==rec)return;
      for(let i=e.resultIndex??0;i<e.results.length;i++){
        if(!e.results[i].isFinal)continue;
        stalled=0;
        const text=e.results[i][0].transcript;
        if(!continuous)stop();
        voiceInput(text,continuous);
        if(active!==rec)return;
      }
    };
    rec.onerror=e=>{
      if(active!==rec)return;
      if(e.error==='no-speech' && continuous)return;
      const reasons={
        'not-allowed':'Немає дозволу на мікрофон.',
        'service-not-allowed':'Браузер заборонив розпізнавання.',
        'audio-capture':'Мікрофон не знайдено або він зайнятий.',
        'language-not-supported':'Українська мова не підтримується.',
        'network':'Збій мережі під час розпізнавання.',
        'no-speech':'Не почув команди. Повторіть.',
        'aborted':'Прослуховування зупинено.'
      };
      const msg=reasons[e.error]||'Не вдалося розпізнати голос.';
      stop(msg);
      log(msg);
    };
    rec.onend=()=>{
      if(active!==rec)return;
      active=null;
      stalled=Date.now()-began<1800 ? stalled+1 : 0;
      if (stalled>=3) {stop('Браузер перериває запис. Спробуйте разову команду.');return;}
      display(wake.checked?'Відновлюю очікування…':idle);
      later();
    };
    try {rec.start();}catch {stop('Не вдалося ввімкнути мікрофон.');}
  }
  function cancelSpeech() {
    clearTimeout(speechTimer);
    speaking=false;
    if(synth)synth.cancel();
  }
  function tts(enabled) {
    enabled=!!(synth && window.SpeechSynthesisUtterance && enabled);
    $('speech').checked=enabled;
    $('ttsToggle').replaceChildren(icon(enabled?'Volume2':'VolumeX'));
    $('ttsToggle').setAttribute('aria-pressed',String(enabled));
    savePref('speech',enabled);
    if(!enabled){cancelSpeech();later();}
  }
  tts(pref('speech','true')==='true');
  $('speech').onchange=e=>tts(e.target.checked);
  $('ttsToggle').onclick=()=>tts(!$('speech').checked);
  if(!synth||!window.SpeechSynthesisUtterance){
    $('speech').disabled=$('ttsToggle').disabled=true;
    $('ttsToggle').title='Озвучення недоступне в цьому браузері';
  }
  window.say=text=>{
    if(!$('speech').checked || document.hidden)return;
    if (active && !wake.checked)return;
    cancelSpeech();
    if(wake.checked)stop('Озвучую маршрут…',false);
    speaking=true;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang='uk-UA';
    const finish=()=>{
      if(!speaking)return;
      speaking=false;
      clearTimeout(speechTimer);
      if(wake.checked){display('Відновлюю очікування…');later();}
    };
    utterance.onend=utterance.onerror=finish;
    speechTimer=setTimeout(finish,15000);
    try{synth.speak(utterance);}catch{finish();}
  };
  if(!Recognition){
    mic.disabled=wake.disabled=true;
    display(unavailable);
    mic.title=unavailable;
    return;
  }
  mic.onclick=()=>{
    if(active || wake.checked){stop();return;}
    stalled=0;
    start(false);
  };
  wake.onchange=()=>{
    stop(idle,false);
    stalled=0;
    if(wake.checked)start(true);
  };
  function hide(){
    const listening=active || wake.checked;
    cancelSpeech();
    stop(listening?'Мікрофон вимкнено у фоні.':idle);
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)hide();});
  window.addEventListener('pagehide',hide);
})();
