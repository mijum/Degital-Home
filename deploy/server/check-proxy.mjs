// Runs on the server for a moment, in place of the shop, and reports how requests arrive: from which
// address, and with which proxy headers. Only requests with the secret path are reported.
// Started by `node deploy/deploy.mjs check-proxy`.
import http from 'node:http';

const [port, token] = process.argv.slice(2);
const HEADERS = ['host', 'x-forwarded-for', 'x-real-ip', 'cf-connecting-ip', 'x-forwarded-host', 'x-forwarded-proto'];

const server = http.createServer((req, res) => {
  const [, secret, kind] = (req.url ?? '').split('/');
  if (secret !== token) {
    res.writeHead(404).end();
    return;
  }
  if (kind === 'end') {
    res.end('ok');
    server.close(() => process.exit(0));
    server.closeAllConnections();
    return;
  }
  const seen = {
    kind,
    remote: (req.socket.remoteAddress ?? '').replace(/^::ffff:/, ''),
    headers: Object.fromEntries(HEADERS.map((name) => [name, req.headers[name] ?? null])),
  };
  console.log(`REPORT ${JSON.stringify(seen)}`);
  res.setHeader('Connection', 'close');
  res.end(token);
});
server.listen(Number(port), '0.0.0.0', () => console.log('READY'));
setTimeout(() => process.exit(0), 60_000);
