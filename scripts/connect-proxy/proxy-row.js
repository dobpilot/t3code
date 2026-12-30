import { Hq as t3ReactModule, Rq as useProxyLocale } from "./OWNER_FILE";
const t3React = t3ReactModule();
export function T3ProxyRow() {
  const { createElement: el } = t3React;
  const ru = useProxyLocale().startsWith("ru");
  const tr = (r, en) => (ru ? r : en);
  const title = tr("Прокси", "Proxy");
  const [config, setConfig] = t3React.useState(null);
  const [mode, setMode] = t3React.useState("auto");
  const [address, setAddress] = t3React.useState("");
  const [busy, setBusy] = t3React.useState(false);
  const [notice, setNotice] = t3React.useState(null);
  const [failed, setFailed] = t3React.useState(false);
  const api = window.t3Proxy;
  t3React.useEffect(() => {
    if (!api) return;
    let mounted = true;
    api
      .get()
      .then((result) => {
        if (!mounted) return;
        setConfig(result);
        const manual = !["auto", "direct"].includes(result.saved);
        setMode(manual ? "manual" : result.saved);
        setAddress(manual ? result.saved : result.endpoint || "socks5://127.0.0.1:2080");
      })
      .catch(() => {
        if (mounted) {
          setFailed(true);
          setNotice(tr("Не удалось загрузить настройку прокси.", "Could not load proxy settings."));
        }
      });
    return () => {
      mounted = false;
    };
  }, [api]);
  if (!api) return null;
  const value = mode === "manual" ? address.trim() : mode;
  const changed = config && config.saved !== value;
  const restart = config && config.saved !== config.active;
  const disabled = busy || !config;
  const clear = () => {
    setNotice(null);
    setFailed(false);
  };
  async function submit(action) {
    if (disabled) return;
    setBusy(true);
    clear();
    try {
      const result = await api[action](value);
      if (result.error) {
        setFailed(true);
        const errors = {
          invalid: tr(
            "Укажите протокол, хост и порт от 1 до 65535. Например, socks5://127.0.0.1:2080",
            "Enter a protocol, host and port (1–65535), e.g. socks5://127.0.0.1:2080",
          ),
          network: tr(
            "Не удалось подключиться к relay.t3.codes. Проверьте адрес и порт.",
            "Could not reach relay.t3.codes. Check the proxy address and port.",
          ),
          write: tr("Не удалось сохранить настройку.", "Could not save proxy settings."),
          status:
            tr("Ответ relay.t3.codes — HTTP ", "Response from relay.t3.codes — HTTP ") +
            result.status,
        };
        setNotice(errors[result.error]);
      } else if (action === "save") {
        setConfig(result);
        if (mode === "manual") setAddress(result.saved);
        setNotice(tr("Сохранено.", "Saved."));
      } else {
        setNotice(
          tr(
            "Сервер relay.t3.codes доступен по выбранному маршруту.",
            "Reached relay.t3.codes via the selected route.",
          ),
        );
      }
    } catch {
      setFailed(true);
      setNotice(
        tr(
          "Не удалось выполнить действие. Повторите попытку.",
          "Could not complete the action. Try again.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  const field =
    "h-8 min-w-0 rounded-md border border-border bg-background px-2 text-sm text-foreground focus-visible:outline-ring";
  const selector = el(
    "select",
    {
      className: field,
      disabled,
      value: mode,
      "aria-label": tr("Режим прокси", "Proxy mode"),
      onChange: (e) => {
        setMode(e.target.value);
        clear();
      },
    },
    el("option", { value: "auto" }, tr("Автоматически", "Automatic")),
    el("option", { value: "manual" }, tr("Вручную", "Manual")),
    el("option", { value: "direct" }, tr("Без прокси", "Direct")),
  );
  const current = config && (config.endpoint || tr("без прокси", "direct"));
  return el(H, {
    id: "desktop-proxy",
    title,
    devicePreference: true,
    control: selector,
    description: tr(
      "Для внешних запросов T3 Code и туннеля T3 Connect. В автоматическом режиме адрес берётся из окружения при запуске.",
      "Used by T3 Code and the T3 Connect tunnel. Automatic mode reads the proxy from the startup environment.",
    ),
    status: config ? tr("Сейчас: ", "Current: ") + current : null,
    children: el(
      "form",
      {
        style: { paddingTop: 10, paddingBottom: 8 },
        onSubmit: (e) => {
          e.preventDefault();
          if (changed) void submit("save");
        },
      },
      el(
        "div",
        { style: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8 } },
        mode === "manual" &&
          el("input", {
            value: address,
            disabled,
            "aria-label": tr("Адрес прокси", "Proxy address"),
            className: field + " font-mono",
            style: { flex: "1 1 232px", width: "100%" },
            autoCapitalize: "off",
            autoComplete: "off",
            spellCheck: false,
            placeholder: "socks5://127.0.0.1:2080",
            onChange: (e) => {
              setAddress(e.target.value);
              clear();
            },
          }),
        el(
          _,
          {
            type: "button",
            size: "sm",
            variant: "secondary",
            disabled,
            onClick: () => submit("check"),
          },
          busy ? tr("Подождите…", "Working…") : tr("Проверить", "Test connection"),
        ),
        changed &&
          el(
            _,
            { type: "submit", size: "sm", disabled: disabled || !value },
            tr("Сохранить", "Save"),
          ),
      ),
      mode === "manual" &&
        el("div", { className: "pt-2 text-xs text-muted-foreground" }, "SOCKS5 · HTTP · HTTPS"),
      el(
        "div",
        { "aria-live": "polite", className: "text-xs leading-normal text-muted-foreground" },
        notice &&
          el(
            "div",
            {
              role: failed ? "alert" : "status",
              className: failed ? "text-destructive pt-2" : "pt-2",
            },
            notice,
          ),
        (restart || changed) &&
          el(
            "div",
            { className: "pt-2" },
            tr(
              "Изменения вступят в силу после полного перезапуска T3 Code.",
              "Restart T3 Code to apply changes.",
            ),
          ),
      ),
    ),
  });
}
