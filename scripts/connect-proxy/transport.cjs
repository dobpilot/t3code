const http = require("node:http");
const https = require("node:https");
const net = require("node:net");
const tls = require("node:tls");
const { once } = require("node:events");

function openSocks(proxy, host, port, done) {
  const { Socks5Client } = require("undici/lib/core/socks5-client.js");
  const socket = net.connect(Number(proxy.port || 1080), proxy.hostname);
  socket.setTimeout(10000, () => socket.destroy(new Error("SOCKS connection timeout")));
  const client = new Socks5Client(socket, {
    username: decodeURIComponent(proxy.username),
    password: decodeURIComponent(proxy.password),
  });
  const failure = (err) => socket.destroy(err);
  client.on("error", failure);
  async function establish() {
    await once(socket, "connect");
    const auth = once(client, "authenticated");
    await client.handshake();
    await auth;
    const ready = once(client, "connected");
    await client.connect(host, Number(port));
    await ready;
    socket.setTimeout(0);
    return socket;
  }
  establish().then(
    (conn) => done(null, conn),
    (err) => {
      socket.destroy();
      done(err);
    },
  );
  return socket;
}

function installCoreProxy(env) {
  http.setGlobalProxyFromEnv?.(env);
  for (const [module, raw] of [
    [http, env.HTTP_PROXY],
    [https, env.HTTPS_PROXY],
  ]) {
    if (!raw?.startsWith("socks5")) continue;
    const proxy = new URL(raw);
    const bypass = (env.NO_PROXY || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const agent = new module.Agent({ keepAlive: true });
    const direct = new module.Agent({ keepAlive: true });
    const send = agent.addRequest.bind(agent);
    agent.addRequest = (req, opts) => {
      const host = opts.hostname || opts.host;
      const local =
        host === "localhost" ||
        host === "::1" ||
        host.startsWith("127.") ||
        bypass.some(
          (item) =>
            item === "*" || host === item || host.endsWith("." + item.replace(/^\*?\./, "")),
        );
      return local ? direct.addRequest(req, opts) : send(req, opts);
    };
    agent.createConnection = (options, callback) => {
      openSocks(proxy, options.hostname || options.host, options.port, (err, socket) => {
        if (err || module === http) return callback(err, socket);
        const secure = tls.connect({ ...options, socket });
        callback(null, secure);
      });
    };
    module.globalAgent = agent;
  }
}

// T3's TCP reachability diagnostic otherwise dials the edge outside the proxy.
function checkEdge(host, port) {
  const raw =
    process.env.HTTPS_PROXY || process.env.https_proxy || process.env.T3_CONNECT_DEFAULT_PROXY;
  if (!raw) return net.connect({ host, port });
  const proxy = new URL(raw);
  if (proxy.protocol.startsWith("socks5")) {
    const status = new net.Socket();
    const upstream = openSocks(proxy, host, port, (err, socket) => {
      socket?.destroy();
      if (status.destroyed) return;
      if (err) status.destroy(err);
      else status.emit("connect");
    });
    status.once("close", () => upstream.destroy());
    return status;
  }
  const headers = { Host: host + ":" + port };
  if (proxy.username || proxy.password) {
    const user = decodeURIComponent(proxy.username) + ":" + decodeURIComponent(proxy.password);
    headers["Proxy-Authorization"] = "Basic " + Buffer.from(user).toString("base64");
  }
  const client = proxy.protocol === "https:" ? https : http;
  const req = client.request(proxy, {
    agent: false,
    method: "CONNECT",
    path: headers.Host,
    headers,
  });
  const status = new net.Socket();
  req.on("connect", (res, conn) => {
    conn.destroy();
    if (status.destroyed) return;
    if (res.statusCode === 200) status.emit("connect");
    else status.destroy(new Error("Proxy CONNECT failed"));
  });
  req.on("error", (err) => status.destroy(err));
  status.once("close", () => req.destroy());
  req.setTimeout(5000, () => status.emit("timeout"));
  req.end();
  return status;
}
module.exports = { installCoreProxy, checkEdge };
