const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const keys = ["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy", "ALL_PROXY", "all_proxy"];
const file = path.join(
  process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"),
  "t3-code-connect",
  "proxy",
);

function validate(value) {
  if (value === "auto" || value === "direct") return value;
  if (
    typeof value !== "string" ||
    value.length > 300 ||
    !/^(?:socks5|https?):\/\/(?:\[[\da-f:]+\]|[\w.-]+):\d{1,5}$/i.test(value)
  )
    return null;
  try {
    const url = new URL(value);
    if (!url.hostname || value.endsWith(":0") || Number(value.split(":").pop()) < 1) return null;
    return url.protocol + "//" + url.hostname + ":" + Number(value.split(":").pop());
  } catch {
    return null;
  }
}

function read() {
  try {
    return validate(fs.readFileSync(file, "utf8").trim()) || "auto";
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
    return "auto";
  }
}

function apply(env) {
  const value = read();
  if (value === "auto") return value;
  delete env.T3_CONNECT_DEFAULT_PROXY;
  for (const key of keys) {
    if (value === "direct") delete env[key];
    else env[key] = value;
  }
  return value;
}

function register(env, active, autoUrl) {
  const { ipcMain } = require("electron");
  const raw = keys.map((k) => env[k]).find(Boolean) || env.T3_CONNECT_DEFAULT_PROXY;
  let endpoint = "";
  if (raw) {
    const u = new URL(raw.includes("://") ? raw : "http://" + raw);
    endpoint = u.protocol + "//" + u.host;
  }
  ipcMain.handle("t3:proxy-settings", async (event, action, input) => {
    const frame = event.senderFrame;
    if (!frame || frame !== event.sender.mainFrame || !frame.url.startsWith("t3code://app/")) {
      throw new Error("Desktop settings only");
    }
    const value = validate(input);
    if (action === "get") return { saved: read(), active, endpoint };
    if (!value) return { error: "invalid" };
    if (action === "save") {
      const temp = file + "." + require("node:crypto").randomUUID();
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
        fs.writeFileSync(temp, value + "\n", { flag: "wx", mode: 0o600 });
        fs.renameSync(temp, file);
        return { saved: value, active, endpoint };
      } catch {
        fs.rmSync(temp, { force: true });
        return { error: "write" };
      }
    }
    if (action !== "check") throw new Error("Unknown proxy action");
    const selected = value === "auto" ? autoUrl : value === "direct" ? "" : value;
    const u = require("undici");
    let dispatcher;
    try {
      const address = selected && (selected.includes("://") ? selected : "http://" + selected);
      dispatcher = address
        ? new u.ProxyAgent(address.replace(/^socks5h:/, "socks5:"))
        : new u.Agent();
      const res = await u.fetch("https://relay.t3.codes/v1/client/environment-link-challenges", {
        method: "OPTIONS",
        headers: { Origin: "t3code://app", "Access-Control-Request-Method": "POST" },
        redirect: "manual",
        signal: AbortSignal.timeout(8000),
        dispatcher,
      });
      return res.status >= 200 && res.status < 400
        ? { ok: true }
        : { error: "status", status: res.status };
    } catch {
      return { error: "network" };
    } finally {
      await dispatcher?.destroy();
    }
  });
}
module.exports = { apply, register, validate, read };
