// A simulated ArduCopter reachable over UDP (sends to 127.0.0.1:14577) and TCP (port 5790). Run alone, or used by e2e.js.
require('../app/mavlink.js'); require('../app/sim.js');
const dgram = require('dgram'), net = require('net');
const HOME = [{seq: 0, frame: 0, command: 16, param1: 0, param2: 0, param3: 0, param4: 0, x: -353632620, y: 1491652370, z: 584}];
exports.start = () => {
  const s = dgram.createSocket('udp4'); const udp = new Sim(d => s.send(d, 14577, '127.0.0.1', () => {}), [...HOME]); s.on('message', m => udp.write(m));
  const socks = new Set(), tcp = new Sim(d => socks.forEach(c => c.write(d)), [...HOME]);
  const srv = net.createServer(c => { socks.add(c); c.on('data', d => tcp.write(d)); c.on('close', () => socks.delete(c)); c.on('error', () => {}); }).listen(5790, '0.0.0.0');
  return {udp, tcp, stop() { udp.close(); tcp.close(); s.close(); socks.forEach(c => c.destroy()); srv.close(); }};
};
if (require.main === module) { exports.start(); console.log('Simulated drones: UDP to 127.0.0.1:14577, TCP on 5790'); }
