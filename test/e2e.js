// Drives the real desktop app: node test/e2e.js <path to executable> [extra args]
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const {_electron} = require(require.resolve('playwright-core', {paths: [path.join(__dirname, '../desktop')]}));
const [exe, ...args] = process.argv.slice(2), out = path.join(__dirname, 'out'); fs.mkdirSync(out, {recursive: true});
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(what, f, ms = 15000) { for (const t = Date.now(); Date.now() - t < ms; await wait(150)) if (await f()) return console.log('ok  ', what); throw new Error('Timed out: ' + what); }
(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'kw-')), V = require('./vehicle').start();
  const app = await _electron.launch({executablePath: exe, args: [...args, '--user-data-dir=' + data], timeout: 60000}), p = await app.firstWindow(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  try {
    console.log(await app.evaluate(({app}) => `${app.getName()} ${app.getVersion()}, Electron ${process.versions.electron}, ${process.platform} ${process.arch}`));
    await p.waitForSelector('#h-link'); await wait(900); await p.screenshot({path: out + '/home.png'});
    await p.click('#h-sim'); await until('simulator flies', async () => /Simulator/.test(await p.textContent('#linktext'))); await wait(9000); await p.screenshot({path: out + '/sim.png'}); await p.click('#brand'); await wait(800);
    const ports = await p.evaluate(() => NATIVE.ports()); assert(Array.isArray(ports)); console.log('ok   serial driver loads, ports:', JSON.stringify(ports));
    const link = async (m, f) => { if (!await p.isVisible('#dlg-link')) await p.click('#link'); await p.check('#m-' + m); await f(); await p.click('#l-go'); };
    await p.click('#h-link'); await p.check('#m-udplisten'); await p.fill('#l-num', '14577'); await p.click('#l-go');
    await until('UDP listen finds the drone', async () => /UDP 14577/.test(await p.textContent('#linktext')) && !await p.isVisible('#dlg-link'));
    await p.click('#a-takeoff'); await p.fill('#k-n', '15'); await p.click('#k-y'); await until('takes off over UDP', () => V.udp.armed && V.udp.z > 12, 20000);
    await p.click('#t-plan'); const box = await p.locator('#map').boundingBox(); for (const [x, y] of [[.7, .35], [.8, .6]]) await p.mouse.click(box.x + box.width * x, box.y + box.height * y); await p.click('#p-write'); await until('mission written', () => V.udp.items.length === 3);
    await p.click('#t-fly'); await p.click('#a-start'); await p.click('#k-y'); await until('mission starts', () => V.udp.mode === 3); await wait(2500); await p.screenshot({path: out + '/fly.png'}); for (const t of ['quick', 'status']) { await p.click('#s-' + t); await wait(400); await p.screenshot({path: out + `/fly-${t}.png`}); } await p.click('#t-plan'); await wait(2000); await p.screenshot({path: out + '/plan.png'}); await p.click('#t-msgs'); await wait(1200); await p.screenshot({path: out + '/messages.png'}); await p.click('#t-fly'); await p.click('#s-acts');
    await p.click('#a-rtl'); await until('returns home', () => V.udp.mode === 6);
    await link('tcp', async () => { await p.fill('#l-host', '127.0.0.1'); await p.fill('#l-num', '5790'); });
    await until('TCP finds the drone', async () => /TCP 127/.test(await p.textContent('#linktext')) && !await p.isVisible('#dlg-link'));
    await p.click('#t-params'); await p.click('#q-load'); await until('parameters load', async () => /131 parameters/.test(await p.textContent('#q-info'))); await p.screenshot({path: out + '/settings.png'});
    await link('tcp', async () => { await p.fill('#l-num', '5999'); }); await until('refused link explained', async () => /Nothing answered/.test(await p.textContent('#l-err')));
    await link('serial', async () => { await p.fill('#l-port', process.platform === 'win32' ? 'COM99' : '/dev/ttyUSB99'); });
    await until('missing port explained', async () => /was not found/.test(await p.textContent('#l-err')));
    if (process.env.KW_SERIAL) { await p.fill('#l-port', process.env.KW_SERIAL); await p.click('#l-go'); await until('serial finds the drone', async () => /ttyUSB|pts|at 57600/.test(await p.textContent('#linktext')) && !await p.isVisible('#dlg-link')); }
    if (await p.isVisible('#dlg-link')) await p.click('#l-x');
    if (!process.env.KW_SERIAL) { // the bar connects to a found port at once
      const port = process.platform === 'win32' ? 'COM98' : '/dev/ttyUSB98'; await p.evaluate(x => { NATIVE.ports = async () => [{path: x, label: x}]; }, port);
      await until('bar lists the found port', () => p.evaluate(x => [...document.querySelector('#c-what').options].some(o => o.value === 'port:' + x), port)); await p.selectOption('#c-what', 'port:' + port); await p.selectOption('#c-baud', '115200'); await p.click('#t-fly'); await p.screenshot({path: out + '/bar.png'});
      await p.click('#link'); await until('bar connects to it', async () => new RegExp(port + ' was not found').test(await p.textContent('#toast')) && !await p.isVisible('#dlg-link'));
    }
    assert.deepStrictEqual(errs, []); console.log('PASS');
  } catch (e) { console.error('FAIL', e.message, errs); await p.screenshot({path: out + '/fail.png'}).catch(() => {}); process.exitCode = 1; }
  await app.close().catch(() => {}); V.stop(); setTimeout(() => process.exit(), 500);
})();
