# Add the proxy panel to the same Labs route and settings index as the tray preference.
def contents(item):
    f.seek(8 + b + int(item["offset"]))
    return f.read(item["size"]).decode()


assets = files["client"]["files"]["assets"]["files"]


def chunk(prefix, fragment):
    names = [
        k
        for k in assets
        if k.startswith(prefix)
        and k.endswith(".js")
        and fragment in contents(assets[k])
    ]
    assert len(names) == 1, names
    return names[0], contents(assets[names[0]])


labs, page = chunk("_chat.settings.labs-", "keep-running-in-tray")
owner = re.search(r'from"\./(ownerWindow-[^"]+\.js)"', page)[1]
runtime = contents(assets[owner])
assert "Aa as Hq" in runtime and "io as Rq" in runtime
assert "s as H" in page and " as _" in page
panel = (base / "proxy-row.js").read_text().replace("OWNER_FILE", owner)
mods[labs] = (
    once(
        page,
        "children:[d,p,m,h,_,v,y,b,o,c,l,u]",
        "children:[d,p,m,h,_,v,(0,K.jsx)(T3ProxyRow,{}),y,b,o,c,l,u]",
    )
    + "\n"
    + panel
)
index, main = chunk("main-", "keep-running-in-tray")
anchor = "{id:`keep-running-in-tray`,"
registration = "{id:`desktop-proxy`,title:q({$_hash:`cde064ad3bd24e76`})`Proxy`,to:`/settings/labs`,searchTerms:[q(`прокси сервер интернет socks5 http https network proxy t3 connect`)],desktopOnly:!0},"
mods[index] = once(main, anchor, registration + anchor)
russian, strings = chunk("ru-", "Продолжать работу в трее")
anchor = '"49bce89fbd863d75":'
mods[russian] = once(strings, anchor, '"cde064ad3bd24e76":`Прокси`,' + anchor)
preload = desktop["preload.cjs"]
mods["preload.cjs"] = (
    contents(preload) + "\n" + (base / "proxy-preload.cjs").read_text()
)
files["proxy-config.cjs"] = {"offset": "0", "size": 0}
mods["proxy-config.cjs"] = (base / "proxy-config.cjs").read_text()
print("Patched desktop settings:", labs, index, russian)
