// Drives the debug APK on an emulator or phone with adb. The simulated drone runs on this computer (10.0.2.2 from the emulator).
const path = require('path'), fs = require('fs');
const {_android} = require(require.resolve('playwright-core', {paths: [path.join(__dirname, '../desktop')]}));
const wait = ms => new Promise(r => setTimeout(r, ms)), out = path.join(__dirname, 'out'); fs.mkdirSync(out, {recursive: true});
async function until(what, f, ms = 40000) { for (const t = Date.now(); Date.now() - t < ms; await wait(300)) if (await f()) return console.log('ok  ', what); throw new Error('Timed out: ' + what); }
(async () => {
  const V = require('./vehicle').start(), [d] = await _android.devices(); if (!d) throw new Error('No device'); d.setDefaultTimeout(60000);
  try {
    await d.shell('am start -n io.github.fpvmk.kitewire/.MainActivity'); const w = await d.webView({pkg: 'io.github.fpvmk.kitewire'}), p = await w.page(); p.setDefaultTimeout(60000);
    await p.waitForSelector('#h-link'); await wait(3000); await d.screenshot({path: out + '/android-home.png'});
    console.log('ok   USB driver answers:', JSON.stringify(await p.evaluate(() => NATIVE.ports())));
    const tap = s => p.evaluate(s => document.querySelector(s).click(), s), set = (s, v) => p.evaluate(([s, v]) => { document.querySelector(s).value = v; }, [s, v]), text = s => p.evaluate(s => document.querySelector(s).textContent, s);
    await tap('#h-link'); await tap('#m-tcp'); await set('#l-host', '10.0.2.2'); await set('#l-num', '5790'); await tap('#l-go');
    await until('TCP finds the drone', async () => /TCP 10/.test(await text('#linktext')));
    await tap('#a-takeoff'); await set('#k-n', '15'); await tap('#k-y'); await until('takes off', () => V.tcp.armed && V.tcp.z > 12); await wait(2500); await d.screenshot({path: out + '/android-fly.png'});
    await tap('#a-rtl'); await until('returns home', () => V.tcp.mode === 6); console.log('PASS');
  } catch (e) { console.error('FAIL', e.message); await d.screenshot({path: out + '/android-fail.png'}).catch(() => {}); process.exitCode = 1; }
  await d.close().catch(() => {}); V.stop(); setTimeout(() => process.exit(), 500);
})();
