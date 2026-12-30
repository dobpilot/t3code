import os, subprocess
from pathlib import Path

base = Path(__file__).resolve().parent
original = Path(os.environ["T3_BASE_APPIMAGE"]).resolve()
output = Path(os.environ["T3_OUTPUT_APPIMAGE"]).resolve()
if output == original or output.exists():
    raise SystemExit("Choose a new path for the proxy build")
tmp = base / "connect.partial"
offset = int(subprocess.check_output([original, "--appimage-offset"]))
subprocess.run(
    [
        "mksquashfs",
        base / "app",
        tmp,
        "-offset",
        str(offset),
        "-noappend",
        "-comp",
        "zstd",
        "-Xcompression-level",
        "12",
        "-processors",
        "6",
        "-no-progress",
        "-e",
        "resources/server-compile-cache",
    ],
    check=True,
)
with original.open("rb") as f, tmp.open("r+b") as out:
    out.write(f.read(offset))
tmp.chmod(0o755)
assert int(subprocess.check_output([tmp, "--appimage-offset"])) == offset
env = dict(
    os.environ,
    ELECTRON_RUN_AS_NODE="1",
    XDG_CONFIG_HOME=str(base / "test-config"),
    T3CODE_HOME=str(base / "test-home"),
    NO_PROXY="localhost,127.0.0.1,::1",
    no_proxy="localhost,127.0.0.1,::1",
)
with subprocess.Popen(
    [tmp, "--appimage-mount"], stdout=subprocess.PIPE, text=True
) as proc:
    try:
        mount = Path(proc.stdout.readline().strip())
        assert mount.is_absolute()
        subprocess.run([mount / "resources/t3-cloudflared", "version"], check=True)
        subprocess.run(
            [
                mount / "t3code",
                mount / "resources/app.asar/apps/server/dist/bin.mjs",
                "--version",
            ],
            env=env,
            check=True,
        )
        check = (
            (base / "check.mjs")
            .read_text()
            .replace("./app/resources/", (mount / "resources").as_uri() + "/")
        )
        subprocess.run(
            [mount / "t3code", "--input-type=module", "-e", check], env=env, check=True
        )
    finally:
        proc.terminate()
tmp.replace(output)
print(output, output.stat().st_size)
