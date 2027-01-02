// Radio calibration (a page of the Calibrate tab) and the Mixers tab: which transmitter channel does what, and which motor or servo each output drives.
(() => {
// What a switch can do and what an output can drive, from the @Values lists in ArduPilot's RC_Channel.cpp and SRV_Channel.cpp:
// "number:name:vehicles", with c for copter, p for plane and r for rover.
const OPTIONS = '2:Flip mode:c|3:Simple mode:c|4:RTL:cpr|5:Save Trim:c|7:Save WP:cr|9:Camera Trigger:cpr|10:Rangefinder Enable:c|11:Fence Enable:cpr|13:Super Simple mode:c|14:Acro Trainer:c|15:Sprayer Enable:c|16:Auto mode:cpr|17:Autotune mode:c|18:Land mode:c|19:Gripper:cr|21:Parachute Enable:c|22:Parachute Release:cp|23:Parachute 3pos:c|24:Auto Mission Reset:cpr|25:Attitude control Feed Forward:c|26:Attitude control Accel Limits:c|27:Retract Mount 1:cpr|28:Relay 1 On/Off:cpr|29:Landing Gear:cp|30:Lost Copter Sound:c|30:Lost Plane Sound:p|30:Lost Rover Sound:r|31:Motor Emergency Stop:cpr|32:Motor Interlock:c|33:Brake mode:c|34:Relay 2 On/Off:cpr|35:Relay 3 On/Off:cpr|36:Relay 4 On/Off:cpr|37:Throw mode:c|38:ADSB Avoidance Enable:cp|39:Precision loiter Enable:c|40:Proximity Avoidance Enable:cr|42:Smart RTL mode:cr|43:Inverted Flight Enable:cp|44:Winch Enable:c|45:Winch Control:c|46:RC Override Enable:cpr|47:User Function 1:c|48:User Function 2:c|49:User Function 3:c|50:Learn Cruise Speed:r|51:Manual mode:pr|52:Acro mode:cpr|53:Steering mode:r|54:Hold mode:r|55:Guided mode:cpr|56:Loiter mode:cpr|57:Follow mode:cr|58:Clear Waypoints:cpr|59:Simple mode:r|60:Zigzag mode:c|61:Zigzag Save WP:c|62:Compass Learn:cpr|63:Sailboat Tack:r|64:Reverse Throttle:p|65:GPS Disable:cpr|66:Relay 5 On/Off:cpr|67:Relay 6 On/Off:cpr|68:Stabilize mode:c|69:Poshold mode:c|70:Althold mode:c|71:Flowhold mode:c|72:Circle mode:cpr|73:Drift mode:c|74:Sailboat motoring 3pos:r|75:Surface Tracking Up Down:c|76:Standby mode:c|77:Takeoff mode:p|78:RunCam Control:cpr|79:RunCam OSD Control:cpr|80:Visual odometry Align:c|80:Visual odometry Align:r|81:Disarm:cpr|82:QAssist 3pos:p|83:Zigzag Auto:c|84:Air mode:cp|85:Generator:cp|86:Non Auto Terrain Follow Disable:p|87:Crow Select:p|88:Soaring Enable:p|89:Landing Flare:p|90:EKF Source Set:cpr|91:Airspeed Ratio Calibration:p|92:FBWA mode:p|94:VTX Power:cpr|95:FBWA taildragger takeoff mode:p|96:Trigger re-reading of mode switch:p|97:Windvane home heading direction offset:r|98:Training mode:p|99:Auto RTL:c|100:Kill IMU1:cpr|101:Kill IMU2:cpr|102:Camera Mode Toggle:cpr|103:EKF lane switch attempt:cpr|104:EKF yaw reset:cpr|105:GPS Disable Yaw:cpr|106:Disable Airspeed Use:pr|107:Enable FW Autotune:p|108:QRTL mode:p|109:Use Custom Controller:cp|110:Kill IMU3:cpr|111:Loweheiser starter:cpr|112:Switch External AHRS:cpr|113:Retract Mount 2:cpr|150:Cruise mode:p|151:Turtle mode:c|152:Simple heading reset:c|153:Arm Disarm:cpr|154:Arm Disarm with Air mode:c|154:Arm Disarm with Quadplane Air mode:p|155:Set roll pitch and yaw trim to current servo and RC:p|155:Set steering trim to current servo and RC:r|156:Torqeedo Clear Err:r|157:Force-enable Glide failsafe action:p|158:Optflow Calibration:cp|159:Force flying state:c|160:Weathervane Enable:p|161:Turbine Start (heli):c|162:FFT Tune:cpr|163:Mount Yaw Lock:cpr|164:Pause Stream Logging:cpr|165:Arm/Emergency Motor Stop:cpr|166:Camera Record Video:cpr|167:Camera Zoom:cpr|168:Camera Manual Focus:cpr|169:Camera Auto Focus:cpr|170:Qstabilize mode:p|171:Calibrate Compasses:cpr|172:Battery MPPT Enable:cpr|173:Plane Auto Mode Landing Abort:p|174:Camera Image Tracking:cpr|175:Camera Lens:cpr|176:Quadplane Fwd Throttle Override enable:p|177:Mount LRF enable:cpr|178:Flight Mode Pause/Resume:c|179:Engine start / stop:p|180:Test autotuned gains after tune is complete:cp|181:Quick Tune:p|182:AHRS Auto Trim:c|183:Autoland mode:p|184:System ID Chirp:p|185:Mount Roll/Pitch Lock:cpr|186:Mount POI Lock:cpr|187:EKF Reset:cpr|201:Roll:r|202:Pitch:r|207:Main Sail:r|208:Flap:pr|209:VTOL Forward Throttle:p|210:Airbrakes:p|211:Walking Height:r|212:Mount 1 Roll:cpr|213:Mount 1 Pitch:cpr|214:Mount 1 Yaw:cpr|215:Mount 2 Roll:cpr|216:Mount 2 Pitch:cpr|217:Mount 2 Yaw:cpr|218:Loweheiser throttle:cpr|219:Transmitter Tuning:c';
const OUTPUTS = '-1:GPIO:cpr|1:RC pass-through:cpr|2:Flap:p|3:Flap Auto:p|4:Aileron:p|6:Mount 1 Yaw:cpr|7:Mount 1 Pitch:cpr|8:Mount 1 Roll:cpr|9:Mount 1 Retract:cpr|10:Camera Trigger:cpr|12:Mount 2 Yaw:cpr|13:Mount 2 Pitch:cpr|14:Mount 2 Roll:cpr|15:Mount 2 Retract:cpr|16:Differential Spoiler Left 1:p|17:Differential Spoiler Right 1:p|19:Elevator:p|21:Rudder:p|22:Sprayer Pump:cpr|23:Sprayer Spinner:cpr|24:Flaperon Left:p|25:Flaperon Right:p|26:Ground Steering:pr|27:Parachute:cp|28:Gripper:cpr|29:Landing Gear:cp|30:Engine Run Enable:cp|31:Heli RSC:c|32:Heli Tail RSC:c|33:Motor 1:cpr|34:Motor 2:cpr|35:Motor 3:cpr|36:Motor 4:cpr|37:Motor 5:cp|38:Motor 6:cp|39:Motor 7:c|39:Motor 7/Tail Tilt Servo:p|40:Motor 8:cp|41:Tilt Motors Front:p|45:Tilt Motors Rear:p|46:Tilt Motor Rear Left:p|47:Tilt Motor Rear Right:p|51:RC channel 1:cpr|52:RC channel 2:cpr|53:RC channel 3:cpr|54:RC channel 4:cpr|55:RC channel 5:cpr|56:RC channel 6:cpr|57:RC channel 7:cpr|58:RC channel 8:cpr|59:RC channel 9:cpr|60:RC channel 10:cpr|61:RC channel 11:cpr|62:RC channel 12:cpr|63:RC channel 13:cpr|64:RC channel 14:cpr|65:RC channel 15:cpr|66:RC channel 16:cpr|67:Ignition:p|69:Starter:p|70:Throttle:pr|73:Throttle Left:cpr|74:Throttle Right:cpr|75:Tilt Motor Front Left:cp|76:Tilt Motor Front Right:cp|77:Elevon Left:p|78:Elevon Right:p|79:VTail Left:p|80:VTail Right:p|81:Boost Throttle:c|82:Motor 9:cp|83:Motor 10:cp|84:Motor 11:cp|85:Motor 12:cp|86:Differential Spoiler Left 2:p|87:Differential Spoiler Right 2:p|88:Winch:cr|89:Main Sail:r|90:Camera ISO:cpr|91:Camera Aperture:cpr|92:Camera Focus:cpr|93:Camera Shutter Speed:cpr|94:Script 1:cpr|95:Script 2:cpr|96:Script 3:cpr|97:Script 4:cpr|98:Script 5:cpr|99:Script 6:cpr|100:Script 7:cpr|101:Script 8:cpr|102:Script 9:cpr|103:Script 10:cpr|104:Script 11:cpr|105:Script 12:cpr|106:Script 13:cpr|107:Script 14:cpr|108:Script 15:cpr|109:Script 16:cpr|110:Airbrakes:p|120:NeoPixel 1:cpr|121:NeoPixel 2:cpr|122:NeoPixel 3:cpr|123:NeoPixel 4:cpr|124:Rate Roll:cp|125:Rate Pitch:cp|126:Rate Thrust:cp|127:Rate Yaw:cp|128:Wing Sail Elevator:r|129:ProfiLED 1:cpr|130:ProfiLED 2:cpr|131:ProfiLED 3:cpr|132:ProfiLED Clock:cpr|133:Winch Clutch:cr|134:Always minimum:cpr|135:Always trim:cpr|136:Always maximum:cpr|137:Sail Mast Rotation:r|138:Alarm:cpr|139:Alarm Inverted:cpr|140:RC channel 1, scaled:cpr|141:RC channel 2, scaled:cpr|142:RC channel 3, scaled:cpr|143:RC channel 4, scaled:cpr|144:RC channel 5, scaled:cpr|145:RC channel 6, scaled:cpr|146:RC channel 7, scaled:cpr|147:RC channel 8, scaled:cpr|148:RC channel 9, scaled:cpr|149:RC channel 10, scaled:cpr|150:RC channel 11, scaled:cpr|151:RC channel 12, scaled:cpr|152:RC channel 13, scaled:cpr|153:RC channel 14, scaled:cpr|154:RC channel 15, scaled:cpr|155:RC channel 16, scaled:cpr|160:Motor 13:cp|161:Motor 14:cp|162:Motor 15:cp|163:Motor 16:cp|164:Motor 17:cp|165:Motor 18:cp|166:Motor 19:cp|167:Motor 20:cp|168:Motor 21:cp|169:Motor 22:cp|170:Motor 23:cp|171:Motor 24:cp|172:Motor 25:cp|173:Motor 26:cp|174:Motor 27:cp|175:Motor 28:cp|176:Motor 29:cp|177:Motor 30:cp|178:Motor 31:cp|179:Motor 32:cp';
const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), rest = ms => new Promise(r => setTimeout(r, ms));
const table = (s, f) => s.split('|').map(t => t.split(':')).filter(t => t[2].includes(f)).map(t => [+t[0], t[1]]);
const PX_MODES = [[-1, 'None'], [0, 'Manual'], [8, 'Stabilized'], [6, 'Acro'], [1, 'Altitude'], [2, 'Position'], [9, 'Position slow'], [3, 'Mission'], [4, 'Hold'], [5, 'Return home'], [10, 'Takeoff'], [11, 'Land'], [12, 'Follow me'], [13, 'Precision land'], [7, 'Offboard'], [16, 'Altitude cruise'], ...Array.from({length: 8}, (_, i) => [100 + i, 'External mode ' + (i + 1)])];
const run = (n, from, name) => Array.from({length: n}, (_, i) => [from + i, `${name} ${i + 1}`]);
const PX_OUT = [...run(12, 101, 'Motor'), ...run(8, 201, 'Servo'), [400, 'Landing gear'], [401, 'Parachute'], [430, 'Gripper'], [440, 'Landing gear wheel'], [420, 'Gimbal roll'], [421, 'Gimbal pitch'], [422, 'Gimbal yaw'], [402, 'RC roll'], [403, 'RC pitch'], [404, 'RC throttle'], [405, 'RC yaw'], [406, 'RC flaps'], ...run(6, 407, 'RC aux'), ...run(6, 301, 'Actuator set'), [1, 'Always minimum'], [2, 'Always maximum'], [450, 'Engine ignition'], [451, 'Engine throttle'], [452, 'Engine choke'], [453, 'Engine starter'], [2000, 'Camera trigger'], [2032, 'Camera capture'], [2064, 'PPS input'], [2070, 'RPM input']];
const PX_SW = [['ARM_SW', 'Arm'], ['KILL_SW', 'Emergency motor stop'], ['RETURN_SW', 'Return home'], ['LOITER_SW', 'Hold'], ['OFFB_SW', 'Offboard'], ['TERM_SW', 'Terminate flight'], ['GEAR_SW', 'Landing gear'], ['TRANS_SW', 'VTOL transition'], ['FLAPS', 'Flaps'], ['PAY_SW', 'Payload power'], ['ENG_MOT', 'Main motor'], ...[1, 2, 3, 4, 5, 6].map(n => ['AUX' + n, 'Aux ' + n])].map(([k, n]) => ['RC_MAP_' + k, n]);
const COMMON = [153, 31, 4, 18, 16, 56, 5, 17, 11, 9, 19, 29];
const FRAMES = [['FRAME_CLASS', 'Frame', [[1, 'Quad'], [2, 'Hexa'], [3, 'Octa'], [4, 'Octa quad (X8)'], [5, 'Y6'], [7, 'Tricopter'], [12, 'Dodeca hexa'], [14, 'Deca'], [6, 'Helicopter'], [11, 'Dual helicopter'], [13, 'Quad helicopter'], [8, 'Single copter'], [9, 'Coaxial copter'], [10, 'Bicopter'], [15, 'Scripted']]],
  ['FRAME_TYPE', 'Motor layout', [[1, 'X'], [0, 'Plus'], [3, 'H'], [2, 'V'], [4, 'V tail'], [5, 'A tail'], [12, 'X, Betaflight order'], [18, 'X, Betaflight order, reversed'], [13, 'X, DJI order'], [14, 'X, clockwise order'], [15, 'I'], [10, 'Y6B'], [11, 'Y6F'], [19, 'Y4']]]];
// name, what to do to find it, parameter on ArduPilot and on PX4
const STICKS = [['Roll', 'Push the roll stick all the way right and hold it.', 'RCMAP_ROLL', 'RC_MAP_ROLL'], ['Pitch', 'Push the pitch stick all the way up, away from you, and hold it.', 'RCMAP_PITCH', 'RC_MAP_PITCH'], ['Throttle', 'Push the throttle all the way up and hold it. Start from the bottom.', 'RCMAP_THROTTLE', 'RC_MAP_THROTTLE'], ['Yaw', 'Push the yaw stick all the way right and hold it.', 'RCMAP_YAW', 'RC_MAP_YAW']];
const MOTORS = {1: 4, 2: 6, 3: 8, 4: 8, 5: 6, 7: 4, 12: 12, 14: 10}; // by FRAME_CLASS
const good = v => v >= 800 && v <= 2200, pos = v => Math.max(0, Math.min(100, (v - 800) / 14)), list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const radioOf = V => V.rc && Date.now() - V.rc.at < 2500 && V.rc.n ? V.rc : null, text = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; };

// Asks the drone for faster channel readings while a page needs them, and puts the normal rate back afterwards.
const stream = ({vehicle, live, send}, hz) => on => { if (!live()) return; if (vehicle().kind === 'px4') send('COMMAND_LONG', {command: 511, param1: 65, param2: on ? 100000 : 0}); else send('REQUEST_DATA_STREAM', {req_stream_id: 3, req_message_rate: on ? hz : 2, start_stop: 1}); };

// ---------- radio calibration, a page of the Calibrate tab ----------
globalThis.Radio = api => {
  const {vehicle: V, live, command, getParam, setParam, log, speak} = api, rate = stream(api, 10), px4 = () => V().kind === 'px4', on = () => r && ['move', 'center', 'save'].includes(r.step); let r = null, shown = false, rows = 0;
  const ready = () => live() && V().kind !== 'other' && !V().armed, name = c => { const i = r?.map?.indexOf(c) ?? -1; return i < 0 ? '' : STICKS[i][0]; };
  const end = (step, note) => { if (!r) return; if (r.px4 && live()) { r.px4 = false; command(241, {}).catch(() => {}); } r.step = step; r.note = note; paint(); };
  async function start() {
    const rc = radioOf(V()); if (on() || !ready() || !rc || !$('r-props').checked) return; const me = r = {step: 'move', note: '', lo: rc.ch.slice(), hi: rc.ch.slice(), map: [], of: V()}; paint();
    for (const s of STICKS) { let c = null; try { c = await getParam(s[px4() ? 3 : 2]); } catch {} me.map.push(c ?? (px4() ? 0 : me.map.length + 1)); } if (r !== me || !on()) return;
    if (px4()) try { await command(241, {param4: 1}, 1, false, 4000); me.px4 = true; if (r !== me || !on()) command(241, {}).catch(() => {}); } catch (e) { if (r === me) end('fail', e.message + '.'); } // PX4 ignores the sticks until this ends, so they cannot arm it
    paint();
  }
  const moved = c => r.hi[c - 1] - r.lo[c - 1], sticks = () => r.map.filter(c => c);
  function toCenter() {
    const short = sticks().filter(c => !(moved(c) >= 600)); if (short.length) { r.note = `${list(short.map(name))} ${short.length > 1 ? 'have' : 'has'} not reached both ends yet.`; return paint(); }
    if (!sticks().length && r.lo.filter((_, i) => moved(i + 1) >= 600).length < 4) { r.note = 'Move all four stick directions to both ends first.'; return paint(); }
    r.step = 'center'; r.note = ''; paint();
  }
  async function save() {
    const rc = radioOf(V()), me = r; if (!rc) { r.note = 'The transmitter signal is gone.'; return paint(); } const at = rc.ch.slice(), part = c => (at[c - 1] - r.lo[c - 1]) / moved(c), thr = r.map[2];
    const off = r.map.filter((c, i) => c && i !== 2 && Math.abs(part(c) - .5) > .2); if (off.length) { r.note = `${list(off.map(name))} ${off.length > 1 ? 'are' : 'is'} not in the middle. If your sticks use other channels, choose those on the Mixers tab first.`; return paint(); }
    if (sticks().length < 4 && at.filter((_, i) => moved(i + 1) >= 600 && Math.abs(part(i + 1) - .5) < .2).length < 3) { r.note = 'The sticks are not in the middle.'; return paint(); } // which channel is which is not known yet
    if (V().kind === 'copter' && part(thr) > .1) { r.note = part(thr) > .9 ? 'The throttle reads high when it is down. Reverse that channel in your transmitter, then start again.' : 'Pull the throttle all the way down.'; return paint(); }
    r.step = 'save'; r.note = ''; paint(); let done = 0;
    const put = async (k, v) => { let was; try { was = await getParam(k); } catch (e) { if (live()) return false; throw e; } if (r !== me || V().armed) throw new Error('Stopped'); if (Math.abs(was - v) < .5) return true; const now = await setParam(k, v); if (Math.abs(now - v) > .5) throw new Error(`The drone did not accept ${k}`); return true; };
    try {
      for (let c = 1; c <= Math.min(at.length, px4() ? 18 : 16); c++) {
        if (!(moved(c) >= 300)) continue; const lo = me.lo[c - 1], hi = me.hi[c - 1]; let trim = Math.max(lo, Math.min(hi, at[c - 1]));
        if (px4() && Math.abs(part(c) - .5) > .4) trim = Math.round((lo + hi) / 2); // PX4 counts both ways from here, so a throttle or switch that rests at one end gets the middle
        if (!await put(`RC${c}_MIN`, lo)) continue; await put(`RC${c}_MAX`, hi); await put(`RC${c}_TRIM`, trim); done++; paint();
      }
      if (px4()) await put('RC_CHAN_CNT', Math.min(18, rc.n));
      if (r !== me) return; const weak = px4() ? [] : sticks().filter(c => me.lo[c - 1] > 1300 || me.hi[c - 1] < 1700);
      log('Radio calibration finished'); speak('Radio calibration finished'); end('done', `Saved ${done} channels.` + (weak.length ? ` ${list(weak.map(name))} moved less than ArduPilot wants for arming (below 1300 to above 1700). Raise the travel in your transmitter and calibrate again.` : '') + (sticks().length < 4 ? ' Next, choose your sticks on the Mixers tab.' : ''));
    } catch (e) { if (r === me) end('fail', `${e.message}. ${done} channels were saved. Calibrate again before you fly.`); }
  }
  function paint() {
    if (!shown) return; const v = V(), rc = live() ? radioOf(v) : null, busy = on(); if (r && r.of !== v) r = null; if (busy && v.armed) end('fail', 'The drone armed, so this was stopped.');
    text('r-why', !live() || v.kind === 'other' ? '' : rc ? api.sim() ? 'The simulator moves its sticks by itself, and then rests for five seconds.' : '' : 'There is no signal from your transmitter. Switch it on, and check that the receiver is bound and connected.');
    const step = on() ? r.step : ''; $('r-go').hidden = !!step; $('r-go').disabled = !ready() || !rc || !$('r-props').checked; $('r-go').textContent = r ? 'Start again' : 'Start'; $('r-tick').hidden = !!step; $('r-next').hidden = !['move', 'center'].includes(step); $('r-next').textContent = step === 'center' ? 'Save' : 'Next'; $('r-next').disabled = !rc; $('r-stop').hidden = !['move', 'center'].includes(step);
    text('r-msg', !r ? '' : r.step === 'move' ? 'Move both sticks to every corner, and every switch and knob to each end. Then press Next.' : r.step === 'center' ? (v.kind === 'rover' ? 'Let all sticks go back to the middle.' : 'Let the sticks go back to the middle and pull the throttle all the way down.') + ' Then press Save.' : r.step === 'save' ? 'Saving…' : r.step === 'done' ? 'Finished.' : 'It did not work.'); $('r-msg').className = r?.step === 'done' ? 'good' : r?.step === 'fail' ? 'warn' : ''; text('r-note', r?.note || '');
    const n = rc ? Math.min(18, rc.n) : 0; if (n !== rows) { rows = n; $('r-bars').innerHTML = Array.from({length: n}, () => '<div><span></span><i class="rc"><u></u><b></b></i><span class="num"></span></div>').join(''); }
    if (rc) [...$('r-bars').children].forEach((d, i) => { const [l, track, t] = d.children, x = rc.ch[i], known = r?.lo, ok = good(x), m = known && moved(i + 1) > 20; l.textContent = `${i + 1}${name(i + 1) ? ' ' + name(i + 1) : ''}`; track.lastChild.hidden = !ok; track.lastChild.style.left = pos(x) + '%'; track.firstChild.style.cssText = m ? `left:${pos(r.lo[i])}%;width:${pos(r.hi[i]) - pos(r.lo[i])}%` : 'width:0'; t.textContent = !ok ? 'No signal' : x + (m ? ` (${r.lo[i]} to ${r.hi[i]})` : ''); });
  }
  $('r-go').onclick = start; $('r-next').onclick = () => r.step === 'move' ? toCenter() : save(); $('r-stop').onclick = () => end('stopped', 'Stopped. Nothing was saved.'); $('r-props').onchange = paint;
  return {
    paint, busy: on,
    input() { const v = V(); if (r?.step === 'move' && r.of === v) v.rc.ch.forEach((x, i) => { if (good(x)) { if (!good(r.lo[i]) || x < r.lo[i]) r.lo[i] = x; if (!good(r.hi[i]) || x > r.hi[i]) r.hi[i] = x; } }); paint(); },
    show(s) { if (s === shown) return; shown = s; rate(s); if (!s) { if (on() && r.step !== 'save') end('stopped', 'Stopped. Nothing was saved.'); $('r-props').checked = false; } paint(); },
    reset() { r = null; $('r-props').checked = false; paint(); }};
};

// ---------- the Mixers tab ----------
// Changes are collected here and go to the drone together when "Write to drone" is pressed.
globalThis.Mixers = api => {
  const {vehicle: V, live, command, ask, setParam, allParams, progress, modes, log} = api, rate = stream(api, 8); let page = 'sticks', shown = false, all = null, loading = false, failed = false, edits = new Map(), found = null, reboot = false, writing = false, drawn = '';
  const px4 = () => V().kind === 'px4', known = () => ['copter', 'plane', 'rover', 'px4'].includes(V().kind), flag = () => V().kind[0], has = k => all.has(k), val = k => edits.has(k) ? edits.get(k) : all.get(k)?.val ?? 0, free = () => live() && !V().armed && !writing;
  const set = (k, v) => { if (!has(k)) return; v === all.get(k).val ? edits.delete(k) : edits.set(k, v); }, stickKey = i => STICKS[i][px4() ? 3 : 2], stickOf = c => c ? STICKS.findIndex((_, i) => has(stickKey(i)) && val(stickKey(i)) === c) : -1;
  const revKey = c => px4() ? `RC${c}_REV` : `RC${c}_REVERSED`, isRev = c => px4() ? val(revKey(c)) < 0 : val(revKey(c)) > 0, setRev = (c, on) => set(revKey(c), px4() ? on ? -1 : 1 : +on), modeKey = () => V().kind === 'rover' ? 'MODE_CH' : px4() ? 'RC_MAP_FLTMODE' : 'FLTMODE_CH', slotKey = n => (V().kind === 'rover' ? 'MODE' : px4() ? 'COM_FLTMODE' : 'FLTMODE') + n;

  async function load() {
    if (loading || !live() || !known()) return; loading = true; failed = false; const v = V(), id = setInterval(paint, 300); let p = null; paint(); try { p = await allParams(); } catch {} clearInterval(id); loading = false; if (v !== V()) return paint(); all = p; failed = !p; draw(); paint();
  }
  // ---------- rows ----------
  const options = (rows, v, none) => { const has1 = rows.some(r => r[0] === v) || (none != null && v === 0); return (none != null ? `<option value="0">${none}</option>` : '') + (has1 ? '' : `<option value="${v}">Function ${v}</option>`) + rows.map(([n, t]) => `<option value="${n}">${esc(t)}</option>`).join(''); };
  const pick = (k, label, opts) => `<select data-k="${k}" aria-label="${esc(label)}">${opts}</select>`, chans = () => run(px4() ? 18 : 16, 1, 'Channel'), bar = c => `<i class="rc" data-ch="${c}"><u></u><b hidden></b></i>`;
  const row = (label, cells, k) => `<div class="mr${edits.has(k) ? ' dirty' : ''}"><b>${label}</b>${cells}</div>`;
  function drawSticks() {
    if (!has(stickKey(0))) return '<p>This drone does not let you choose the stick channels. They are 1 roll, 2 pitch, 3 throttle, 4 yaw.</p>';
    return STICKS.map(([n], i) => { const k = stickKey(i), c = val(k), lock = i === 2 && V().kind === 'copter'; return row(n, pick(k, n + ' channel', options(chans(), c, px4() ? 'Not assigned' : null)) + `<label class="tick"><input type="checkbox" data-rev="${c}" ${c && has(revKey(c)) ? '' : 'disabled'} ${lock ? 'disabled title="ArduCopter needs a throttle that is not reversed"' : ''} ${c && isRev(c) ? 'checked' : ''}> Reversed</label><button data-find="${i}">Detect</button>` + bar(c), k); }).join('') + (px4() && has('COM_RC_IN_MODE') ? row('Fly with', pick('COM_RC_IN_MODE', 'Fly with', options(PX_IN, val('COM_RC_IN_MODE'))), 'COM_RC_IN_MODE') : '');
  }
  // PX4 can be told to ignore the transmitter (COM_RC_IN_MODE)
  const PX_IN = [[0, 'Transmitter only'], [1, 'Joystick only'], [2, 'Transmitter or joystick, with fallback'], [3, 'Whichever comes first'], [4, 'Nothing'], [5, 'Transmitter first, then joysticks'], [6, 'Joysticks first, then transmitter'], [7, 'Transmitter first, then joysticks (2 before 1)'], [8, 'Joysticks first (2 before 1), then transmitter']];
  function drawSwitches() {
    const mk = modeKey(), names = px4() ? PX_MODES : Object.entries(modes()).map(([n, t]) => [+n, t]), rows = has(mk) ? row('Flight mode', pick(mk, 'Flight mode channel', options(chans(), val(mk), 'Not assigned')) + `<button data-find="${mk}">Detect</button>` + bar(val(mk)), mk) : '';
    const slots = [1, 2, 3, 4, 5, 6].filter(n => has(slotKey(n))).map(n => `<div class="slot${edits.has(slotKey(n)) ? ' dirty' : ''}" data-slot="${n}"><span>Position ${n}</span>${pick(slotKey(n), 'Mode in position ' + n, options(names, val(slotKey(n))))}</div>`).join('');
    let rest = '';
    if (px4()) rest = PX_SW.filter(([k]) => has(k)).map(([k, n]) => row(n, pick(k, n + ' channel', options(chans(), val(k), 'Not assigned')) + `<button data-find="${k}">Detect</button>` + bar(val(k)), k)).join('');
    else { const t = table(OPTIONS, flag()), top = COMMON.map(n => t.find(r => r[0] === n)).filter(Boolean); for (let c = 1; c <= 16; c++) { const k = `RC${c}_OPTION`; if (!has(k) || stickOf(c) >= 0 || c === val(mk)) continue; const v = val(k); rest += row('Channel ' + c, `<select data-k="${k}" aria-label="What channel ${c} does"><option value="0">Nothing</option>${t.some(r => r[0] === v) || !v ? '' : `<option value="${v}">Function ${v}</option>`}<optgroup label="Common">${top.map(([n, l]) => `<option value="${n}">${esc(l)}</option>`).join('')}</optgroup><optgroup label="All">${t.filter(r => !COMMON.includes(r[0])).map(([n, l]) => `<option value="${n}">${esc(l)}</option>`).join('')}</optgroup></select>` + bar(c), k); } }
    return rows + `<div id="m-slots">${slots}</div><h3>${px4() ? 'Switches' : 'Other channels'}</h3><p class="dim">${px4() ? 'Choose the channel for each switch.' : 'Flip a switch to see which channel moves, then choose what it does.'}</p>` + rest;
  }
  const outputs = () => px4() ? [...all.keys()].map(k => k.match(/^(PWM_MAIN|PWM_AUX|UAVCAN_EC|UAVCAN_SV)_FUNC(\d+)$/)).filter(Boolean).map(([k, g, n]) => ({k, g, n: +n, name: {PWM_MAIN: 'Main ', PWM_AUX: 'Aux ', UAVCAN_EC: 'CAN ESC ', UAVCAN_SV: 'CAN servo '}[g] + n, lo: `${g}_MIN${n}`, hi: `${g}_MAX${n}`, mid: `${g}_DIS${n}`, rev: `${g}_REV`, bit: 1 << n - 1})).sort((a, b) => a.g < b.g ? 1 : a.g > b.g ? -1 : a.n - b.n).sort((a, b) => +a.g.startsWith('UAVCAN') - +b.g.startsWith('UAVCAN'))
    : Array.from({length: 32}, (_, i) => i + 1).filter(n => has(`SERVO${n}_FUNCTION`)).map(n => ({k: `SERVO${n}_FUNCTION`, n, name: 'Output ' + n, lo: `SERVO${n}_MIN`, hi: `SERVO${n}_MAX`, mid: `SERVO${n}_TRIM`, rev: `SERVO${n}_REVERSED`, bit: 1}));
  const motorOf = v => px4() ? v >= 101 && v <= 112 ? v - 100 : 0 : v >= 33 && v <= 40 ? v - 32 : v >= 82 && v <= 85 ? v - 73 : v >= 160 && v <= 179 ? v - 147 : 0;
  function drawOutputs() {
    const t = px4() ? PX_OUT : table(OUTPUTS, flag()), box = (k, l) => has(k) ? `<label>${l}<input type="number" min="500" max="2500" data-n="${k}" value="${val(k)}"${edits.has(k) ? ' class="dirty"' : ''}></label>` : '';
    const frame = V().kind === 'copter' ? FRAMES.filter(([k]) => has(k)).map(([k, n, o]) => row(n, pick(k, n, options(o, val(k), k === 'FRAME_CLASS' && !val(k) ? 'Not chosen' : null)), k)).join('') : '';
    return frame + outputs().map(o => row(o.name, pick(o.k, o.name + ' function', options(t, val(o.k), 'Nothing')) + `<div class="lim">${box(o.lo, 'Min')}${box(o.mid, px4() ? 'Disarmed' : 'Trim')}${box(o.hi, 'Max')}</div>${has(o.rev) ? `<label class="tick"><input type="checkbox" data-bit="${o.bit}" data-of="${o.rev}" ${val(o.rev) & o.bit ? 'checked' : ''}> Reversed</label>` : ''}${px4() ? '' : `<span class="num dim" data-out="${o.n}"></span>`}`, o.k)).join('') || '<p>The drone did not list any outputs.</p>';
  }
  function warnings() {
    const w = [], used = new Map(), add = (c, n) => c && used.set(c, [...used.get(c) || [], n]);
    if (page === 'outputs') {
      const m = new Map(); outputs().forEach(o => { const i = motorOf(val(o.k)); if (i) m.set(i, [...m.get(i) || [], o.name]); }); for (const [i, a] of m) if (a.length > 1) w.push(`Motor ${i} is on ${list(a)}.`);
      const n = px4() ? val('CA_ROTOR_COUNT') : V().kind === 'copter' ? MOTORS[val('FRAME_CLASS')] || 0 : 0, miss = Array.from({length: n}, (_, i) => i + 1).filter(i => !m.has(i)); if (miss.length) w.push(`Motor ${list(miss)} ${miss.length > 1 ? 'have' : 'has'} no output.`);
      for (const o of outputs()) if (has(o.lo) && has(o.hi) && val(o.lo) >= val(o.hi)) w.push(`${o.name}: the minimum must be below the maximum.`);
    } else {
      if (px4() && [1, 4].includes(val('COM_RC_IN_MODE'))) w.push('PX4 ignores the transmitter. Change “Fly with” on the Sticks page.');
      if (has(stickKey(0))) STICKS.forEach(([n], i) => add(val(stickKey(i)), n)); add(val(modeKey()), 'Flight mode'); if (px4()) PX_SW.forEach(([k, n]) => has(k) && !/AUX|FLAPS/.test(k) && add(val(k), n)); for (const [c, a] of used) if (a.length > 1) w.push(`Channel ${c} is used for ${list(a)}.`);
      if (!px4()) { const o = new Map(); for (let c = 1; c <= 16; c++) { const v = val(`RC${c}_OPTION`); if (v) { o.set(v, [...o.get(v) || [], c]); if (used.has(c)) w.push(`Channel ${c} is used for ${list(used.get(c))} and also has a switch function.`); } } for (const a of o.values()) if (a.length > 1) w.push(`Channels ${list(a)} have the same function, so ArduPilot will not arm.`); }
    }
    return w;
  }
  const bad = () => { if (has(stickKey(0))) { const s = STICKS.map((_, i) => val(stickKey(i))).filter(Boolean); if (new Set(s).size < s.length) return 'Two sticks use the same channel.'; } return outputs().some(o => has(o.lo) && has(o.hi) && val(o.lo) >= val(o.hi)) ? 'An output has a minimum that is not below its maximum.' : ''; };
  function draw() {
    if (!all) { $('m-rows').innerHTML = ''; return; } $('m-rows').innerHTML = page === 'sticks' ? drawSticks() : page === 'switches' ? drawSwitches() : drawOutputs(); $('m-rows').querySelectorAll('select[data-k]').forEach(s => { s.value = val(s.dataset.k); });
    const w = warnings(); $('m-warn').hidden = !w.length; $('m-warn').innerHTML = w.map(t => `<div>${esc(t)}</div>`).join('');
  }
  // ---------- finding a channel by moving it ----------
  function find(what) {
    const rc = radioOf(V()); if (found) { found = null; if (what == null) return paint(); } if (!rc) return; const stick = /^\d$/.test(what) ? +what : -1;
    found = {stick, key: stick >= 0 ? stickKey(stick) : what, from: rc.ch.slice(), at: Date.now(), say: stick >= 0 ? STICKS[stick][1] : 'Flip that switch to its other end now.'}; paint();
  }
  function look() {
    const f = found, rc = radioOf(V()); if (!f || !rc) return; if (Date.now() - f.at > 20000) { found = null; text('m-msg', 'No channel moved. Try again.'); return; }
    let c = 0, far = 0; rc.ch.forEach((x, i) => { const d = Math.abs(x - f.from[i]); if (good(x) && good(f.from[i]) && d > far) { far = d; c = i + 1; } }); if (far < 300) { f.hold = 0; return; }
    if (f.c !== c || Math.abs(rc.ch[c - 1] - f.x) > 15 || !f.hold) { f.c = c; f.x = rc.ch[c - 1]; f.hold = Date.now(); return; } if (Date.now() - f.hold < 500) return; found = null;
    if (f.stick >= 0) {
      const high = f.x > f.from[c - 1], rev = (V().kind !== 'px4' && f.stick === 1) ? high : !high; // ArduPilot wants a low reading for pitch up, everything else a high one
      if (V().kind === 'copter' && f.stick === 2 && rev) { text('m-msg', 'The throttle works backwards. Reverse that channel in your transmitter.'); return; }
      assign(f.stick, c); if (px4() || V().kind === 'copter') setRev(c, rev); text('m-msg', `${STICKS[f.stick][0]} is channel ${c}.`);
    } else { set(f.key, c); text('m-msg', `That is channel ${c}.`); } draw(); paint();
  }
  function assign(i, c) { const k = stickKey(i), was = val(k), other = stickOf(c); if (other >= 0 && other !== i) set(stickKey(other), was); set(k, c); } // the other stick gets the old channel

  async function write() {
    const no = bad(); if (no) return text('m-msg', no); if (!edits.size || !free()) return; const ks = [...edits], out = ks.some(([k]) => /^(SERVO|PWM_|UAVCAN_|FRAME_)/.test(k)), v = V();
    if (out && !await ask({title: 'Change the outputs?', text: 'A motor or servo can move as soon as this is written. Take every propeller off first, and run the motor test before you fly.', yes: 'Propellers are off, write', danger: true})) return; if (!free() || v !== V()) return;
    writing = true; text('m-msg', 'Writing…'); paint(); const no2 = [];
    for (const [k, x] of ks) { if (!live() || V() !== v) break; try { const now = await setParam(k, x); if (Math.abs(now - x) > .01) no2.push(k); else { edits.delete(k); if (!px4() && /^RCMAP_|^FRAME_|^SERVO\d+_FUNCTION/.test(k)) reboot = true; } } catch { no2.push(k); } }
    writing = false; if (v !== V()) return paint(); log(`Mixers: ${ks.length - edits.size} changes written`); text('m-msg', edits.size ? `The drone did not accept ${list(no2.length ? no2 : [...edits.keys()])}.` : reboot ? 'Written. Restart the drone for this to take effect.' : 'Written to the drone.'); draw(); paint();
  }
  async function restart() { if (!await ask({title: 'Restart the drone?', text: 'The link drops for a few seconds. With a USB cable you may have to connect again.', yes: 'Restart'})) return; try { await command(246, {param1: 1}, 1); reboot = false; log('The drone is restarting'); text('m-msg', 'The drone is restarting.'); } catch (e) { text('m-msg', e.message + '.'); } paint(); }

  function paint() {
    if (!shown) return; const v = V(); if (live() && known() && !all && !loading && !failed) load(); const [n, of] = progress();
    text('m-why', !live() ? 'Connect to a drone first.' : !known() ? 'Kitewire can set up ArduPilot copters, planes and rovers, and PX4.' : v.armed ? 'The motors are armed. Land and disarm first.' : loading ? `Reading the drone’s settings${of ? `, ${n} of ${of}` : ''}…` : failed ? 'Could not read all the settings.' : !radioOf(v) && page !== 'outputs' ? 'There is no signal from your transmitter. You can still choose channels from the lists.' : ''); $('m-why').hidden = !$('m-why').textContent; $('m-again').hidden = !failed || loading;
    const ok = free() && !!all; $('m-body').classList.toggle('off', !ok); $('m-rows').inert = !ok; $('m-foot').hidden = !all; $('m-write').disabled = !ok || !edits.size; $('m-write').textContent = edits.size ? `Write ${edits.size} change${edits.size > 1 ? 's' : ''} to drone` : 'Write to drone'; $('m-undo').disabled = !edits.size || writing; $('m-boot').hidden = !reboot; $('m-boot').disabled = !ok;
    $('m-find').hidden = !found; if (found) text('m-say', found.say); $('m-rows').querySelectorAll('[data-find]').forEach(b => { b.disabled = !radioOf(v) || !!found; });
    document.querySelectorAll('[data-mix]').forEach(b => b.setAttribute('aria-selected', b.dataset.mix === page)); document.querySelectorAll('[data-about]').forEach(p => { p.hidden = p.dataset.about !== page; }); bars();
  }
  function bars() {
    const rc = live() ? radioOf(V()) : null, pwm = rc && all ? rc.ch[val(modeKey()) - 1] : 0;
    $('m-rows').querySelectorAll('[data-ch]').forEach(t => { const x = rc?.ch[t.dataset.ch - 1], b = t.lastChild; b.hidden = !good(x); if (good(x)) b.style.left = pos(x) + '%'; });
    let s = 0; if (good(pwm)) if (px4()) { const c = val(modeKey()), lo = val(`RC${c}_MIN`), hi = val(`RC${c}_MAX`), x = Math.max(-1, Math.min(1, (pwm - lo) / (hi - lo) * 2 - 1)) * (isRev(c) ? -1 : 1); s = Math.min(6, Math.floor(((x + 1.05) * 6 + 1 / 6) / 2.1 + 1 / 6) + 1); } else s = [1231, 1361, 1491, 1621, 1750].filter(l => pwm >= l).length + 1;
    $('m-rows').querySelectorAll('[data-slot]').forEach(d => d.classList.toggle('on', +d.dataset.slot === s)); $('m-rows').querySelectorAll('[data-out]').forEach(d => { const x = V().servo?.[d.dataset.out - 1]; d.textContent = x ? 'Now ' + x : ''; });
  }
  $('m-rows').onchange = e => {
    const t = e.target, d = t.dataset; if (d.k) { const i = STICKS.findIndex((_, i) => stickKey(i) === d.k); i >= 0 ? assign(i, +t.value) : set(d.k, +t.value); } else if (d.rev) setRev(+d.rev, t.checked); else if (d.of) set(d.of, t.checked ? val(d.of) | d.bit : val(d.of) & ~d.bit); else if (d.n) { const x = Math.round(+t.value); if (x >= 500 && x <= 2500) set(d.n, x); }
    text('m-msg', ''); draw(); paint(); const f = t.id ? t : $('m-rows').querySelector(d.k ? `[data-k="${d.k}"]` : d.n ? `[data-n="${d.n}"]` : d.of ? `[data-of="${d.of}"][data-bit="${d.bit}"]` : `[data-rev="${d.rev}"]`); f?.focus();
  };
  $('m-rows').onclick = e => { const b = e.target.closest('[data-find]'); if (b) { text('m-msg', ''); find(b.dataset.find); } }; $('m-nofind').onclick = () => find(null);
  document.querySelectorAll('[data-mix]').forEach(b => b.onclick = () => { page = b.dataset.mix; found = null; text('m-msg', ''); draw(); $('m-body').scrollTop = 0; paint(); });
  $('m-write').onclick = write; $('m-undo').onclick = () => { edits.clear(); text('m-msg', ''); draw(); paint(); }; $('m-boot').onclick = restart; $('m-again').onclick = () => { failed = false; paint(); };
  return {
    paint, input() { if (!shown) return; look(); bars(); }, show(s) { if (s === shown) return; shown = s; rate(s); if (!s) found = null; else if (all) draw(); paint(); },
    reset() { all = null; failed = reboot = writing = false; edits.clear(); found = null; text('m-msg', ''); $('m-warn').hidden = true; draw(); paint(); }};
};
})();
