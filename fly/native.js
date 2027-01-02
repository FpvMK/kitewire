// The part that differs per platform. NATIVE is null in a plain browser, where only the simulator can fly.
// kwDesktop comes from desktop/preload.js, KWAndroid from the Android app's MainActivity.
(() => {
const D = window.kwDesktop, A = window.KWAndroid, links = new Map(); let next = 1;
const event = (id, type, data) => { const l = links.get(id); if (!l) return; if (type === 'data') l.onData(data); else if (type === 'open') l.onOpen(); else { links.delete(id); l.onClose(data || 'The link closed.'); } };
if (!D && !A) { window.NATIVE = null; return; }
if (D) D.onLink(event);
const b64 = u => { let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const saves = [];
window.kwAndroidEvent = (id, type, data) => event(id, type, type === 'data' ? un64(data) : data);
window.kwAndroidSaved = r => saves.shift()?.(r);
window.NATIVE = {
  kind: D ? 'desktop' : 'android',
  ports: D ? () => D.ports() : async () => JSON.parse(A.ports()),
  open(cfg, h) { const id = next++; links.set(id, h); D ? D.open(id, cfg) : A.open(id, JSON.stringify(cfg));
    return {write: u => { if (links.has(id)) D ? D.write(id, u) : A.write(id, b64(u)); }, close: () => { links.delete(id); D ? D.close(id) : A.close(id); }}; },
  save: D ? (n, t) => D.save(n, t) : (n, t) => new Promise(ok => { saves.push(ok); A.save(n, t); }),
  record: D ? u => D.record(u) : null, logs: D ? () => D.logs() : null, speak: A ? t => A.speak(t) : null,
};
})();
