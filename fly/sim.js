// Simulated quadcopter. It speaks real MAVLink bytes, so the rest of the app cannot tell it from a drone.
(() => {
const M = 111319.49, rad = Math.PI / 180;
class Sim {
  constructor(onData, mission) {
    this.onData = onData;
    this.home = {lat: -35.363262, lon: 149.165237, alt: 584};
    Object.assign(this, {x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, roll: 0, pitch: 0, mode: 5, armed: false, air: false, wp: 0, hold: 0, batt: 1, t: 0, speed: 8, tgt: null});
    this.items = mission; this.up = null;
    this.par = new Map(Object.entries({ANGLE_MAX:4500,ARMING_CHECK:1,ATC_ANG_PIT_P:4.5,ATC_ANG_RLL_P:4.5,ATC_ANG_YAW_P:4.5,ATC_RAT_PIT_D:.0036,ATC_RAT_PIT_I:.135,ATC_RAT_PIT_P:.135,ATC_RAT_RLL_D:.0036,ATC_RAT_RLL_I:.135,ATC_RAT_RLL_P:.135,BATT_CAPACITY:5200,BATT_LOW_VOLT:14.4,BATT_MONITOR:4,COMPASS_OFS_X:12,COMPASS_OFS_Y:-31,COMPASS_OFS_Z:8,COMPASS_USE:1,ESC_CALIBRATION:0,FENCE_ALT_MAX:120,FENCE_ENABLE:0,FENCE_RADIUS:300,FRAME_CLASS:1,FRAME_TYPE:1,FS_GCS_ENABLE:0,FS_THR_ENABLE:1,INS_ACCOFFS_X:.02,INS_ACCOFFS_Y:-.01,INS_ACCOFFS_Z:.04,LAND_SPEED:50,LOIT_SPEED:1250,MOT_PWM_TYPE:0,PILOT_SPEED_UP:250,RTL_ALT:3000,RTL_LOIT_TIME:5000,SYSID_THISMAV:1,WPNAV_ACCEL:250,WPNAV_SPEED:800,WPNAV_SPEED_DN:150,WPNAV_SPEED_UP:250,FLTMODE_CH:5,FLTMODE1:0,FLTMODE2:2,FLTMODE3:16,FLTMODE4:5,FLTMODE5:3,FLTMODE6:6,RCMAP_ROLL:1,RCMAP_PITCH:2,RCMAP_THROTTLE:3,RCMAP_YAW:4}));
    for (let i = 1; i <= 8; i++) { for (const [k, v] of [['MIN', 1100], ['MAX', 1900], ['TRIM', i === 3 ? 1100 : 1500], ['REVERSED', 0], ['OPTION', {6: 18, 7: 31}[i] || 0]]) this.par.set(`RC${i}_${k}`, v); for (const [k, v] of [['FUNCTION', i < 5 ? 32 + i : 0], ['MIN', 1100], ['MAX', 1900], ['TRIM', 1500], ['REVERSED', 0]]) this.par.set(`SERVO${i}_${k}`, v); }
    this.rc = [1500, 1500, 1006, 1500, 1295, 1006, 1006, 1500]; this.rcHz = 2; this.rcT = 0; // the simulated transmitter
    this.rx = new MAV.Parser((n, v) => v && this.handle(n, v));
    this.timer = setInterval(() => this.tick(.1), 100);
  }
  close() { clearInterval(this.timer); }
  write(b) { this.rx.push(b); }
  tx(n, v) { this.onData(MAV.encode(n, v, {sys: 1, comp: 1})); }
  text(s, sev = 6) { this.tx('STATUSTEXT', {severity: sev, text: s}); }
  xy(lat, lon) { return [(lon - this.home.lon) * M * Math.cos(this.home.lat * rad), (lat - this.home.lat) * M]; }
  ll() { return [this.home.lat + this.y / M, this.home.lon + this.x / (M * Math.cos(this.home.lat * rad))]; }
  // Start part way through the mission so the first view shows a flight under way.
  midair() { this.armed = this.air = true; this.mode = 3; this.wp = 2; const w = this.items[2]; [this.x, this.y] = this.xy(w.x / 1e7, w.y / 1e7); this.x -= 50; this.y -= 45; this.z = w.z; this.batt = .81; this.yaw = 0.8; }
  setMode(m) {
    if (!{0:1,2:1,3:1,4:1,5:1,6:1,9:1,16:1,17:1}[m]) return false;
    if (m === 3 && this.items.length < 2) { this.text('Mode change to AUTO failed: no mission', 4); return false; }
    this.mode = m; this.tgt = null; this.rtl = 0; if (m === 3 && !this.wp) this.wp = 1; return true;
  }
  // Calibration, answered the way ArduPilot does. The simulated drone turns itself to each position that is asked for.
  calibrate(c, v) {
    const no = s => { this.text(s, 5); return 4; };
    if (c === 42429) { if (this.cal?.kind !== 'accel' || this.cal.take || v.param1 !== this.cal.step) return 4; this.cal.take = 1.5; return 0; }
    if (c === 42426) { if (this.cal?.kind === 'mag') this.cal = this.pose = null; return 0; }
    if (this.armed) return no('Disarm to allow calibration');
    if (c === 42424) { this.cal = {kind: 'mag', pct: 0}; return 0; }
    if (v.param1 === 1) return 0; if (v.param5 === 2) { this.text('Trim OK: roll=0.00 pitch=0.00 yaw=0.00'); return 0; }
    if (v.param5 === 1) { this.cal ||= {kind: 'accel', step: 1, ask: 0}; return 0; } return 3;
  }
  calTick(dt, n) {
    const c = this.cal, r = Math.PI / 2, P = [[0, 0], [-r, 0], [r, 0], [0, -r], [0, r], [2 * r, 0]];
    if (c?.kind === 'accel') {
      this.pose = P[c.step - 1];
      if (c.take) { if ((c.take -= dt) <= 0) { c.take = 0; c.step++; c.ask = 0; if (c.step > 6) { this.cal = this.pose = null; this.calEnd = 16777215; this.par.set('INS_ACCOFFS_X', .03); this.text('Calibration successful', 2); } } }
      else if ((c.ask -= dt) <= 0) { c.ask = 1; this.tx('COMMAND_LONG', {command: 42429, param1: c.step}); }
    } else if (this.calEnd && n % 10 === 0) this.tx('COMMAND_LONG', {command: 42429, param1: this.calEnd});
    if (c?.kind === 'mag') {
      c.pct = Math.min(100, c.pct + dt * 8); this.pose = P[Math.min(5, Math.floor(c.pct / 17))]; if (n % 5 === 0) for (const i of [0, 1]) this.tx('MAG_CAL_PROGRESS', {compass_id: i, cal_mask: 3, cal_status: c.pct < 50 ? 2 : 3, attempt: 1, completion_pct: Math.max(0, c.pct - i * 4)});
      if (c.pct >= 100) { this.cal = this.pose = null; for (const i of [0, 1]) this.tx('MAG_CAL_REPORT', {compass_id: i, cal_mask: 3, cal_status: 4, autosaved: 1, fitness: 5.2 + i}); }
    }
    const s = this.spin; if (s && (s.t += dt) >= s.sec * (s.left > 1 ? 1.5 : 1)) { s.t = 0; s.seq++; if (!--s.left) { this.spin = null; this.text('finished motor test'); } }
  }
  handle(n, v) {
    if (n === 'COMMAND_LONG' || n === 'COMMAND_INT') {
      let r = 0; const c = v.command;
      if (c === 176) r = this.setMode(v.param2) ? 0 : 4;
      else if (c === 400) {
        if (v.param1) { if (this.batt < .1) { r = 4; this.text('Arm: battery too low', 3); } else if (!this.armed) { this.armed = true; this.text('Arming motors'); } }
        else if (this.air && v.param2 !== 21196) r = 4;
        else { this.armed = false; if (this.air) this.text('Emergency motor stop', 2); this.air = false; this.text('Disarming motors'); }
      } else if (c === 22) { if (!this.armed || this.mode !== 4) r = 4; else { this.air = true; this.tgt = {x: this.x, y: this.y, z: v.param7}; } }
      else if (c === 192) { this.setMode(4); const [x, y] = this.xy(v.x / 1e7, v.y / 1e7); this.tgt = {x, y, z: v.z}; if (!this.air) r = 4; }
      else if (c === 300) { if (this.armed && this.mode === 3) { this.air = true; this.wp = 1; } else r = 4; }
      else if ([241, 42424, 42426, 42429].includes(c)) r = this.calibrate(c, v);
      else if (c === 209) { if (this.armed) r = 4; else { if (!this.spin) this.text('starting motor test'); this.spin = {seq: v.param1, thr: v.param3, sec: v.param4, left: v.param5 || 1, t: 0}; } }
      else if (c === 246) { this.cal = this.pose = this.spin = null; this.calEnd = 0; }
      else if (c === 511 || c === 512) r = 0; else r = 3;
      this.tx('COMMAND_ACK', {command: c, result: r});
    } else if (n === 'MISSION_REQUEST_LIST') this.tx('MISSION_COUNT', {count: this.items.length, target_system: 255, target_component: 190});
    else if (n === 'MISSION_REQUEST_INT') { const it = this.items[v.seq]; if (it) this.tx('MISSION_ITEM_INT', {...it, seq: v.seq, target_system: 255, target_component: 190, current: +(v.seq === this.wp), autocontinue: 1}); }
    else if (n === 'MISSION_COUNT') { this.up = {n: v.count, a: []}; if (v.count) this.ask(0); else { this.items = []; this.tx('MISSION_ACK', {target_system: 255, target_component: 190}); } }
    else if (n === 'MISSION_ITEM_INT' && this.up && v.seq === this.up.a.length) {
      this.up.a.push(v);
      if (this.up.a.length < this.up.n) this.ask(this.up.a.length);
      else { this.items = this.up.a; this.up = null; if (this.mode !== 3) this.wp = 1; this.tx('MISSION_ACK', {target_system: 255, target_component: 190}); this.text(`Mission received: ${this.items.length - 1} commands`); }
    } else if (n === 'MISSION_SET_CURRENT') { if (this.items[v.seq]) { this.wp = v.seq; this.hold = 0; } this.tx('MISSION_CURRENT', {seq: this.wp}); }
    else if (n === 'REQUEST_DATA_STREAM' && v.req_stream_id === 3) { this.rcHz = v.req_message_rate; this.rcT = 0; }
    else if (n === 'PARAM_REQUEST_LIST') { let i = 0; for (const k of this.par.keys()) this.sendPar(k, i++); }
    else if (n === 'PARAM_REQUEST_READ') { const ks = [...this.par.keys()], i = v.param_index >= 0 ? v.param_index : ks.indexOf(v.param_id); if (ks[i]) this.sendPar(ks[i], i); }
    else if (n === 'PARAM_SET' && this.par.has(v.param_id)) { this.par.set(v.param_id, v.param_value); if (v.param_id === 'WPNAV_SPEED') this.speed = v.param_value / 100; this.sendPar(v.param_id, 65535); }
  }
  ask(seq) { this.tx('MISSION_REQUEST_INT', {seq, target_system: 255, target_component: 190}); }
  sendPar(k, i) { this.tx('PARAM_VALUE', {param_id: k, param_value: this.par.get(k), param_type: 9, param_count: this.par.size, param_index: i}); }
  next() { this.tx('MISSION_ITEM_REACHED', {seq: this.wp}); this.hold = 0; if (this.wp < this.items.length - 1) this.wp++; else { this.text('Mission complete'); this.setMode(this.air ? 5 : 5); } }
  goal(dt) {
    if (!this.air) return null;
    if (this.mode === 9) return {x: this.x, y: this.y, z: -1, land: 1};
    if (this.mode === 6) {
      const d = Math.hypot(this.x, this.y), h = Math.max(this.par.get('RTL_ALT') / 100, this.rtl || this.z); this.rtl ||= Math.max(this.z, .1);
      return d > 1.5 && this.rtl !== -1 ? {x: this.z < h - 1 ? this.x : 0, y: this.z < h - 1 ? this.y : 0, z: h} : (this.rtl = -1, {x: 0, y: 0, z: -1, land: 1});
    }
    if (this.mode === 4) return this.tgt;
    if (this.mode === 3) {
      const w = this.items[this.wp]; if (!w) return null;
      if (w.command === 20) { this.setMode(6); this.text('Mission: RTL'); return null; }
      if (w.command === 178) { if (w.param2 > 0) this.speed = w.param2; this.next(); return null; }
      if (w.command === 22) { if (this.z > w.z - .5) this.next(); return {x: this.x, y: this.y, z: w.z}; }
      if (![16, 17, 18, 19, 21, 82].includes(w.command)) { this.next(); return null; }
      const [x, y] = w.x || w.y ? this.xy(w.x / 1e7, w.y / 1e7) : [this.x, this.y], d = Math.hypot(x - this.x, y - this.y);
      if (w.command === 21) return d > 1.5 ? {x, y, z: Math.max(this.z, 5)} : {x, y, z: -1, land: 1};
      if (d < 2 && Math.abs(w.z - this.z) < 1) { this.hold += dt; const need = w.command === 18 ? w.param1 * 10 : w.param1 || 0; if (w.command !== 17 && this.hold >= need) this.next(); }
      return {x, y, z: w.z};
    }
    return null;
  }
  tick(dt) {
    this.t += dt; const g = this.goal(dt);
    let ax = -this.vx * 1.2, ay = -this.vy * 1.2, wz = 0;
    this.dist = 0;
    if (g) {
      const dx = g.x - this.x, dy = g.y - this.y, d = this.dist = Math.hypot(dx, dy), s = Math.min(this.speed, Math.sqrt(3 * d), d);
      const wx = d > .1 ? dx / d * s : 0, wy = d > .1 ? dy / d * s : 0;
      ax = (wx - this.vx) * 1.4; ay = (wy - this.vy) * 1.4;
      const am = Math.hypot(ax, ay); if (am > 3) { ax *= 3 / am; ay *= 3 / am; }
      wz = g.land ? (this.z > 10 ? -1.5 : -.5) : Math.max(-1.5, Math.min(2.5, g.z - this.z));
      if (d > 4) { let e = Math.atan2(dx, dy) - this.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); this.yaw += Math.max(-.9 * dt, Math.min(.9 * dt, e)); }
    }
    if (!this.air) { ax = ay = wz = 0; this.vx = this.vy = 0; if (this.z > 0) wz = -9; }
    this.vx += ax * dt; this.vy += ay * dt; this.vz += (wz - this.vz) * .3;
    this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
    if (this.z <= 0) { this.z = 0; if (g?.land) { this.air = this.armed = false; this.text('Landed, motors stopped'); this.setMode(5); } }
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), wob = k => this.air ? Math.sin(this.t * k) * .012 : 0, drag = .02;
    this.pitch += (-((ax + this.vx * drag * 6) * s + (ay + this.vy * drag * 6) * c) / 9.8 + wob(1.7) - this.pitch) * .35;
    this.roll += (((ax + this.vx * drag * 6) * c - (ay + this.vy * drag * 6) * s) / 9.8 + wob(2.3) - this.roll) * .35;
    if (this.armed) this.batt = Math.max(0, this.batt - dt * (this.air ? .0009 : .0001));
    this.calTick(dt, Math.round(this.t * 10)); if (this.pose) { this.tilt ||= [0, 0]; [this.roll, this.pitch] = this.tilt = this.tilt.map((x, i) => x + (this.pose[i] - x) * .25); } else this.tilt = null;
    const ms = this.t * 1000, [lat, lon] = this.ll(), n = Math.round(this.t * 10), gs = Math.hypot(this.vx, this.vy), hdg = (this.yaw / rad + 360) % 360, V = 14 + this.batt * 2.7;
    this.tx('ATTITUDE', {time_boot_ms: ms, roll: this.roll, pitch: this.pitch, yaw: this.yaw});
    if (this.rcHz > 5 || n % 5 === 0) { // while the radio page is open the sticks and switches move by themselves, one after the other, and then rest
      const c = this.rc.slice(), k = Math.floor(this.rcT += dt) % 13; if (this.rcHz === 10 && k < 8 && !this.still) c[k] = this.rcT % 1 < .5 ? 1994 : 1006;
      this.tx('RC_CHANNELS', {time_boot_ms: ms, chancount: 8, ...Object.fromEntries(Array.from({length: 18}, (_, i) => [`chan${i + 1}_raw`, c[i] ?? 65535]))});
      this.tx('SERVO_OUTPUT_RAW', Object.fromEntries([1, 2, 3, 4].map(i => [`servo${i}_raw`, this.air ? 1480 + i * 3 : 1000])));
    }
    if (n % 2 === 0) {
      this.tx('GLOBAL_POSITION_INT', {time_boot_ms: ms, lat: lat * 1e7, lon: lon * 1e7, alt: (this.home.alt + this.z) * 1000, relative_alt: this.z * 1000, vx: this.vy * 100, vy: this.vx * 100, vz: -this.vz * 100, hdg: hdg * 100});
      this.tx('VFR_HUD', {airspeed: gs, groundspeed: gs, alt: this.home.alt + this.z, climb: this.vz, heading: hdg, throttle: this.air ? 38 + this.vz * 6 : 0});
    }
    if (n % 5 === 0) {
      const sr = Math.sin(this.roll), cr = Math.cos(this.roll), sp = Math.sin(this.pitch), cp = Math.cos(this.pitch);
      this.tx('RAW_IMU', {xacc: 1000 * sp, yacc: -1000 * sr * cp, zacc: -1000 * cr * cp, xgyro: 2, ygyro: -1, zgyro: 1, xmag: 212, ymag: 48, zmag: -430});
      this.tx('GPS_RAW_INT', {lat: lat * 1e7, lon: lon * 1e7, alt: (this.home.alt + this.z) * 1000, eph: 72, epv: 110, vel: gs * 100, cog: hdg * 100, fix_type: 4, satellites_visible: 17});
      this.tx('SYS_STATUS', {load: 312, voltage_battery: V * 1000, current_battery: this.air ? 1450 : 60, battery_remaining: this.batt * 100});
      this.tx('NAV_CONTROLLER_OUTPUT', {wp_dist: this.dist}); this.tx('MISSION_CURRENT', {seq: this.wp});
      this.tx('EXTENDED_SYS_STATE', {landed_state: this.air ? 2 : 1});
    }
    if (n % 10 === 0) this.tx('HEARTBEAT', {custom_mode: this.mode, type: 2, autopilot: 3, base_mode: 1 | (this.armed || this.spin ? 128 : 0), system_status: this.air ? 4 : 3, mavlink_version: 3});
    if (n % 30 === 10) this.tx('HOME_POSITION', {latitude: this.home.lat * 1e7, longitude: this.home.lon * 1e7, altitude: this.home.alt * 1000});
  }
}
globalThis.Sim = Sim;
})();
