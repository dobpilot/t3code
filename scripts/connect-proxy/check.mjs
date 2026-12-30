import * as NodeAssert from "node:assert/strict";
import * as NodeFS from "node:fs";
import * as NodeHttp from "node:http";
import * as NodeEvents from "node:events";
import {
  installConnectProxy,
  relayEnvironment,
  relayExecutable,
} from "./app/resources/app.asar/apps/server/dist/connect.mjs";

const proxy = NodeHttp.createServer((req, res) => res.end("ok"));
const targets = [];
proxy.on("connect", (req, socket) => {
  targets.push(req.url);
  socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
});
proxy.listen(0, "127.0.0.1");
await NodeEvents.once(proxy, "listening");
const env = { HTTPS_PROXY: "http://127.0.0.1:" + proxy.address().port };
NodeAssert.equal(relayExecutable("original", {}), "original");
NodeAssert.ok(NodeFS.existsSync(relayExecutable("original", env)));
NodeAssert.equal(relayEnvironment(env).TUNNEL_TRANSPORT_PROTOCOL, "http2");
const socks = relayEnvironment({ HTTPS_PROXY: "socks5://127.0.0.1:2080" });
NodeAssert.equal(socks.TUNNEL_TRANSPORT_PROTOCOL, "quic");
NodeAssert.equal(socks.T3_TUNNEL_SOCKS, socks.HTTPS_PROXY);
installConnectProxy(env);
try {
  await fetch("https://relay.t3.codes/", { signal: AbortSignal.timeout(4000) });
} catch (e) {
  console.log(e.cause?.message);
}
NodeAssert.deepEqual(targets, ["relay.t3.codes:443"]);
NodeAssert.equal((await fetch(env.HTTPS_PROXY, { signal: AbortSignal.timeout(3000) })).status, 200);
proxy.close();
console.log("verified proxy selection, loopback and bundled path");
