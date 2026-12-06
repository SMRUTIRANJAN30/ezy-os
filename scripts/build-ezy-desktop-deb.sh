#!/usr/bin/env bash
# ==============================================================================
# Builds ezy-desktop_<VERSION>_all.deb: every eZy OS file (branding, eZy
# Browser, eZy Center, security config, updater) as ONE Debian package.
# Shipping eZy as a package is what makes future eZy changes installable as
# normal updates on already-installed PCs.
#   usage: scripts/build-ezy-desktop-deb.sh <output-dir>
# needs: dpkg-deb, rsvg-convert (librsvg2-bin)
# ==============================================================================
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="${1:?usage: $0 <output-dir>}"
VERSION="$(tr -d '[:space:]' < "${ROOT}/VERSION")"
PKG="ezy-desktop"
STAGE="$(mktemp -d)"
trap 'rm -rf "${STAGE}"' EXIT
D="${STAGE}/root"

put() { # put <mode> <src> <dest-inside-package>
    install -D -m "$1" "$2" "${D}$3"
}

# ---- Branding --------------------------------------------------------------
B=/usr/share/ezy-os/branding
put 0644 "${ROOT}/branding/logo.svg"      "${B}/logo.svg"
put 0644 "${ROOT}/branding/wallpaper.svg" "${B}/wallpaper.svg"
mkdir -p "${D}${B}"
rsvg-convert -w 256 -h 256   "${ROOT}/branding/logo.svg"      -o "${D}${B}/logo-256.png"
rsvg-convert -w 1920 -h 1080 "${ROOT}/branding/wallpaper.svg" -o "${D}${B}/wallpaper.png"
rsvg-convert -w 1024 -h 768  "${ROOT}/branding/bootsplash.svg" -o "${D}${B}/grub.png"
for size in 48 128; do
    mkdir -p "${D}/usr/share/icons/hicolor/${size}x${size}/apps"
    rsvg-convert -w $size -h $size "${ROOT}/branding/logo.svg" -o "${D}/usr/share/icons/hicolor/${size}x${size}/apps/ezy-logo.png"
done
put 0644 "${ROOT}/branding/logo.svg" /usr/share/icons/hicolor/scalable/apps/ezy-logo.svg
put 0644 "${ROOT}/branding/logo.svg" /usr/share/icons/hicolor/scalable/apps/ezy-center.svg
put 0644 "${ROOT}/apps/ezy-browser/ezy-browser.svg" /usr/share/icons/hicolor/scalable/apps/ezy-browser.svg
# Boot splash (Plymouth): logo as watermark, eZy spinner (throbber) while booting
# and a closing animation where the ring completes. Password-dialog images are
# added by postinst from Debian's spinner theme.
PT="${D}/usr/share/plymouth/themes/ezy"
mkdir -p "${PT}"
ring() { # ring <out.png> <arc-length> <angle>
    cat > "${STAGE}/ring.svg" << SVG
<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">
  <circle cx="24" cy="24" r="18" fill="none" stroke="#2d2c28" stroke-width="4"/>
  <circle cx="24" cy="24" r="18" fill="none" stroke="#2fbf85" stroke-width="4" stroke-linecap="round"
          stroke-dasharray="$2 200" transform="rotate($3 24 24)"/>
</svg>
SVG
    rsvg-convert "${STAGE}/ring.svg" -o "$1"
}
for i in $(seq 1 36); do ring "${PT}/$(printf 'throbber-%04d.png' "$i")" 28.3 $(( i * 10 - 100 )); done
for i in $(seq 1 18); do ring "${PT}/$(printf 'animation-%04d.png' "$i")" "$(awk -v i="$i" 'BEGIN { printf "%.1f", 28.3 + (113.1 - 28.3) * i / 18 }')" -90; done
put 0644 "${ROOT}/config/plymouth/ezy.plymouth" /usr/share/plymouth/themes/ezy/ezy.plymouth
rsvg-convert -w 160 -h 160 "${ROOT}/branding/logo.svg" -o "${D}/usr/share/plymouth/themes/ezy/watermark.png"
# Debian's plymouth initramfs hook replaces the watermark of every two-step theme with
# desktop-base's logo-text-version-64.png; postinst diverts that file to this eZy logo.
mkdir -p "${D}/usr/share/ezy-os/branding"
rsvg-convert -h 64 "${ROOT}/branding/boot-logo.svg" -o "${D}/usr/share/ezy-os/branding/boot-logo-64.png"

# OS identity (installed over the Debian files by postinst, see below)
put 0644 "${ROOT}/config/os-release" /usr/share/ezy-os/os-release
put 0644 "${ROOT}/config/issue"      /usr/share/ezy-os/issue
put 0644 "${ROOT}/config/motd"       /usr/share/ezy-os/motd
put 0644 "${ROOT}/VERSION"           /usr/share/ezy-os/VERSION
put 0644 "${ROOT}/CHANGELOG.md"      /usr/share/ezy-os/CHANGELOG.md

# ---- Apps -------------------------------------------------------------------
for f in index.html server.js package.json ezy-browser.svg; do
    put 0644 "${ROOT}/apps/ezy-browser/$f" "/usr/share/ezy-os/apps/ezy-browser/$f"
done
for f in "${ROOT}"/apps/ezy-browser/css/* "${ROOT}"/apps/ezy-browser/js/*; do
    put 0644 "$f" "/usr/share/ezy-os/apps/ezy-browser/${f#"${ROOT}/apps/ezy-browser/"}"
done
put 0644 "${ROOT}/apps/ezy-center/server.js" /usr/share/ezy-os/apps/ezy-center/server.js
for f in "${ROOT}"/apps/ezy-center/public/*; do
    put 0644 "$f" "/usr/share/ezy-os/apps/ezy-center/public/$(basename "$f")"
done
put 0755 "${ROOT}/apps/ezy-browser/ezy-browser-launcher.sh" /usr/bin/ezy-browser
put 0755 "${ROOT}/scripts/ezy-center"          /usr/bin/ezy-center
put 0755 "${ROOT}/scripts/ezy-update"          /usr/lib/ezy/ezy-update
put 0755 "${ROOT}/scripts/ezy-check-updates"   /usr/lib/ezy/ezy-check-updates
put 0755 "${ROOT}/scripts/ezy-install"         /usr/bin/ezy-install
put 0644 "${ROOT}/config/xfce/panel-default.xml" /usr/share/ezy-os/xfce/panel-default.xml
put 0755 "${ROOT}/scripts/ezy-update-notifier" /usr/lib/ezy/ezy-update-notifier
put 0755 "${ROOT}/scripts/ezy-session-setup"   /usr/lib/ezy/ezy-session-setup
put 0755 "${ROOT}/scripts/ezy-icons-setup"     /usr/lib/ezy/ezy-icons-setup

# ---- Desktop theme: eZy-Dark (Arc-Dark recoloured to graphite + jade) ----------
# Made here from the Arc-Dark theme of the build system (package arc-theme,
# GPL-3.0); needs gresource (libglib2.0-bin) and python3.
ARC=/usr/share/themes/Arc-Dark
if [ -d "${ARC}" ] && command -v gresource >/dev/null && command -v python3 >/dev/null; then
    bash "${ROOT}/scripts/flatten-arc-theme.sh" "${ARC}" "${STAGE}/arc-flat"
    mkdir -p "${D}/usr/share/themes"
    python3 "${ROOT}/scripts/make-ezy-theme.py" "${STAGE}/arc-flat" "${D}/usr/share/themes/eZy-Dark"
    cat > "${D}/usr/share/themes/eZy-Dark/README" << 'TXT'
eZy-Dark is the Arc theme (https://github.com/jnsh/arc-theme, GPL-3.0-or-later)
with its colours changed for eZy OS by scripts/make-ezy-theme.py.
TXT
    find "${D}/usr/share/themes/eZy-Dark" -type d -exec chmod 0755 {} + -o -type f -exec chmod 0644 {} +
else
    echo "WARNING: Arc-Dark, gresource or python3 missing: eZy-Dark theme not built (Arc-Dark is used instead)" >&2
fi

# ---- Menu entries, desktop icons, autostart ------------------------------------
for f in "${ROOT}/apps/ezy-browser/ezy-browser.desktop" "${ROOT}/desktop/ezy-center.desktop" "${ROOT}/desktop/ezy-help.desktop" "${ROOT}/desktop/install-ezy-os.desktop"; do
    put 0644 "$f" "/usr/share/applications/$(basename "$f")"
done
put 0755 "${ROOT}/apps/ezy-browser/ezy-browser.desktop" /etc/skel/Desktop/ezy-browser.desktop
put 0755 "${ROOT}/desktop/ezy-center.desktop"           /etc/skel/Desktop/ezy-center.desktop
for f in "${ROOT}"/desktop/autostart/*.desktop; do
    put 0644 "$f" "/etc/xdg/autostart/$(basename "$f")"
done
mkdir -p "${D}/usr/share/xfce4/helpers"
cat > "${D}/usr/share/xfce4/helpers/ezy-browser.desktop" << 'EOF'
[Desktop Entry]
Version=1.0
Icon=ezy-browser
Type=X-XFCE-Helper
Name=eZy Browser
X-XFCE-Category=WebBrowser
X-XFCE-Commands=/usr/bin/ezy-browser
X-XFCE-CommandsWithParameter=/usr/bin/ezy-browser "%s"
EOF

# ---- Security & system configuration ----------------------------------------
put 0644 "${ROOT}/config/sysctl.d/99-ezy-security.conf"     /etc/sysctl.d/99-ezy-security.conf
put 0644 "${ROOT}/config/sysctl.d/98-ezy-performance.conf"  /etc/sysctl.d/98-ezy-performance.conf
put 0644 "${ROOT}/config/systemd/journald.conf.d/ezy.conf"  /usr/lib/systemd/journald.conf.d/ezy.conf
put 0644 "${ROOT}/config/systemd/zram-generator.conf"       /etc/systemd/zram-generator.conf
put 0644 "${ROOT}/config/systemd/timesyncd-not-in-vbox.conf" /usr/lib/systemd/system/systemd-timesyncd.service.d/ezy-not-in-vbox.conf
put 0644 "${ROOT}/config/grub.d/ezy.cfg"                    /etc/default/grub.d/ezy.cfg
put 0644 "${ROOT}/config/NetworkManager/90-ezy-privacy.conf" /etc/NetworkManager/conf.d/90-ezy-privacy.conf
put 0644 "${ROOT}/config/apt/21ezy-auto-upgrades"            /etc/apt/apt.conf.d/21ezy-auto-upgrades
put 0644 "${ROOT}/config/systemd/no-live.conf"                 /usr/lib/systemd/system/apt-daily.service.d/ezy-no-live.conf
put 0644 "${ROOT}/config/systemd/no-live.conf"                 /usr/lib/systemd/system/apt-daily-upgrade.service.d/ezy-no-live.conf
put 0644 "${ROOT}/config/lightdm/90-ezy.conf"                /usr/share/lightdm/lightdm-gtk-greeter.conf.d/90-ezy.conf
put 0644 "${ROOT}/config/polkit/org.ezy.update.policy"       /usr/share/polkit-1/actions/org.ezy.update.policy
put 0644 "${ROOT}/config/ezy/update.conf"                    /etc/ezy/update.conf
put 0644 "${ROOT}/config/ezy/support.conf"                   /etc/ezy/support.conf
put 0644 "${ROOT}/config/chromium/ezy-privacy.json"         /etc/chromium/policies/managed/ezy-privacy.json

# ---- Debian control files ---------------------------------------------------------
mkdir -p "${D}/DEBIAN"
( cd "${D}" && find etc -type f | sed 's|^|/|' | grep -v '^/etc/skel/' ) > "${D}/DEBIAN/conffiles"
# skel files are conffiles too (dpkg requires every /etc file to be one)
( cd "${D}" && find etc/skel -type f | sed 's|^|/|' ) >> "${D}/DEBIAN/conffiles"
INSTALLED_SIZE="$(du -sk --exclude=DEBIAN "${D}" | cut -f1)"

cat > "${D}/DEBIAN/control" << EOF
Package: ${PKG}
Version: ${VERSION}
Architecture: all
Maintainer: eZy OS Team <ezy-os@users.noreply.github.com>
Installed-Size: ${INSTALLED_SIZE}
Section: misc
Priority: optional
Depends: nodejs, chromium, curl, ufw, apparmor, systemd-timesyncd | time-daemon, unattended-upgrades, plymouth, plymouth-themes, pkexec, libnotify-bin, xdg-user-dirs, libglib2.0-bin, x11-xserver-utils, procps
Recommends: arc-theme, fonts-noto-mono, xfce4-whiskermenu-plugin, xfce4-pulseaudio-plugin, fonts-noto-color-emoji, fonts-noto-core, papirus-icon-theme, gufw, timeshift, gnome-software
Homepage: https://github.com/SMRUTIRANJAN30/ezy-os
Description: eZy OS desktop: branding, eZy Browser, eZy Center and security defaults
 Installs the eZy OS identity (os-release, logos, wallpaper, boot splash),
 the eZy Browser start page, the eZy Center (updates, security status,
 welcome), automatic security updates, kernel and network hardening, and the
 eZy OS updater. Upgrading this package delivers new eZy OS releases.
EOF

cat > "${D}/DEBIAN/postinst" << 'EOF'
#!/bin/sh
set -e
if [ "$1" = "configure" ]; then
    # OS identity: divert Debian's os-release so base-files upgrades cannot
    # silently turn eZy back into "Debian".
    dpkg-divert --package ezy-desktop --add --rename \
        --divert /usr/lib/os-release.debian /usr/lib/os-release
    install -m 0644 /usr/share/ezy-os/os-release /usr/lib/os-release
    install -m 0644 /usr/share/ezy-os/issue /etc/issue
    install -m 0644 /usr/share/ezy-os/issue /etc/issue.net
    # Console welcome text: replace Debian's only if the admin has not changed it
    if [ ! -s /etc/motd ] || { [ -f /usr/share/base-files/motd ] && cmp -s /etc/motd /usr/share/base-files/motd; }; then
        install -m 0644 /usr/share/ezy-os/motd /etc/motd
    fi
    # Debian ships /etc/os-release as a link to /usr/lib/os-release; live-build
    # can leave a plain copy of Debian's file there instead. Restore the link.
    if [ ! -L /etc/os-release ]; then
        ln -sf ../usr/lib/os-release /etc/os-release
    fi

    # Boot splash logo (see build script): divert desktop-base's text logo
    DL=/usr/share/desktop-base/debian-logos/logo-text-version-64.png
    dpkg-divert --package ezy-desktop --add --rename --divert "${DL}.debian" "$DL"
    install -D -m 0644 /usr/share/ezy-os/branding/boot-logo-64.png "$DL"

    # eZy taskbar: the starting panel layout for new users (Debian's is kept aside)
    PD=/etc/xdg/xfce4/panel/default.xml
    dpkg-divert --package ezy-desktop --add --rename --divert "${PD}.debian" "$PD"
    install -D -m 0644 /usr/share/ezy-os/xfce/panel-default.xml "$PD"

    # Plymouth theme: eZy's own spinner + Debian's password-dialog images
    if [ -d /usr/share/plymouth/themes/spinner ]; then
        for f in /usr/share/plymouth/themes/spinner/*.png; do
            case "$(basename "$f")" in watermark.png|throbber-*|animation-*) continue ;; esac
            cp -f "$f" /usr/share/plymouth/themes/ezy/
        done
    fi

    # eZy-Icons: Papirus-Dark with teal folders (symlinks into Papirus)
    /usr/lib/ezy/ezy-icons-setup || true
    if command -v plymouth-set-default-theme >/dev/null 2>&1; then
        plymouth-set-default-theme ezy || true
    fi

    # Default browser + wallpaper
    update-alternatives --install /usr/bin/x-www-browser x-www-browser /usr/bin/ezy-browser 210
    for alt in desktop-background desktop-login-background; do
        link="/usr/share/images/desktop-base/${alt}"
        if update-alternatives --query "$alt" >/dev/null 2>&1; then
            update-alternatives --install "$link" "$alt" /usr/share/ezy-os/branding/wallpaper.png 100
            update-alternatives --set "$alt" /usr/share/ezy-os/branding/wallpaper.png
        fi
    done

    # First installation only: switch the firewall on (users may turn it off later)
    if [ -z "$2" ] && [ -f /etc/ufw/ufw.conf ]; then
        sed -i 's/^ENABLED=.*/ENABLED=yes/' /etc/ufw/ufw.conf
        systemctl enable ufw.service >/dev/null 2>&1 || true
    fi
    systemctl enable apparmor.service >/dev/null 2>&1 || true

    gtk-update-icon-cache -q -f -t /usr/share/icons/hicolor 2>/dev/null || true
    systemctl daemon-reload >/dev/null 2>&1 || true

    # Apply boot changes on installed systems (not while building the ISO)
    if [ -z "${DPKG_ROOT:-}" ] && [ ! -e /run/live/medium ] && [ -e /boot/grub/grub.cfg ] && command -v update-grub >/dev/null 2>&1; then
        update-grub >/dev/null 2>&1 || true
    fi
    if [ -e /boot/grub/grub.cfg ] && command -v update-initramfs >/dev/null 2>&1; then
        update-initramfs -u >/dev/null 2>&1 || true
    fi
fi
exit 0
EOF

cat > "${D}/DEBIAN/postrm" << 'EOF'
#!/bin/sh
set -e
if [ "$1" = "remove" ] || [ "$1" = "purge" ]; then
    rm -f /usr/lib/os-release
    dpkg-divert --package ezy-desktop --remove --rename \
        --divert /usr/lib/os-release.debian /usr/lib/os-release || true
    DL=/usr/share/desktop-base/debian-logos/logo-text-version-64.png
    rm -f "$DL"
    dpkg-divert --package ezy-desktop --remove --rename --divert "${DL}.debian" "$DL" || true
    PD=/etc/xdg/xfce4/panel/default.xml
    rm -f "$PD"
    dpkg-divert --package ezy-desktop --remove --rename --divert "${PD}.debian" "$PD" || true
    update-alternatives --remove x-www-browser /usr/bin/ezy-browser 2>/dev/null || true
    for alt in desktop-background desktop-login-background; do
        update-alternatives --remove "$alt" /usr/share/ezy-os/branding/wallpaper.png 2>/dev/null || true
    done
    # remove only the images postinst copied in (eZy's own images belong to the package)
    find /usr/share/plymouth/themes/ezy -name '*.png' ! -name watermark.png ! -name 'throbber-*' ! -name 'animation-*' -delete 2>/dev/null || true
    rm -rf /usr/share/icons/eZy-Icons
fi
exit 0
EOF
chmod 0755 "${D}/DEBIAN/postinst" "${D}/DEBIAN/postrm"

mkdir -p "${OUT}"
DEB="${OUT}/${PKG}_${VERSION}_all.deb"
dpkg-deb --root-owner-group -Zxz --build "${D}" "${DEB}"
( cd "${OUT}" && sha256sum "$(basename "${DEB}")" > "$(basename "${DEB}").sha256" )
echo "Built ${DEB}"
