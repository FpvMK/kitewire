// PX4's own firmware in simulation, for the tests. This file plays the simulator for it: it holds the drone in a position, turns it, moves the
// transmitter's sticks, and feeds PX4 the sensor readings that belong to that, with an accelerometer and a compass error that a calibration
// has to find. A small bridge turns PX4's UDP into TCP on port 5793 and adds the one setting that says "PWM", because the simulator has no PWM hardware.
// root is the unpacked root folder of PX4's simulator image px4io/px4-sitl-sih; chroot needs root rights.
// PX4 needs /proc and /dev in there, or its attitude estimate never starts: unshare -m sh -c 'mount -t proc proc $PX4/proc; mount --rbind /dev $PX4/dev; node ...'
const fs = require('fs'), net = require('net'), {spawn} = require('child_process');
const BIAS = .3, IRON = .1;
exports.BIAS = BIAS; exports.IRON = IRON; exports.PORT = 5793;
exports.start = (root, out) => {
  const S = {pose: {roll: 0, pitch: 0, yaw: 0, turn: 0}, speed: 1, pwm: false, rc: null, seen: {}, heard: {}}, pose = S.pose, seen = S.seen, stops = [], noise = n => (Math.random() + Math.random() - 1) * n; let hil = null, lastRc = 0, t = 1e6, last = Date.now();
  const Q = [['time_usec', 'Q'], ...'xacc yacc zacc xgyro ygyro zgyro xmag ymag zmag abs_pressure diff_pressure pressure_alt temperature'.split(' ').map(n => [n, 'f']), ['fields_updated', 'I']]; let off = 0;
  MAV.BY_NAME.HIL_SENSOR = {id: 107, extra: 108, size: 64, fields: Q.map(([n, ty]) => { const g = {n, t: ty, len: 1, off}; off += ty === 'Q' ? 8 : 4; return g; })};
  const body = ([n, e, d]) => { const {roll: r, pitch: q, yaw: y} = pose, c = Math.cos, z = Math.sin, a = n * c(y) + e * z(y), b = e * c(y) - n * z(y), x = a * c(q) - d * z(q), v = a * z(q) + d * c(q); return [x, b * c(r) + v * z(r), v * c(r) - b * z(r)]; };
  const sim = net.createServer(c => { hil = c; c.on('data', () => {}); c.on('error', () => {}); c.on('close', () => { hil = null; }); }).listen(4560, '127.0.0.1'), tick = setInterval(() => {
    const now = Date.now(); let n = Math.min(40, Math.round((now - last) * S.speed / 4)); if (!n) return; last = now; if (!hil) return; const out = [];
    for (; n--;) { t += 4000; pose.yaw += pose.turn * .004; const a = body([0, 0, -9.80665]), g = body([0, 0, pose.turn]), m = body([.21, 0, .42]); out.push(MAV.encode('HIL_SENSOR', {time_usec: t, xacc: a[0] + BIAS + noise(.02), yacc: a[1] + noise(.02), zacc: a[2] + noise(.02), xgyro: g[0] + noise(.002), ygyro: g[1] + noise(.002), zgyro: g[2] + noise(.002), xmag: m[0] + noise(.002), ymag: m[1] + IRON + noise(.002), zmag: m[2] + noise(.002), abs_pressure: 1013 + noise(.02), temperature: 25 + noise(.05), fields_updated: 0x1fff}, {sys: 1})); }
    if (S.rc && Date.now() - lastRc > 40) { lastRc = Date.now(); out.push(MAV.encode('RC_CHANNELS', {time_boot_ms: t / 1000, chancount: S.rc.length, rssi: 100, ...Object.fromEntries(S.rc.map((x, i) => [`chan${i + 1}_raw`, x]))}, {sys: 1})); }
    hil.write(Buffer.concat(out)); }, 4); stops.push(() => { clearInterval(tick); sim.close(); hil?.destroy(); });
  const run = (...a) => spawn('chroot', [root, '/usr/bin/env', 'PX4_SIM_MODEL=none_iris', 'HOME=/root', 'PATH=/usr/sbin:/usr/bin:/sbin:/bin', ...a], {stdio: ['ignore', fs.openSync(out + '/px4.log', 'w'), 'ignore']}), bin = '/opt/px4/bin/px4', P = run(bin, '-d', '/opt/px4/etc', '-w', '/tmp/kw-' + Date.now()); stops.push(() => P.kill());
  const u = require('dgram').createSocket('udp4'), socks = new Set(); stops.push(() => u.close());
  const add = () => S.pwm && socks.forEach(c => c.write(MAV.encode('PARAM_VALUE', {param_id: 'PWM_MAIN_TIM0', param_value: MAV.paramToWire(400, 6, true), param_type: 6, param_index: 65535}, {sys: 1, comp: 1})));
  const rx = new MAV.Parser((n, v) => { if (n === 'PARAM_VALUE') { add(); seen[v.param_id] = MAV.paramFromWire(v, true); } if (v) S.heard[n] = v; });
  u.on('message', d => { rx.push(d); socks.forEach(c => c.write(d)); }); u.bind(14550, '127.0.0.1'); const up = d => u.send(d, 18570, '127.0.0.1'), srv = net.createServer(c => { socks.add(c); c.on('data', up); c.on('close', () => socks.delete(c)); c.on('error', () => {}); }).listen(5793, '127.0.0.1'); stops.push(() => srv.close());
  Object.assign(S, {up, add, battery: s => run(bin.replace(/px4$/, 'px4-battery_simulator'), s), stop: () => stops.forEach(f => f())}); return S;
};
