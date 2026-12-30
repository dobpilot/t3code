if [ -z "${HTTPS_PROXY:-}${https_proxy:-}${HTTP_PROXY:-}${http_proxy:-}${ALL_PROXY:-}${all_proxy:-}${T3_CONNECT_DEFAULT_PROXY:-}" ] && command -v gsettings >/dev/null; then
    if [ "$(gsettings get org.gnome.system.proxy mode)" = "'manual'" ]; then
        for scheme in https http; do
            host=$(gsettings get "org.gnome.system.proxy.$scheme" host | tr -d "'")
            port=$(gsettings get "org.gnome.system.proxy.$scheme" port)
            if [ -n "$host" ] && [ "$port" -gt 0 ]; then
                export T3_CONNECT_DEFAULT_PROXY="http://$host:$port"
                break
            fi
        done
    fi
fi

# Preserve proxy settings for T3's server, CLI helpers, and provider processes.
proxy_url="${HTTPS_PROXY:-${https_proxy:-${HTTP_PROXY:-${http_proxy:-${ALL_PROXY:-${all_proxy:-${T3_CONNECT_DEFAULT_PROXY:-}}}}}}}"
if [ -n "$proxy_url" ]; then
    export HTTPS_PROXY="$proxy_url" https_proxy="$proxy_url"
    export HTTP_PROXY="${HTTP_PROXY:-${http_proxy:-$proxy_url}}"
    export http_proxy="$HTTP_PROXY"
    export ALL_PROXY="${ALL_PROXY:-${all_proxy:-$proxy_url}}"
    export all_proxy="$ALL_PROXY"
    export NO_PROXY="${NO_PROXY:-${no_proxy:-localhost,127.0.0.1,::1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16}}"
    export no_proxy="$NO_PROXY"
fi
