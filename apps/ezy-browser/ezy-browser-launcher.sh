#!/usr/bin/env bash
# eZy OS - eZy Browser Launcher
#
# eZy Browser = the eZy start page / dashboard (served locally on 127.0.0.1)
# + the Chromium engine, which renders every real website.
#   ezy-browser                -> opens the eZy window
#   ezy-browser <url>          -> opens <url> in a normal browser window
#   ezy-browser --incognito    -> private window
set -u

APP_DIR="/usr/share/ezy-os/apps/ezy-browser"
PORT="${EZY_PORT:-3030}"
HOME_URL="http://127.0.0.1:${PORT}/"
PROFILE_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/ezy-browser"

server_up() {
    curl -fs -o /dev/null --max-time 1 "${HOME_URL}"
}

ENGINE=""
for candidate in chromium chromium-browser google-chrome; do
    if command -v "$candidate" > /dev/null 2>&1; then ENGINE="$candidate"; break; fi
done

# Start the local UI server if it is not running yet, then wait until it answers
if ! server_up; then
    mkdir -p "${PROFILE_DIR}"
    (cd "${APP_DIR}" && EZY_ENGINE="${ENGINE}" EZY_PROFILE="${PROFILE_DIR}/engine" exec node server.js >> "${PROFILE_DIR}/server.log" 2>&1) &
    for _ in $(seq 1 50); do
        server_up && break
        sleep 0.1
    done
fi

FLAGS=(--user-data-dir="${PROFILE_DIR}/engine" --class=EzyBrowser --no-first-run --no-default-browser-check)
if [ "$(id -u)" -eq 0 ]; then
    FLAGS+=(--no-sandbox)   # Chromium refuses to run as root otherwise (rescue sessions)
fi
# The live session logs in without a password, so the system keyring cannot be
# unlocked and Chromium would pop up "Choose password for new keyring". Installed
# systems keep the encrypted keyring (unlocked automatically at login).
if [ -e /run/live/medium ]; then
    FLAGS+=(--password-store=basic)
fi

URLS=()
for arg in "$@"; do
    case "$arg" in
        --incognito) FLAGS+=(--incognito) ;;
        -*) ;;  # ignore other flags passed by desktop environments
        *) URLS+=("$arg") ;;
    esac
done

if [ -n "${ENGINE}" ]; then
    if [ "${#URLS[@]}" -gt 0 ]; then
        exec "${ENGINE}" "${FLAGS[@]}" "${URLS[@]}"
    else
        exec "${ENGINE}" "${FLAGS[@]}" --app="${HOME_URL}"
    fi
elif command -v firefox > /dev/null 2>&1; then
    exec firefox --new-window "${URLS[@]:-$HOME_URL}"
else
    echo "eZy Browser: no browser engine (chromium) installed" >&2
    exit 1
fi
