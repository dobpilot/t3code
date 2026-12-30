const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { test } = require("node:test");
const { validate } = require("./proxy-config.cjs");

test("manual settings store only a proxy endpoint", () => {
  for (const address of ["http://localhost:80", "https://[::1]:443", "socks5://127.0.0.1:2080"]) {
    assert.equal(validate(address), address);
  }
  for (const address of [
    "http://host:0",
    "http://host:65536",
    "http://name:password@localhost:3128",
    "socks5://localhost:1080/path",
    "file:///tmp/proxy",
    "http://localhost:80\nextra",
  ]) {
    assert.equal(validate(address), null);
  }
});

test("each launch applies the saved mode and preserves explicit bypasses", (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "connect-config-"));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const config = path.join(temp, "t3-code-connect");
  fs.mkdirSync(config);
  for (const value of ["direct", "socks5://127.0.0.1:1080", "http://localhost:8080", "auto"]) {
    fs.writeFileSync(path.join(config, "proxy"), value + "\n");
    const result = execFileSync(
      process.execPath,
      [
        "-e",
        `
      const env={ HTTPS_PROXY:"http://localhost:3128", NO_PROXY:"localhost" };
      const mode=require("./proxy-config.cjs").apply(env);
      console.log(JSON.stringify({mode, url:env.HTTPS_PROXY, bypass:env.NO_PROXY}));
    `,
      ],
      { env: { ...process.env, XDG_CONFIG_HOME: temp }, cwd: __dirname, encoding: "utf8" },
    );
    const settings = JSON.parse(result);
    assert.equal(settings.mode, value);
    assert.equal(settings.bypass, "localhost");
    assert.equal(
      settings.url,
      value === "direct" ? undefined : value === "auto" ? "http://localhost:3128" : value,
    );
  }
});
