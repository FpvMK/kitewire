// A simulated ArduCopter reachable over UDP (sends to 127.0.0.1:14577) and TCP (port 5790), and a stand-in for PX4's calibration on TCP 5791.
// Run alone, or used by e2e.js, calibrate.js and android.js.
require('../app/mavlink.js'); require('../app/sim.js');
const dgram = require('dgram'), net = require('net');
const HOME = [{seq: 0, frame: 0, command: 16, param1: 0, param2: 0, param3: 0, param4: 0, x: -353632620, y: 1491652370, z: 584}];
// Sends the messages PX4's commander sends (calibration_routines.cpp, accelerometer_calibration.cpp, mag_calibration.cpp). Not PX4 itself.
class Px4 extends Sim {
  constructor(...a) { super(...a); this.seen = []; for (const [k, v] of Object.entries({CAL_ACC0_ID: 0, CAL_GYRO0_ID: 1310988, CAL_MAG0_ID: 396809, CA_ROTOR_COUNT: 4, CA_ROTOR0_PX: .15, CA_ROTOR0_PY: .15, CA_ROTOR0_KM: .05, CA_ROTOR1_PX: -.15, CA_ROTOR1_PY: -.15, CA_ROTOR1_KM: .05, CA_ROTOR2_PX: .15, CA_ROTOR2_PY: -.15, CA_ROTOR2_KM: -.05, CA_ROTOR3_PX: -.15, CA_ROTOR3_PY: .15, CA_ROTOR3_KM: -.05, PWM_MAIN_FUNC1: 101, PWM_MAIN_FUNC2: 102, PWM_MAIN_FUNC3: 103, PWM_MAIN_FUNC4: 104, PWM_MAIN_TIM0: 400, PWM_MAIN_TIM1: -1, UAVCAN_ENABLE: 0, UAVCAN_EC_FUNC1: 101, RC_MAP_ROLL: 0, RC_MAP_PITCH: 0, RC_MAP_THROTTLE: 0, RC_MAP_YAW: 0, RC_MAP_FLTMODE: 0, RC_MAP_ARM_SW: 0, RC_MAP_KILL_SW: 0, COM_FLTMODE1: -1, COM_RC_IN_MODE: 3})) this.par.set(k, v); }
  sendPar(k, i) { const x = this.par.get(k), t = Number.isInteger(x) ? 6 : 9; this.tx('PARAM_VALUE', {param_id: k, param_value: MAV.paramToWire(x, t, true), param_type: t, param_count: this.par.size, param_index: i}); }
  tx(n, v) { super.tx(n, n === 'HEARTBEAT' ? {...v, autopilot: 12, custom_mode: 4 << 16 | 3 << 24} : v); }
  handle(n, v) {
    if (n === 'PARAM_SET') v = {...v, param_value: MAV.paramFromWire(v, true)};
    const c = v.command, ack = r => this.tx('COMMAND_ACK', {command: c, result: r});
    if (n !== 'COMMAND_LONG' || (c !== 241 && c !== 310)) return super.handle(n, v);
    if (c === 310) { this.seen.push([v.param5, v.param1, v.param2]); return ack(this.safety ? 2 : 0); }
    if (v.param7 === 1) { if (this.battery) { this.text('[cal] calibration failed: Disconnect battery', 2); return ack(2); } ack(0); this.escs = (this.escs || 0) + 1; this.text('[cal] calibration started: 2 esc'); this.text('[cal] Connect battery now'); setTimeout(() => this.text('[cal] Battery connected'), 1500); setTimeout(() => this.text('[cal] calibration done: esc'), 3500); return; }
    if (!v.param1 && !v.param2 && !v.param5) { this.stop = true; return ack(0); }
    if (this.busy) return ack(1); ack(0); this.stop = false; this.run(v.param1 ? 'gyro' : v.param2 ? 'mag' : v.param5 === 2 ? 'level' : 'accel');
  }
  async run(k) {
    const wait = ms => new Promise(r => setTimeout(r, ms)), cal = (s, sev = 6) => this.text('[cal] ' + s, sev), r = Math.PI / 2, at = {down: [0, 0], up: [2 * r, 0], left: [-r, 0], right: [r, 0], front: [0, -r], back: [0, r]}; this.busy = true;
    cal('calibration started: 2 ' + k); let left = k === 'accel' ? ['back', 'front', 'left', 'right', 'up', 'down'] : k === 'mag' ? ['front', 'left', 'down'] : [], all = left.length, i = 0;
    while (left.length && !this.stop) {
      cal('pending: ' + left.join(' ')); cal('hold vehicle still on a pending side'); const s = left.pop(); this.pose = at[s]; await wait(500); cal(s + ' orientation detected'); cal(s + ' orientation detected');
      if (k === 'mag') cal('Rotate vehicle'); else cal(`Hold still, measuring ${s} side`); await wait(900); if (this.stop) break; cal(`progress <${Math.floor(100 / all) * ++i}>`); cal(s + ' side done, rotate to a different side'); await wait(200);
    }
    this.pose = null; await wait(300); this.busy = false;
    if (this.stop) cal('calibration cancelled', 2); else if (this.failWith) { const t = '[cal] calibration failed: ' + this.failWith; for (let q = 0; q * 50 < t.length; q++) this.part(t.slice(q * 50, q * 50 + 50), q); } else cal('calibration done: ' + k);
  }
  // A text over 50 letters goes out in parts, in fields that encode() leaves out.
  part(text, seq) { const d = MAV.BY_NAME.STATUSTEXT, was = d.fields.map(f => f.x); d.fields.forEach(f => f.x = false); const size = d.size; d.size = d.full; this.tx('STATUSTEXT', {severity: 2, text, id: 7, chunk_seq: seq}); d.size = size; d.fields.forEach((f, i) => f.x = was[i]); }
}
function serve(port, K) { const socks = new Set(), sim = new K(d => socks.forEach(c => c.write(d)), [...HOME]);
  const srv = net.createServer(c => { socks.add(c); c.on('data', d => sim.write(d)); c.on('close', () => socks.delete(c)); c.on('error', () => {}); }).listen(port, '0.0.0.0'); return [sim, () => { sim.close(); socks.forEach(c => c.destroy()); srv.close(); }]; }
exports.start = () => {
  const s = dgram.createSocket('udp4'), udp = new Sim(d => s.send(d, 14577, '127.0.0.1', () => {}), [...HOME]); s.on('message', m => udp.write(m));
  const [tcp, t1] = serve(5790, Sim), [px4, t2] = serve(5791, Px4);
  return {udp, tcp, px4, stop() { udp.close(); s.close(); t1(); t2(); }};
};
if (require.main === module) { exports.start(); console.log('Simulated drones: UDP to 127.0.0.1:14577, TCP on 5790, PX4 stand-in on TCP 5791'); }
