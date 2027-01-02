// Drives the debug APK on an emulator or phone with adb. The simulated drone runs on this computer (10.0.2.2 from the emulator).
const path = require('path'), fs = require('fs'), {execFileSync} = require('child_process');
const wait = ms => new Promise(r => setTimeout(r, ms)), out = path.join(__dirname, 'out'); fs.mkdirSync(out, {recursive: true});
const adb = (...a) => execFileSync('adb', a, {timeout: 60000, maxBuffer: 5e7}), shot = n => fs.writeFileSync(path.join(out, n), adb('exec-out', 'screencap', '-p'));
async function until(what, f, ms = 60000) { for (const t = Date.now(); Date.now() - t < ms; await wait(400)) if (await f()) return console.log('ok  ', what); throw new Error('Timed out: ' + what); }
async function page() { // DevTools connection to the app's WebView
  const pid = String(adb('shell', 'pidof', 'io.github.fpvmk.kitewire')).trim(); adb('forward', 'tcp:9333', 'localabstract:webview_devtools_remote_' + pid);
  const [t] = await (await fetch('http://127.0.0.1:9333/json', {signal: AbortSignal.timeout(5000)})).json(), ws = new WebSocket(t.webSocketDebuggerUrl.replace(/localhost(:\d+)?|127\.0\.0\.1(:\d+)?/, '127.0.0.1:9333')), w = new Map(); let n = 0;
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('No DevTools')); });
  ws.onmessage = m => { const d = JSON.parse(m.data); w.get(d.id)?.(d); w.delete(d.id); };
  return (f, a) => new Promise((ok, no) => { const id = ++n; setTimeout(() => no(new Error('Page did not answer')), 20000).unref(); w.set(id, d => d.result?.exceptionDetails ? no(new Error(d.result.exceptionDetails.exception?.description)) : ok(d.result.result.value)); ws.send(JSON.stringify({id, method: 'Runtime.evaluate', params: {expression: `(${f})(${JSON.stringify(a ?? null)})`, awaitPromise: true, returnByValue: true}})); });
}
(async () => {
  const V = require('./vehicle').start();
  try {
    // A brand-new emulator sends every app to the background once, when its own first-time setup ends.
    adb('shell', 'settings', 'put', 'global', 'device_provisioned', '1'); adb('shell', 'settings', 'put', 'secure', 'user_setup_complete', '1'); if (process.env.CI) await wait(90000);
    adb('shell', 'am', 'start', '-n', 'io.github.fpvmk.kitewire/.MainActivity'); let ev, last; await until('app opens', async () => { try { try { adb('shell', 'pidof', 'io.github.fpvmk.kitewire'); } catch { adb('shell', 'am', 'start', '-n', 'io.github.fpvmk.kitewire/.MainActivity'); await wait(5000); } ev = await page(); last = await ev(() => location.href + ' ' + document.readyState + ' native ' + !!window.NATIVE + ' ' + !!document.querySelector('#h-link')); return /native true true/.test(last); } catch (e) { last = e.message + ' ' + (e.cause || ''); return false; } }, 150000).catch(e => { throw new Error(e.message + ', last: ' + last); });
    await wait(3000); shot('android-home.png'); console.log('ok   USB driver answers:', JSON.stringify(await ev(() => NATIVE.ports())));
    const tap = s => ev(s => { document.querySelector(s).click(); }, s), set = (s, v) => ev(([s, v]) => { document.querySelector(s).value = v; }, [s, v]), text = s => ev(s => document.querySelector(s).textContent, s);
    await tap('#h-link'); await tap('#m-tcp'); await set('#l-host', '10.0.2.2'); await set('#l-num', '5790'); await tap('#l-go');
    await until('TCP finds the drone', async () => /TCP 10/.test(await text('#linktext'))).catch(async e => { throw new Error(`${e.message}, link: ${await text('#linktext')}, dialog: ${await text('#l-err')}, log: ${await text('#log')}`); });
    await tap('#t-cal'); await tap('[data-cal=gyro]'); await wait(600); await tap('#x-start'); await until('gyro calibrates', async () => /Finished/.test(await text('#x-msg'))); await tap('[data-cal=motor]'); await until('motor layout read', async () => /back right/.test(await text('#x-motors'))); await tap('#x-props'); await wait(400); await tap('#x-motors button'); await until('motor spins', () => V.tcp.spin?.seq === 1); shot('android-motors.png'); await until('motor stops', () => !V.tcp.spin); await wait(1500); await tap('#t-fly');
    await tap('#a-takeoff'); await set('#k-n', '15'); await tap('#k-y'); await until('takes off', () => V.tcp.armed && V.tcp.z > 12); await wait(2500); shot('android-fly.png');
    await tap('#a-rtl'); await until('returns home', () => V.tcp.mode === 6); console.log('PASS');
  } catch (e) { console.error('FAIL', e.message); try { shot('android-fail.png'); console.log('CRASH LOG\n' + String(adb('logcat', '-b', 'all', '-d')).split('\n').filter(l => / F DEBUG| F libc|FATAL|AndroidRuntime|Abort|chromium|lowmemory|lmkd|am_kill|am_proc_died/.test(l) && !/crashpad/.test(l)).slice(-70).join('\n')); console.log(String(adb('logcat', '-d', '-t', '4000')).split('\n').filter(l => /kitewire|chromium|AndroidRuntime|WebView/i.test(l)).slice(-40).join('\n')); } catch {} process.exitCode = 1; }
  V.stop(); setTimeout(() => process.exit(), 500);
})();
