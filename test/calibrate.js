// Drives the Calibrate tab in the real desktop app: node test/calibrate.js <path to executable> [extra args]
// With PX4=<root folder of PX4's simulator image px4io/px4-sitl-sih> (needs root) it uses PX4's own firmware.
// With SITL=<path to ArduPilot's arducopter simulator> it calibrates ArduPilot's own firmware, otherwise the simulated drones in vehicle.js.
const path = require('path'), fs = require('fs'), os = require('os'), net = require('net'), assert = require('assert'), {spawn} = require('child_process');
const {_electron} = require(require.resolve('playwright-core', {paths: [path.join(__dirname, '../desktop')]})); const V = require('./vehicle'), PX4 = require('./px4');
const [exe, ...args] = process.argv.slice(2), out = path.join(__dirname, 'out'), wait = ms => new Promise(r => setTimeout(r, ms)); fs.mkdirSync(out, {recursive: true});
async function until(what, f, ms = 20000) { for (const t = Date.now(); Date.now() - t < ms; await wait(100)) if (await f()) return console.log('ok  ', what); throw new Error('Timed out: ' + what); }
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kw-')), app = await _electron.launch({executablePath: exe, args: [...args, '--user-data-dir=' + dir], timeout: 60000}), p = await app.firstWindow(), errs = []; p.on('pageerror', e => errs.push(e.message));
  const text = s => p.textContent(s), shot = n => p.screenshot({path: `${out}/${n}.png`}), stops = [], tab = k => p.click(`[data-cal=${k}]`), msg = re => async () => re.test(await text('#x-msg'));
  const tcp = async port => { await p.click('#link'); await p.check('#m-tcp'); await p.fill('#l-host', '127.0.0.1'); await p.fill('#l-num', String(port)); await p.click('#l-go'); await until('connects to port ' + port, async () => await p.getAttribute('#link', 'class') === 'ok' && !await p.isVisible('#dlg-link')); };
  try {
    await p.click('#h-sim'); await p.click('#t-cal'); await until('refuses while flying', async () => /armed/.test(await text('#x-why')) && await p.isDisabled('#x-start'));
    if (process.env.SITL) await sitl(); else if (process.env.PX4) await px4(process.env.PX4); else { const v = V.start(); stops.push(v.stop); await sims(v); }
    assert.deepStrictEqual(errs, []); console.log('PASS');
  } catch (e) { console.error('FAIL', e.message, errs, '\nmessage:', await text('#x-msg').catch(() => ''), '|', await text('#x-said').catch(() => ''), '|', await text('#x-mmsg').catch(() => ''), await text('#x-msaid').catch(() => ''), '|', await text('#x-etext').catch(() => ''), await text('#x-pmsg').catch(() => '')); await shot('cal-fail').catch(() => {}); process.exitCode = 1; }
  await app.close().catch(() => {}); stops.forEach(f => f()); setTimeout(() => process.exit(), 500);

  async function accel(reach) { const names = ['Level', 'On its left side', 'On its right side', 'Nose down', 'Nose up', 'Upside down'];
    await tab('accel'); await p.click('#x-start'); for (let i = 0; i < 6; i++) { await until('asks for: ' + names[i], msg(new RegExp('Place the drone: ' + names[i], 'i')), 40000); await reach(i); if (i === 2) { await until('sees the drone in position', async () => /In position/.test(await text('#x-poses .now'))); await shot('cal-accel'); } await p.click('#x-next'); }
    await until('accelerometer finished', msg(/Finished and saved/)); assert(await p.isVisible('#x-boot')); }
  async function sims(v) {
    await tcp(5790); const d = v.tcp; await until('shows what is calibrated', async () => /Calibrated/.test(await text('[data-cal=accel] small')));
    await accel(() => wait(900)); assert.strictEqual(Math.fround(.03), Math.fround(d.par.get('INS_ACCOFFS_X')));
    await p.click('#x-start'); await until('starts again', msg(/level/i)); await p.click('#x-stop'); await until('cancel explains', msg(/Nothing was saved/)); d.cal = d.pose = null;
    await tab('gyro'); await p.click('#x-start'); await until('gyro finished', msg(/Finished/)); await tab('level'); await p.click('#x-start'); await until('level finished', msg(/Finished/));
    await tab('mag'); await p.click('#x-start'); await until('compass half way', () => d.cal?.pct > 40); await shot('cal-compass'); await until('compass finished', msg(/Finished/)); assert(/Compass 2Saved/.test(await text('#x-bars')));
    await p.click('#x-start'); await until('compass runs', () => d.cal?.pct > 8); await p.click('#x-stop'); await until('compass cancelled', async () => !d.cal && /Stopped/.test(await text('#x-msg')));
    await tab('motor'); await until('motor layout read', async () => /Motor 4, back right, clockwise/.test(await text('#x-motors'))); assert(await p.isDisabled('#x-motors button'), 'locked until the propellers are off');
    await p.check('#x-props'); await p.click('#x-motors button >> nth=1'); await until('motor B spins', () => d.spin?.seq === 2 && d.spin.thr === 5); await until('and is marked', async () => /Spin B/.test(await text('#x-motors .on'))); await shot('cal-motor'); await until('and stops', () => !d.spin);
    await until('ready again', () => p.isEnabled('#x-seq')); await p.click('#x-seq'); await until('sequence reaches C', () => d.spin?.seq === 3, 12000); await p.click('#x-halt'); await until('stop button stops it', () => !d.spin, 1500);
    await until('ready again', () => p.isEnabled('#x-seq')); await p.click('#x-seq'); await until('sequence runs', () => d.spin); await p.click('#t-fly'); await until('leaving the tab stops it', () => !d.spin, 1500); await p.click('#t-cal'); assert(!await p.isChecked('#x-props'), 'locked again');
    await tab('esc'); await until('ESC type read', async () => /uses PWM/.test(await text('#x-etext'))); assert(await p.isDisabled('#x-ego')); await p.check('#x-eprops'); await p.click('#x-ego'); await p.click('#k-y'); await until('ESC calibration prepared', () => d.par.get('ESC_CALIBRATION') === 3); await until('next steps shown', () => p.isVisible('#x-eset')); await shot('cal-esc'); await p.click('#x-eundo'); await until('called off', () => d.par.get('ESC_CALIBRATION') === 0);
    d.par.set('MOT_PWM_TYPE', 6); await tcp(5790); await until('not offered for DShot', async () => /DShot600.*no calibration/.test(await text('#x-etext')) && !await p.isVisible('#x-ego'));
    // PX4 stand-in
    await tcp(5791); const x = v.px4; await tab('accel'); await until('PX4 state read', async () => /Not calibrated/.test(await text('[data-cal=accel] small'))); await p.click('#x-start'); await until('PX4 sides tick off', async () => (await p.$$('#x-poses .done')).length === 3); await shot('cal-px4'); await until('PX4 accelerometer finished', msg(/Finished/));
    await tab('mag'); await p.click('#x-start'); await until('PX4 says to rotate', msg(/Rotate vehicle/)); assert.strictEqual((await p.$$('#x-poses .skip')).length, 3); await p.click('#x-stop'); await until('PX4 cancelled', msg(/Stopped/)); await until('PX4 idle', () => !x.busy);
    x.failWith = 'Disconnect battery and try again'; await tab('gyro'); await p.click('#x-start'); await until('long failure text is whole', msg(/Disconnect battery and try again\.$/));
    await tab('motor'); await until('PX4 layout', async () => /Spin motor 2back left, counter-clockwise/.test(await text('#x-motors')), 30000); await p.check('#x-props'); await p.click('#x-motors button >> nth=1'); await until('PX4 motor 2', () => x.seen.some(s => s[0] === 2 && Math.abs(s[1] - .05) < 1e-6 && s[2] === 2)); await shot('cal-px4-motor'); await p.click('#x-halt'); await until('PX4 stop', () => x.seen.filter(s => Number.isNaN(s[1])).length >= 4);
    await until('ready again', () => p.isEnabled('#x-seq')); x.safety = true; await p.click('#x-seq'); await until('safety switch explained', async () => /safety switch/.test(await text('#x-mmsg')));
    await esc4(async () => { x.battery = true; }, async () => { x.battery = false; }, async () => {}); assert.strictEqual(x.escs, 1);
    for (const [k, v, re] of [['PWM_MAIN_TIM1', -4, /DShot/], ['UAVCAN_ENABLE', 3, /on CAN/], ['PWM_MAIN_FUNC4', 0, /Motor 4 is not assigned/]]) { const was = x.par.get(k); x.par.set(k, v); await tcp(5791); await until(k + ' ' + v + ' switches it off', async () => re.test(await text('#x-etext')) && !await p.isVisible('#x-pgo')); x.par.set(k, was); }
    const tims = ['PWM_MAIN_TIM0', 'PWM_MAIN_TIM1']; tims.forEach(k => x.par.delete(k)); await tcp(5791); await until('unknown signal switches it off', async () => /did not say/.test(await text('#x-etext')) && !await p.isVisible('#x-pgo')); assert.strictEqual(x.escs, 1);
  }
  // PX4's ESC calibration: first with the battery still in, then properly.
  async function esc4(batteryIn, batteryOut, plugIn) {
    await tab('esc'); await until('PX4 ESC signal read', async () => /uses PWM/.test(await text('#x-etext')), 60000); await batteryIn(); await p.check('#x-pprops'); assert(await p.isDisabled('#x-pgo'), 'needs both ticks'); await p.check('#x-pbat');
    const said = re => async () => re.test(await text('#x-pmsg')); await p.click('#x-pgo'); await p.click('#k-y'); await until('refused with the battery in', said(/Disconnect battery/)); await batteryOut(); await shot('cal-px4-esc');
    await p.click('#x-pgo'); await p.click('#k-y'); await until('asks for the battery', said(/Plug in the battery now/)); await shot('cal-px4-esc-plug'); await plugIn(); await until('calibrates', said(/Calibrating/), 5000); await until('PX4 ESC calibration finished', said(/Finished/)); assert(await p.isVisible('#x-pgo'));
  }
  // PX4's own firmware, in the simulation of px4.js.
  async function px4(root) {
    const S = PX4.start(root, out), {pose, seen} = S; stops.push(S.stop);
    const par = async k => { delete seen[k]; let n = 0; await until('reads ' + k, () => { if (!(n++ % 10)) S.up(MAV.encode('PARAM_REQUEST_READ', {param_index: -1, param_id: k, target_system: 1, target_component: 1}, {sys: 250})); return k in seen; }); return seen[k]; }; await wait(6000); await tcp(PX4.PORT);
    await tab('gyro'); await p.click('#x-start'); await until('gyro finished', msg(/Finished/)); await tab('level'); await p.click('#x-start'); await until('level finished', msg(/Finished/));
    const R = Math.PI / 2, AT = [[0, 0], [-R, 0], [R, 0], [0, -R], [0, R], [2 * R, 0]], NAMES = ['level', 'left', 'right', 'nose down', 'nose up', 'upside down'], side = (i, c) => async () => (await p.getAttribute(`#x-poses li >> nth=${i}`, 'class')).includes(c), hold = i => { [pose.roll, pose.pitch] = AT[i]; }; S.speed = 3;
    await tab('accel'); await p.click('#x-start'); for (const i of [0, 3, 1, 5, 2, 4]) { hold(i); await until('accelerometer: ' + NAMES[i], side(i, 'done'), 15000); if (i === 1) await shot('cal-px4-accel'); } await until('accelerometer finished', msg(/Finished/)); const a = await par('CAL_ACC0_XOFF'); console.log('     accelerometer offset X', a, 'wanted', PX4.BIAS); assert(Math.abs(a - PX4.BIAS) < .03);
    await tab('mag'); await p.click('#x-start'); for (const i of [0, 1, 2, 3, 4, 5]) { hold(i); pose.turn = 0; await until('compass sees: ' + NAMES[i], side(i, 'now'), 15000); pose.turn = 1; if (!i) await until('asks to rotate', msg(/rotate/i)); await until('compass: ' + NAMES[i], side(i, 'done'), 15000); } pose.turn = 0; hold(0); await until('compass finished', msg(/Finished/)); const m = await par('CAL_MAG0_YOFF'); console.log('     compass offset Y', m, 'wanted', PX4.IRON); assert(Math.abs(m - PX4.IRON) < .02);
    await p.click('#x-start'); await until('compass runs again', () => p.isVisible('#x-stop')); await p.click('#x-stop'); await until('compass stopped', msg(/Stopped/)); S.speed = 1;
    await tab('esc'); await until('unknown signal is switched off', async () => /did not say/.test(await text('#x-etext')) && !await p.isVisible('#x-pgo'), 60000); S.pwm = true; S.add(); await wait(500); await p.click('#x-pagain');
    await esc4(async () => {}, async () => { S.battery('stop'); await wait(2500); }, async () => { await wait(1500); S.battery('start'); });
    await tab('motor'); await until('PX4 layout', async () => /Spin motor 1front right, counter-clockwise/.test(await text('#x-motors')), 30000); await p.check('#x-props'); await p.click('#x-motors button >> nth=0'); await until('PX4 accepts the motor test', async () => /should be spinning/.test(await text('#x-mmsg'))); await until('and it ends', async () => /Finished/.test(await text('#x-mmsg')));
    await p.click('#x-seq'); await until('sequence runs', async () => /should be/.test(await text('#x-mmsg'))); await p.click('#x-halt'); await until('stop accepted', async () => /Stopped/.test(await text('#x-mmsg')));
  }
  async function sitl() { // PART picks one half, so that both can run at the same time on two simulators
    const first = process.env.PART !== '2', port = first ? 5760 : 5770, P = spawn(process.env.SITL, ['-w', '-S', '--model', 'calibration', '--speedup', first ? '1' : '3', '--defaults', process.env.SITL_PARAMS, '-I' + (first ? 0 : 1)], {cwd: dir, stdio: 'ignore'}); stops.push(() => P.kill()); await wait(3000); await tcp(port);
    const seen = {}, rx = new MAV.Parser((n, v) => { if (n === 'PARAM_VALUE') seen[v.param_id] = v.param_value; }), mon = net.connect(port + 2, '127.0.0.1'); mon.on('error', () => {}); mon.on('data', d => rx.push(d)); stops.push(() => mon.destroy());
    const say = (n, v) => mon.write(MAV.encode(n, {target_system: 1, target_component: 1, ...v}, {sys: 250})), pwm = (ch, v) => say('COMMAND_LONG', {command: 183, param1: ch, param2: v}), set = (k, v) => say('PARAM_SET', {param_id: k, param_value: v, param_type: 9});
    const par = async k => { delete seen[k]; let n = 0; await until('reads ' + k, () => { if (!(n++ % 10)) say('PARAM_REQUEST_READ', {param_index: -1, param_id: k}); return k in seen; }); return seen[k]; }; await wait(first ? 12000 : 6000);
    if (first) {
      await tab('gyro'); await p.click('#x-start'); await until('gyro finished', msg(/Finished/), 40000); await tab('level'); await p.click('#x-start'); await until('level finished', msg(/Finished/));
      set('SIM_ACC1_BIAS_X', .7); const before = await par('INS_ACCOFFS_X'), A = [[0, 0], [-90, 0], [90, 0], [0, -90], [0, 90], [180, 0]], us = a => 1500 + a / 360 * 1000;
      await accel(async i => { pwm(5, 1150); pwm(6, us(A[i][0])); pwm(7, us(A[i][1])); pwm(8, 1500); await wait(3000); }); const after = await par('INS_ACCOFFS_X'); console.log('     accelerometer offset X', before, '->', after, 'wanted 0.7'); assert(Math.abs(after - .7) < .05);
      await p.click('#x-boot'); await p.click('#k-y'); await until('restart drops the link', async () => await p.getAttribute('#link', 'class') !== 'ok'); await wait(3000); await tcp(port); return;
    }
    // ArduPilot's own test also turns the orientation check off for this simulated airframe.
    const want = {X: 60, Y: 120, Z: -90}; for (const a in want) set('SIM_MAG1_OFS_' + a, want[a]); set('COMPASS_AUTO_ROT', 0); await par('COMPASS_AUTO_ROT'); const m0 = await par('COMPASS_OFS_Y');
    await tab('mag'); await p.click('#x-start'); await until('compass running', () => p.isVisible('#x-stop')); pwm(5, 1250); await until('compass bars fill', async () => /[2-9]\d%/.test(await text('#x-bars')), 60000); await shot('cal-sitl-compass'); await until('compass finished', msg(/Finished/), 90000); const m1 = await par('COMPASS_OFS_Y'); console.log('    ', await text('#x-bars'), '| compass offset Y', m0, '->', m1); pwm(5, 1000);
    await tab('motor'); await until('motor layout', async () => /Spin A/.test(await text('#x-motors'))); await p.check('#x-props'); const said = re => async () => re.test(await text('#x-msaid'));
    await p.click('#x-motors button >> nth=0'); await until('firmware starts the test', said(/starting motor test/)); await shot('cal-sitl-motor'); await until('firmware finishes it', said(/finished motor test/));
    await until('ready again', () => p.isEnabled('#x-seq')); await p.click('#x-seq'); await until('firmware starts the sequence', said(/starting motor test/)); await p.click('#x-halt'); await until('stop ends the sequence', said(/finished motor test/), 1000);
    await tab('esc'); await until('ESC type read', async () => /uses PWM/.test(await text('#x-etext'))); await p.check('#x-eprops'); await p.click('#x-ego'); await p.click('#k-y'); await until('ESC calibration prepared', () => p.isVisible('#x-eset')); assert.strictEqual(await par('ESC_CALIBRATION'), 3); await p.click('#x-eundo'); await until('called off', () => p.isVisible('#x-edo')); assert.strictEqual(await par('ESC_CALIBRATION'), 0);
  }
})();
