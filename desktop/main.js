// Kitewire desktop shell: window, drone links (serial, UDP, TCP), map tile cache and flight logs.
const {app, BrowserWindow, Menu, dialog, ipcMain, net: enet, powerSaveBlocker, protocol, shell} = require('electron');
const fs = require('fs'), path = require('path'), dgram = require('dgram'), net = require('net');
const WEB = path.join(__dirname, 'web'), UA = `Kitewire/${app.getVersion()} (+https://github.com/FpvMK/kitewire)`;
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain'};
let win = null, link = null, awake = null;

protocol.registerSchemesAsPrivileged([{scheme: 'kitewire', privileges: {standard: true, secure: true, supportFetchAPI: true}}]);
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
process.on('uncaughtException', e => { console.error(e); if (link) end(link, e.message); });

// ---------- map tiles, kept on disk for 30 days and used as they are when offline ----------
const TILE = {osm: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`, sat: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`};
async function tile(k, z, x, y) {
  const file = path.join(app.getPath('userData'), 'tiles', k, z, x, y), st = await fs.promises.stat(file).catch(() => null);
  let body = null;
  if (!st || Date.now() - st.mtimeMs > 30 * 864e5) {
    try { const r = await enet.fetch(TILE[k](z, x, y), {headers: {'User-Agent': UA}, signal: AbortSignal.timeout(15000)});
      if (r.ok && /^image\//.test(r.headers.get('content-type') || '')) { body = Buffer.from(await r.arrayBuffer()); await fs.promises.mkdir(path.dirname(file), {recursive: true}); await fs.promises.writeFile(file, body); } } catch {}
  }
  if (!body && st) body = await fs.promises.readFile(file).catch(() => null);
  return body ? new Response(body, {headers: {'content-type': body[0] === 0xFF ? 'image/jpeg' : 'image/png'}}) : new Response('', {status: 404});
}
async function serve(req) {
  const p = decodeURIComponent(new URL(req.url).pathname), t = p.match(/^\/tiles\/(osm|sat)\/(\d{1,2})\/(\d{1,8})\/(\d{1,8})$/);
  if (t) return tile(...t.slice(1));
  const file = path.normalize(path.join(WEB, p === '/' ? 'index.html' : p));
  if (!file.startsWith(WEB + path.sep)) return new Response('', {status: 403});
  try { return new Response(await fs.promises.readFile(file), {headers: {'content-type': TYPES[path.extname(file)] || 'application/octet-stream'}}); } catch { return new Response('', {status: 404}); }
}

// ---------- drone link ----------
const tell = (l, type, data) => { if (win && !win.isDestroyed()) win.webContents.send('link', l.id, type, data); };
function stop(l) { if (!l || l.dead) return; l.dead = true; try { l.stop?.(); } catch {} if (link === l) link = null; endLog(); if (awake != null) { powerSaveBlocker.stop(awake); awake = null; } }
function end(l, why) { if (l.dead) return; stop(l); tell(l, 'close', why); }
function ready(l) { if (l.dead) return; awake = powerSaveBlocker.start('prevent-display-sleep'); tell(l, 'open'); }
const portNum = n => Number.isInteger(n) && n > 0 && n < 65536, hostOk = h => typeof h === 'string' && /^[A-Za-z0-9][\w.-]*$/.test(h);
ipcMain.on('open', (_e, id, c) => {
  stop(link); const l = link = {id}, data = d => { if (!l.dead) tell(l, 'data', new Uint8Array(d)); };
  if (c.mode === 'serial') {
    if (typeof c.a !== 'string' || !/^(COM\d+|\/dev\/[\w.\-/]+)$/i.test(c.a) || !Number.isInteger(c.b)) return end(l, 'That is not a serial port.');
    const {SerialPort} = require('serialport'), p = new SerialPort({path: c.a, baudRate: c.b, autoOpen: false});
    l.write = b => p.write(b); l.stop = () => p.isOpen && p.close(() => {});
    p.on('data', data); p.on('error', e => end(l, e.message)); p.on('close', () => end(l, 'The serial device was unplugged.'));
    p.open(e => { if (e) return end(l, e.message); if (l.dead) return p.close(() => {}); p.set({dtr: true, rts: true}, () => {}); ready(l); });
  } else if (c.mode === 'udplisten' || c.mode === 'udpout') {
    const out = c.mode === 'udpout'; if (out ? !hostOk(c.a) || !portNum(c.b) : !portNum(c.a)) return end(l, 'That address is not valid.');
    const s = dgram.createSocket({type: 'udp4', reuseAddr: false}); let peer = out ? {address: c.a, port: c.b} : null;
    s.on('message', (d, from) => { if (!out) peer = from; data(d); }); s.on('error', e => { if (!['ECONNRESET', 'ECONNREFUSED'].includes(e.code)) end(l, e.message); });
    l.write = b => { if (peer) s.send(b, peer.port, peer.address, e => { if (e && ['ENOTFOUND', 'EAI_AGAIN'].includes(e.code)) end(l, e.message); }); }; l.stop = () => s.close(); s.bind(out ? 0 : c.a, () => ready(l));
  } else if (c.mode === 'tcp') {
    if (!hostOk(c.a) || !portNum(c.b)) return end(l, 'That address is not valid.');
    const s = net.connect(c.b, c.a), t = setTimeout(() => { s.destroy(); end(l, `No answer from ${c.a}:${c.b}.`); }, 8000);
    s.setNoDelay(true); s.on('connect', () => { clearTimeout(t); ready(l); }); s.on('data', data); s.on('error', e => { clearTimeout(t); end(l, e.message); }); s.on('close', () => { clearTimeout(t); end(l, 'The other side closed the connection.'); });
    l.write = b => s.write(b); l.stop = () => s.destroy();
  } else end(l, 'Unknown link type.');
});
ipcMain.on('write', (_e, id, b) => { if (link?.id === id && b instanceof Uint8Array) try { link.write(Buffer.from(b)); } catch (e) { end(link, e.message); } });
ipcMain.on('close', (_e, id) => { if (link?.id === id) stop(link); });
ipcMain.handle('ports', async () => {
  const list = await require('serialport').SerialPort.list().catch(async e => {
    if (process.platform !== 'linux') throw e; // no udevadm here: read /dev instead
    return (await fs.promises.readdir('/dev')).map(n => ({path: '/dev/' + n}));
  });
  return list.filter(p => process.platform !== 'linux' || /tty(USB|ACM|AMA)/.test(p.path)).map(p => ({path: p.path, label: p.friendlyName || [p.path.replace('/dev/', ''), p.manufacturer].filter(Boolean).join(', ')}));
});

// ---------- flight logs in .tlog format: 8-byte microsecond time, then the MAVLink packet ----------
let log = null, rest = Buffer.alloc(0);
const logDir = () => path.join(app.getPath('documents'), 'Kitewire logs');
function endLog() { log?.end(); log = null; rest = Buffer.alloc(0); }
ipcMain.on('record', (_e, b) => {
  if (!link || !(b instanceof Uint8Array)) return;
  rest = Buffer.concat([rest, b]); let i = 0; const out = [];
  while (i < rest.length) {
    const v2 = rest[i] === 0xFD; if (!v2 && rest[i] !== 0xFE) { i++; continue; }
    if (rest.length - i < 3) break; const n = rest[i + 1] + (v2 ? 12 + (rest[i + 2] & 1 ? 13 : 0) : 8); if (rest.length - i < n) break;
    const t = Buffer.alloc(8); t.writeBigUInt64BE(BigInt(Date.now()) * 1000n); out.push(t, rest.subarray(i, i + n)); i += n;
  }
  rest = Buffer.from(rest.subarray(i)); if (!out.length) return;
  if (!log) { try { fs.mkdirSync(logDir(), {recursive: true}); } catch { return; } const d = new Date(), z = n => String(n).padStart(2, '0'); log = fs.createWriteStream(path.join(logDir(), `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}-${z(d.getMinutes())}-${z(d.getSeconds())}.tlog`)); log.on('error', () => {}); }
  log.write(Buffer.concat(out));
});
ipcMain.on('logs', () => { try { fs.mkdirSync(logDir(), {recursive: true}); } catch {} shell.openPath(logDir()); });
ipcMain.handle('save', async (_e, name, text) => {
  const r = await dialog.showSaveDialog(win, {defaultPath: path.join(app.getPath('documents'), path.basename(String(name)))});
  if (r.canceled) return null; await fs.promises.writeFile(r.filePath, String(text)); return r.filePath;
});

// ---------- window ----------
const boundsFile = () => path.join(app.getPath('userData'), 'window.json');
app.whenReady().then(() => {
  protocol.handle('kitewire', serve); Menu.setApplicationMenu(null);
  let b = {}; try { b = JSON.parse(fs.readFileSync(boundsFile(), 'utf8')); } catch {}
  win = new BrowserWindow({width: b.width || 1320, height: b.height || 860, minWidth: 380, minHeight: 480, backgroundColor: '#1e1e1e', title: 'Kitewire', icon: path.join(WEB, 'icon-512.png'), webPreferences: {preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false}});
  if (b.max) win.maximize();
  win.on('close', () => { try { fs.writeFileSync(boundsFile(), JSON.stringify({...win.getNormalBounds(), max: win.isMaximized()})); } catch {} stop(link); });
  win.webContents.session.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  win.webContents.setWindowOpenHandler(({url}) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return {action: 'deny'}; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('kitewire://app/')) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  win.webContents.on('before-input-event', (_e, i) => { if (i.type !== 'keyDown') return; if (i.key === 'F11') win.setFullScreen(!win.isFullScreen()); if (i.key === 'F12') win.webContents.toggleDevTools(); });
  win.loadURL('kitewire://app/');
});
app.on('window-all-closed', () => app.quit());
