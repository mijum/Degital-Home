// Loaded before the shop (`node --import ./server/guard.mjs server.js`).
//
// The app port has to be open for the host's HTTPS proxy, which also makes it reachable for everybody
// else at http://<server address>:<port>. Whoever connects there directly can put any address into
// `X-Forwarded-For` and so get around the login limits. This refuses every connection that does not
// come from the proxy, before a single byte is read.
import { subscribe } from 'node:diagnostics_channel';
import { BlockList, isIP } from 'node:net';

const family = (address) => (isIP(address) === 6 ? 'ipv6' : 'ipv4');

const allowed = new BlockList();
allowed.addSubnet('127.0.0.0', 8);

const entries = (process.env.PROXY_ADDRESSES ?? '')
  .split(',')
  .map((entry) => entry.trim())
  .filter(Boolean);
if (entries.length === 0) {
  throw new Error('PROXY_ADDRESSES is not set. Run: node deploy/deploy.mjs check-proxy');
}
for (const entry of entries) {
  const [address, prefix] = entry.split('/');
  if (isIP(address) === 0) throw new Error(`PROXY_ADDRESSES: "${entry}" is not an address.`);
  if (prefix === undefined) allowed.addAddress(address, family(address));
  else allowed.addSubnet(address, Number(prefix), family(address));
}

const reported = new Set();

subscribe('net.server.socket', ({ socket }) => {
  const from = (socket.remoteAddress ?? '').replace(/^::ffff:/, '');
  if (isIP(from) !== 0 && allowed.check(from, family(from))) return;
  socket.destroy();
  // If the host ever changes its proxy's address, this line tells which one to add
  if (reported.size < 50 && !reported.has(from)) {
    reported.add(from);
    console.warn(`[DigitalHome:port] refused a direct connection from ${from || 'an unknown address'}`);
  }
});
