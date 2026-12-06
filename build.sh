#!/usr/bin/env bash
# ==============================================================================
# eZy OS - Master ISO Build Automation Script
# Target: Bootable hybrid UEFI + BIOS live ISO (Debian 13 "Trixie" base)
#
# MUST run on Debian (best: a `debian:trixie` container) with Debian's own
# live-build (>= 1:20230502). Ubuntu's live-build package is version 3.0~a57
# from 2012: it produces a BIOS-only ISO with a broken boot menu and broken
# live-config, so this script refuses to use it. On Ubuntu/WSL/any Linux use:
#
#   sudo docker run --rm --privileged -v "$PWD":/src -w /src debian:trixie ./build.sh
# ==============================================================================
set -euo pipefail

if [ "$EUID" -ne 0 ]; then
    echo "❌ Error: Please run build.sh as root (sudo ./build.sh)"
    exit 1
fi

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DISTRO_NAME="ezy-os"
DISTRO_VERSION="$(tr -d '[:space:]' < "${PROJECT_ROOT}/VERSION")"
OUTPUT_ISO="${PROJECT_ROOT}/${DISTRO_NAME}-${DISTRO_VERSION}-amd64.iso"

# live-build needs a native Linux filesystem (not NTFS / a Windows mount)
if [[ "${PROJECT_ROOT}" =~ ^/mnt/[a-z]/ ]]; then
    BUILD_DIR="/var/tmp/ezy-os-build"
    echo "💡 Windows filesystem mount detected. Building in ${BUILD_DIR}"
else
    BUILD_DIR="${PROJECT_ROOT}/build-workdir"
fi

echo "========================================================"
echo "   🚀 Starting eZy OS Live ISO Build Pipeline"
echo "   Distro: ${DISTRO_NAME} (${DISTRO_VERSION})"
echo "   Date:   $(date)"
echo "========================================================"

# ------------------------------------------------------------------------------
# Step 1: Host checks + build dependencies
# ------------------------------------------------------------------------------
echo "[1/6] Checking host and installing build dependencies..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq \
    live-build \
    debootstrap \
    squashfs-tools \
    xorriso \
    isolinux \
    syslinux-common \
    syslinux-utils \
    grub-pc-bin \
    grub-efi-amd64-bin \
    grub-efi-amd64-signed \
    shim-signed \
    mtools \
    dosfstools \
    librsvg2-bin \
    arc-theme \
    libglib2.0-bin \
    python3 \
    fonts-dejavu-core \
    rsync \
    ca-certificates \
    dpkg-dev

LB_VERSION="$(dpkg-query -W -f='${Version}' live-build)"
if dpkg --compare-versions "${LB_VERSION}" lt "1:20230502"; then
    echo "❌ Error: live-build ${LB_VERSION} is too old (need >= 1:20230502 from Debian)."
    echo "   Build inside Debian instead:"
    echo "   sudo docker run --rm --privileged -v \"\$PWD\":/src -w /src debian:trixie ./build.sh"
    exit 1
fi
echo "   live-build ${LB_VERSION} OK"

# ------------------------------------------------------------------------------
# Step 2: Prepare build directory (keeps the downloaded package cache)
# ------------------------------------------------------------------------------
mkdir -p "${BUILD_DIR}"
cd "${BUILD_DIR}"
if [ -d config ]; then
    lb clean           # removes chroot/binary/stages but keeps cache/
fi
rm -rf config auto

# ------------------------------------------------------------------------------
# Step 3: Configure live-build
# ------------------------------------------------------------------------------
echo "[2/6] Configuring live-build environment..."
lb config \
    --mode debian \
    --distribution trixie \
    --archive-areas "main contrib non-free non-free-firmware" \
    --architecture amd64 \
    --linux-flavours amd64 \
    --binary-image iso-hybrid \
    --bootloaders "syslinux,grub-efi" \
    --uefi-secure-boot auto \
    --debian-installer none \
    --firmware-chroot false \
    --firmware-binary false \
    --security true \
    --updates true \
    --cache true \
    --apt-recommends true \
    --chroot-squashfs-compression-type zstd \
    --bootappend-live "boot=live components quiet splash loglevel=3 timezone=Asia/Kolkata hostname=ezy username=user slab_nomerge page_alloc.shuffle=1 randomize_kstack_offset=on vsyscall=none debugfs=off" \
    --mirror-bootstrap "http://deb.debian.org/debian/" \
    --mirror-chroot "http://deb.debian.org/debian/" \
    --mirror-chroot-security "http://deb.debian.org/debian-security/" \
    --mirror-binary "http://deb.debian.org/debian/" \
    --mirror-binary-security "http://deb.debian.org/debian-security/" \
    --iso-application "eZy OS Live" \
    --iso-publisher "eZy OS Team" \
    --iso-volume "EZY_OS_2_0" \
    --memtest none

# ------------------------------------------------------------------------------
# Step 4: Package manifest
# ------------------------------------------------------------------------------
echo "[3/6] Injecting package manifest..."
mkdir -p config/package-lists
cp "${PROJECT_ROOT}/packages/package-list.chroot" config/package-lists/desktop.list.chroot

# ------------------------------------------------------------------------------
# Step 5: eZy package, installer config, boot menu branding, chroot hook
# ------------------------------------------------------------------------------
echo "[4/6] Building ezy-desktop package & injecting installer + boot branding..."

# 5.1 All eZy files (branding, eZy Browser, eZy Center, security config,
#     updater) ship as one .deb so installed PCs can receive future updates.
mkdir -p config/packages.chroot
rm -rf "${BUILD_DIR}/ezy-deb"
bash "${PROJECT_ROOT}/scripts/build-ezy-desktop-deb.sh" "${BUILD_DIR}/ezy-deb"
cp "${BUILD_DIR}"/ezy-deb/ezy-desktop_*_all.deb config/packages.chroot/
cp "${BUILD_DIR}"/ezy-deb/ezy-desktop_*_all.deb* "${PROJECT_ROOT}/"

# 5.2 Calamares installer (live session only): sequence, modules, branding images.
#     Calamares aborts at start-up if any image named in branding.desc is missing.
INC="config/includes.chroot"
# Live session user shown as "eZy Live User" (instead of "Debian Live user")
mkdir -p "${INC}/etc/live/config.conf.d"
echo 'LIVE_USER_FULLNAME="eZy Live User"' > "${INC}/etc/live/config.conf.d/ezy.conf"
# VirtualBox: screen fits the window, shared clipboard, time sync
# (the programs themselves are added by the chroot hook below)
install -D -m 0644 "${PROJECT_ROOT}/config/vbox/vboxservice.service" "${INC}/etc/systemd/system/vboxservice.service"
install -D -m 0644 "${PROJECT_ROOT}/config/vbox/60-vboxguest.rules" "${INC}/etc/udev/rules.d/60-vboxguest.rules"
install -D -m 0755 "${PROJECT_ROOT}/config/vbox/ezy-vbox-client" "${INC}/usr/lib/ezy/ezy-vbox-client"
install -D -m 0644 "${PROJECT_ROOT}/config/vbox/ezy-vbox-client.desktop" "${INC}/etc/xdg/autostart/ezy-vbox-client.desktop"
CAL="${PROJECT_ROOT}/packages/calamares"
BRAND="${INC}/etc/calamares/branding/ezy"
mkdir -p "${BRAND}" "${INC}/etc/calamares/modules"
cp "${CAL}/settings.conf" "${INC}/etc/calamares/"
cp "${CAL}"/modules/*.conf "${INC}/etc/calamares/modules/"
cp "${CAL}/branding/ezy/branding.desc" "${PROJECT_ROOT}/branding/logo.svg" "${BRAND}/"
sed -i "s/__EZY_VERSION__/${DISTRO_VERSION%.0}/g" "${BRAND}/branding.desc"   # 2.0.0 -> 2.0
rsvg-convert -w 128 -h 128 "${PROJECT_ROOT}/branding/logo.svg" -o "${BRAND}/logo.png"
rsvg-convert -w 300 -h 300 "${PROJECT_ROOT}/branding/logo.svg" -o "${BRAND}/welcome.png"
rsvg-convert -w 800 -h 450 "${PROJECT_ROOT}/branding/wallpaper.svg" -o "${BRAND}/slide1.png"
for img in logo.png welcome.png slide1.png; do
    [ -s "${BRAND}/${img}" ] || { echo "❌ Error: failed to render ${img}"; exit 1; }
done

# 5.3 Boot menu branding (BIOS isolinux + UEFI GRUB): eZy splash and labels
#   live-build (Debian 13) renders config/bootloaders/splash.svg into the BIOS and
#   UEFI menu backgrounds, so that file is replaced with the eZy design.
cp -a /usr/share/live/build/bootloaders config/
find config/bootloaders -name 'splash.svg' -o -name 'splash.svg.in' | while IFS= read -r f; do
    cp "${PROJECT_ROOT}/branding/bootmenu.svg" "$f"
done
cp "${PROJECT_ROOT}/branding/bootmenu.svg" config/bootloaders/splash.svg
find config/bootloaders -name 'splash.png' -delete     # let live-build render ours
sed -i 's|^title-text:.*|title-text: ""|' config/bootloaders/grub-pc/live-theme/theme.txt
sed -i 's|^menu title Boot menu|menu title eZy OS|' config/bootloaders/syslinux_common/menu.cfg

#   Menu entry names are generated by live-build itself; rename them in the
#   finished boot files (binary hooks run after the boot menus are written).
mkdir -p config/hooks/normal
cat << 'HOOK' > config/hooks/normal/9000-ezy-bootmenu.hook.binary
#!/bin/sh
# runs inside binary/
set -e
for f in boot/grub/*.cfg isolinux/*.cfg; do
    [ -f "$f" ] || continue
    sed -i -E \
        -e 's/Live system \(([a-z0-9_-]+) fail-safe mode\)/eZy OS (safe mode)/g' \
        -e 's/Live system \(([a-z0-9_-]+)\)/Start eZy OS/g' \
        -e 's/Live system/eZy OS/g' \
        -e 's#Debian GNU/Linux#eZy OS#g' \
        -e 's/Live Boot Menu with GRUB//g' \
        "$f"
done
# Readable boot menu: if GRUB falls back to its text menu (seen in VirtualBox
# with UEFI), its default colours left the entries invisible on the black box
if [ -f boot/grub/theme.cfg ]; then
    sed -i -e 's|^set color_normal=.*|set color_normal=white/black|' \
           -e 's|^set color_highlight=.*|set color_highlight=black/green|' boot/grub/theme.cfg
    printf 'set menu_color_normal=white/black\nset menu_color_highlight=black/green\n' >> boot/grub/theme.cfg
fi
# Start eZy OS automatically after 5 seconds (live-build's menus wait forever)
if [ -f boot/grub/grub.cfg ]; then
    printf '\nset default=0\nset timeout=5\n' >> boot/grub/grub.cfg
fi
if [ -f isolinux/isolinux.cfg ]; then
    if grep -qi '^timeout' isolinux/isolinux.cfg; then
        sed -i 's/^[Tt][Ii][Mm][Ee][Oo][Uu][Tt].*/timeout 50/' isolinux/isolinux.cfg
    else
        echo 'timeout 50' >> isolinux/isolinux.cfg
    fi
fi
HOOK
chmod +x config/hooks/normal/9000-ezy-bootmenu.hook.binary

# 5.4 Chroot hook: things that cannot be done by copying files
mkdir -p config/hooks/normal
cat << 'HOOK' > config/hooks/normal/0999-ezy-setup.hook.chroot
#!/bin/sh
set -e

# Debian's own "Install Debian" icon: eZy has its own installer icon
rm -f /etc/xdg/autostart/calamares-desktop-icon.desktop /etc/skel/Desktop/install-debian.desktop
if [ -f /usr/share/applications/install-debian.desktop ]; then
    grep -q '^NoDisplay=true' /usr/share/applications/install-debian.desktop || \
        echo "NoDisplay=true" >> /usr/share/applications/install-debian.desktop
fi

# App store: add Flathub (needs network during the build; skipped if offline)
flatpak remote-add --system --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo || true

# VirtualBox guest programs (VBoxService, VBoxClient, VBoxDRMClient): screen
# fits the window, shared clipboard, time sync. Debian 13 no longer ships them,
# so they come from Oracle's Guest Additions ISO, checked against Oracle's
# SHA256SUMS. The kernel driver (vboxguest) is already in Debian's kernel, so
# nothing is compiled. Tested on eZy OS 2.1.0 with VirtualBox 7.2.22.
# Skipped (with a warning) if the download fails: the ISO still works elsewhere.
VBT="$(mktemp -d)"
VBOX_BASE=https://download.virtualbox.org/virtualbox
apt-get install -y --no-install-recommends xorriso bzip2 curl
VBOX_VER="$(curl -fsSL --retry 3 "$VBOX_BASE/LATEST-STABLE.TXT" | tr -d '[:space:]')" || VBOX_VER=""
echo "$VBOX_VER" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$' || VBOX_VER=7.2.22
GA="VBoxGuestAdditions_${VBOX_VER}.iso"
if curl -fsSL --retry 3 -o "$VBT/$GA" "$VBOX_BASE/$VBOX_VER/$GA" \
   && curl -fsSL --retry 3 -o "$VBT/SHA256SUMS" "$VBOX_BASE/$VBOX_VER/SHA256SUMS" \
   && (cd "$VBT" && grep " \*\?$GA\$" SHA256SUMS | sed 's/ \*/  /' | sha256sum -c -) \
   && xorriso -osirrox on -indev "$VBT/$GA" -extract /VBoxLinuxAdditions.run "$VBT/ga.run" >/dev/null 2>&1 \
   && sh "$VBT/ga.run" --noexec --nox11 --target "$VBT/run" >/dev/null \
   && mkdir -p "$VBT/ga" && tar -xjf "$VBT/run/VBoxGuestAdditions-amd64.tar.bz2" -C "$VBT/ga"; then
    for b in VBoxClient VBoxControl VBoxDRMClient; do
        f="$(find "$VBT/ga" -type f -name "$b" | head -n 1)"
        if [ -n "$f" ]; then install -m 0755 "$f" "/usr/bin/$b"; fi
    done
    f="$(find "$VBT/ga" -type f -name VBoxService | head -n 1)"
    if [ -n "$f" ]; then install -m 0755 "$f" /usr/sbin/VBoxService; fi
    if [ -x /usr/sbin/VBoxService ]; then systemctl enable vboxservice.service || true; fi
    echo "VirtualBox guest programs ${VBOX_VER}: $(ls /usr/bin/VBoxClient /usr/bin/VBoxDRMClient /usr/sbin/VBoxService 2>/dev/null | tr '\n' ' ')"
else
    echo "WARNING: VirtualBox guest programs not added (download or checksum failed)"
fi
apt-get purge -y xorriso || true
rm -rf "$VBT"

# Faster login: GNOME Software's background service is not needed at start-up
# (eZy's update notifier checks for updates instead)
rm -f /etc/xdg/autostart/org.gnome.Software.desktop /etc/xdg/autostart/gnome-software-service.desktop

# OS name: /etc/os-release must be Debian's link to /usr/lib/os-release (eZy's)
[ -L /etc/os-release ] || ln -sf ../usr/lib/os-release /etc/os-release

# Menu and login picture of every new user: the eZy logo (instead of Debian's)
if [ -f /usr/share/ezy-os/branding/logo-256.png ]; then
    install -m 0644 /usr/share/ezy-os/branding/logo-256.png /etc/skel/.face
fi

# Default browser + boot splash inside the live image's initramfs
update-alternatives --set x-www-browser /usr/bin/ezy-browser || true
plymouth-set-default-theme ezy || true
update-initramfs -u -k all

# Nothing changes in /usr after this point: mark /etc and /var as up to date so
# ldconfig and friends do not run again at every start of the live system
touch /etc/.updated /var/.updated
HOOK
chmod +x config/hooks/normal/0999-ezy-setup.hook.chroot

# ------------------------------------------------------------------------------
# Step 6: Build the ISO
# ------------------------------------------------------------------------------
echo "[5/6] Building eZy OS image (bootstrap, chroot, squashfs, ISO)..."
lb build

# ------------------------------------------------------------------------------
# Step 7: Collect output + checksum
# ------------------------------------------------------------------------------
ISO_FOUND="$(find . -maxdepth 1 -name '*.iso' | head -n 1)"
if [ -n "${ISO_FOUND}" ] && [ -f "${ISO_FOUND}" ]; then
    mv -f "${ISO_FOUND}" "${OUTPUT_ISO}"
    echo "[6/6] Generating SHA256 checksum..."
    cd "$(dirname "${OUTPUT_ISO}")"
    sha256sum "$(basename "${OUTPUT_ISO}")" > "$(basename "${OUTPUT_ISO}").sha256"
    echo "========================================================"
    echo "   🎉 SUCCESS! eZy OS ISO created"
    echo "   File: ${OUTPUT_ISO} ($(du -h "${OUTPUT_ISO}" | cut -f1))"
    echo "   Hash: ${OUTPUT_ISO}.sha256"
    echo "========================================================"
else
    echo "❌ Error: Build finished but no ISO file was found. See ${BUILD_DIR}/build.log"
    exit 1
fi
