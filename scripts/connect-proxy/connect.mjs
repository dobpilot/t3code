import * as NodeURL from "node:url";
import * as NodeModule from "node:module";

export function connectProxy(env) {
  const value =
    env.HTTPS_PROXY ||
    env.https_proxy ||
    env.HTTP_PROXY ||
    env.http_proxy ||
    env.ALL_PROXY ||
    env.all_proxy ||
    env.T3_CONNECT_DEFAULT_PROXY;
  if (!value) return;
  const url = value.includes("://") ? value : "http://" + value;
  return url.replace(/^socks5h?:\/\//i, "socks5://");
}

export function relayEnvironment(env) {
  const proxy = connectProxy(env) || connectProxy(process.env);
  if (!proxy) return env;
  const endpoint = new URL(proxy);
  const localSocks =
    endpoint.protocol === "socks5:" &&
    endpoint.hostname === "127.0.0.1" &&
    !endpoint.username &&
    !endpoint.password;
  return {
    ...env,
    HTTPS_PROXY: proxy,
    NO_PROXY: env.NO_PROXY || env.no_proxy || "",
    TUNNEL_NO_PRECHECKS: "true",
    TUNNEL_TRANSPORT_PROTOCOL: localSocks ? "quic" : "http2",
    T3_TUNNEL_SOCKS: localSocks ? proxy : "",
  };
}

export function relayExecutable(original, env) {
  if (!connectProxy(env)) return original;
  return NodeURL.fileURLToPath(new URL("../../../../t3-cloudflared", import.meta.url));
}

export function installConnectProxy(env) {
  NodeModule.createRequire(import.meta.url)("./proxy-config.cjs").apply(env);
  const proxy = connectProxy(env);
  if (!proxy) return;
  const undici = NodeModule.createRequire(import.meta.url)("undici");
  const noProxy = [env.NO_PROXY || env.no_proxy, "localhost", "127.0.0.1", "::1", "[::1]"]
    .filter(Boolean)
    .join(",");
  const httpProxy = connectProxy({ HTTP_PROXY: env.HTTP_PROXY || env.http_proxy }) || proxy;
  const proxyEnv = { HTTP_PROXY: httpProxy, HTTPS_PROXY: proxy, NO_PROXY: noProxy };
  NodeModule.createRequire(import.meta.url)("./transport.cjs").installCoreProxy(proxyEnv);
  undici.setGlobalDispatcher(
    new undici.EnvHttpProxyAgent({
      httpProxy,
      httpsProxy: proxy,
      noProxy,
      allowH2: false,
    }),
  );
}
