// Small MAVLink 1/2 codec. Fields are in wire order; fields after "|" are MAVLink 2 extensions (read, never sent).
// Types: b/B int8, h/H int16, i/I int32, Q uint64, f float, cN text of N bytes, X4 = array of 4.
(() => {
const DEFS = {
  0:['HEARTBEAT',50,'I custom_mode,B type,B autopilot,B base_mode,B system_status,B mavlink_version'],
  1:['SYS_STATUS',124,'I present,I enabled,I health,H load,H voltage_battery,h current_battery,H drop_rate_comm,H errors_comm,H errors_count1,H errors_count2,H errors_count3,H errors_count4,b battery_remaining'],
  11:['SET_MODE',89,'I custom_mode,B target_system,B base_mode'],
  20:['PARAM_REQUEST_READ',214,'h param_index,B target_system,B target_component,c16 param_id'],
  21:['PARAM_REQUEST_LIST',159,'B target_system,B target_component'],
  22:['PARAM_VALUE',220,'f param_value,H param_count,H param_index,c16 param_id,B param_type'],
  23:['PARAM_SET',168,'f param_value,B target_system,B target_component,c16 param_id,B param_type'],
  24:['GPS_RAW_INT',24,'Q time_usec,i lat,i lon,i alt,H eph,H epv,H vel,H cog,B fix_type,B satellites_visible'],
  27:['RAW_IMU',144,'Q time_usec,h xacc,h yacc,h zacc,h xgyro,h ygyro,h zgyro,h xmag,h ymag,h zmag'],
  30:['ATTITUDE',39,'I time_boot_ms,f roll,f pitch,f yaw,f rollspeed,f pitchspeed,f yawspeed'],
  33:['GLOBAL_POSITION_INT',104,'I time_boot_ms,i lat,i lon,i alt,i relative_alt,h vx,h vy,h vz,H hdg'],
  36:['SERVO_OUTPUT_RAW',222,'I time_usec,'+Array.from({length:8},(_,i)=>`H servo${i+1}_raw`)+',B port|'+Array.from({length:8},(_,i)=>`H servo${i+9}_raw`)],
  39:['MISSION_ITEM',254,'f param1,f param2,f param3,f param4,f x,f y,f z,H seq,H command,B target_system,B target_component,B frame,B current,B autocontinue|B mission_type'],
  40:['MISSION_REQUEST',230,'H seq,B target_system,B target_component|B mission_type'],
  41:['MISSION_SET_CURRENT',28,'H seq,B target_system,B target_component'],
  42:['MISSION_CURRENT',28,'H seq'],
  43:['MISSION_REQUEST_LIST',132,'B target_system,B target_component|B mission_type'],
  44:['MISSION_COUNT',221,'H count,B target_system,B target_component|B mission_type'],
  45:['MISSION_CLEAR_ALL',232,'B target_system,B target_component|B mission_type'],
  46:['MISSION_ITEM_REACHED',11,'H seq'],
  47:['MISSION_ACK',153,'B target_system,B target_component,B type|B mission_type'],
  51:['MISSION_REQUEST_INT',196,'H seq,B target_system,B target_component|B mission_type'],
  62:['NAV_CONTROLLER_OUTPUT',183,'f nav_roll,f nav_pitch,f alt_error,f aspd_error,f xtrack_error,h nav_bearing,h target_bearing,H wp_dist'],
  65:['RC_CHANNELS',118,'I time_boot_ms,'+Array.from({length:18},(_,i)=>`H chan${i+1}_raw`)+',B chancount,B rssi'],
  66:['REQUEST_DATA_STREAM',148,'H req_message_rate,B target_system,B target_component,B req_stream_id,B start_stop'],
  73:['MISSION_ITEM_INT',38,'f param1,f param2,f param3,f param4,i x,i y,f z,H seq,H command,B target_system,B target_component,B frame,B current,B autocontinue|B mission_type'],
  74:['VFR_HUD',20,'f airspeed,f groundspeed,f alt,f climb,h heading,H throttle'],
  75:['COMMAND_INT',158,'f param1,f param2,f param3,f param4,i x,i y,f z,H command,B target_system,B target_component,B frame,B current,B autocontinue'],
  76:['COMMAND_LONG',152,'f param1,f param2,f param3,f param4,f param5,f param6,f param7,H command,B target_system,B target_component,B confirmation'],
  77:['COMMAND_ACK',143,'H command,B result'],
  105:['HIGHRES_IMU',93,'Q time_usec,f xacc,f yacc,f zacc,f xgyro,f ygyro,f zgyro,f xmag,f ymag,f zmag,f abs_pressure,f diff_pressure,f pressure_alt,f temperature,H fields_updated'],
  109:['RADIO_STATUS',185,'H rxerrors,H fixed,B rssi,B remrssi,B txbuf,B noise,B remnoise'],
  191:['MAG_CAL_PROGRESS',92,'f direction_x,f direction_y,f direction_z,B compass_id,B cal_mask,B cal_status,B attempt,B completion_pct,B10 completion_mask'],
  192:['MAG_CAL_REPORT',36,'f fitness,f ofs_x,f ofs_y,f ofs_z,f diag_x,f diag_y,f diag_z,f offdiag_x,f offdiag_y,f offdiag_z,B compass_id,B cal_mask,B cal_status,B autosaved'],
  193:['EKF_STATUS_REPORT',71,'f velocity_variance,f pos_horiz_variance,f pos_vert_variance,f compass_variance,f terrain_alt_variance,H flags'],
  241:['VIBRATION',90,'Q time_usec,f vibration_x,f vibration_y,f vibration_z,I clipping_0,I clipping_1,I clipping_2'],
  242:['HOME_POSITION',104,'i latitude,i longitude,i altitude,f x,f y,f z,f4 q,f approach_x,f approach_y,f approach_z'],
  245:['EXTENDED_SYS_STATE',130,'B vtol_state,B landed_state'],
  253:['STATUSTEXT',83,'B severity,c50 text|H id,B chunk_seq'],
};
const SIZE = {b:1,B:1,h:2,H:2,i:4,I:4,f:4,Q:8,c:1};
const BY_ID = {}, BY_NAME = {};
for (const id in DEFS) {
  const [name, extra, spec] = DEFS[id];
  const [base, ext=''] = spec.split('|');
  let off = 0;
  const parse = (s, x) => s ? s.split(',').map(t => {
    const [ty, n] = t.split(' '), len = +ty.slice(1) || 1, f = {t: ty[0], n, len, off, x, arr: ty.length > 1 && ty[0] !== 'c'};
    off += SIZE[f.t] * len; return f;
  }) : [];
  const f1 = parse(base, false), size = off, f2 = parse(ext, true);
  BY_ID[id] = BY_NAME[name] = {id: +id, name, extra, size, full: off, fields: f1.concat(f2)};
}
const crcByte = (c, b) => { let t = (b ^ (c & 255)) & 255; t ^= (t << 4) & 255; return ((c >> 8) ^ (t << 8) ^ (t << 3) ^ (t >> 4)) & 0xffff; };
const crc = (buf, a, z, extra) => { let c = 0xffff; for (let i = a; i < z; i++) c = crcByte(c, buf[i]); return crcByte(c, extra); };
const GET = {b:(d,o)=>d.getInt8(o),B:(d,o)=>d.getUint8(o),h:(d,o)=>d.getInt16(o,true),H:(d,o)=>d.getUint16(o,true),i:(d,o)=>d.getInt32(o,true),I:(d,o)=>d.getUint32(o,true),f:(d,o)=>d.getFloat32(o,true),Q:(d,o)=>Number(d.getBigUint64(o,true))};
const SET = {b:(d,o,v)=>d.setInt8(o,v),B:(d,o,v)=>d.setUint8(o,v),h:(d,o,v)=>d.setInt16(o,v,true),H:(d,o,v)=>d.setUint16(o,v,true),i:(d,o,v)=>d.setInt32(o,v,true),I:(d,o,v)=>d.setUint32(o,v,true),f:(d,o,v)=>d.setFloat32(o,v,true),Q:(d,o,v)=>d.setBigUint64(o,BigInt(Math.floor(v)),true)};

const txSeq = {};
function encode(name, v, {sys = 255, comp = 190, v2 = true} = {}) {
  const m = BY_NAME[name], p = new Uint8Array(m.size), d = new DataView(p.buffer);
  for (const f of m.fields) {
    if (f.x) break;
    const val = v[f.n] ?? 0;
    if (f.t === 'c') { for (let i = 0; i < Math.min(f.len, val.length); i++) p[f.off + i] = val.charCodeAt(i); }
    else if (f.arr) { for (let i = 0; i < f.len; i++) SET[f.t](d, f.off + i * SIZE[f.t], val[i] ?? 0); }
    else if (val instanceof Uint8Array) p.set(val, f.off); // from paramToWire
    else SET[f.t](d, f.off, val);
  }
  let n = m.size;
  if (v2) while (n > 1 && !p[n - 1]) n--;
  const seq = txSeq[sys] = ((txSeq[sys] ?? -1) + 1) & 255, h = v2 ? 10 : 6, out = new Uint8Array(h + n + 2);
  out.set(v2 ? [0xFD, n, 0, 0, seq, sys, comp, m.id & 255, m.id >> 8 & 255, m.id >> 16] : [0xFE, n, seq, sys, comp, m.id]);
  out.set(p.subarray(0, n), h);
  const c = crc(out, 1, h + n, m.extra);
  out[h + n] = c & 255; out[h + n + 1] = c >> 8;
  return out;
}

class Parser {
  constructor(onMsg) { this.onMsg = onMsg; this.buf = new Uint8Array(0); this.bad = 0; this.v2 = false; }
  push(chunk) {
    let b = this.buf.length ? new Uint8Array(this.buf.length + chunk.length) : chunk;
    if (this.buf.length) { b.set(this.buf); b.set(chunk, this.buf.length); }
    let i = 0;
    while (i < b.length) {
      const v2 = b[i] === 0xFD;
      if (!v2 && b[i] !== 0xFE) { i++; continue; }
      const h = v2 ? 10 : 6;
      if (i + h > b.length) break;
      const n = b[i + 1], end = i + h + n + 2 + (v2 && b[i + 2] & 1 ? 13 : 0);
      if (v2 && b[i + 2] & ~1) { i++; continue; }
      if (end > b.length) break;
      const id = v2 ? b[i + 7] | b[i + 8] << 8 | b[i + 9] << 16 : b[i + 5];
      const o = v2 ? 4 : 2, meta = {id, seq: b[i + o], sys: b[i + o + 1], comp: b[i + o + 2], v2};
      const m = BY_ID[id];
      if (m) {
        if (crc(b, i + 1, i + h + n, m.extra) !== (b[i + h + n] | b[i + h + n + 1] << 8)) { this.bad++; i++; continue; }
        const p = new Uint8Array(Math.max(m.full, n)); p.set(b.subarray(i + h, i + h + n));
        const d = new DataView(p.buffer), v = {};
        for (const f of m.fields) {
          if (f.t === 'c') { let s = ''; for (let k = 0; k < f.len && p[f.off + k]; k++) s += String.fromCharCode(p[f.off + k]); v[f.n] = s; }
          else if (f.arr) v[f.n] = Array.from({length: f.len}, (_, k) => GET[f.t](d, f.off + k * SIZE[f.t]));
          else v[f.n] = GET[f.t](d, f.off);
        }
        if (id === 22 || id === 23) v.raw = p.slice(0, 4); // see paramFromWire
        this.v2 ||= v2;
        this.onMsg(m.name, v, meta);
      } else this.onMsg('MSG_' + id, null, meta);
      i = end;
    }
    this.buf = b.slice(i);
  }
}

// PX4 sends integer parameters as raw bytes inside the float; ArduPilot sends them as plain numbers.
// Those bytes must never become a JavaScript number on the way: -1 looks like "not a number", and Chromium changes its bytes.
const INT_T = {1:'B',2:'b',3:'H',4:'h',5:'I',6:'i'};
const paramFromWire = (v, px4) => px4 && INT_T[v.param_type] ? GET[INT_T[v.param_type]](new DataView(v.raw.buffer), 0) : v.param_value;
const paramToWire = (v, type, px4) => { if (!px4 || !INT_T[type]) return v; const raw = new Uint8Array(4); SET[INT_T[type]](new DataView(raw.buffer), 0, v); return raw; };

globalThis.MAV = {BY_ID, encode, Parser, BY_NAME, paramFromWire, paramToWire};
})();
