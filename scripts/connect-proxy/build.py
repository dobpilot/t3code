import hashlib, json, struct, re, shutil, subprocess
from pathlib import Path

base = Path(__file__).resolve().parent
resources = base / "app/resources"
archive = resources / "app.asar"
source = base / "original.asar"
if not source.exists():
    shutil.copyfile(archive, source)
f = source.open("rb")
a, b, c, n = struct.unpack("<4I", f.read(16))
tree = json.loads(f.read(n))


def walk(d):
    for name, v in d["files"].items():
        if "files" in v:
            yield from walk(v)
        elif "offset" in v:
            yield name, v


dist = tree
for k in "apps/server/dist".split("/"):
    dist = dist["files"][k]
files = dist["files"]


def unique(fragment):
    matches = []
    for name, item in files.items():
        if not name.endswith(".mjs"):
            continue
        f.seek(8 + b + int(item["offset"]))
        data = f.read(item["size"]).decode()
        if fragment in data:
            matches.append((name, data))
    assert len(matches) == 1, [k for k, _ in matches]
    return matches[0]


def once(s, old, new):
    assert s.count(old) == 1, old
    return s.replace(old, new)


tunnel, code = unique("TUNNEL_TOKEN:")
entry, cli = unique("function runCli(){")
helper = (
    (base / "connect.mjs")
    .read_text()
    .replace("../../../../../t3-cloudflared", "../../../../t3-cloudflared")
)
code = once(code, "let I=yield*o,", "let I=relayEnvironment(yield*o),")
code = once(code, "jt(s.executablePath,", "jt(relayExecutable(s.executablePath,I),")
code = once(code, "let c=yield*Q(z),", "let c=!!connectProxy(I)||(yield*Q(z)),")
code = once(
    code,
    "...c?[`--protocol`,`http2`]:[]",
    "...ENV.T3_TUNNEL_SOCKS?[`--protocol`,`quic`]:c?[`--protocol`,`http2`]:[]".replace(
        "ENV.", "I."
    ),
)
cli = once(cli, "H(),B(),V();", "H(),B(),V();installConnectProxy(process.env);")
mods = {
    tunnel: code
    + '\nimport {relayEnvironment,relayExecutable,connectProxy} from "./connect.mjs";\n',
    entry: cli + '\nimport {installConnectProxy} from "./connect.mjs";\n',
    "connect.mjs": helper,
}
files["connect.mjs"] = {"offset": "0", "size": 0}
mods["transport.cjs"] = (base / "transport.cjs").read_text()
files["transport.cjs"] = {"offset": "0", "size": 0}
diag, probe = unique("region1.v2.argotunnel.com")
pattern = r"(canOpenTcp=\((\w+),(\w+)\)=>.{1,55}?(?:let|const) \w+=)\w+\.connect\(\{host:\2,port:\3\}\)"
probe, count = re.subn(pattern, r"\1checkEdge(\2,\3)", probe)
assert count == 1, count
mods[diag] = probe + '\nimport {checkEdge} from "./transport.cjs";\n'
desktop = tree["files"]["apps"]["files"]["desktop"]["files"]["dist-electron"]["files"]
boot = desktop["boot.cjs"]
f.seek(8 + b + int(boot["offset"]))
startup = f.read(boot["size"]).decode()
mods["boot.cjs"] = (base / "renderer.cjs").read_text() + "\n" + startup
exec(compile((base / "labs.py").read_text(), "labs.py", "exec"))
body = bytearray()
for name, v in sorted(walk(tree), key=lambda p: int(p[1]["offset"])):
    if (
        v is files.get(name) or v is boot or v is preload or v is assets.get(name)
    ) and name in mods:
        data = mods[name].encode()
        subprocess.run(
            [
                "node",
                "--input-type=commonjs"
                if name.endswith(".cjs")
                else "--input-type=module",
                "--check",
            ],
            input=data,
            check=True,
        )
        bs = 4194304
        sha = lambda x: hashlib.sha256(x).hexdigest()
        v["integrity"] = dict(
            algorithm="SHA256",
            hash=sha(data),
            blockSize=bs,
            blocks=[sha(data[i : i + bs]) for i in range(0, len(data), bs)],
        )
    else:
        f.seek(8 + b + int(v["offset"]))
        data = f.read(v["size"])
        assert len(data) == v["size"]
    v["offset"] = str(len(body))
    v["size"] = len(data)
    body.extend(data)
header = json.dumps(tree, ensure_ascii=False, separators=(",", ":")).encode()
pad = (-len(header)) % 4
size = len(header) + pad
with archive.open("wb") as out:
    out.write(struct.pack("<4I", 4, size + 8, size + 4, len(header)))
    out.write(header + bytes(pad))
    out.write(body)
print(tunnel, entry, len(body))
