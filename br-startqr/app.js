
// BR-START-QR — René Schneider, DRK Weissach‑Flacht e.V.
// Offline PWA, kompatibel zur START:QR E‑Visitenkarte (Pipe‑getrennt).
// Speicherung: localStorage. Kamera: BarcodeDetector (QR) oder manuell. Print‑PDF via window.print().

const $ = (s, p=document)=>p.querySelector(s);
const $$ = (s, p=document)=>Array.from(p.querySelectorAll(s));

const store = {
  get(){ try { return JSON.parse(localStorage.getItem('br-startqr')||'{"fahrzeuge":[]}'); } catch(e){ return {fahrzeuge:[]}; } },
  set(v){ localStorage.setItem('br-startqr', JSON.stringify(v)); },
  up(fn){ const v=this.get(); fn(v); this.set(v); render(); }
};

// Typ-Mapping (Auszug; erweiterbar)
const TYPE_NAMES = {
  10:"ELW 1", 11:"KdoW/ELW", 12:"ELW 2", 14:"MTF/MTW",
  19:"Sonstiges Führung", 23:"NEF", 24:"NAW",
  25:"KTW", 26:"KTW-B", 27:"RTW", 28:"GW-San", 29:"GW-Logistik",
  38:"GW", 53:"Lkw Logistik", 57:"Anh Logistik", 58:"Anh Technik",
  59:"GW-Verpflegung", 60:"ELW-Sonst", 61:"GW-Taucher",
  62:"GW-Rüst", 64:"Logistik", 65:"Lade-/Strom",
  68:"Sonder", 69:"Sonder", 71:"Löschfahrzeug",
  72:"Drehleiter", 75:"GWL2", 76:"TMB", 77:"Fw-Sonder",
  78:"MZF", 79:"Geräte Sonder", 80:"Dekon",
  83:"RTW", 84:"KTW-4", 85:"Krankentransport", 86:"KTW Typ B",
  87:"ITW/RTW-S", 89:"Anh Sonder", 91:"GW-Mess", 92:"GW-Wasser", 93:"GW-Sonst",
  94:"Sonder", 96:"Wasserrettung", 97:"Bergwacht", 99:"Sonst"
};
const TACTICAL = {
  tragefuehrend: new Set([23,24,25,26,27,83,84,85,86,87]),
  gw: new Set([28,29,38,57,58,59,78,91]),
  fuehrung: new Set([10,11,12,14]),
  logistik: new Set([57,59,64,65,53])
};

function detectTypeFromFunkrufname(frn){
  // Versuche: "... 2/83-1" -> 83 ; "10-11-1" -> 11
  if(!frn) return null;
  const m1 = frn.match(/\/(\d{2})[-/]/); if(m1) return parseInt(m1[1],10);
  const m2 = frn.match(/(^|[\sA-Za-z])(\d{2})-\d/); if(m2) return parseInt(m2[2],10);
  const m3 = frn.match(/(\d{2})/); if(m3) return parseInt(m3[1],10);
  return null;
}

function parseStartQR(line){
  // START‑QR Felder (vereinheitlicht, Pipes „|“)
  // [0] Funkrufname, [1] Org, [2] Führung, [3] Typ, [4] Sonder, [5] liegend, [6] Tragestuhl, [7] sitzend, [8] Tel, [9] Fax, [10] Email, [11] ISSI-MRT, [12] ISSI-HRT
  const parts = (line||"").trim().split("|").map(s=>s.trim());
  const data = {
    funk: parts[0] || "",
    org:  parts[1] || "",
    fuehrung: (parts[2]||"").toLowerCase()==="ja" || (parts[2]||"").toLowerCase()==="x",
    typ: parts[3] ? parseInt(parts[3],10) : (detectTypeFromFunkrufname(parts[0])||null),
    sonder: parts[4] || "",
    cap: { liegend: parseInt(parts[5]||"0",10)||0, tragestuhl: parseInt(parts[6]||"0",10)||0, sitzend: parseInt(parts[7]||"0",10)||0 },
    kontakt: { tel: parts[8]||"", fax: parts[9]||"", email: parts[10]||"" },
    issi: { mrt: parts[11]||"", hrt: parts[12]||"" },
    staerke: [0,0,0,0],
    status: "bereit",
    bemerkung: ""
  };
  return data;
}

function stringifyStartQR(v){
  return [
    v.funk||"", v.org||"", v.fuehrung?"ja":"nein", v.typ||"", v.sonder||"",
    v.cap?.liegend||0, v.cap?.tragestuhl||0, v.cap?.sitzend||0,
    v.kontakt?.tel||"", v.kontakt?.fax||"", v.kontakt?.email||"",
    v.issi?.mrt||"", v.issi?.hrt||""
  ].join("|");
}

function addVehicleFromQR(line){
  const v = parseStartQR(line);
  store.up(state=>{
    state.fahrzeuge.push(v);
  });
  $('#parsePreview').textContent = JSON.stringify(v, null, 2);
}

function render(){
  const state = store.get();
  // KPIs
  $('#kpiGesamt').textContent = state.fahrzeuge.length;
  let fue=0,tr=0,log=0;
  const counts = {};
  let s=[0,0,0,0], stGes=0;
  state.fahrzeuge.forEach(v=>{
    const t=v.typ||0;
    if(TACTICAL.fuehrung.has(t)) fue++;
    if(TACTICAL.tragefuehrend.has(t)) tr++;
    if(TACTICAL.logistik.has(t) || TACTICAL.gw.has(t)) log++;
    counts[t]= (counts[t]||0)+1;
    s = s.map((x,i)=> x + (v.staerke?.[i]||0));
  });
  stGes = s.reduce((a,b)=>a+b,0);
  $('#kpiFue').textContent=fue;
  $('#kpiTrage').textContent=tr;
  $('#kpiLog').textContent=log;
  $('#kpiStaerke').textContent = `${s[0]}/${s[1]}/${s[2]}/${s[3]} (${stGes})`;

  // Typenzählung
  const tc = Object.entries(counts).sort((a,b)=>parseInt(a[0])-parseInt(b[0]))
    .map(([code,n])=>`<span class="badge">${code} ${TYPE_NAMES[code]||""}: <b>${n}</b></span>`).join(" ");
  $('#typeCount').innerHTML = tc || "<small>–</small>";

  // Table
  const q = ($('#filter').value||"").toLowerCase();
  const tbody = $('#tbl tbody');
  tbody.innerHTML = "";
  state.fahrzeuge.filter(v=>{
    const tname = TYPE_NAMES[v.typ||""]||"";
    return [v.funk,tname,v.org,v.bemerkung].join(" ").toLowerCase().includes(q);
  }).forEach((v, idx)=>{
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><b>${v.funk||""}</b><br><small class="mono">${v.kontakt?.tel||""}</small></td>
      <td>${v.typ||""} <small>${TYPE_NAMES[v.typ||""]||""}</small></td>
      <td>${v.org||""}${v.fuehrung? ' <span class="badge">Führung</span>':''}</td>
      <td>L ${v.cap?.liegend||0} • T ${v.cap?.tragestuhl||0} • S ${v.cap?.sitzend||0}</td>
      <td>
        <div class="row" style="gap:6px">
          ${[0,1,2,3].map(i=>`<input type="number" min="0" value="${v.staerke?.[i]||0}" data-idx="${idx}" data-s="${i}" style="width:70px">`).join("")}
          <span class="badge">${(v.staerke||[0,0,0,0]).reduce((a,b)=>a+b,0)}</span>
        </div>
      </td>
      <td>
        <select data-status="${idx}">
          ${["bereit","belegt","ausgerückt","außer Dienst"].map(s=>`<option ${v.status===s?'selected':''}>${s}</option>`).join("")}
        </select>
      </td>
      <td><input value="${v.bemerkung||""}" data-note="${idx}" placeholder="Bemerkung"/></td>
      <td class="no-print">
        <button data-showqr="${idx}">QR</button>
        <button data-del="${idx}" class="danger">Löschen</button>
      </td>
    `;
    tbody.appendChild(tr);
  });

  // Auftrag Fahrzeugliste
  const sel = $('#orderVehicle');
  const keep = sel.value;
  sel.innerHTML = state.fahrzeuge.map((v,i)=>`<option value="${i}">${v.funk||("Fahrzeug "+(i+1))}</option>`).join("");
  if(keep) sel.value = keep;
  updateOrderPreview();
}

// Event bindings
$$('.tab').forEach(el=>el.addEventListener('click', ()=>{
  $$('.tab').forEach(t=>t.classList.remove('active'));
  el.classList.add('active');
  const tab = el.dataset.tab;
  ['scan','fahrzeuge','karte','auftrag','evis','settings'].forEach(id=>{
    $('#'+id).style.display = (id===tab)? 'block':'none';
  });
}));

$('#btnStartCam').addEventListener('click', async ()=>{
  const v = $('#cam');
  try{
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio:false });
    v.srcObject = stream; await v.play();
    scanLoop();
  }catch(e){ alert('Kamera nicht verfügbar: '+e.message); }
});

$('#btnStopCam').addEventListener('click', ()=>{
  const v = $('#cam'); const s=v.srcObject;
  if(s) s.getTracks().forEach(t=>t.stop());
  v.srcObject=null;
});

async function scanLoop(){
  const v = $('#cam'); const c = $('#frame'); const ctx = c.getContext('2d');
  const detector = ('BarcodeDetector' in window) ? new BarcodeDetector({ formats:['qr_code'] }) : null;
  if(!v.srcObject) return;

  const tick = async()=>{
    if(!v.srcObject) return;
    c.width = v.videoWidth; c.height = v.videoHeight;
    ctx.drawImage(v,0,0,c.width,c.height);
    let code = null;
    try{
      if(detector){
        const res = await detector.detect(c);
        if(res && res[0]) code = res[0].rawValue;
      }else{
        // fallback: no-op (jsQR placeholder). Real project: plug in jsQR decoder.
      }
    }catch{}
    if(code){
      addVehicleFromQR(code);
      $('#btnStopCam').click();
      alert('QR übernommen.');
      return;
    }
    requestAnimationFrame(tick);
  };
  tick();
}

$('#btnParse').addEventListener('click', ()=>{
  const line = $('#qrInput').value;
  if(!line.trim()) return;
  addVehicleFromQR(line);
});

$('#btnClear').addEventListener('click', ()=>$('#qrInput').value="");

$('#btnPaste').addEventListener('click', async ()=>{
  try{
    const txt = await navigator.clipboard.readText();
    $('#qrInput').value = txt;
  }catch(e){ alert('Zwischenablage nicht erlaubt: '+e.message); }
});

// Table change handlers
$('#tbl').addEventListener('change', (e)=>{
  const t = e.target;
  const state = store.get();
  if(t.matches('input[type="number"][data-idx]')){
    const i = parseInt(t.dataset.idx,10), s = parseInt(t.dataset.s,10);
    state.fahrzeuge[i].staerke[s] = parseInt(t.value||"0",10);
  }
  if(t.matches('select[data-status]')){
    const i = parseInt(t.dataset.status,10);
    state.fahrzeuge[i].status = t.value;
  }
  if(t.matches('input[data-note]')){
    const i = parseInt(t.dataset.note,10);
    state.fahrzeuge[i].bemerkung = t.value;
  }
  store.set(state); render();
});

$('#tbl').addEventListener('click', (e)=>{
  const t = e.target;
  if(t.matches('button[data-del]')){
    const i = parseInt(t.dataset.del,10);
    store.up(s=>{ s.fahrzeuge.splice(i,1); });
  }
  if(t.matches('button[data-showqr]')){
    const i = parseInt(t.dataset.showqr,10);
    const v = store.get().fahrzeuge[i];
    showQR(stringifyStartQR(v), v.funk||'E‑Visitenkarte');
  }
});

$('#filter').addEventListener('input', render);

// Export / Import
$('#exportJson').addEventListener('click', ()=>{
  const blob = new Blob([JSON.stringify(store.get(), null, 2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'br-startqr-export.json'; a.click();
  URL.revokeObjectURL(url);
});
$('#importJson').addEventListener('change', async (e)=>{
  const file = e.target.files[0]; if(!file) return;
  const text = await file.text();
  store.set(JSON.parse(text)); render();
});

// Auftrag Print
function updateOrderPreview(){
  const state = store.get();
  const idx = parseInt($('#orderVehicle').value||"0",10)||0;
  const v = state.fahrzeuge[idx];
  const t = $('#orderText').value || "";
  const n = $('#orderNote').value || "";
  const el = $('#orderPreview');
  if(!v){ el.innerHTML = "<small>—</small>"; return; }
  el.innerHTML = `
    <div><b>Fahrzeug:</b> ${v.funk||""} (${v.typ||""} ${TYPE_NAMES[v.typ||""]||""})</div>
    <div><b>Org:</b> ${v.org||""} ${v.fuehrung? '• Führung':''}</div>
    <div><b>Kapazität:</b> L ${v.cap?.liegend||0} / T ${v.cap?.tragestuhl||0} / S ${v.cap?.sitzend||0}</div>
    <div><b>Auftrag:</b> ${t}</div>
    <div><b>Bemerkung:</b> ${n}</div>
    <div><b>Erstellt:</b> ${new Date().toLocaleString()}</div>
  `;
}
$('#orderVehicle').addEventListener('change', updateOrderPreview);
$('#orderText').addEventListener('input', updateOrderPreview);
$('#orderNote').addEventListener('input', updateOrderPreview);
$('#btnPrint').addEventListener('click', ()=>window.print());

// E‑Visitenkarten
function showQR(text, label){
  const wrap = document.createElement('div');
  wrap.style.background = "#0b1324"; wrap.style.border="1px solid #233"; wrap.style.borderRadius="12px"; wrap.style.padding="12px";
  wrap.innerHTML = `<div style="font-weight:700">${label||"QR"}</div><div class="qr"></div><small class="mono">${text}</small>`;
  $('#evOut').appendChild(wrap);
  const qrEl = wrap.querySelector('.qr');
  const qrobj = new QRCode(qrEl);
  qrobj.makeCode(text);
}
$('#btnMakeEV').addEventListener('click', ()=>{
  const t = [
    $('#evFunk').value.trim(),
    $('#evOrg').value.trim(),
    $('#evFue').value==='ja'? 'ja':'nein',
    $('#evTyp').value.trim(),
    '', $('#evL').value||0, $('#evT').value||0, $('#evS').value||0,
    $('#evTel').value.trim()
  ].join("|");
  showQR(t, $('#evFunk').value.trim() || "E‑Visitenkarte");
});
$('#btnPrintEV').addEventListener('click', ()=>window.print());

// Timer Lagemeldung (alle 15 min, 2 min Vorwarnung optional)
let nextAlarm = Date.now() + 15*60*1000;
const beep = $('#beep');
function timerTick(){
  const rest = nextAlarm - Date.now();
  const mm = Math.max(0, Math.floor(rest/60000));
  const ss = Math.max(0, Math.floor((rest%60000)/1000));
  $('#kpiTimer').textContent = `${String(mm).padStart(2,'0')}:${String(ss).padStart(2,'0')}`;
  const pre = $('#optPre').value !== 'aus';
  if(pre && rest <= 2*60*1000 && rest > 0){
    $('#alertModal').classList.add('open');
    if($('#optAlarm').value !== 'aus'){
      try{ beep.play().catch(()=>{}); }catch{}
    }
  }
  if(rest <= 0){
    $('#alertModal').classList.add('open');
    if($('#optAlarm').value !== 'aus'){
      try{ beep.play().catch(()=>{}); }catch{}
    }
    // Setze neuen Alarm erst nach Bestätigung
  }
  requestAnimationFrame(timerTick);
}
timerTick();
$('#btnResetTimer').addEventListener('click', ()=>{ nextAlarm = Date.now() + 15*60*1000; $('#alertModal').classList.remove('open'); });
$('#btnAck').addEventListener('click', ()=>{ $('#alertModal').classList.remove('open'); nextAlarm = Date.now() + 15*60*1000; });

// Init
render();
