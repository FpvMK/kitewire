// The Calibrate tab. The drone does the calibrating; this screen starts it, says what to do, and shows what the drone answers.
// ArduPilot asks for each accelerometer position with COMMAND_LONG 42429 and reports the compass in MAG_CAL_PROGRESS / MAG_CAL_REPORT.
// PX4 runs every sensor the same way and reports in text messages that start with "[cal]".
(() => {
const rad = Math.PI / 180, $ = id => document.getElementById(id);
const CMD = {motor: 209, actuator: 310, cal: 241, reboot: 246, magStart: 42424, magCancel: 42426, pos: 42429}, POS_OK = 16777215, POS_FAIL = 16777216;

// ---------- positions ----------
// key, label, roll, pitch, PX4's name for the side. The order is the one ArduPilot asks in.
const POSES = [['level', 'Level', 0, 0, 'down'], ['left', 'On its left side', -90, 0, 'left'], ['right', 'On its right side', 90, 0, 'right'], ['nosedown', 'Nose down', 0, -90, 'front'], ['noseup', 'Nose up', 0, 90, 'back'], ['back', 'Upside down', 180, 0, 'up']];
const PX4SIDE = Object.fromEntries(POSES.map(p => [p[4], p[0]]));
const down = (r, p) => [-Math.sin(p), Math.sin(r) * Math.cos(p), Math.cos(r) * Math.cos(p)]; // which way is down, seen from the drone
function nearest(V) { const d = down(V.roll, V.pitch); let best = null, c = Math.cos(35 * rad); for (const [k, , r, p] of POSES) { const q = down(r * rad, p * rad), dot = d[0] * q[0] + d[1] * q[1] + d[2] * q[2]; if (dot > c) { c = dot; best = k; } } return best; }
// A small quadcopter with a red nose, seen from behind and above.
function drawing(roll, pitch) {
  const sr = Math.sin(roll * rad), cr = Math.cos(roll * rad), sp = Math.sin(pitch * rad), cp = Math.cos(pitch * rad), sa = Math.sin(.6), ca = Math.cos(.6), se = Math.sin(.42), ce = Math.cos(.42);
  const at = (x, y, z) => { const y1 = y * cr - z * sr, z1 = y * sr + z * cr, n = x * cp + z1 * sp, d = -x * sp + z1 * cp, u = y1 * ca + n * sa, v = n * ca - y1 * sa; return `${(60 + u * 31).toFixed(1)} ${(42 + (d * ce - v * se) * 31).toFixed(1)}`; };
  const line = ps => 'M' + ps.map(p => at(...p)).join('L'), ring = (x, y) => line(Array.from({length: 21}, (_, i) => [x + .4 * Math.cos(i * Math.PI / 10), y + .4 * Math.sin(i * Math.PI / 10), -.14]));
  const arm = .68, c = [[arm, arm], [arm, -arm], [-arm, -arm], [-arm, arm]];
  const legs = `<path class="k" d="${[1, -1].map(s => line([[.38, .25 * s, .05], [.38, .36 * s, .44], [-.38, .36 * s, .44], [-.38, .25 * s, .05]])).join('')}"/>`;
  const belly = -(cr * sp * ca + sr * sa) * ce - cr * cp * se > 0; // the underside is towards the viewer: darker, with the landing legs in front
  const top = `<path class="r" d="${c.map(([x, y]) => ring(x, y)).join('')}"/>`, frame = `<path class="m" d="${c.map(([x, y]) => line([[0, 0, 0], [x, y, 0], [x, y, -.14]])).join('')}"/>`, hull = `<path class="y" d="${line([[.4, .2, 0], [.4, -.2, 0], [-.4, -.2, 0], [-.4, .2, 0]])}Z"/><path class="n" d="${line([[.85, 0, 0], [.4, .2, 0], [.4, -.2, 0]])}Z"/>`;
  return `<svg viewBox="0 0 120 84" class="${belly ? 'belly' : ''}" aria-hidden="true"><path class="g" d="M8 81h104"/>${belly ? top + frame + hull + legs : legs + frame + top + hull}</svg>`;
}

// ---------- motor layouts ----------
// Taken from ArduPilot's AP_MotorsMatrix.cpp. "class,type": one entry per motor number, as angle from the nose (or right:forward),
// then L for counter-clockwise, R for clockwise or - for either, then the place in the test order.
const FRAMES = {
'1,0': '90L2 -90L4 0R1 180R3', '1,1': '45L1 -135L3 -45R4 135R2', '1,12': '135R2 45L1 -135L3 -45R4', '1,18': '135L2 45R1 -135R3 -45L4', '1,13': '45L1 -45R4 -135L3 135R2', '1,14': '45L1 135R2 -135L3 -45R4', '1,2': '45L1 -135L3 -45R4 135R2', '1,3': '45R1 -135R3 -45L4 135L2', '1,4': '60-1 -160R3 -60-4 160L2', '1,5': '60-1 -160L3 -60-4 160R2', '1,6': '90R2 -90R4 0L1 180L3', '1,19': '1:1L1 0:-1R2 0:-1L3 -1:1R4',
'2,0': '0R1 180L4 -120R5 60L2 -60L6 120R3', '2,1': '90R2 -90L5 -30R6 150L3 30L1 -150R4', '2,3': '1:0R2 -1:0L5 -1:1R6 1:-1L3 1:1L1 -1:-1R4', '2,13': '30L1 -30R6 -90L5 -150R4 150L3 90R2', '2,14': '30L1 90R2 150L3 -150R4 -90L5 -30R6',
'3,0': '0R1 180R5 45L2 135L4 -45L8 -135L6 -90R7 90R3', '3,1': '22.5R1 -157.5R5 67.5L2 157.5L4 -22.5L8 -112.5L6 -67.5R7 112.5R3', '3,2': '-0.83:0.34R7 0.67:-0.32R3 -0.67:-0.32L6 0.5:-1L4 -1:1L8 0.83:0.34L2 1:1R1 -0.5:-1R5', '3,3': '1:1R1 -1:-1R5 1:0.333L2 1:-1L4 -1:1L8 -1:-0.333L6 -1:0.333R7 1:-0.333R3', '3,15': '-0.333:-1R5 0.333:1R1 -1:-1L6 -0.333:1L8 0.333:-1L4 1:1L2 1:-1R3 -1:1R7', '3,13': '22.5L1 -22.5R8 -67.5L7 -112.5R6 -157.5L5 157.5R4 112.5L3 67.5R2', '3,14': '22.5L1 67.5R2 112.5L3 157.5R4 -157.5L5 -112.5R6 -67.5L7 -22.5R8',
'4,0': '0L1 -90R7 180L5 90R3 -90L8 0R2 90L4 180R6', '4,1': '45L1 -45R7 -135L5 135R3 -45L8 45R2 135L4 -135R6', '4,2': '45L1 -45R7 -135L5 135R3 -45L8 45R2 135L4 -135R6', '4,3': '45R1 -45L7 -135R5 135L3 -45R8 45L2 135R4 -135L6', '4,14': '45L1 45R2 135R3 135L4 -135L5 -135R6 -45R7 -45L8', '4,12': '135R3 45L1 -135L5 -45R7 135L4 45R2 -135R6 -45L8', '4,18': '135L3 45R1 -135R5 -45L7 135R4 45L2 -135L6 -45R8', '4,20': '45L1 -45R7 -135L5 135R3 -45R8 45L2 135R4 -135L6', '4,21': '45L1 45L2 135R3 135R4 -135L5 -135L6 -45R7 -45R8',
'5,10': '1:0.5R1 1:0.5L2 0:-1R3 0:-1L4 -1:0.5R5 -1:0.5L6', '5,11': '0:-1L3 1:0.5L1 -1:0.5L5 0:-1R4 1:0.5R2 -1:0.5R6', '5,*': '1:0.666L2 -1:0.666R5 -1:0.666L6 0:-1.333R4 1:0.666R1 0:-1.333L3'};
const COUNT = {1: 4, 2: 6, 3: 8, 4: 8, 5: 6, 7: 4, 12: 12, 14: 10}, BYTYPE = {2: 4, 13: 6, 14: 8, 15: 4, 29: 12, 35: 10}, letter = n => String.fromCharCode(64 + n);
function layout(cls, type) {
  const s = FRAMES[cls + ',' + type] ?? FRAMES[cls + ',*']; if (!s) return null;
  return s.split(' ').map((t, i) => { const [, a, b, d, o] = t.match(/^(-?[\d.]+)(?::(-?[\d.]+))?([LR-])(\d+)$/); const [x, y] = b == null ? [Math.sin(a * rad), Math.cos(a * rad)] : [+a, +b]; return {seq: +o, num: i + 1, name: letter(+o), x, y, dir: d}; }).sort((a, b) => a.seq - b.seq);
}
const place = ({x, y}) => { const a = Math.hypot(x, y) * .3, v = y > a ? 'front' : y < -a ? 'back' : '', h = x > a ? 'right' : x < -a ? 'left' : ''; return [v, h].filter(Boolean).join(' '); };
const TURN = {L: 'counter-clockwise', R: 'clockwise', '-': ''};
function diagram(ms, on) {
  const big = Math.max(...ms.map(m => Math.hypot(m.x, m.y))) || 1, used = {}, rr = ms.length > 6 ? 17 : 21;
  const pts = ms.map(m => { const k = m.x.toFixed(1) + m.y.toFixed(1), twin = ms.filter(n => n.x.toFixed(1) + n.y.toFixed(1) === k).length > 1, f = (twin ? used[k] ? 88 : 50 : 78) / big; used[k] = 1; return [m, 120 + m.x * f, 124 - m.y * f]; });
  return `<svg viewBox="0 0 240 240" role="img" aria-label="Motor positions seen from above, front at the top"><path class="front" d="M120 2l9 14h-18z"/>${pts.map(([, x, y]) => `<path class="arm" d="M120 124L${x.toFixed(1)} ${y.toFixed(1)}"/>`).join('')}<rect class="hub" x="104" y="104" width="32" height="40"/>` +
    pts.map(([m, x, y]) => { const s = m.dir === 'L' ? -1 : 1, a = rr + 5, e = (t, r) => `${(x + s * r * Math.sin(t)).toFixed(1)} ${(y - r * Math.cos(t)).toFixed(1)}`; return `<g class="mot${m === on ? ' on' : ''}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rr}"/>${m.dir === '-' ? '' : `<path class="turn" d="M${e(-1, a)}A${a} ${a} 0 0 ${s > 0 ? 1 : 0} ${e(.9, a)}"/><path class="tip" d="M${e(1.25, a)}L${e(.85, a - 5)}L${e(.85, a + 5)}z"/>`}<text x="${x.toFixed(1)}" y="${(y + 5).toFixed(1)}">${m.name}</text></g>`; }).join('') + '</svg>';
}

// ---------- texts ----------
const INFO = {
  accel: {t: 'Accelerometer', btn: 'Start', p: () => 'Teaches the drone which way is down. You hold it still in six positions, which takes about two minutes. Do this first on a new drone.'},
  level: {t: 'Level', btn: 'Set level', p: () => 'Stores the drone’s current tilt as level flight. Put it on a flat, level surface the way it should hover. Do this after the accelerometer.'},
  gyro: {t: 'Gyro', btn: 'Start', p: px => 'Removes drift from the rotation sensors. Put the drone down and don’t touch it until this finishes.' + (px ? '' : ' ArduPilot also does this each time it starts.')},
  mag: {t: 'Compass', btn: 'Start', p: () => 'Go outside, away from cars, metal, magnets and power lines. Keep phones and keys away from the drone. Pick the drone up when you press Start.'},
  esc: {t: 'ESC'}};
const MAGFAIL = {5: 'failed', 6: 'failed: it seems to be mounted facing another way than the settings say', 7: 'failed: the magnetic field here is too strong or too weak', 8: 'failed: too much magnetism near the sensor', 9: 'failed: the readings are distorted', 10: 'failed: the readings don’t agree with each other'};
const PWM = {0: 'PWM', 1: 'OneShot', 2: 'OneShot125'}, PWMNAME = {3: 'brushed motors', 4: 'DShot150', 5: 'DShot300', 6: 'DShot600', 7: 'DShot1200', 8: 'PWM with the output’s own range', 9: 'PWM angle'};

globalThis.Calibrate = ({vehicle, live, send, command, ask, getParam, setParam, allParams, log, speak, radio}) => {
  let page = 'accel', shown = false, job = null, state = {}, readFor = null, imu = null, motors = null, motorsFor = null, run = null, motorTurn = 0, motorEnd = 0, esc = null, escBusy = false;
  const V = vehicle, px4 = () => V().kind === 'px4', multi = () => px4() || V().kind === 'copter', known = () => V().kind !== 'other';
  // ArduPilot reports itself armed while it tests a motor, so that one is not a reason to stop.
  const ours = () => Date.now() < motorEnd + 3000, ready = () => live() && known() && (!V().armed || ours()), active = () => job && (job.state === 'start' || job.state === 'run');
  const html = (id, h) => { const e = $(id); if (e.was !== h) { e.was = h; e.innerHTML = h; } }, text = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; }, esc2 = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  // ---------- sensors ----------
  function finish(j, st, note) {
    if (job !== j || !active()) return; const began = j.state === 'run'; j.state = st; j.note = note || ''; const name = INFO[j.kind].t;
    if (st === 'done') { state[j.kind] = 'ok'; log(`${name} calibration finished`); speak(name + ' calibration finished'); }
    if (st === 'fail') { log(`${name} calibration failed${note ? ': ' + note : ''}`, true); speak(name + ' calibration failed'); }
    if (!px4()) j.reboot = j.kind === 'mag' ? began : j.kind === 'accel' && st !== 'fail'; // ArduPilot won’t arm after any compass calibration until it restarts
    paint();
  }
  async function begin(kind) {
    if (active() || radio.busy() || !ready() || V().armed) return;
    const j = job = {kind, state: 'start', at: Date.now(), sides: {}, comps: new Map(), said: [], pct: null, note: ''}, p = px4(), go = (c, v, ms) => command(c, v, 1, false, ms); paint();
    if (kind === 'esc') setTimeout(() => finish(j, 'fail', 'The drone stopped answering. Unplug the battery'), 30000);
    try {
      if (kind === 'mag' && !p) await go(CMD.magStart, {param3: 1}, 5000); // all compasses, save when done
      else for (let n = 0; ; n++) try { await go(CMD.cal, {gyro: {param1: 1}, mag: {param2: 1}, accel: {param5: 1}, level: {param5: 2}, esc: {param7: 1}}[kind], p ? 5000 : 35000); break; } // ArduPilot measures the gyro before it answers
        catch (e) { if (!p || kind === 'esc' || n > 2 || !/refused for now/.test(e.message) || job !== j) throw e; await new Promise(r => setTimeout(r, 700)); } // PX4 is still tidying up after the calibration before
      if (job !== j || j.state !== 'start') return;
      j.state = 'run'; j.ack = Date.now(); if (!p && (kind === 'gyro' || kind === 'level')) finish(j, 'done');
    } catch (e) { finish(j, 'fail', e.message); }
    paint();
  }
  async function next() {
    const j = job; if (!j?.step || j.sent) return; j.sent = Date.now(); paint();
    try { await command(CMD.pos, {param1: j.step}, 1, false, 3000); } catch (e) { if (job === j && active()) { j.sent = 0; j.note = e.message + '. Press Next again.'; } } paint();
  }
  async function stop() {
    const j = job; if (!active()) return;
    if (j.kind === 'accel' && !px4()) { finish(j, 'stopped', 'Nothing was saved. Restart the drone before you fly, because it still waits for the next position.'); return; }
    j.note = 'Stopping…'; paint();
    if (px4()) { // it only looks at the newest command between two readings, so ask until it says that it stopped
      for (let n = 0; n < 8 && job === j && active() && live(); n++) { send('COMMAND_LONG', {command: CMD.cal}); await new Promise(r => setTimeout(r, 1200)); }
      if (job === j && active()) { j.note = 'The drone did not stop. It gives up by itself when nothing moves.'; paint(); } return;
    }
    try { await command(CMD.magCancel, {}); finish(j, 'stopped', 'Nothing was saved.'); } catch (e) { if (job === j && active()) j.note = 'Could not stop it: ' + e.message; }
    paint();
  }
  async function reboot() {
    if (!await ask({title: 'Restart the drone?', text: 'The link drops for a few seconds. With a USB cable you may have to connect again.', yes: 'Restart'})) return;
    try { await command(CMD.reboot, {param1: 1}, 1); log('The drone is restarting'); job = null; readFor = null; state = {}; } catch (e) { if (job) job.said.push('Restart: ' + e.message); } paint();
  }
  function calText(j, t) { // PX4
    let m;
    if (/^calibration started/.test(t)) j.state = 'run';
    else if (m = t.match(/^progress <(\d+)>/)) j.pct = Math.min(100, +m[1]);
    else if (m = t.match(/^pending:(.*)/)) { const left = m[1].trim().split(/\s+/).map(s => PX4SIDE[s]); if (!j.need) j.need = left; for (const k of left) if (j.sides[k] === 'now') delete j.sides[k]; }
    else if (m = t.match(/^(\w+) orientation detected/)) { j.sides[PX4SIDE[m[1]]] = 'now'; j.note = ''; }
    else if (m = t.match(/^(\w+) side done/)) { if (j.sides[PX4SIDE[m[1]]] !== 'done') speak('Side done'); j.sides[PX4SIDE[m[1]]] = 'done'; j.note = ''; }
    else if (/^Connect battery now/.test(t)) { j.note = 'Plug in the battery now. If a motor spins, unplug it.'; speak('Plug in the battery now'); }
    else if (/^Battery connected/.test(t)) j.note = 'Calibrating. Keep clear of the motors and leave everything plugged in…'; // also said when PX4 stops waiting
    else if (/^calibration done/.test(t)) finish(j, 'done');
    else if (m = t.match(/^calibration failed:? ?(.*)/)) finish(j, 'fail', m[1] === j.kind ? '' : m[1]);
    else if (/^calibration cancelled/.test(t)) finish(j, 'stopped', 'Nothing was saved.');
    else if (!/^hold vehicle still on a pending side|side result/.test(t)) j.note = t;
  }
  const ON = {
    COMMAND_LONG(v) { // ArduPilot asking for a position
      if (v.command !== CMD.pos || px4()) return; const s = v.param1;
      if (!job && s >= 1 && s <= 6) job = {kind: 'accel', state: 'run', sides: {}, comps: new Map(), said: [], note: ''}; // one is already under way
      const j = job; if (j?.kind !== 'accel' || !active()) return;
      if (s >= 1 && s <= 6) { j.state = 'run'; if (j.step !== s) { j.step = s; j.sent = 0; j.note = ''; POSES.forEach((p, i) => j.sides[p[0]] = i + 1 < s ? 'done' : i + 1 === s ? 'now' : ''); speak(POSES[s - 1][1]); } else if (j.sent && Date.now() - j.sent > 4000) j.sent = 0; }
      else if (j.state === 'run') s === POS_OK ? finish(j, 'done') : s === POS_FAIL && finish(j, 'fail', 'Hold the drone still in each position and try again.');
      paint();
    },
    MAG_CAL_PROGRESS(v) { const j = job; if (j?.kind !== 'mag' || !active()) return; j.state = 'run'; j.comps.set(v.compass_id, {pct: v.completion_pct}); },
    MAG_CAL_REPORT(v) {
      const j = job; if (j?.kind !== 'mag' || j.state !== 'run' || v.cal_status < 4) return;
      if (!j.comps.has(v.compass_id) && Date.now() - j.ack < 3000) return; // left over from the calibration before
      j.comps.set(v.compass_id, {pct: 100, end: v.cal_status, fit: v.fitness, saved: v.autosaved});
      const ids = [0, 1, 2, 3, 4, 5, 6, 7].filter(i => v.cal_mask >> i & 1); if (!ids.every(i => j.comps.get(i)?.end)) return;
      const bad = ids.filter(i => j.comps.get(i).end !== 4); bad.length ? finish(j, 'fail', bad.length < ids.length ? 'The compasses marked Saved are calibrated. Move away from metal and try again for the rest.' : 'Move away from metal and try again.') : finish(j, 'done');
    },
    STATUSTEXT(v) {
      const t = v.text.trim(), c = t.match(/^\[cal\] (.*)/); if (run || page === 'motor') { if (/motor|safety/i.test(t) && !/^PreArm/i.test(t)) text('x-msaid', 'Drone: ' + t); }
      const j = job; if (!j || !active()) return;
      if (c) return calText(j, c[1]);
      if (j.kind === 'accel' && !px4()) { if (/^calibration successful/i.test(t)) return finish(j, 'done'); if (/^calibration failed/i.test(t) && j.state === 'run') return finish(j, 'fail', 'Hold the drone still in each position and try again.'); if (/^place vehicle/i.test(t)) return; }
      if (/^(PreArm|EKF|AHRS|Field|GPS)/i.test(t)) return; j.said.push(t); if (j.said.length > 3) j.said.shift();
    },
    RAW_IMU(v) { if (!px4()) imu = {at: Date.now(), a: [v.xacc / 1000, v.yacc / 1000, v.zacc / 1000], g: [v.xgyro, v.ygyro, v.zgyro].map(x => x / 1000 / rad), m: [v.xmag, v.ymag, v.zmag]}; },
    HIGHRES_IMU(v) { if (px4()) imu = {at: Date.now(), a: [v.xacc, v.yacc, v.zacc].map(x => x / 9.80665), g: [v.xgyro, v.ygyro, v.zgyro].map(x => x / rad), m: [v.xmag, v.ymag, v.zmag].map(x => x * 1000)}; },
  };
  // What the drone already has stored, for the list on the left.
  async function readState() {
    if (!live() || !known() || readFor === V()) return; const me = readFor = V(), got = async n => { try { return await getParam(n); } catch { return null; } }, put = (k, v) => { if (readFor === me && !state[k] && v != null) state[k] = v ? 'ok' : 'no'; };
    if (px4()) for (const [k, n] of [['accel', 'CAL_ACC0_ID'], ['gyro', 'CAL_GYRO0_ID'], ['mag', 'CAL_MAG0_ID']]) put(k, await got(n));
    else for (const [k, n] of [['accel', 'INS_ACCOFFS_'], ['mag', 'COMPASS_OFS_']]) { const v = await Promise.all(['X', 'Y', 'Z'].map(a => got(n + a))); if (v.some(x => x != null)) put(k, v.some(x => x)); }
  }

  // ---------- motors ----------
  async function readMotors() {
    if (!live() || !multi() || motorsFor === V()) return; const me = motorsFor = V(), got = async n => { try { return await getParam(n); } catch { return null; } }; motors = null; let ms, note = '';
    if (px4()) {
      const n = await got('CA_ROTOR_COUNT') || BYTYPE[me.type] || 4; ms = [];
      for (let i = 0; i < n; i++) { const [fwd, right, km] = await Promise.all(['PX', 'PY', 'KM'].map(k => got(`CA_ROTOR${i}_${k}`))); ms.push({seq: i + 1, num: i + 1, name: String(i + 1), x: right, y: fwd, dir: km > 0 ? 'L' : km < 0 ? 'R' : '-'}); }
      if (ms.some(m => m.x == null || m.y == null) || ms.every(m => !m.x && !m.y)) { ms.forEach(m => { m.x = m.y = null; }); note = 'The drone did not say where its motors are, so check the order in its documentation.'; }
    } else {
      const c = await got('FRAME_CLASS'), t = await got('FRAME_TYPE'); ms = layout(c, t);
      if (!ms) { ms = Array.from({length: COUNT[c] || BYTYPE[me.type] || 4}, (_, i) => ({seq: i + 1, name: letter(i + 1), dir: '-'})); note = 'There is no drawing for this frame. ArduPilot tests motors clockwise, starting from the front or front right.'; }
    }
    if (motorsFor !== me) return; motors = ms; const drawn = ms[0].x != null; $('x-mnote').textContent = note; $('x-draw').hidden = !drawn;
    $('x-motors').innerHTML = ms.map((m, i) => `<div><button data-m="${i}">Spin ${px4() ? 'motor ' : ''}${m.name}</button><span>${[!px4() && m.num ? 'Motor ' + m.num : '', drawn ? place(m) : '', TURN[m.dir]].filter(Boolean).join(', ')}</span></div>`).join(''); paint();
  }
  const range = (id, lo, hi) => { const e = $(id), v = Math.round(+e.value); return e.value = Math.min(hi, Math.max(lo, v || lo)); };
  const unlocked = () => $('x-props').checked && ready() && !!motors;
  async function spin(list) {
    if (!unlocked()) return; const thr = range('x-thr', 1, 30), sec = range('x-sec', 1, 3), me = ++motorTurn, p = px4(); text('x-msaid', ''); text('x-mmsg', 'Asking the drone…');
    const show = m => { if (me !== motorTurn) return; run = m; text('x-mmsg', m ? `${p ? 'Motor' : ''} ${m.name} should be spinning now.`.trim() : 'Finished.'); paint(); };
    try { // never sent twice: a repeat would start the motor again
      if (p) for (const m of list) { if (me !== motorTurn) return; motorEnd = Date.now() + sec * 1000; await command(CMD.actuator, {param1: thr / 100, param2: sec, param5: m.seq}, 1); show(m); await new Promise(r => setTimeout(r, sec * 1000)); run = null; if (list.length > 1) await new Promise(r => setTimeout(r, 500)); }
      else { motorEnd = Date.now() + sec * 1500 * list.length + 2000; await command(CMD.motor, {param1: list[0].seq, param3: thr, param4: sec, param5: list.length}, 1, false, 4000); // the drone steps through the order itself, with a pause of half the time
        for (const m of list) { show(m); await new Promise(r => setTimeout(r, sec * 1000)); if (me !== motorTurn) return; run = null; paint(); if (m !== list[list.length - 1]) await new Promise(r => setTimeout(r, sec * 500)); } }
      motorEnd = Date.now(); show(null);
    } catch (e) { if (me === motorTurn) { run = null; motorEnd = Date.now(); text('x-mmsg', e.message + (p && /denied/.test(e.message) ? '. Press the safety switch if the drone has one, and check that it is disarmed.' : '.')); paint(); } }
  }
  async function halt(quiet) {
    motorTurn++; run = null; const p = px4(), off = () => p ? (motors || []).forEach(m => send('COMMAND_LONG', {command: CMD.actuator, param1: NaN, param5: m.seq})) : send('COMMAND_LONG', {command: CMD.motor, param1: 1, param5: 1});
    off(); setTimeout(off, 120); if (quiet) return; // twice, in case the radio drops one
    try { await command(p ? CMD.actuator : CMD.motor, p ? {param1: NaN, param5: 1} : {param1: 1, param5: 1}, 3, false, 700); text('x-mmsg', 'Stopped.'); } catch (e) { text('x-mmsg', e.message + '. If a motor still turns, unplug the battery.'); } motorEnd = Date.now(); paint();
  }
  const spinning = () => Date.now() < motorEnd;
  function lock() { if (spinning()) { halt(true); motorEnd = Date.now(); } untick(); text('x-mmsg', ''); text('x-msaid', ''); }
  const untick = () => { for (const i of ['x-props', 'x-eprops', 'x-pprops', 'x-pbat']) $(i).checked = false; };

  // ---------- ESC range (ArduCopter with PWM only) ----------
  // At the next start the drone sends full throttle for five seconds. A digital ESC would spin up, so this stays off unless the drone says it uses PWM.
  async function readEsc() { if (!live() || V().kind !== 'copter' || esc?.v === V()) return; const e = esc = {v: V()}; try { e.type = await getParam('MOT_PWM_TYPE'); e.set = await getParam('ESC_CALIBRATION'); } catch { e.fail = true; } paint(); }
  async function setEsc(n) {
    if (escBusy) return; if (n && !await ask({title: 'Prepare ESC calibration?', text: 'The next time the drone starts, it sends full throttle to every motor for five seconds. Any propeller still fitted can injure someone.', yes: 'Propellers are off, prepare', danger: true})) return;
    escBusy = true; const e = esc; text('x-emsg', ''); try { e.set = await setParam('ESC_CALIBRATION', n); if (e.set !== n) throw new Error('The drone did not accept the change'); log(n ? 'ESC calibration prepared for the next start' : 'ESC calibration called off'); } catch (x) { text('x-emsg', x.message + '.'); } escBusy = false; paint();
  }

  // PX4 does this at once: full throttle signal, wait for the battery, then the lowest. A digital or CAN ESC would run at full speed,
  // so it stays off unless the drone's whole list of settings shows every motor on a PWM or OneShot output.
  async function readPx4Esc() {
    if (!live() || !px4() || esc?.v === V()) return; const e = esc = {v: V()}; paint(); let all = null; try { all = await allParams(); } catch {} if (esc !== e) return;
    e.why = all ? px4Outputs(all, e) : 'Kitewire could not read all the settings, so this is switched off.'; paint();
  }
  function px4Outputs(all, e) { // says why not, or nothing when it is safe to offer
    const val = k => all.get(k)?.val, motor = v => v >= 101 && v <= 112, out = [...all].filter(([k, p]) => /_FUNC\d+$/.test(k) && !/^HIL_/.test(k) && motor(p.val) && !(/^UAVCAN_/.test(k) && val('UAVCAN_ENABLE') < 3)).map(([k, p]) => [k, p.val]);
    const pwm = out.filter(([k]) => /^PWM_(MAIN|AUX)_FUNC/.test(k)), count = val('CA_ROTOR_COUNT') || 0;
    if (!out.length) return 'No motor is assigned to an output yet.';
    if (pwm.length < out.length) return 'Some motors are on CAN or another digital output. Those ESCs need no calibration, and this could spin them at full speed.';
    for (let i = 0; i < count; i++) if (!pwm.some(o => o[1] === 101 + i)) return `Motor ${i + 1} is not assigned to an output yet.`;
    const types = []; for (const g of new Set(pwm.map(([k]) => k.split('_FUNC')[0]))) { const t = [...all].filter(([k]) => k.startsWith(g + '_TIM')).map(([, p]) => p.val); if (!t.length || t.some(x => !x)) return 'The drone did not say which ESC signal it uses, so this is switched off.'; types.push(...t); }
    if (types.some(t => t < -1)) return 'The drone uses DShot. Digital ESCs need no calibration.';
    e.name = types.every(t => t === -1) ? 'OneShot' : types.includes(-1) ? 'PWM and OneShot' : 'PWM'; return '';
  }
  async function startPx4Esc() { if (esc?.why !== '' || !$('x-pprops').checked || !$('x-pbat').checked || active()) return; if (await ask({title: 'Start ESC calibration?', text: 'The drone sends full throttle to every motor at once. Any propeller still fitted can injure someone.', yes: 'Propellers are off, start', danger: true}) && $('x-pprops').checked && $('x-pbat').checked) { await begin('esc'); } }

  // ---------- screen ----------
  const fmt = (a, n, u) => a.map((v, i) => `${'XYZ'[i]} ${v.toFixed(n)}`).join('  ') + `  total ${Math.hypot(...a).toFixed(n)} ${u}`;
  function paintSensor() {
    const I = INFO[page], j = job?.kind === page ? job : null, on = active() && !!j, p = px4(), V0 = V(), poses = page === 'accel' || page === 'mag', here = live() ? nearest(V0) : null;
    text('x-title', I.t); text('x-text', I.p(p)); let msg = ''; const again = j?.reboot ? ' Restart the drone before you fly.' : '';
    if (j) msg = {start: page === 'mag' ? 'Starting…' : 'Measuring. Keep the drone still…', done: 'Finished and saved.' + again, fail: 'It did not work. ' + (j.note ? j.note.replace(/\.?$/, '.') : '') + again, stopped: 'Stopped. ' + j.note + (j.kind === 'mag' ? again : ''),
      run: j.note && j.kind !== 'accel' ? j.note : page === 'accel' ? p ? j.note || 'Hold the drone still in any position that is not done yet. It notices by itself.' : !j.step ? 'Waiting for the drone…' : j.sent ? 'Measuring. Keep the drone still…' : `${j.note ? j.note + ' ' : ''}Place the drone: ${POSES[j.step - 1][1].toLowerCase()}. Hold it still, then press Next.`
        : page === 'mag' ? p ? 'Hold the drone in a position that is not done yet, then turn it around when the drone says so.' : 'Turn the drone slowly all the way around with each side facing down in turn, until the bars are full.' : 'Measuring. Keep the drone still…'}[j.state];
    text('x-msg', msg); $('x-msg').className = j?.state === 'fail' ? 'warn' : j?.state === 'done' ? 'good' : '';
    html('x-poses', poses ? POSES.map(([k, l, r, q], i) => { let s = j?.sides[k] || ''; if (j?.state === 'done') s = p && j.need && !j.need.includes(k) ? '' : 'done'; if (!p && page === 'mag') s = on && here === k ? 'now' : ''; const skip = p && j?.need && !j.need.includes(k) && !s, hold = on && s === 'now' && page === 'accel' && !p && here === k;
      return `<li class="${s}${skip ? ' skip' : ''}">${drawing(r, q)}<span>${!p && page === 'accel' ? i + 1 + '. ' : ''}${l}</span><small>${s === 'done' ? 'Done' : skip ? 'Not needed' : s === 'now' ? page === 'mag' && !p ? 'Facing down now' : hold ? 'In position' : 'Now' : ''}</small></li>`; }).join('') : '');
    $('x-poses').hidden = !poses;
    const bar = (l, pct, r) => `<div><span>${l}</span><i><b style="width:${pct}%"></b></i><span class="num">${r}</span></div>`;
    html('x-bars', !j ? '' : j.comps.size ? [...j.comps].sort((a, b) => a[0] - b[0]).map(([i, c]) => bar('Compass ' + (i + 1), c.pct, !c.end ? c.pct + '%' : c.end === 4 ? `${c.saved ? 'Saved' : 'Finished'}, error ${c.fit.toFixed(1)} mG` : MAGFAIL[c.end] || 'failed')).join('') : j.pct != null && j.state !== 'stopped' ? bar('Progress', j.state === 'done' ? 100 : j.pct, (j.state === 'done' ? 100 : j.pct) + '%') : '');
    html('x-said', j ? j.said.map(s => `<li>${esc2(s)}</li>`).join('') : '');
    const fresh = imu && live() && Date.now() - imu.at < 3000; text('x-live', !fresh ? '' : 'Reading now: ' + (page === 'mag' ? fmt(imu.m, 0, 'mG') : page === 'gyro' ? fmt(imu.g, 2, '°/s') : fmt(imu.a, 2, 'g')));
    $('x-start').textContent = j && !on ? 'Start again' : I.btn; $('x-start').hidden = on; $('x-start').disabled = !ready() || V0.armed || active(); $('x-next').hidden = !(on && page === 'accel' && !p && j.step); $('x-next').disabled = !!j?.sent || !live();
    $('x-stop').hidden = !(on && j.state === 'run'); $('x-stop').disabled = !live(); $('x-boot').hidden = !(j?.reboot && !on); $('x-boot').disabled = !live() || V0.armed;
  }
  function paint() {
    if (!shown) return; const s = page === 'motor' ? 'motor' : page === 'esc' ? 'esc' : page === 'radio' ? 'radio' : 'sensor', V0 = V(); for (const x of ['sensor', 'motor', 'esc', 'radio']) $('x-' + x).hidden = x !== s;
    document.querySelectorAll('[data-cal]').forEach(b => { const k = b.dataset.cal; b.setAttribute('aria-selected', k === page); const e = b.querySelector('small'); if (!e) return; const t = active() && job.kind === k ? 'In progress' : !live() ? '' : state[k] === 'ok' ? 'Calibrated' : state[k] === 'no' ? 'Not calibrated' : ''; if (e.textContent !== t) e.textContent = t; e.className = state[k] === 'no' && t !== 'In progress' ? 'warn' : ''; });
    text('x-why', !live() ? 'Connect to a drone first.' : !known() ? 'Kitewire can calibrate ArduPilot and PX4 only.' : V0.armed && !ours() ? 'The motors are armed. Land and disarm first.' : active() && job.kind !== page && s === 'sensor' ? `${INFO[job.kind].t} calibration is still in progress.` : ''); $('x-why').hidden = !$('x-why').textContent;
    if (live()) { readState(); if (s === 'motor') readMotors(); if (s === 'esc') px4() ? readPx4Esc() : readEsc(); }
    if (s === 'sensor') paintSensor(); radio.show(s === 'radio'); radio.paint();
    if (s === 'motor') {
      const ok = unlocked() && !active(); text('x-mwhat', !live() || multi() ? motors || !live() ? '' : 'Reading the motor layout…' : 'The motor test is for multicopters.'); if (motors && motors[0].x != null) html('x-draw', diagram(motors, run));
      $('x-props').disabled = !ready() || !multi(); if (!ready() && $('x-props').checked) $('x-props').checked = false; document.querySelectorAll('#x-motors button,#x-seq').forEach(b => b.disabled = !ok || spinning()); $('x-halt').disabled = !live() || !multi() || !motors;
      document.querySelectorAll('#x-motors div').forEach((d, i) => d.classList.toggle('on', !!run && motors?.[i] === run));
    }
    const pe = s === 'esc' && live() && px4(), j = job?.kind === 'esc' ? job : null, busy = j && active(); $('x-pdo').hidden = !(pe && esc?.why === '') || !!busy; $('x-pagain').hidden = !(pe && esc?.why) || !!busy;
    $('x-pgo').disabled = !$('x-pprops').checked || !$('x-pbat').checked || !ready() || V0.armed || active();
    text('x-pmsg', !j ? '' : j.state === 'done' ? 'Finished. If you plugged the battery in late or the ESCs did not beep, unplug it and start again.' : j.state === 'fail' ? 'It did not work. ' + (j.note ? j.note.replace(/\.?$/, '.') : '') : j.note || 'Starting…'); $('x-pmsg').className = busy ? 'big' : j?.state === 'fail' ? 'warn' : j ? 'good' : '';
    if (s === 'esc') {
      const e = esc?.v === V0 && live() && !px4() ? esc : null, can = e && e.type in PWM && e.set != null;
      text('x-etext', !live() ? '' : px4() ? esc?.why == null ? 'Reading the drone’s settings to see which ESC signal it uses…' : esc.why || `The drone uses ${esc.name}. Calibrating teaches all ESCs the same lowest and highest throttle.` : V0.kind !== 'copter' ? 'ESC calibration here is for ArduCopter only.' : !e || (e.type == null && !e.fail) ? 'Asking the drone which ESC signal it uses…' : e.fail ? 'The drone did not say which ESC signal it uses, so this is switched off.' : can ? `The drone uses ${PWM[e.type]}. Calibrating teaches all ESCs the same lowest and highest throttle.` : `The drone uses ${PWMNAME[e.type] || 'signal type ' + e.type}. ${[4, 5, 6, 7].includes(e.type) ? 'Digital ESCs need no calibration.' : 'This calibration is not for that type.'}`);
      $('x-edo').hidden = !can || e.set > 0; $('x-eset').hidden = !can || !e.set; $('x-ego').disabled = !$('x-eprops').checked || !ready() || V0.armed || escBusy; $('x-eundo').disabled = !live() || escBusy;
    }
  }
  function open(p) { if (p !== page) lock(); page = p; if (p === 'esc' && (esc?.fail || esc?.why)) esc = null; paint(); }
  document.querySelectorAll('[data-cal]').forEach(b => b.onclick = () => open(b.dataset.cal));
  $('x-start').onclick = () => begin(page); $('x-next').onclick = next; $('x-stop').onclick = stop; $('x-boot').onclick = reboot;
  $('x-props').onchange = $('x-eprops').onchange = () => { if (!$('x-props').checked && spinning()) halt(); paint(); };
  $('x-motors').onclick = e => { const b = e.target.closest('button'); if (b) spin([motors[+b.dataset.m]]); }; $('x-seq').onclick = () => spin(motors); $('x-halt').onclick = () => halt();
  $('x-pprops').onchange = $('x-pbat').onchange = () => paint(); $('x-pgo').onclick = startPx4Esc; $('x-pagain').onclick = () => { esc = null; paint(); };
  $('x-ego').onclick = () => setEsc(3); $('x-eundo').onclick = () => setEsc(0); $('x-thr').onchange = () => range('x-thr', 1, 30); $('x-sec').onchange = () => range('x-sec', 1, 3);
  addEventListener('keydown', e => { if (e.key === 'Escape' && spinning()) halt(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && spinning()) halt(); });
  return {
    paint, on(n, v) { ON[n]?.(v); },
    show(v) { if (shown && !v) { lock(); radio.show(false); } shown = v; paint(); },
    reset() { job = null; state = {}; readFor = null; imu = null; motors = null; motorsFor = null; esc = null; motorTurn++; run = null; motorEnd = 0; untick(); for (const i of ['x-mmsg', 'x-msaid', 'x-mnote', 'x-emsg', 'x-motors']) $(i).textContent = ''; $('x-draw').hidden = true; },
  };
};
})();
