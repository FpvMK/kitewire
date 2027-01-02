{
const FONT = getComputedStyle(document.body).fontFamily;
const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('kw.' + k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem('kw.' + k, JSON.stringify(v)); } catch {} };
const R = 6371000, rad = Math.PI / 180, wait = ms => new Promise(r => setTimeout(r, ms));
const dist = (a, b) => { const x = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const fmtD = m => m >= 10000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m';

// ---------- flight modes ----------
const COPTER = {0:'Stabilize',1:'Acro',2:'Altitude hold',3:'Auto',4:'Guided',5:'Loiter',6:'Return home',7:'Circle',9:'Land',11:'Drift',13:'Sport',14:'Flip',15:'Autotune',16:'Position hold',17:'Brake',18:'Throw',19:'Avoid ADSB',20:'Guided no GPS',21:'Smart return',22:'Flow hold',23:'Follow',24:'Zigzag',27:'Auto return'};
const PLANE = {0:'Manual',1:'Circle',2:'Stabilize',3:'Training',4:'Acro',5:'Fly by wire A',6:'Fly by wire B',7:'Cruise',8:'Autotune',10:'Auto',11:'Return home',12:'Loiter',13:'Takeoff',15:'Guided',17:'QStabilize',18:'QHover',19:'QLoiter',20:'QLand',21:'QRTL'};
const ROVER = {0:'Manual',1:'Acro',3:'Steering',4:'Hold',5:'Loiter',6:'Follow',10:'Auto',11:'Return home',12:'Smart return',15:'Guided'};
const px = (m, s = 0) => (m << 16 | s << 24) >>> 0;
const PX4 = {[px(1)]:'Manual',[px(2)]:'Altitude',[px(3)]:'Position',[px(4,2)]:'Takeoff',[px(4,3)]:'Hold',[px(4,4)]:'Mission',[px(4,5)]:'Return home',[px(4,6)]:'Land',[px(5)]:'Acro',[px(6)]:'Offboard',[px(7)]:'Stabilized'};
const KINDS = {
  copter: {modes: COPTER, auto: 3, guided: 4, hold: 17, rtl: 6, land: 9}, plane: {modes: PLANE, auto: 10, guided: 15, hold: 12, rtl: 11},
  rover: {modes: ROVER, auto: 10, guided: 15, hold: 4, rtl: 11}, px4: {modes: PX4, auto: px(4,4), guided: px(4,3), hold: px(4,3), rtl: px(4,5), land: px(4,6)}, other: {modes: {}}};
const kindOf = (type, ap) => ap === 12 ? 'px4' : ap !== 3 ? 'other' : [2,3,4,13,14,15,29,35].includes(type) ? 'copter' : [1,16,19,20,21,22,23,24,25,28].includes(type) ? 'plane' : [10,11].includes(type) ? 'rover' : 'other';
const RESULT = ['accepted','refused for now','denied','not supported','failed','in progress','cancelled'];

// ---------- state ----------
let link = null, linkCfg = null, parser = null, open = false, linkId = 0, linkWhy = '';
let V = fresh(), seen = new Map(), stat = new Map(), rxN = 0, lost = 0, seqs = {}, tab = 'fly', track = [];
let cal = null, radio = null, mix = null, longText = null; // the Calibrate tab; the parts of a long drone message
let plan = load('plan', []), undo = [], sel = -1, params = new Map(), pcount = 0, sentWarn = false;
function fresh() { return {sys: 0, comp: 1, hb: 0, kind: 'other', type: 0, mode: null, armed: false, armedAt: 0, roll: 0, pitch: 0, yaw: 0, sr: 0, sp: 0, sy: 0}; }
const live = () => V.hb && Date.now() - V.hb < 5000;
const K = () => KINDS[V.kind];
const airborne = () => V.armed && (V.landed === 2 || V.landed === 3 || V.landed === 4 || (!V.landed && V.rel > 1.5));
const modeName = () => K().modes[V.mode] ?? (V.mode == null ? 'No drone' : 'Mode ' + V.mode);

function toast(t, bad) { const p = document.createElement('p'); p.textContent = t; if (bad) p.className = 'bad'; $('toast').append(p); while ($('toast').children.length > 3) $('toast').firstChild.remove(); setTimeout(() => p.remove(), bad ? 9000 : 4500); }
function log(t, bad) { const li = document.createElement('li'); if (bad) li.className = 'bad'; const a = document.createElement('span'), b = document.createElement('span'); a.className = 'num dim'; a.textContent = new Date().toLocaleTimeString([], {hour12: false}); b.textContent = t; li.append(a, b); $('log').prepend(li); while ($('log').children.length > 400) $('log').lastChild.remove(); }
let voice = load('voice', false);
function speak(t) { if (!voice) return; if (NATIVE?.speak) return NATIVE.speak(t); try { const u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; speechSynthesis.speak(u); } catch {} }
$('voice').setAttribute('aria-pressed', voice); $('voice').onclick = () => { voice = !voice; save('voice', voice); $('voice').setAttribute('aria-pressed', voice); speak('Voice on'); };
function say(t, bad) { log(t, bad); toast(t, bad); }

// In-page question. Resolves null on cancel, else the number typed (or true).
function ask({title, text, yes, danger, num}) {
  return new Promise(ok => {
    const d = $('dlg-ask'); $('k-t').textContent = title; $('k-p').textContent = text; $('k-y').textContent = yes; $('k-y').className = danger ? 'danger' : 'main';
    $('k-f').hidden = !num; if (num) { $('k-l').textContent = num.label; Object.assign($('k-n'), {min: num.min, max: num.max, value: num.value}); }
    let r = null; $('k-y').onclick = () => { if (num) { const v = +$('k-n').value; if (!(v >= num.min && v <= num.max)) { $('k-n').focus(); $('k-l').textContent = `${num.label}: enter ${num.min} to ${num.max}`; return; } r = v; } else r = true; d.close(); };
    $('k-x').onclick = () => d.close(); d.onclose = () => ok(r); d.showModal();
  });
}

// ---------- link ----------
const send = (n, v = {}) => { if (link && open) link.write(MAV.encode(n, {target_system: V.sys, target_component: V.comp, ...v}, {v2: parser?.v2 ?? true})); };
function resetVehicle() { V = fresh(); track = []; params.clear(); pcount = 0; $('ptab').innerHTML = ''; $('q-save').disabled = true; $('q-info').textContent = 'Load the list to view and change settings stored on the drone.'; sentWarn = false; longText = null; cal?.reset(); radio?.reset(); mix?.reset(); waiters.splice(0).forEach(w => w.no(new Error('Link closed'))); drawTrack(); }
function disconnect(why) {
  linkId++; link?.close(); link = null; open = false; linkCfg = null; seen.clear(); linkWhy = why || ''; resetVehicle(); $('veh').hidden = true; paint();
  if (why) say(why, true);
}
async function connect(cfg) {
  if (link || linkCfg) disconnect();
  const id = ++linkId; linkCfg = cfg; linkWhy = ''; quickList(cfg.mode !== 'serial' ? cfg.mode : quickPorts.some(p => p.path === cfg.a) ? 'port:' + cfg.a : 'serial'); stat.clear(); $('insp').innerHTML = ''; rxN = lost = 0; seqs = {}; parser = new MAV.Parser(onMsg); paint();
  if (cfg.mode === 'sim') { link = new Sim(d => id === linkId && parser.push(d), simMission()); open = true; return true; }
  // The simulator's demo route must never be mistaken for a real drone's mission.
  if (plan.length && JSON.stringify(plan) === load('simplan', '')) { plan = []; undo = []; commit(); }
  link = NATIVE.open(cfg, {
    onOpen: () => { if (id === linkId) { open = true; paint(); log('Link open: ' + linkName(cfg)); } }, onData: d => { if (id !== linkId) return; NATIVE.record?.(d); parser.push(d); },
    onClose: why => { if (id === linkId) { const t = hint(why, cfg); disconnect(t); $('l-err').textContent = t; } }});
  return true;
}
const hint = (w, c) => { w = String(w).replace(/^Error: /, ''); if (c?.mode === 'serial') { if (/permission|EACCES|denied/i.test(w)) return /^COM/i.test(c.a) ? `${c.a} is in use by another program, or access was refused.` : /^\/dev/.test(c.a) ? `No permission for ${c.a}. Run: sudo usermod -aG dialout $USER, then sign out and in.` : w; if (/not found|no such file|cannot find/i.test(w)) return `${c.a} was not found. Plug it in, then press Find.`; } if (/EADDRINUSE/.test(w)) return `UDP port ${c.a} is in use by another program.`; if (/ECONNREFUSED/.test(w)) return `Nothing answered at ${c.a}:${c.b}.`; if (/ENOTFOUND|EAI_AGAIN/.test(w)) return `Could not find the host ${c.a}.`; return w; };
const linkName = c => c.mode === 'sim' ? 'Simulator' : c.mode === 'serial' ? `${c.a} at ${c.b}` : c.mode === 'udplisten' ? `UDP ${c.a}` : `${c.mode === 'tcp' ? 'TCP' : 'UDP'} ${c.a}:${c.b}`;

setInterval(() => { // our own heartbeat, once a second
  if (!open) return;
  link.write(MAV.encode('HEARTBEAT', {type: 6, autopilot: 8, system_status: 4, mavlink_version: 3}, {v2: parser.v2 || linkCfg?.mode === 'sim'}));
  if (V.hb && !live() && !sentWarn) { sentWarn = true; say('Link lost: no heartbeat from the drone', true); speak('Link lost'); }
  if (live() && sentWarn) { sentWarn = false; say('Link restored'); speak('Link restored'); }
}, 1000);
function askStreams() { if (V.kind !== 'px4') for (const [id, hz] of [[1,2],[2,2],[3,2],[6,3],[10,10],[11,4],[12,1]]) send('REQUEST_DATA_STREAM', {req_stream_id: id, req_message_rate: hz, start_stop: 1}); }
setInterval(() => { if (live() && (!V.attAt || Date.now() - V.attAt > 4000)) askStreams(); if (live() && !V.home) send('COMMAND_LONG', {command: 512, param1: 242}); }, 5000);

// ---------- waiting for replies ----------
const waiters = [];
function reply(test, ms) { return new Promise((ok, no) => { const w = {test, ok: v => { clearTimeout(t); drop(); ok(v); }, no: e => { clearTimeout(t); no(e); }}, drop = () => { const i = waiters.indexOf(w); if (i >= 0) waiters.splice(i, 1); }, t = setTimeout(() => { drop(); no(new Error('No answer from the drone')); }, ms); waiters.push(w); }); }
async function command(command, p = {}, tries = 3, int = false, ms = 2000) {
  if (!live()) throw new Error('No drone connected');
  for (let i = 0; ; i++) {
    const r = reply((n, v) => n === 'COMMAND_ACK' && v.command === command && v.result !== 5, ms);
    send(int ? 'COMMAND_INT' : 'COMMAND_LONG', {...p, command, confirmation: i});
    let a; try { a = await r; } catch (e) { if (i + 1 >= tries || !live()) throw e; continue; }
    if (a.result) throw new Error('The drone ' + (RESULT[a.result] === 'not supported' ? 'does not support this' : 'answered: ' + (RESULT[a.result] || a.result)));
    return;
  }
}
const setMode = m => V.kind === 'px4' ? command(176, {param1: 1, param2: m >> 16 & 255, param3: m >>> 24}) : command(176, {param1: 1, param2: m});
async function act(name, fn) { try { await fn(); log(name + ': accepted'); } catch (e) { say(`${name}: ${e.message}`, true); } }

// ---------- incoming messages ----------
const N = {
  ATTITUDE(v) { V.roll = v.roll; V.pitch = v.pitch; V.yaw = v.yaw; V.attAt = Date.now(); },
  GLOBAL_POSITION_INT(v) {
    if (!v.lat && !v.lon) return;
    const first = V.lat == null; V.lat = v.lat / 1e7; V.lon = v.lon / 1e7; V.alt = v.alt / 1000; V.rel = v.relative_alt / 1000; if (v.hdg !== 65535) V.hdg = v.hdg / 100;
    const p = track[track.length - 1]; if (!p || dist({lat: p[0], lon: p[1]}, V) > .7) { track.push([V.lat, V.lon]); if (track.length > 4000) track.splice(0, 500); }
    if (first) { map.setView([V.lat, V.lon], 18, {animate: false}); if (linkCfg?.mode === 'sim' && !V.home) V.home = {lat: V.lat, lon: V.lon, alt: V.alt - V.rel}; if (demo && linkCfg?.mode === 'sim') { demo = false; fit(); } }
  },
  VFR_HUD(v) { V.as = v.airspeed; V.gs = v.groundspeed; V.climb = v.climb; V.thr = v.throttle; if (V.hdg == null) V.hdg = v.heading; },
  GPS_RAW_INT(v) { V.fix = v.fix_type; V.sats = v.satellites_visible; V.hdop = v.eph === 65535 ? null : v.eph / 100; },
  SYS_STATUS(v) { V.volt = v.voltage_battery === 65535 ? null : v.voltage_battery / 1000; V.amp = v.current_battery < 0 ? null : v.current_battery / 100; V.pct = v.battery_remaining < 0 ? null : v.battery_remaining; if (V.pct != null && V.pct <= 20 && !V.lowSaid) { V.lowSaid = 1; say(`Battery at ${V.pct}%`, true); speak(`Battery ${V.pct} percent`); } if (V.pct > 25) V.lowSaid = 0; },
  NAV_CONTROLLER_OUTPUT(v) { V.wpd = v.wp_dist; }, MISSION_CURRENT(v) { if (V.wp !== v.seq) { if (V.wp != null && V.mode === K().auto) speak('Waypoint ' + (v.seq + (V.kind === 'px4' ? 1 : 0))); V.wp = v.seq; drawPlan(); } }, EXTENDED_SYS_STATE(v) { V.landed = v.landed_state; },
  HOME_POSITION(v) { const h = {lat: v.latitude / 1e7, lon: v.longitude / 1e7, alt: v.altitude / 1000}; if (!V.home || dist(h, V.home) > .5) { V.home = h; drawPlan(); drawGrid(); } },
  STATUSTEXT(v) { if (/^\[cal\]/.test(v.text)) return log(v.text, v.severity <= 3); v.severity <= 4 ? say(v.text, true) : log(v.text); if (v.severity === 5 || v.severity === 6) toast(v.text); },
  RC_CHANNELS(v) { const ch = []; for (let i = 1; i <= 18; i++) ch.push(v[`chan${i}_raw`]); let n = v.chancount; if (!n || n > 18) n = ch.filter(x => x && x < 65535).length; V.rc = {at: Date.now(), n: ch.some(x => x >= 800 && x <= 2200) ? n : 0, ch: ch.slice(0, n)}; radio?.input(); mix?.input(); },
  SERVO_OUTPUT_RAW(v) { if (!v.port) { V.servo = []; for (let i = 1; i <= 16; i++) V.servo.push(v[`servo${i}_raw`]); } },
  RADIO_STATUS(v) { V.rssi = v.rssi; },
  PARAM_VALUE(v) { const o = params.get(v.param_id), val = MAV.paramFromWire(v, V.kind === 'px4'); params.set(v.param_id, {val, type: v.param_type, i: v.param_index < 65535 ? v.param_index : o?.i}); if (v.param_count) pcount = v.param_count; pAt = Date.now(); },
};
let pAt = 0, demo = true; // the opening demo shows the whole route
function onMsg(n, v, m) {
  if (n === 'RADIO_STATUS' && v) { V.rssi = v.rssi; return; }
  const key = m.sys + '/' + m.comp; rxN++;
  if (seqs[key] != null) { const gap = (m.seq - seqs[key] - 1) & 255; if (gap < 100) lost += gap; } seqs[key] = m.seq;
  if (n === 'HEARTBEAT' && v.type !== 6 && v.autopilot !== 8) {
    seen.set(m.sys, {comp: m.comp});
    if (!V.sys) pick(m.sys);
    $('veh').hidden = seen.size < 2; if (seen.size !== $('veh').options.length) { $('veh').innerHTML = [...seen.keys()].map(s => `<option value="${+s}">Drone ${+s}</option>`).join(''); $('veh').value = V.sys; }
    if (m.sys === V.sys && m.comp === V.comp) {
      const first = !V.hb, arm = !!(v.base_mode & 128), k = kindOf(v.type, v.autopilot);
      V.hb = Date.now(); V.type = v.type;
      if (V.kind !== k || first) { V.kind = k; $('mode').innerHTML = Object.entries(K().modes).map(([i, t]) => `<option value="${i}">${t}</option>`).join(''); drawCraft(true); }
      if (V.mode !== v.custom_mode) { V.mode = v.custom_mode; if (document.activeElement !== $('mode')) $('mode').value = V.mode; if (!first) { log('Mode: ' + modeName()); speak(modeName()); } }
      if (arm && !V.armed) V.armedAt = Date.now(); if (arm !== V.armed && !first) { log(arm ? 'Armed' : 'Disarmed'); speak(arm ? 'Armed' : 'Disarmed'); } V.armed = arm;
      if (first) { say(`Connected to ${{copter: 'an ArduCopter drone', plane: 'an ArduPlane aircraft', rover: 'a rover', px4: 'a PX4 vehicle', other: 'a vehicle'}[V.kind]} (system ${V.sys})`); askStreams(); send('COMMAND_LONG', {command: 512, param1: 242}); if (linkCfg?.mode !== 'sim') $('dlg-link').close(); const s = V.sys, id = linkId; setTimeout(() => { if (id === linkId && s === V.sys && live() && !plan.length) $('p-read').onclick().then(() => { if (linkCfg?.mode === 'sim') save('simplan', JSON.stringify(plan)); }); }, 2500); }
    }
  }
  const s = stat.get(n) || {c: 0, r: 0, last: 0}; s.c++; if (v) s.v = v; stat.set(n, s);
  if (m.sys !== V.sys || !v) return;
  if (m.comp !== V.comp && n !== 'STATUSTEXT') return;
  if (n === 'STATUSTEXT') { v.text = v.text.replace(/\t$/, ''); if (v.id) { // texts over 50 letters arrive in parts
    if (longText && (longText.id !== v.id || longText.comp !== m.comp)) endText(); if (!longText) { longText = {...v, text: '', comp: m.comp}; setTimeout(t => { if (longText === t) endText(); }, 700, longText); }
    longText.text += v.text; if (v.text.length < 50) endText(); return; } }
  heard(n, v);
}
function endText() { const t = longText; longText = null; if (t) heard('STATUSTEXT', t); }
function heard(n, v) {
  N[n]?.(v); cal?.on(n, v);
  for (const w of [...waiters]) if (w.test(n, v)) w.ok(v);
}
function pick(sys) { resetVehicle(); V.sys = sys; V.comp = seen.get(sys)?.comp ?? 1; }
$('veh').onchange = () => pick(+$('veh').value);

// ---------- map ----------
const map = L.map('map', {zoomControl: false, zoomAnimation: false, fadeAnimation: false}).setView([-35.363262, 149.165237], 17);
L.control.zoom({position: 'bottomright'}).addTo(map); map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>'); L.control.scale({imperial: false, position: 'bottomright'}).addTo(map);
const SRC = {sat: {url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', max: 18, by: 'Imagery © Esri, Maxar, Earthstar Geographics'},
  osm: {url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', max: 19, by: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}};
let base = null, layer = load('layer', 'sat'), tileSaid = 0;
// The apps serve tiles from a cache on this device, so places you have looked at still show without internet.
function setLayer(k) {
  layer = k; base?.remove(); base = null;
  if (SRC[k]) { base = L.tileLayer(NATIVE ? `tiles/${k}/{z}/{x}/{y}` : SRC[k].url, {maxZoom: 21, maxNativeZoom: SRC[k].max, attribution: SRC[k].by, updateWhenZooming: false}).addTo(map);
    base.on('tileerror', () => { if (Date.now() - tileSaid > 120000) { tileSaid = Date.now(); toast('No map images here without internet. The grid still works.'); } }); }
  $('layer').value = k; drawGrid();
}
$('layer').onchange = () => { save('layer', $('layer').value); setLayer($('layer').value); };
function drawGrid() {
  const c = $('grid'), w = c.clientWidth, h = c.clientHeight, r = devicePixelRatio || 1; if (!w) return; if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); }
  const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);   const css = getComputedStyle(probe), o = V.home || {lat: map.getCenter().lat, lon: map.getCenter().lng}, p = map.latLngToContainerPoint([o.lat, o.lon]), q = map.latLngToContainerPoint([o.lat + 100 / 111319.49, o.lon]), m = Math.abs(p.y - q.y) / 100;
  if (!(m > 1e-5)) return;
  let st = 1; while (st * m < 60) st *= String(st)[0] === '2' ? 2.5 : 2; const s = st * m;
  g.strokeStyle = css.borderColor; g.fillStyle = css.color; g.font = '12px ' + FONT; g.lineWidth = 1; g.beginPath();
  for (let x = ((p.x % s) + s) % s; x < w; x += s) { g.moveTo(x, 0); g.lineTo(x, h); } for (let y = ((p.y % s) + s) % s; y < h; y += s) { g.moveTo(0, y); g.lineTo(w, y); } g.stroke();
  if (!V.home) return; g.lineWidth = 2;
  for (let i = 2; i <= 10; i += 2) { g.beginPath(); g.arc(p.x, p.y, i * s, 0, 7); g.stroke(); const t = fmtD(i * st), y = p.y + i * s; if (y < h - 30) g.fillText(t, p.x + 5, y - 5); }
}
const probe = document.createElement('i'); probe.style.cssText = 'display:none;color:var(--dim);border:1px solid var(--grid)'; document.body.append(probe);
map.on('move zoom resize', drawGrid); 
const sizeWatch = new ResizeObserver(() => { map.invalidateSize(false); drawGrid(); }); sizeWatch.observe($('mapwrap'));

const trackLine = L.polyline([], {color: '#000', weight: 6, opacity: .55, interactive: false}).addTo(map), trackTop = L.polyline([], {color: '#4fc3f7', weight: 3, interactive: false}).addTo(map);
const planUnder = L.polyline([], {color: '#000', weight: 6, opacity: .55, interactive: false}).addTo(map), planLine = L.polyline([], {color: '#ffd400', weight: 3, interactive: false}).addTo(map), planMarks = L.layerGroup().addTo(map);
let craft = null, homeMark = null, goMark = null, craftKind = '';
function drawTrack() { trackLine.setLatLngs(track); trackTop.setLatLngs(track); }
function drawCraft(force) {
  if (V.lat == null) { craft?.remove(); craft = null; homeMark?.remove(); homeMark = null; return; }
  if (!craft || force || craftKind !== V.kind) {
    craft?.remove(); craftKind = V.kind;
    const rot = (x, y) => `<g class="spin"><circle cx="${x}" cy="${y}" r="13" fill="#ffffff30" stroke="#fff" stroke-width="1.5"/><path d="M${x - 11} ${y}h22" stroke="#fff" stroke-width="3" stroke-linecap="round"/></g>`;
    const body = V.kind === 'plane' ? '<path fill="#fff" stroke="#111" stroke-width="2.5" d="M36 6l6 20 24 13v6l-24-5-3 16 8 6v4l-11-3-11 3v-4l8-6-3-16-24 5v-6l24-13z"/>' : V.kind === 'rover' ? '<rect x="20" y="12" width="32" height="48" rx="8" fill="#fff" stroke="#111" stroke-width="3"/><path fill="#e53935" d="M36 16l10 15H26z"/>'
      : `<path d="M18 18l36 36M54 18L18 54" stroke="#111" stroke-width="9" stroke-linecap="round"/>${rot(17, 17)}${rot(55, 17)}${rot(17, 55)}${rot(55, 55)}<rect x="25" y="22" width="22" height="30" rx="9" fill="#fff" stroke="#111" stroke-width="2.5"/><path fill="#e53935" d="M36 25l7 12H29z"/>`;
    craft = L.marker([V.lat, V.lon], {interactive: false, zIndexOffset: 1000, icon: L.divIcon({className: 'craft', iconSize: [72, 72], html: `<svg viewBox="0 0 72 72" width="72" height="72">${body}</svg>`})}).addTo(map);
  }
  craft.setLatLng([V.lat, V.lon]); craft.getElement()?.classList.toggle('off', !V.armed); const s = craft.getElement()?.querySelector('svg'); if (s) s.style.transform = `rotate(${V.hdg ?? V.yaw / rad}deg)`;
}

// ---------- mission plan ----------
const CMDS = {16: ['Waypoint', 'param1', 'Wait (s)'], 22: ['Take off'], 82: ['Spline waypoint', 'param1', 'Wait (s)'], 19: ['Loiter for time', 'param1', 'Time (s)'], 18: ['Loiter turns', 'param1', 'Turns'], 17: ['Loiter forever'], 21: ['Land'], 20: ['Return home'], 178: ['Change speed', 'param2', 'm/s'], 93: ['Delay', 'param1', 'Time (s)'], 206: ['Camera every', 'param1', 'Metres'], 201: ['Look at point']};
const LOC = new Set([16, 17, 18, 19, 21, 22, 82, 201]), located = w => LOC.has(w.cmd) && (w.lat || w.lon), hasAlt = w => LOC.has(w.cmd) && w.cmd !== 21;
const mk = (cmd, o = {}) => ({cmd, frame: LOC.has(cmd) ? 3 : 2, lat: 0, lon: 0, alt: 0, param1: 0, param2: 0, param3: 0, param4: 0, ...o});
const simHome = {lat: -35.363262, lon: 149.165237}, at = (n, e) => ({lat: simHome.lat + n / 111319.49, lon: simHome.lon + e / (111319.49 * Math.cos(simHome.lat * rad))});
const SAMPLE = () => [mk(22, {alt: 25}), mk(16, {...at(70, -90), alt: 30}), mk(16, {...at(150, -40), alt: 40}), mk(16, {...at(130, 70), alt: 40, param1: 3}), mk(16, {...at(20, 120), alt: 35}), mk(16, {...at(-70, 50), alt: 30}), mk(20)];
const toWire = (w, seq) => ({seq, frame: w.frame, command: w.cmd, param1: w.param1, param2: w.param2, param3: w.param3, param4: w.param4, x: Math.round(w.lat * 1e7), y: Math.round(w.lon * 1e7), z: w.alt, current: 0, autocontinue: 1});
const homeItem = () => { const h = V.home || (V.lat != null ? V : plan.find(located)) || {lat: 0, lon: 0}; return mk(16, {frame: 0, lat: h.lat, lon: h.lon, alt: h.alt && h !== plan.find(located) ? h.alt : 0}); };
const simMission = () => [mk(16, {frame: 0, ...simHome, alt: 584}), ...(plan.length ? plan : SAMPLE())].map(toWire);
function change(fn) { undo.push(JSON.stringify(plan)); if (undo.length > 60) undo.shift(); fn(); commit(); }
function commit() { save('plan', plan); sel = Math.min(sel, plan.length - 1); drawPlan(); listPlan(); }
function drawPlan() {
  planMarks.clearLayers(); const pts = [], off = V.kind === 'px4' ? 0 : 1; if (V.home && plan.length) pts.push([V.home.lat, V.home.lon]);
  plan.forEach((w, i) => {
    if (!located(w)) { if (w.cmd === 20 && V.home) pts.push([V.home.lat, V.home.lon]); return; }
    if (w.cmd !== 201) pts.push([w.lat, w.lon]);
    const on = tab === 'plan' ? i === sel : live() && V.wp === i + off;
    const m = L.marker([w.lat, w.lon], {draggable: tab === 'plan', icon: L.divIcon({className: 'wp' + (on ? ' on' : ''), iconSize: [28, 28], html: String(i + 1)}), title: `${i + 1}: ${CMDS[w.cmd]?.[0] ?? 'Command ' + w.cmd}, ${w.alt} m`}).addTo(planMarks);
    m.on('dragend', () => change(() => { const p = m.getLatLng(); w.lat = p.lat; w.lon = p.lng; sel = i; }));
    m.on('click', () => { if (tab === 'plan') { sel = i; drawPlan(); listPlan(); $('wps').children[i]?.scrollIntoView({block: 'nearest'}); } else jumpTo(i, m); });
  });
  planUnder.setLatLngs(pts); planLine.setLatLngs(pts);
  if (V.home) { if (!homeMark) homeMark = L.marker([0, 0], {interactive: false, icon: L.divIcon({className: 'wp home', iconSize: [28, 28], html: 'H'})}).addTo(map); homeMark.setLatLng([V.home.lat, V.home.lon]); }
}
function listPlan() {
  const opts = c => Object.entries(CMDS).map(([k, d]) => `<option value="${k}"${+k === c ? ' selected' : ''}>${d[0]}</option>`).join('') + (CMDS[c] ? '' : `<option value="${+c}" selected>Command ${+c}</option>`);
  let prev = V.home, total = 0;
  $('wps').innerHTML = plan.map((w, i) => {
    let leg = ''; if (located(w) && w.cmd !== 201) { if (prev) { const d = dist(prev, w); total += d; leg = fmtD(d) + (i ? ' from previous' : ' from home'); } prev = w; } else if (w.cmd === 20 && V.home && prev) { const d = dist(prev, V.home); total += d; leg = fmtD(d) + ' to home'; }
    if (LOC.has(w.cmd) && !located(w)) leg = 'At current position'; if (hasAlt(w) && (w.frame === 0 || w.frame === 5)) leg += ', sea level altitude'; if (hasAlt(w) && (w.frame === 10 || w.frame === 11)) leg += ', terrain altitude';
    const d = CMDS[w.cmd];
    const ll = k => located(w) ? `<input data-k="${k}" type="number" step="any" min="${k === 'lat' ? -90 : -180}" max="${k === 'lat' ? 90 : 180}" aria-label="${k === 'lat' ? 'Latitude' : 'Longitude'} ${i + 1}" value="${w[k].toFixed(7)}">` : '';
    return `<tr data-i="${i}" class="${i === sel ? 'on' : ''}"><th>${i + 1}</th><td><select data-k="cmd" aria-label="Command ${i + 1}">${opts(w.cmd)}</select></td><td>${d?.[1] ? `<label><span>${d[2]}</span><input data-k="${d[1]}" type="number" min="0" value="${+(+w[d[1]]).toFixed(2)}"></label>` : ''}</td><td>${hasAlt(w) ? `<input data-k="alt" type="number" step="1" aria-label="Altitude ${i + 1}" value="${+(+w.alt).toFixed(1)}">` : ''}</td><td>${ll('lat')}</td><td>${ll('lon')}</td><td class="leg">${leg}</td>
      <td class="bt"><button data-a="up" aria-label="Move ${i + 1} up"${i ? '' : ' disabled'}>Up</button><button data-a="dn" aria-label="Move ${i + 1} down"${i < plan.length - 1 ? '' : ' disabled'}>Down</button><button data-a="rm" aria-label="Remove ${i + 1}">Remove</button></td></tr>`;
  }).join('');
  const sp = (params.get('WPNAV_SPEED')?.val || 800) / 100, mn = total / sp / 60;
  $('plansum').textContent = plan.length ? `${plan.length} commands, ${fmtD(total)}${V.kind === 'plane' ? '' : `, about ${mn < 1 ? 'a minute' : Math.ceil(mn) + ' min'} at ${sp} m/s`}` : 'No waypoints yet. Click the map to add the first one.';
  $('p-undo').disabled = !undo.length; $('p-clear').disabled = $('p-save').disabled = !plan.length;
}
$('wps').addEventListener('change', e => { const i = +e.target.closest('tr').dataset.i, k = e.target.dataset.k, v = +e.target.value; if (!Number.isFinite(v) || e.target.value === '' || ((k === 'lat' || k === 'lon') && !e.target.validity.valid)) return listPlan(); change(() => { sel = i; const w = plan[i]; w[k] = v; if (k === 'cmd') { w.param1 = w.param2 = w.param3 = w.param4 = 0; if (v === 178) w.param2 = 8; if (LOC.has(v)) { w.frame = 3; if (hasAlt(w) && !w.alt) w.alt = +$('defalt').value || 30; if (!located(w) && v !== 22 && v !== 21) { const c = map.getCenter(); w.lat = c.lat; w.lon = c.lng; } } else { w.frame = 2; w.lat = w.lon = w.alt = 0; } } }); });
$('wps').addEventListener('click', e => { const li = e.target.closest('tr'); if (!li) return; const i = +li.dataset.i, a = e.target.dataset.a; if (a) change(() => { const [w] = plan.splice(i, 1); if (a === 'up') plan.splice(i - 1, 0, w); if (a === 'dn') plan.splice(i + 1, 0, w); }); else if (sel !== i && !e.target.closest('input,select')) { sel = i; drawPlan(); listPlan(); } });
$('addcmd').innerHTML += [22, 21, 20, 178, 93, 206].map(k => `<option value="${k}">${CMDS[k][0]}</option>`).join('');
$('addcmd').onchange = () => { const c = +$('addcmd').value; $('addcmd').value = ''; if (c) change(() => { const w = mk(c, {alt: c === 22 ? +$('defalt').value || 30 : 0, param2: c === 178 ? 8 : 0}); c === 22 ? plan.unshift(w) : plan.push(w); }); };
$('defalt').value = load('defalt', 30); $('defalt').onchange = () => save('defalt', +$('defalt').value || 30);
$('p-undo').onclick = () => { if (undo.length) { plan = JSON.parse(undo.pop()); commit(); } };
$('p-clear').onclick = () => change(() => plan = []);

let busy = false;
async function transfer(label, fn) { if (busy) return; if (!live()) return say('Connect to a drone first', true); busy = true; paint(); try { $('p-prog').textContent = label + '…'; await fn(t => $('p-prog').textContent = t); } catch (e) { $('p-prog').textContent = `${label} failed: ${e.message}`; toast(`${label} failed: ${e.message}`, true); } busy = false; paint(); }
$('p-write').onclick = () => transfer('Writing mission', async prog => {
  if (!plan.length) { const y = await ask({title: 'Erase the drone’s mission?', text: 'The plan is empty, so this removes every waypoint stored on the drone.', yes: 'Erase mission', danger: true}); if (!y) { prog(''); return; } }
  if (plan.length && V.kind === 'copter' && !plan.some(w => located(w))) throw new Error('add at least one waypoint');
  const far = V.lat != null ? Math.max(0, ...plan.filter(located).map(w => dist(V, w))) : 0;
  if (far > 5000 && !await ask({title: 'Waypoints are far away', text: `One waypoint is ${fmtD(far)} from the drone. Check that this plan is for this place.`, yes: 'Write anyway', danger: true})) { prog('Not written.'); return; }
  const items = [...(V.kind === 'px4' ? [] : [homeItem()]), ...plan].map(toWire), isReq = (n, v) => (n === 'MISSION_REQUEST_INT' || n === 'MISSION_REQUEST') && !v.mission_type || n === 'MISSION_ACK' && !v.mission_type;
  let last = () => send('MISSION_COUNT', {count: items.length}), tries = 0;
  if (!plan.length) { const r = reply((n, v) => n === 'MISSION_ACK' && !v.mission_type, 4000); send('MISSION_CLEAR_ALL'); const a = await r; if (a.type) throw new Error('the drone refused, code ' + a.type); prog('Mission erased on the drone.'); return; }
  let r = reply(isReq, 1800); last();
  for (;;) {
    let v; try { v = await r; } catch (e) { if (++tries > 4 || !live()) throw e; r = reply(isReq, 1800); last(); continue; }
    tries = 0;
    if ('type' in v && !('seq' in v)) { if (v.type) throw new Error('the drone rejected it, code ' + v.type); break; }
    if (!items[v.seq]) throw new Error('the drone asked for item ' + v.seq);
    r = reply(isReq, 1800); last = () => send('MISSION_ITEM_INT', items[v.seq]); last(); prog(`Writing ${v.seq + 1} of ${items.length}`);
  }
  prog(`Written to the drone: ${plan.length} commands.`); log('Mission written');
});
$('p-read').onclick = () => transfer('Reading mission', async prog => {
  const get = async (fn, test) => { for (let i = 0; ; i++) { const r = reply(test, 1500); fn(); try { return await r; } catch (e) { if (i > 3 || !live()) throw e; } } };
  const {count} = await get(() => send('MISSION_REQUEST_LIST'), (n, v) => n === 'MISSION_COUNT' && !v.mission_type), out = [];
  for (let s = 0; s < count; s++) { const v = await get(() => send('MISSION_REQUEST_INT', {seq: s}), (n, v) => n === 'MISSION_ITEM_INT' && v.seq === s && !v.mission_type); prog(`Reading ${s + 1} of ${count}`); const fr = {5: 0, 6: 3, 11: 10}[v.frame] ?? v.frame; out.push(mk(v.command, {frame: fr, lat: v.x / 1e7, lon: v.y / 1e7, alt: v.z, param1: v.param1 || 0, param2: v.param2 || 0, param3: v.param3 || 0, param4: v.param4 || 0})); }
  send('MISSION_ACK', {type: 0}); if (V.kind !== 'px4') out.shift();
  if (!out.length) { prog('The drone has no mission stored. Your plan here is unchanged.'); return; }
  change(() => plan = out); prog(`Read ${out.length} commands from the drone.`); fit();
});
// Mission Planner / QGroundControl text format
$('p-save').onclick = () => { const r = (w, i) => [i, i ? 0 : 1, w.frame, w.cmd, w.param1, w.param2, w.param3, w.param4, w.lat.toFixed(8), w.lon.toFixed(8), (+w.alt).toFixed(6), 1].join('\t'); saveFile('mission.waypoints', 'QGC WPL 110\n' + [homeItem(), ...plan].map(r).join('\n') + '\n'); };
$('p-open').onclick = () => $('p-file').click();
$('p-file').onchange = async () => {
  const f = $('p-file').files[0]; $('p-file').value = ''; if (!f) return;
  const L0 = (await f.text()).trim().split(/\r?\n/), rows = L0.slice(1).map(l => l.trim().split(/\s+/).map(Number)).filter(r => r.length >= 12);
  if (!/^QGC WPL/.test(L0[0]) || rows.some(r => r.slice(0, 12).some(x => !Number.isFinite(x))) || rows.length < 2) return say('That file is not a waypoint file (QGC WPL 110)', true);
  change(() => plan = rows.slice(1).map(r => mk(r[3], {frame: r[2], param1: r[4], param2: r[5], param3: r[6], param4: r[7], lat: r[8], lon: r[9], alt: r[10]}))); fit(); $('p-prog').textContent = `Opened ${f.name}.`;
};
async function saveFile(name, text) {
  try {
    if (NATIVE) { const p = await NATIVE.save(name, text); if (p) say('Saved ' + p.split(/[\\/]/).pop()); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text])); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  } catch (e) { say('Not saved: ' + e.message, true); }
}

// ---------- map clicks ----------
map.on('click', e => {
  const p = e.latlng.wrap();
  if (tab === 'plan') return change(() => { const w = mk(16, {lat: p.lat, lon: p.lng, alt: +$('defalt').value || 30}), end = plan.length && [20, 21].includes(plan[plan.length - 1].cmd) ? plan.length - 1 : plan.length; if (sel >= 0 && sel < end - 1) plan.splice(++sel, 0, w); else { plan.splice(end, 0, w); sel = end; } });
  if (tab !== 'fly' || !live()) return;
  if (V.kind === 'other') return toast('Fly here is not available for this vehicle');
  const box = document.createElement('div'); box.style.cssText = 'display:grid;gap:8px;min-width:190px';
  box.innerHTML = `<b>Fly here</b><p>${V.lat != null ? fmtD(dist(V, {lat: p.lat, lon: p.lng})) + ' away' : ''}</p>${V.kind === 'rover' ? '' : '<label>Altitude above home (m)<input type="number" min="2" max="1000"></label>'}<button class="main">Go</button>`;
  const inp = box.querySelector('input'); if (inp) inp.value = Math.max(5, Math.round(V.rel || +$('defalt').value));
  const pop = L.popup().setLatLng(p).setContent(box).openOn(map), b = box.querySelector('button'); if (!airborne() && V.kind !== 'rover') { b.disabled = true; b.textContent = 'Take off first'; }
  b.onclick = () => { const alt = inp ? +inp.value : 0; if (inp && !(alt >= 2 && alt <= 1000)) return inp.focus(); map.closePopup(pop); act('Fly here', async () => { const px4 = V.kind === 'px4'; if (px4 && !V.home) throw new Error('home position not known yet'); if (V.kind !== 'px4' && V.mode !== K().guided) await setMode(K().guided);
    await command(192, {param1: -1, param2: 1, param4: NaN, frame: px4 ? 5 : 6, x: Math.round(p.lat * 1e7), y: Math.round(p.lng * 1e7), z: px4 ? V.home.alt + alt : alt}, 2, true);
    goMark?.remove(); goMark = L.marker(p, {interactive: false, icon: L.divIcon({className: 'wp go', iconSize: [28, 28], html: ''})}).addTo(map); }); };
});
function jumpTo(i, m) { if (!live()) return; const b = document.createElement('div'); b.style.cssText = 'display:grid;gap:8px'; b.innerHTML = `<b>Waypoint ${i + 1}</b><button class="main">Make this the next waypoint</button>`; const pop = L.popup().setLatLng(m.getLatLng()).setContent(b).openOn(map); b.querySelector('button').onclick = () => { map.closePopup(pop); const seq = i + (V.kind === 'px4' ? 0 : 1); act('Next waypoint', async () => { const r = reply((n, v) => n === 'MISSION_CURRENT' && v.seq === seq, 3000); send('MISSION_SET_CURRENT', {seq}); await r; }); }; }
function fit() { const p = plan.filter(located).map(w => [w.lat, w.lon]); if (V.home) p.push([V.home.lat, V.home.lon]); if (V.lat != null) p.push([V.lat, V.lon]); if (p.length) { follow(false); map.fitBounds(p, {paddingTopLeft: [46, 46], paddingBottomRight: [70, 46], maxZoom: 18, animate: false}); } }
let mouse = null; map.on('mousemove', e => { mouse = e.latlng.wrap(); }); map.on('mouseout', () => { mouse = null; });
let following = true; function follow(v) { following = v; $('follow').setAttribute('aria-pressed', v); }
$('follow').onclick = () => { follow(!following); }; map.on('dragstart', () => follow(false)); $('fit').onclick = fit; $('clrtrack').onclick = () => { track = []; drawTrack(); };

// ---------- actions ----------
$('a-arm').onclick = async () => {
  if (!V.armed) { if (await ask({title: 'Arm the motors?', text: linkCfg?.mode === 'sim' ? 'Simulated drone. Nothing real moves.' : 'The propellers may start turning. Check that everyone is clear of the drone.', yes: 'Arm'})) act('Arm', () => command(400, {param1: 1})); }
  else if (airborne()) toast('Land before disarming. In an emergency, use Emergency motor stop.', true); else act('Disarm', () => command(400, {param1: 0}));
};
$('a-takeoff').onclick = async () => {
  const alt = await ask({title: 'Take off?', text: V.armed ? 'The drone climbs straight up and holds there.' : 'This arms the motors, then the drone climbs straight up and holds there. Check that everyone is clear.', yes: 'Take off', num: {label: 'Altitude above home (m)', min: 2, max: 500, value: Math.min(+$('defalt').value || 10, 500)}});
  if (alt) act('Take off', async () => {
    if (V.kind === 'px4') { if (V.alt == null) throw new Error('no GPS position yet'); await command(22, {param4: NaN, param5: NaN, param6: NaN, param7: V.alt + alt}, 1); if (!V.armed) await command(400, {param1: 1}); }
    else { if (V.mode !== K().guided) await setMode(K().guided); if (!V.armed) await command(400, {param1: 1}); await command(22, {param7: alt}, 1); }
  });
};
$('a-hold').onclick = () => act('Hold position', () => setMode(K().hold)); $('a-rtl').onclick = () => act('Return home', () => setMode(K().rtl)); $('a-land').onclick = () => act('Land', () => setMode(K().land));
$('a-start').onclick = async () => { if (await ask({title: 'Start the mission?', text: 'The drone follows the mission stored on it, from ' + (airborne() ? 'its next waypoint.' : 'the first command.') + ' If you changed the plan, write it to the drone first.', yes: 'Start mission'})) act('Start mission', async () => { if (V.kind !== 'px4' && !V.armed) throw new Error('arm the drone first'); await setMode(K().auto); if (V.kind === 'copter' && !airborne()) await command(300, {}); if (V.kind === 'px4' && !V.armed) await command(400, {param1: 1}); }); };
$('a-mode').onclick = () => { const m = +$('mode').value; act('Set mode ' + (K().modes[m] || m), () => setMode(m)); $('mode').blur(); };
$('a-kill').onclick = async () => { if (await ask({title: 'Stop the motors now?', text: airborne() ? 'The drone is flying. The motors stop at once and it will fall.' : 'The motors stop at once.', yes: 'Stop motors', danger: true})) act('Emergency motor stop', () => command(400, {param1: 0, param2: 21196}, 5)); };

// ---------- parameters ----------
$('q-load').onclick = () => live() ? loadParams() : say('Connect to a drone first', true);
const indexes = () => new Set([...params.values()].map(p => p.i).filter(i => i != null)), haveAll = () => pcount > 0 && indexes().size >= pcount;
async function loadParams() { // true once every setting has arrived
  if ($('q-load').disabled) { while ($('q-load').disabled) await wait(200); return haveAll(); }
  const id = linkId, sys = V.sys; $('q-load').disabled = true; params.clear(); pcount = 0; pAt = Date.now(); send('PARAM_REQUEST_LIST'); let quiet = 0;
  while (id === linkId && sys === V.sys && live()) {
    await wait(300); $('q-info').textContent = `Loading ${params.size} of ${pcount || '…'}`; const have = indexes();
    if (pcount && have.size >= pcount) break;
    if (Date.now() - pAt > 1500) { if (++quiet > 25) break; pAt = Date.now() - 1000; if (!pcount) send('PARAM_REQUEST_LIST'); else for (let i = 0, k = 0; i < pcount && k < 12; i++) if (!have.has(i)) { send('PARAM_REQUEST_READ', {param_index: i}); k++; } } else quiet = 0;
  }
  $('q-load').disabled = false; if (id !== linkId || sys !== V.sys) return false; $('q-save').disabled = !params.size; $('q-info').textContent = params.size < pcount || !params.size ? `Loaded ${params.size} of ${pcount || 'unknown'}. The link dropped some; load again.` : `${params.size} parameters. Changes are stored on the drone when you press Write.`; listPar(); listPlan(); return haveAll();
}
const allParams = async () => haveAll() || await loadParams() ? params : null;
async function getParam(k) { for (let t = 0; ; t++) { const r = reply((n, m) => n === 'PARAM_VALUE' && m.param_id === k, 1500); send('PARAM_REQUEST_READ', {param_index: -1, param_id: k}); try { await r; return params.get(k).val; } catch (e) { if (t || !live()) throw e; } } }
async function setParam(k, v, type = params.get(k)?.type ?? 9) { for (let t = 0; ; t++) { const r = reply((n, m) => n === 'PARAM_VALUE' && m.param_id === k, 1500); send('PARAM_SET', {param_id: k, param_value: MAV.paramToWire(v, type, V.kind === 'px4'), param_type: type}); try { await r; return params.get(k).val; } catch (e) { if (t === 2) throw e; } } }
const num = v => String(+(+v).toPrecision(7));
function listPar() { const q = $('q-find').value.trim().toUpperCase(), all = [...params].filter(([k]) => k.toUpperCase().includes(q)).sort((a, b) => a[0] < b[0] ? -1 : 1);
  $('ptab').innerHTML = all.slice(0, 250).map(([k, p]) => `<tr data-k="${esc(k)}"><td class="num small">${esc(k)}</td><td><input class="num" inputmode="decimal" aria-label="${esc(k)}" value="${num(p.val)}"></td><td><button hidden>Write</button></td></tr>`).join('') + (all.length > 250 ? `<tr><td colspan="3" class="dim">${all.length - 250} more. Search to narrow the list.</td></tr>` : params.size && !all.length ? '<tr><td colspan="3" class="dim">No parameter matches.</td></tr>' : ''); }
$('q-find').oninput = listPar;
$('ptab').oninput = e => { const tr = e.target.closest('tr'), d = e.target.value.trim() !== num(params.get(tr.dataset.k).val); e.target.classList.toggle('dirty', d); tr.querySelector('button').hidden = !d; };
$('ptab').onkeydown = e => { if (e.key === 'Enter' && e.target.matches('input.dirty')) e.target.closest('tr').querySelector('button').click(); };
$('ptab').onclick = async e => {
  if (!e.target.matches('button')) return; const tr = e.target.closest('tr'), k = tr.dataset.k, i = tr.querySelector('input'), v = +i.value, p = params.get(k); if (i.value.trim() === '' || !Number.isFinite(v)) return toast('Enter a number', true);
  e.target.disabled = true; try { const now = await setParam(k, v, p.type); i.value = num(now); i.classList.remove('dirty'); e.target.hidden = true; Math.abs(now - v) > Math.abs(v) * 1e-5 + 1e-6 ? say(`${k}: the drone kept ${num(now)}`, true) : say(`${k} set to ${num(now)}`); } catch (x) { say(`${k}: ${x.message}`, true); } e.target.disabled = false;
};
$('q-save').onclick = () => saveFile('drone.param', [...params].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([k, p]) => `${k},${num(p.val)}`).join('\n') + '\n');

// ---------- connect dialog ----------
const cfg0 = {mode: 'serial', port: '', baud: 57600, host: '127.0.0.1', udplisten: 14550, udpout: 14550, tcp: 5760, ...load('link', {})};
$('l-baud').innerHTML = [9600, 19200, 38400, 57600, 111100, 115200, 230400, 460800, 500000, 921600].map(b => `<option>${b}</option>`).join('');
const lm = () => document.querySelector('#lmode input:checked')?.value; let lmWas = '';
function lshow() { const m = lm(); document.querySelectorAll('[data-for]').forEach(e => e.hidden = !e.dataset.for.split(' ').includes(m)); if (m !== lmWas && cfg0[m]) $('l-num').value = cfg0[m]; lmWas = m; $('l-need').hidden = m === 'sim' || !!NATIVE; $('l-go').disabled = m !== 'sim' && !NATIVE; $('l-stop').hidden = !linkCfg; }
$('lmode').onchange = () => { $('l-err').textContent = ''; lshow(); };
const openLink = want => { const m = want || linkCfg?.mode || (NATIVE ? cfg0.mode : 'sim'); $('m-' + m).checked = true; $('l-port').value = cfg0.port; $('l-baud').value = cfg0.baud; $('l-host').value = cfg0.host; $('l-err').textContent = ''; lmWas = ''; lshow(); $('dlg-link').showModal(); };
// The bar picks a link the way the dialog does. A found COM port or the simulator connects at once; the others ask for their address.
$('c-baud').innerHTML = $('l-baud').innerHTML; $('c-baud').value = cfg0.baud; let quickPorts = [];
function quickList(pickIt) {
  const kinds = [['udplisten', 'UDP listen'], ['udpout', 'UDP to host'], ['tcp', 'TCP'], ['sim', 'Simulator']], was = pickIt || $('c-what').value, sr = quickPorts.length ? quickPorts.map(p => ['port:' + p.path, NATIVE.kind === 'android' ? p.label : p.path.replace('/dev/', '')]) : [['serial', NATIVE?.kind === 'android' ? 'USB cable' : 'COM port']];
  $('c-what').replaceChildren(...[...sr, ...kinds].map(([v, t]) => new Option(t, v))); $('c-what').value = was; if ($('c-what').selectedIndex < 0) $('c-what').value = was.startsWith('port:') || was === 'serial' ? (quickPorts.some(p => p.path === cfg0.port) ? 'port:' + cfg0.port : sr[0][0]) : 'sim'; quickBaud();
}
const quickBaud = () => { $('c-baud').hidden = !/^(serial|port:)/.test($('c-what').value); };
async function quickScan() { if (!NATIVE || linkCfg || !$('quick').offsetWidth) return; const was = quickPorts.map(p => p.path).join(); try { quickPorts = await NATIVE.ports(); } catch { return; } if (was !== quickPorts.map(p => p.path).join() && document.activeElement !== $('c-what')) quickList(); }
$('c-what').onchange = quickBaud; quickList(NATIVE ? cfg0.mode : 'sim'); quickScan(); setInterval(() => { if (!atHome() && !document.hidden) quickScan(); }, 4000);
$('link').onclick = () => {
  if (linkCfg || !$('quick').offsetWidth) return openLink(); const w = $('c-what').value;
  if (w === 'sim') return connect({mode: 'sim'}); if (!w.startsWith('port:')) return openLink(w);
  const a = w.slice(5); cfg0.mode = 'serial'; cfg0.port = a; cfg0.baud = +$('c-baud').value; save('link', cfg0); connect({mode: 'serial', a, b: cfg0.baud});
};
$('l-x').onclick = () => $('dlg-link').close(); $('l-stop').onclick = () => { disconnect(); lshow(); };
$('l-scan').onclick = async () => { $('l-scan').disabled = true; $('l-err').textContent = ''; try { const ps = await NATIVE.ports(); $('portlist').replaceChildren(...ps.map(p => { const b = document.createElement('button'); b.type = 'button'; b.textContent = p.label; b.onclick = () => { $('l-port').value = p.path; }; return b; })); if (ps.length) { if (!ps.some(p => p.path === $('l-port').value)) $('l-port').value = ps[0].path; } else $('l-err').textContent = 'No serial ports found. Plug in the radio or autopilot, then try again.'; } catch (e) { $('l-err').textContent = hint(e.message); } $('l-scan').disabled = false; };
$('lform').onsubmit = async e => {
  e.preventDefault(); const m = lm(), n = +$('l-num').value, host = $('l-host').value.trim(), port = $('l-port').value.trim(), er = t => $('l-err').textContent = t; er('');
  if (m === 'serial' && !/^(COM\d+|\/dev\/[\w.\-/]+|usb:[\w.\-/:]+)$/i.test(port)) return er(NATIVE?.kind === 'android' ? 'Plug in the radio with a USB cable, then press Find.' : 'Choose a port, such as COM3.');
  if ((m === 'udpout' || m === 'tcp') && !/^[A-Za-z0-9][\w.-]*$/.test(host)) return er('Enter the host’s name or IPv4 address.');
  if (m !== 'serial' && m !== 'sim' && !(Number.isInteger(n) && n > 0 && n < 65536)) return er('Enter a port number from 1 to 65535.');
  if (m === 'serial') { cfg0.port = port; cfg0.label = $('l-port').dataset.label || ''; cfg0.baud = +$('l-baud').value; } else if (m !== 'sim') { cfg0[m] = n; if (m !== 'udplisten') cfg0.host = host; } if (m !== 'sim') { cfg0.mode = m; save('link', cfg0); }
  const c = m === 'sim' ? {mode: m} : m === 'serial' ? {mode: m, a: port.replace(/^com/i, 'COM'), b: cfg0.baud} : m === 'udplisten' ? {mode: m, a: n} : {mode: m, a: host, b: n};
  leaveHome(); $('c-baud').value = cfg0.baud; quickList(m === 'serial' && quickPorts.some(p => p.path === port) ? 'port:' + port : m); if (await connect(c) && m === 'sim') $('dlg-link').close(); lshow();
};

// ---------- start screen ----------
const atHome = () => document.body.classList.contains('at-home');
function leaveHome() { if (!atHome()) return; document.body.classList.remove('at-home'); map.invalidateSize(false); }
function goHome() { document.body.classList.add('at-home'); const c = lastCfg(); $('h-last').hidden = !NATIVE || !c || !!linkCfg; if (c) $('h-last').textContent = 'Reconnect: ' + linkName(c); $('h-sim').textContent = linkCfg ? 'Back to the map' : 'Fly the simulator'; }
const lastCfg = () => { const s = load('link', null); if (!s) return null; const c = {...cfg0}, m = c.mode; return m === 'serial' ? c.port ? {mode: m, a: c.port, b: c.baud} : null : m === 'udplisten' ? {mode: m, a: c.udplisten} : {mode: m, a: c.host, b: c[m]}; };
$('brand').onclick = goHome;
$('h-sim').onclick = () => { leaveHome(); if (linkCfg) return; demo = true; connect({mode: 'sim'}); link.midair(); };
$('h-link').onclick = () => { openLink(); if (NATIVE && $('m-sim').checked) { $('m-serial').checked = true; lshow(); } };
$('h-last').onclick = () => { leaveHome(); connect(lastCfg()); };
$('h-web').hidden = !!NATIVE; $('b-logs').hidden = !NATIVE?.logs; $('b-logs').onclick = () => NATIVE.logs();
if (NATIVE?.kind === 'android') { $('m-serial-t').textContent = 'USB cable'; $('l-port').placeholder = 'Plug in, then Find'; $('l-port').readOnly = true; }
// Android back button: close what is open, else go to the start screen. False lets the system take over.
window.kwBack = () => { const d = document.querySelector('dialog[open]'); if (d) { d.close(); return true; } if (tab !== 'fly') { show('fly'); return true; } if (!atHome()) { goHome(); return true; } return false; };
addEventListener('keydown', e => { if (e.target.closest?.('input,select') || document.querySelector('dialog[open]') || atHome() || e.ctrlKey || e.altKey || e.metaKey) return; const t = {1: 'fly', 2: 'plan', 3: 'params', 4: 'cal', 5: 'mix', 6: 'msgs'}[e.key]; if (t) show(t); else if (e.key === 'f') $('follow').click(); });

// ---------- painting ----------
const FIX = ['No GPS', 'No fix', '2D', '3D', 'DGPS', 'RTK float', 'RTK fixed'];
function paint() {
  const ok = live(), sim = linkCfg?.mode === 'sim', b = $('link'); b.className = ok ? 'ok' : V.hb ? 'lost' : linkCfg ? 'wait' : '';
  $('linktext').textContent = !linkCfg ? 'Connect' : ok ? linkName(linkCfg) : V.hb ? 'Link lost' : open ? 'Waiting for drone' : 'Opening…';
  const d = V.home && V.lat != null ? dist(V, V.home) : null, t = V.armed ? Math.floor((Date.now() - V.armedAt) / 1000) : null, f = (v, n = 1) => v == null || !ok ? '–' : v.toFixed(n).replace(/^-(0\.0)$/, '$1');
  const cells = [['Altitude above home', f(V.rel), 'm'], ['Ground speed', f(V.gs), 'm/s'], ['Climb', f(V.climb), 'm/s'], ['Distance to home', ok && d != null ? fmtD(d) : '–', ''], ['Battery', ok && V.volt != null ? V.volt.toFixed(1) + ' V' : '–', ok && V.pct != null ? V.pct + '%' : '', ok && V.pct != null && V.pct <= 20], ['GPS', ok ? FIX[V.fix] ?? '–' : '–', ok && V.sats != null && V.sats < 255 ? V.sats + ' sats' : '', ok && V.fix != null && V.fix < 3], ['Next waypoint', ok && V.wp ? V.wp + (V.kind === 'px4' ? 1 : 0) : '–', ok && V.wpd && V.mode === K().auto ? fmtD(V.wpd) : ''], ['Time armed', t == null || !ok ? '–' : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, '']];
  $('vals').innerHTML = cells.map(([a, v, u, al]) => `<div class="${al ? 'alert' : ''}"><dt>${a}</dt><dd class="num">${v}${u ? ` <small>${u}</small>` : ''}</dd></div>`).join('');
  if (sub === 'status') { const dg = v => f(v / rad, 1); $('allvals').innerHTML = [['Mode', ok ? modeName() : '–'], ['Armed', ok ? (V.armed ? 'Yes' : 'No') : '–'], ['Roll (°)', dg(V.roll)], ['Pitch (°)', dg(V.pitch)], ['Heading (°)', f(V.hdg, 0)], ['Latitude', f(V.lat, 7)], ['Longitude', f(V.lon, 7)], ['Altitude above sea (m)', f(V.alt)], ['Altitude above home (m)', f(V.rel)], ['Ground speed (m/s)', f(V.gs)], ['Air speed (m/s)', f(V.as)], ['Climb (m/s)', f(V.climb)], ['Throttle (%)', f(V.thr, 0)], ['Battery (V)', f(V.volt, 2)], ['Current (A)', f(V.amp)], ['Battery left (%)', f(V.pct, 0)], ['GPS fix', ok ? FIX[V.fix] ?? '–' : '–'], ['Satellites', f(V.sats, 0)], ['HDOP', f(V.hdop, 2)], ['Next waypoint', cells[6][1]], ['Waypoint distance (m)', f(V.wpd, 0)], ['Radio signal', f(V.rssi, 0)], ['Drone ID', ok ? V.sys : '–']].map(([a, v]) => `<div><dt>${a}</dt><dd class="num">${v}</dd></div>`).join(''); }
  const g = mouse || (V.lat != null ? {lat: V.lat, lng: V.lon} : null); $('coord').textContent = g ? `${mouse ? 'Pointer' : 'Drone'} ${g.lat.toFixed(6)}, ${g.lng.toFixed(6)}` : '';
  $('c-what').disabled = $('c-baud').disabled = !!linkCfg;
  $('a-arm').textContent = V.armed ? 'Disarm' : 'Arm'; const off = (id, v) => $(id).disabled = !ok || v; off('a-arm'); off('a-kill'); off('a-takeoff', airborne() || !['copter', 'px4'].includes(V.kind)); off('a-hold', K().hold == null); off('a-rtl', K().rtl == null); off('a-land', K().land == null); off('a-start', K().auto == null); off('a-mode', V.kind === 'other'); off('mode', V.kind === 'other');
  $('p-write').disabled = $('p-read').disabled = !ok || busy; if (!$('q-load').disabled || !ok) $('q-load').disabled = false;
  $('maphint').hidden = !(tab === 'plan' || !linkCfg); $('maphint').textContent = tab === 'plan' ? 'Click to add a waypoint' : linkWhy || 'Not connected. Press Connect to start.';
  cal?.paint(); mix?.paint(); drawCraft(); if (tab === 'fly' || tab === 'plan') { drawTrack(); if (following && V.lat != null && ok && tab === 'fly') { const c = map.latLngToContainerPoint([V.lat, V.lon]), b = map.getSize(), dx = c.x - b.x / 2, dy = c.y - b.y / 2; if (Math.abs(dx) > b.x * .2 || Math.abs(dy) > b.y * .2) map.panBy([dx, dy], {animate: false}); } }
}
setInterval(paint, 200);
setInterval(() => { for (const s of stat.values()) { s.r = s.c - s.last; s.last = s.c; }
  if (tab !== 'msgs') return; $('stats').textContent = linkCfg ? `${rxN} messages received, ${rxN + lost ? (lost / (rxN + lost) * 100).toFixed(1) : 0}% lost, ${parser.bad} damaged${V.rssi != null ? `, radio signal ${V.rssi}` : ''}` : 'Not connected.';
  for (const [n, s] of [...stat].sort((a, b) => a[0] < b[0] ? -1 : 1)) { let d = $('i-' + n); if (!d) { d = document.createElement('details'); d.id = 'i-' + n; d.innerHTML = '<summary><b></b><span class="num dim"></span></summary><pre class="num"></pre>'; d.querySelector('b').textContent = n; $('insp').append(d); } d.querySelector('span').textContent = s.r + ' per second'; if (d.open) d.querySelector('pre').textContent = s.v ? Object.entries(s.v).map(([k, v]) => `${k}: ${typeof v === 'number' ? +v.toFixed(5) : v}`).join('\n') : 'Not decoded'; } }, 1000);

// ---------- artificial horizon ----------
function hud() {
  requestAnimationFrame(hud); const c = $('hud'), w = c.clientWidth, h = c.clientHeight; if (!w || !h) return; const r = devicePixelRatio || 1; if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); }
  const g = c.getContext('2d'), ok = live(), F = (s, b) => g.font = `${b ? 700 : 400} ${s}px ${FONT}`; g.setTransform(r, 0, 0, r, 0, 0);
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); V.sr += wrap(V.roll - V.sr) * .25; V.sp += (V.pitch - V.sp) * .25; V.sy += wrap(V.yaw - V.sy) * .25;
  const cx = w / 2, cy = h / 2 + (h < 200 ? 0 : 8), ppd = h < 200 ? 3 : 4.2, pd = V.sp / rad;
  g.save(); g.translate(cx, cy); g.rotate(-V.sr); g.translate(0, pd * ppd);
  const sky = g.createLinearGradient(0, -260, 0, 0); sky.addColorStop(0, '#1f5fa8'); sky.addColorStop(.6, '#3f82c8'); sky.addColorStop(1, '#6fa8dc'); g.fillStyle = sky; g.fillRect(-600, -900, 1200, 900); const gr = g.createLinearGradient(0, 0, 0, 220); gr.addColorStop(0, '#5f7d33'); gr.addColorStop(1, '#3b5120'); g.fillStyle = gr; g.fillRect(-600, 0, 1200, 900);
  g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-600, 0); g.lineTo(600, 0); g.stroke(); g.lineWidth = 2; F(12); g.textBaseline = 'middle';
  for (let a = -90; a <= 90; a += 5) { if (!a || Math.abs(a - pd) > 17) continue; const y = -a * ppd, l = a % 10 ? 14 : 30; g.beginPath(); g.moveTo(-l, y); g.lineTo(l, y); g.stroke(); if (!(a % 10)) { g.textAlign = 'right'; g.fillText(Math.abs(a), -l - 5, y); g.textAlign = 'left'; g.fillText(Math.abs(a), l + 5, y); } } g.restore();
  g.save(); g.translate(cx, cy); g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 2; const rr = h < 200 ? 56 : 84; g.beginPath(); g.arc(0, 0, rr, -Math.PI * 5 / 6, -Math.PI / 6); g.stroke(); for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) { const t = (a - 90) * rad, l = a % 30 ? 5 : 9; g.beginPath(); g.moveTo(Math.cos(t) * rr, Math.sin(t) * rr); g.lineTo(Math.cos(t) * (rr + l), Math.sin(t) * (rr + l)); g.stroke(); }
  g.rotate(-V.sr); g.beginPath(); g.moveTo(0, -rr + 2); g.lineTo(-7, -rr + 14); g.lineTo(7, -rr + 14); g.fill(); g.restore();
  g.lineCap = 'round'; for (const [col, lw] of [['#fff', 8], ['#e53935', 4.5]]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(cx - 54, cy); g.lineTo(cx - 22, cy); g.lineTo(cx - 11, cy + 10); g.moveTo(cx + 54, cy); g.lineTo(cx + 22, cy); g.lineTo(cx + 11, cy + 10); g.moveTo(cx, cy); g.lineTo(cx, cy); g.stroke(); } g.lineCap = 'butt';
  g.fillStyle = '#111111d9'; g.fillRect(0, 0, w, 30); const hd = ((V.hdg ?? V.sy / rad) % 360 + 360) % 360; g.save(); g.beginPath(); g.rect(0, 0, w, 30); g.clip(); g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = 1.5; F(12); g.textAlign = 'center'; for (let a = Math.floor((hd - 60) / 10) * 10; a < hd + 60; a += 10) { const x = cx + (a - hd) * 3.4, m = (a + 360) % 360; if (m % 30) { g.beginPath(); g.moveTo(x, 20); g.lineTo(x, 30); g.stroke(); } else g.fillText({0: 'N', 90: 'E', 180: 'S', 270: 'W'}[m] ?? m, x, 16); } g.restore();
  g.fillStyle = '#fff'; g.fillRect(cx - 23, 0, 46, 30); g.fillStyle = '#111'; F(16, 1); g.textAlign = 'center'; g.fillText(ok ? String(Math.round(hd) % 360).padStart(3, '0') : '---', cx, 16);
  const big = h >= 200; const tape = (x, side, val, step, px1) => { const tw = 50, x0 = side < 0 ? x : x - tw, H0 = 48, H1 = h - (big ? 60 : 40); g.save(); g.beginPath(); g.rect(x0, H0, tw, H1 - H0); g.clip(); g.fillStyle = '#1111118c'; g.fillRect(x0, H0, tw, H1 - H0); g.fillStyle = g.strokeStyle = '#fff'; F(12); g.textAlign = side < 0 ? 'left' : 'right'; const v = val || 0; for (let a = Math.floor((v - 90 / px1) / step) * step; a < v + 90 / px1; a += step) { if (side < 0 && a < 0) continue; const y = cy - (a - v) * px1, e = side < 0 ? x0 + tw : x0; g.beginPath(); g.moveTo(e, y); g.lineTo(e + side * 7, y); g.stroke(); g.fillText(a, side < 0 ? x0 + 7 : x0 + tw - 7, y); } g.restore(); g.fillStyle = '#111111'; g.fillRect(x0, cy - 13, tw, 26); g.fillStyle = '#fff'; F(15, 1); g.textAlign = 'center'; g.fillText(ok && val != null ? Math.abs(val) >= 100 ? val.toFixed(0) : val.toFixed(1) : '–', x0 + tw / 2, cy + 1); };
  tape(0, -1, V.gs, 2, 11); tape(w, 1, V.rel, 5, 5); F(12); g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText('m/s', 7, 40); g.textAlign = 'right'; g.fillText('m', w - 7, 40);
  if (ok && !V.armed) { F(big ? 22 : 17, 1); g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#111'; const y = cy + (big ? 44 : 32); g.strokeText('DISARMED', cx, y); g.fillStyle = '#ff5a4f'; g.fillText('DISARMED', cx, y); }
  const lh = 22, top = h - lh * (big ? 2 : 1); g.fillStyle = '#111111e6'; g.fillRect(0, top, w, h - top); F(13, 1);
  const put = (l, r, y, badL, badR) => { g.textAlign = 'left'; g.fillStyle = badL ? '#ff8a80' : '#fff'; g.fillText(l, 7, y); g.textAlign = 'right'; g.fillStyle = badR ? '#ff8a80' : '#fff'; g.fillText(r, w - 7, y); };
  const bat = ok && V.volt != null ? `Bat ${V.volt.toFixed(1)} V${V.pct != null ? ` ${V.pct}%` : ''}` : 'Bat –', gps = ok && V.fix != null ? `GPS: ${V.fix === 0 ? 'none' : FIX[V.fix] ?? '–'}${V.sats < 255 ? `, ${V.sats} sats` : ''}` : 'GPS –';
  if (big) put(bat, gps, h - lh / 2, V.pct != null && V.pct <= 20, V.fix != null && V.fix < 3);
  put(ok ? modeName() : V.hb ? 'Link lost' : 'No drone', !ok ? '' : big ? (V.armed ? 'Armed' : 'Disarmed') : bat, top + lh / 2, false, big ? ok && V.armed : V.pct != null && V.pct <= 20);
}

// ---------- views ----------
let sub = 'acts';
function showSub(t) { sub = t; for (const x of ['quick', 'acts', 'status']) { $('u-' + x).hidden = x !== t; $('s-' + x).setAttribute('aria-selected', x === t); } paint(); }
document.querySelectorAll('[data-sub]').forEach(b => b.onclick = () => { save('sub', b.dataset.sub); showSub(b.dataset.sub); });
function show(t) { tab = t; for (const x of ['fly', 'plan', 'params', 'cal', 'mix', 'msgs']) { $('p-' + x).hidden = x !== t; $('t-' + x).setAttribute('aria-selected', x === t); } $('p-wps').hidden = t !== 'plan'; const m = t === 'fly' || t === 'plan'; $('mapwrap').hidden = !m; $('main').dataset.view = t; map.closePopup(); if (m) { map.invalidateSize(false); drawPlan(); drawGrid(); } if (t === 'plan') listPlan(); cal.show(t === 'cal'); mix.show(t === 'mix'); paint(); }
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => show(b.dataset.tab));

const api = {vehicle: () => V, live, send, command, ask, getParam, setParam, allParams, log, speak, sim: () => linkCfg?.mode === 'sim', progress: () => [params.size, pcount], modes: () => K().modes};
radio = Radio(api); mix = Mixers(api); cal = Calibrate({...api, radio});
if (!NATIVE && !load('plan', null)) plan = SAMPLE();
setLayer(SRC[layer] || layer === 'grid' ? layer : 'sat'); show('fly'); showSub(['quick', 'status'].includes(load('sub', '')) ? load('sub', '') : 'acts'); goHome(); hud();
$('dlg-link').addEventListener('close', () => $('l-err').textContent = '');
if (!NATIVE && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
