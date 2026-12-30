# T3 Code with a desktop proxy

This branch contains the source for the Linux x86-64 proxy build of T3 Code 0.1.18. The patch targets the **release AppImage**. It compiles a pinned connector from source, adds the desktop and server modules to the Electron archive, and repacks the image. Running the upstream web development server alone will not load these changes.

## Build

Start with the original 0.1.18 Linux x64 AppImage. The patcher checks the release's module names and insertion points. Other releases can change those names, even if the UI looks the same. Use a trusted input, since assembly executes the AppImage runtime to read its offset and mount the result.

The build uses Bash, Go (see the connector's go.mod), Python 3, Node.js, squashfs-tools with Zstandard support, and FUSE for the packaged smoke check. Run from the repository root and choose a new output file.

```sh
git clone --branch fix/tunnel-proxy https://github.com/dobpilot/cloudflared.git ../cloudflared-proxy
git -C ../cloudflared-proxy checkout --detach b1878e5f11758c87ec5814563d483fae868fadef
scripts/connect-proxy/assemble.sh ./T3-Code.AppImage ../cloudflared-proxy ./T3-Code-Connect-Proxy.AppImage
```

The smoke check starts a local HTTP proxy, verifies the CONNECT destination, checks loopback access and verifies the paths and transport chosen for the bundled connector. No T3 account is needed to build. The output is a local, unsigned build. Reapply the patch when replacing it with a new release.

To run the settings checks without touching your profile:

```sh
node --test scripts/connect-proxy/proxy-config.test.cjs
```

## Use

```sh
HTTPS_PROXY=socks5://127.0.0.1:2080 ./T3-Code-Connect-Proxy.AppImage
```

Open **Settings → Labs → Proxy**. Automatic mode reads the environment at startup, then `T3_CONNECT_DEFAULT_PROXY` or GNOME's manual proxy. To use a different route, choose Manual, enter a URL with a port, test it, and save. Direct mode turns off the desktop proxy. Quit the whole application, including the tray, and reopen it. The preference is local to this machine in `$XDG_CONFIG_HOME/t3-code-connect/proxy` (normally `~/.config/t3-code-connect/proxy`). The UI accepts addresses without embedded credentials.

The connection test sends an unauthenticated OPTIONS request to the relay. Check the actual tunnel separately with `t3 connect status`. A local SOCKS5 listener on 127.0.0.1 with UDP ASSOCIATE can carry QUIC on UDP port 7844. Other proxies use HTTP/2 over TCP port 7844. Successful HTTPS on 443 alone does not establish tunnel reachability.

## Source layout

- `proxy-row.js`, `proxy-preload.cjs` and `proxy-config.cjs` implement the localized settings row, its desktop bridge and atomic per-user storage.
- `proxy-env.sh`, `renderer.cjs`, `connect.mjs` and `transport.cjs` select the route for Electron, Node, child processes and the relay client. Loopback and configured bypasses stay local.
- `build.py` and `labs.py` apply the release-specific edits and recalculate ASAR offsets and integrity hashes. `package.py` rebuilds and checks the AppImage before publishing it to the output path.
- [cloudflared source](https://github.com/dobpilot/cloudflared/tree/fix/tunnel-proxy) implements CONNECT and the SOCKS5 packet transport. Its license is copied alongside the connector.
