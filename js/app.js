const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;", "'":"&#39;"})[c]);

const sosDict = [
  { key:"Pharmacy", pl:"Gdzie jest apteka?", de:"Wo ist die Apotheke?", fr:"Où est la pharmacie ?", es:"¿Dónde está la farmacia?", en:"Where is the pharmacy?", zh:"药店在哪里？" },
  { key:"Truck Parking", pl:"Gdzie parking dla TIR?", de:"Wo ist ein LKW-Parkplatz?", fr:"Où est le parking poids lourds ?", es:"¿Dónde hay parking para camiones?", en:"Where is truck parking?", zh:"卡车停车场在哪里？" },
  { key:"Loading Dock", pl:"Gdzie jest rampa?", de:"Wo ist die Laderampe?", fr:"Où est le quai ?", es:"¿Dónde está el muelle?", en:"Where is the loading dock?", zh:"装卸平台在哪里？" },
  { key:"Emergency 112", pl:"Potrzebuję pomocy! 112", de:"Ich brauche Hilfe! 112", fr:"J'ai besoin d'aide ! 112", es:"¡Necesito ayuda! 112", en:"I need help! 112", zh:"我需要帮助！112" }
];

const placesData = [];

let state = {
  profile: JSON.parse(localStorage.getItem("vx2_profile") || "{}"),
  cards: JSON.parse(localStorage.getItem("vx2_cards") || '[]'),
  reviews: JSON.parse(localStorage.getItem("vx2_reviews") || '[]'),
  chats: JSON.parse(localStorage.getItem("vx2_chats") || '{}'),
  a11y: JSON.parse(localStorage.getItem("vx2_a11y") || '{"contrast":false,"largeText":false,"largeTap":false,"visualAlert":true,"speakUI":false}'),
  vehicle: JSON.parse(localStorage.getItem("vx2_vehicle") || "{}")
};

const save = () => {
  localStorage.setItem("vx2_profile", JSON.stringify(state.profile));
  localStorage.setItem("vx2_cards", JSON.stringify(state.cards));
  localStorage.setItem("vx2_reviews", JSON.stringify(state.reviews));
  localStorage.setItem("vx2_chats", JSON.stringify(state.chats));
  localStorage.setItem("vx2_a11y", JSON.stringify(state.a11y));
  localStorage.setItem("vx2_vehicle", JSON.stringify(state.vehicle));
};

function speak(text, lang="uk-UA") {
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    window.speechSynthesis.speak(u);
  }
}

function playBeep(freq=880, dur=0.35) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth"; osc.frequency.value = freq;
    gain.gain.value = 0.25;
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(); setTimeout(() => { osc.stop(); ctx.close(); }, dur * 1000);
  } catch(e) {}
}

let currentModalText = "";
function openModal(title, sub, speakText="", lang="uk-UA") {
  currentModalText = speakText || title;
  document.getElementById("modalTitle").textContent = title;
  document.getElementById("modalSub").textContent = sub;
  document.getElementById("modal").classList.add("open");
  if (state.a11y.visualAlert && navigator.vibrate) navigator.vibrate([120, 80, 120]);
  if (speakText) speak(speakText, lang);
}
document.getElementById("modalCloseBtn").onclick = () => {
  document.getElementById("modal").classList.remove("open");
  document.body.classList.remove("alert-flash");
};
document.getElementById("modalSpeakBtn").onclick = () => speak(currentModalText);
document.getElementById("sosQuickBtn").onclick = () => openModal("SOS • 112", "Для виклику допомоги наберіть 112 на телефоні. VEXOR не здійснює дзвінок.", "Увага! Екстрений виклик 112");

// Guardian Anti-Sleep Timer
let gRunning = false, gSeconds = 0, gInterval = null;
function formatTime(s) {
  const h = String(Math.floor(s/3600)).padStart(2,"0");
  const m = String(Math.floor((s%3600)/60)).padStart(2,"0");
  const sec = String(s%60).padStart(2,"0");
  return `${h}:${m}:${sec}`;
}
function triggerGuardianAlert() {
  const tone = document.getElementById("guardianTone").value;
  if (state.a11y.visualAlert) document.body.classList.add("alert-flash");
  if (navigator.vibrate) navigator.vibrate([300, 100, 300, 100, 500]);
  if (tone === "siren") { playBeep(920, 0.5); setTimeout(() => playBeep(620, 0.5), 550); }
  const msg = tone === "calm"
    ? "Ви довго за кермом. Рекомендуємо зупинитись і відпочити."
    : "УВАГА! НЕ СПИ! Ти довго за кермом — негайно відпочинь на найближчому паркінгу!";
  openModal("ОХОРОНЕЦЬ • ПРОКИНЬСЯ", "Тривалий рух без перерви!", msg, "uk-UA");
}
document.getElementById("guardianToggleBtn").onclick = () => {
  gRunning = !gRunning;
  const btn = document.getElementById("guardianToggleBtn");
  const badge = document.getElementById("guardianBadge");
  if (gRunning) {
    btn.textContent = "Пауза"; badge.textContent = "ACTIVE"; badge.className = "badge ok";
    gInterval = setInterval(() => {
      gSeconds++;
      document.getElementById("guardianTimer").textContent = formatTime(gSeconds);
      if (gSeconds > 0 && gSeconds % 5400 === 0) triggerGuardianAlert();
    }, 1000);
  } else {
    btn.textContent = "Запустити"; badge.textContent = "PAUSED"; badge.className = "badge warn";
    clearInterval(gInterval);
  }
};
document.getElementById("guardianTestBtn").onclick = triggerGuardianAlert;

// Map
let map, markers = [];
function initMap() {
  if (map || typeof L === "undefined") return;
  map = L.map("map").setView([50.286, 19.104], 13);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution:"© OSM" }).addTo(map);
  renderMarkers("all");
}
function renderMarkers(filter) {
  if (!map) return;
  markers.forEach(m => map.removeLayer(m)); markers = [];
  placesData.filter(p => filter === "all" || p.mode === filter).forEach(p => {
    markers.push(L.marker(p.coords).addTo(map).bindPopup(`<b>${p.name}</b><br>${p.info}`));
  });
}
window.filterMap = (mode, btn) => {
  btn.parentElement.querySelectorAll(".chip").forEach(c => c.classList.remove("active"));
  btn.classList.add("active"); renderMarkers(mode);
};

function renderAll() {
  const tgt = document.getElementById("sosTargetLang").value;
  document.getElementById("sosGrid").innerHTML = sosDict.map(s => `
    <button class="chip" style="border-radius:12px;padding:10px;text-align:left;" data-sos="${sosDict.indexOf(s)}">
      <strong style="display:block;color:var(--text);">${s.key}</strong>
      <span style="font-size:0.7rem;color:var(--muted);">${s[tgt]}</span>
    </button>
  `).join("");

  document.getElementById("reviewList").innerHTML = state.reviews.map(r => `
    <div class="list-item">
      <div><div class="item-main">${esc(r.place)} • ${"★".repeat(Math.max(0,Math.min(5,Number(r.rating)||0)))}</div><div class="item-meta">${esc(r.text)}</div></div>
    </div>
  `).join("");

  const room = document.getElementById("chatRoom").value;
  const msgs = state.chats[room] || [];
  document.getElementById("chatBox").innerHTML = msgs.map(m => `
    <div class="msg ${m.me ? "me" : ""}">
      <div class="msg-meta">${esc(m.user)}</div>
      <div>${esc(m.text)}</div>
    </div>
  `).join("");

  if (state.profile.name) {
    document.getElementById("regName").value = state.profile.name;
    document.getElementById("regPhone").value = state.profile.phone || "";
    document.getElementById("regEmail").value = state.profile.email || "";
    document.getElementById("profileStatusText").textContent = "Локальний профіль: " + state.profile.name;
    if (state.profile.avatar) {
      document.getElementById("avatarPreview").innerHTML = `<img src="${esc(state.profile.avatar)}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">`;
    } else {
      document.getElementById("avatarPreview").textContent = state.profile.name[0].toUpperCase();
    }
  }

  document.getElementById("loyaltyList").innerHTML = state.cards.map((c, i) => `
    <div class="loyalty-card">
      <div><div class="item-main">${esc(c.store)}</div><div class="barcode-mock">||| ${esc(c.code)} |||</div></div>
      <button class="btn btn-outline btn-sm" data-remove-card="${i}">×</button>
    </div>
  `).join("");

  if (state.vehicle.plate) document.getElementById("vPlate").value = state.vehicle.plate;
  if (state.vehicle.dims) document.getElementById("vDims").value = state.vehicle.dims;

  document.body.classList.toggle("high-contrast", !!state.a11y.contrast);
  document.body.classList.toggle("large-text", !!state.a11y.largeText);
  document.body.classList.toggle("large-tap", !!state.a11y.largeTap);
  document.getElementById("optContrast").checked = !!state.a11y.contrast;
  document.getElementById("optLargeText").checked = !!state.a11y.largeText;
  document.getElementById("optLargeTap").checked = !!state.a11y.largeTap;
  document.getElementById("optVisualAlert").checked = !!state.a11y.visualAlert;
  document.getElementById("optSpeakUI").checked = !!state.a11y.speakUI;
}

document.getElementById("sosTargetLang").onchange = renderAll;
document.getElementById("chatRoom").onchange = renderAll;
document.getElementById("addReviewBtn").onclick = () => {
  const place = document.getElementById("reviewPlace").value;
  const rating = document.getElementById("reviewRating").value;
  const text = document.getElementById("reviewText").value.trim();
  if (!text || !place.trim()) return;
  state.reviews.unshift({ place, rating, text });
  document.getElementById("reviewText").value = "";
  save(); renderAll();
};
document.getElementById("sendChatBtn").onclick = () => {
  const room = document.getElementById("chatRoom").value;
  const text = document.getElementById("chatInput").value.trim();
  if (!text) return;
  if (!state.chats[room]) state.chats[room] = [];
  state.chats[room].push({ user: state.profile.name || "Я", text, me:true });
  document.getElementById("chatInput").value = "";
  save(); renderAll();
  const box = document.getElementById("chatBox"); box.scrollTop = box.scrollHeight;
};
document.getElementById("saveProfileBtn").onclick = () => {
  const name = document.getElementById("regName").value.trim();
  const phone = document.getElementById("regPhone").value.trim();
  const email = document.getElementById("regEmail").value.trim();
  if (!name || !phone || !email) { alert("Заповніть ім'я, телефон та email"); return; }
  state.profile = { ...state.profile, name, phone, email };
  save(); renderAll();
};
document.getElementById("avatarInput").onchange = (e) => {
  const f = e.target.files[0]; if (!f || !/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 1000000) return;
  const reader = new FileReader();
  reader.onload = () => { state.profile.avatar = reader.result; save(); renderAll(); };
  reader.readAsDataURL(f);
};
document.getElementById("addCardBtn").onclick = () => {
  const store = document.getElementById("cardStore").value.trim();
  const code = document.getElementById("cardCode").value.trim();
  if (!store || !code) return;
  state.cards.unshift({ store, code });
  document.getElementById("cardStore").value = ""; document.getElementById("cardCode").value = "";
  save(); renderAll();
};
document.getElementById("copyRefBtn").onclick = () => {
  
  openModal("Реферальна система не підключена", "Локальна версія без підписок");
};
document.getElementById("saveVehicleBtn").onclick = () => {
  state.vehicle = { plate: document.getElementById("vPlate").value, dims: document.getElementById("vDims").value };
  save(); alert("✓ Дані авто збережено");
};

document.getElementById("mediaPicker").onchange = (e) => {
  const f = e.target.files[0]; if (!f) return;
  const url = URL.createObjectURL(f);
  const a = document.getElementById("audioPlayer"), v = document.getElementById("videoPlayer");
  if (f.type.startsWith("video/")) { a.pause(); a.style.display="none"; v.style.display="block"; v.src=url; v.play(); }
  else { v.pause(); v.style.display="none"; a.style.display="block"; a.src=url; a.play(); }
};

[["optContrast","contrast"],["optLargeText","largeText"],["optLargeTap","largeTap"],["optVisualAlert","visualAlert"],["optSpeakUI","speakUI"]].forEach(([id, key]) => {
  document.getElementById(id).onchange = (e) => { state.a11y[key] = e.target.checked; save(); renderAll(); };
});

document.querySelectorAll("#presetChips .chip").forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll("#presetChips .chip").forEach(c => c.classList.remove("active"));
    btn.classList.add("active");
    const p = btn.dataset.preset;
    if (p === "a11y") { state.a11y.contrast = true; state.a11y.largeText = true; state.a11y.largeTap = true; }
    else { state.a11y.contrast = false; state.a11y.largeText = false; state.a11y.largeTap = false; }
    save(); renderAll();
  };
});

document.querySelectorAll(".nav-btn").forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.tab).classList.add("active");
    if (state.a11y.speakUI) speak(btn.innerText.trim());
    if (btn.dataset.tab === "tab-map") { const frame = document.getElementById("integratedNavigator"); if (!frame.hasAttribute("src")) frame.src = frame.dataset.src; }
  };
});

document.getElementById("micBtn").onclick = () => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { openModal("Голос", "Браузер не підтримує Web Speech API — введіть текстом"); return; }
  const rec = new SR(); rec.lang = ({uk:"uk-UA",pl:"pl-PL",en:"en-US",de:"de-DE",es:"es-ES",fr:"fr-FR",zh:"zh-CN",ar:"ar-SA"})[document.getElementById("langSelect").value];
  const btn = document.getElementById("micBtn"); btn.classList.add("listening");
  rec.onresult = (e) => {
    const txt = e.results[0][0].transcript;
    document.getElementById("transcript").textContent = `"${txt}"`;
  };
  rec.onend = () => btn.classList.remove("listening");
  rec.start();
};

if (false && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("public/sw.js").catch(() => {});
  });
}

renderAll();

document.addEventListener('click', e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.filter)filterMap(b.dataset.filter,b);if(b.dataset.sos!==undefined){const s=sosDict[Number(b.dataset.sos)], t=document.getElementById('sosTargetLang').value;openModal(s[t],s.key,s[t],t);}if(b.dataset.removeCard!==undefined){state.cards.splice(Number(b.dataset.removeCard),1);save();renderAll();}});

 document.getElementById("openNavigator").onclick = () => document.querySelector('[data-tab="tab-map"]').click();
 if (location.hash === "#map") document.querySelector('[data-tab="tab-map"]').click();
