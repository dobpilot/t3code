function installDesktopProxy(env) {
  const raw =
    env.HTTPS_PROXY ||
    env.https_proxy ||
    env.HTTP_PROXY ||
    env.http_proxy ||
    env.ALL_PROXY ||
    env.all_proxy ||
    env.T3_CONNECT_DEFAULT_PROXY;
  if (!raw) return;
  const proxy = new URL(raw.includes("://") ? raw : "http://" + raw);
  const schemes = {
    "http:": ["PROXY", 80],
    "https:": ["HTTPS", 443],
    "socks5:": ["SOCKS5", 1080],
    "socks5h:": ["SOCKS5", 1080],
  };
  if (!schemes[proxy.protocol]) throw new Error("Unsupported T3 Connect proxy protocol");
  const [type, port] = schemes[proxy.protocol];
  const route = type + " " + proxy.hostname + ":" + (proxy.port || port);
  const { app, session } = require("electron");
  const bypass = env.NO_PROXY || env.no_proxy || "";
  const rules = [
    "localhost",
    "*.localhost",
    "127.0.0.0/8",
    "[::1]",
    "10.0.0.0/8",
    "172.16.0.0/12",
    "192.168.0.0/16",
    "169.254.0.0/16",
    "[fc00::]/7",
    "[fe80::]/10",
    ...bypass
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  ];
  const proxyRules =
    proxy.protocol.replace("socks5h:", "socks5:") +
    "//" +
    proxy.hostname +
    ":" +
    (proxy.port || port);
  const proxyBypassRules = rules.join(";");
  app.commandLine.appendSwitch("proxy-server", proxyRules);
  app.commandLine.appendSwitch("proxy-bypass-list", proxyBypassRules);
  const relay = new URL(env.T3CODE_RELAY_URL || "https://relay.t3.codes");
  const install = require(process.resourcesPath + "/app.asar/apps/server/dist/transport.cjs");
  install.installCoreProxy({ ...env, HTTP_PROXY: env.HTTP_PROXY || raw, HTTPS_PROXY: raw });
  const u = require(process.resourcesPath + "/app.asar/node_modules/undici");
  u.setGlobalDispatcher(
    new u.EnvHttpProxyAgent({
      httpProxy: env.HTTP_PROXY || raw,
      httpsProxy: raw,
      noProxy: bypass,
      allowH2: false,
    }),
  );
  // Apply to the actual desktop network context, including a recreated session.
  const configured = new WeakSet();
  async function configure(ses) {
    if (configured.has(ses)) return;
    configured.add(ses);
    try {
      await ses.setProxy({ mode: "fixed_servers", proxyRules, proxyBypassRules });
      const selected = await ses.resolveProxy(relay.href);
      const viaProxy = selected.split(";").some((v) => v.trim() === route);
      console.info(
        "[T3 Connect] relay route",
        viaProxy ? type : "other",
        Number(proxy.port || port),
      );
    } catch {
      console.error("[T3 Connect] failed to apply session proxy");
    }
  }
  app.whenReady().then(() => configure(session.defaultSession));
  app.on("web-contents-created", (_, contents) => {
    if (contents.getType() === "window") void configure(contents.session);
  });
}
{
  const config = require("../../server/dist/proxy-config.cjs");
  const env = process.env;
  const automatic =
    env.HTTPS_PROXY ||
    env.https_proxy ||
    env.HTTP_PROXY ||
    env.http_proxy ||
    env.ALL_PROXY ||
    env.all_proxy ||
    env.T3_CONNECT_DEFAULT_PROXY;
  const current = config.apply(env);
  if (current === "direct") require("electron").app.commandLine.appendSwitch("no-proxy-server");
  config.register(env, current, automatic);
  installDesktopProxy(env);
}
