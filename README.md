# 🌟 eZy OS — Easy, Private, Secure Linux

*(formerly "Pikun OS")*

<div align="center">

```text
       _____       ___  ____
   ___|__  /_   _ / _ \/ ___|
  / _ \ / /| | | | | | \___ \
 |  __// /_| |_| | |_| |___) |
  \___/____|\__, |\___/|____/
            |___/             
```

**eZy OS 2.0 (Apex)** — an easy desktop Linux built on **Debian 13 "Trixie"**,
with its own **eZy Browser**, **eZy Center** (updates, security, welcome) and
the **Calamares** graphical installer.

</div>

---

## ⚡ Highlights

**Easy**
* XFCE desktop, light enough for older PCs; first-login **Welcome** screen.
* **eZy Center**: updates, security status, backups, printers, Bluetooth in one place.
* **Software** app store (Debian + Flathub), media codecs, Wi-Fi firmware.
* **Timeshift** snapshots to undo bad changes; dual boot with Windows.
* Hybrid ISO that boots on **UEFI** (Secure Boot capable) and legacy **BIOS** PCs.

**Secure**
* Automatic daily **security updates** (unattended-upgrades).
* **UFW firewall** on (blocks all unsolicited incoming connections).
* **AppArmor** confinement, kernel + network hardening (sysctl, boot options).
* Random Wi-Fi MAC address per network; optional **full-disk encryption** (LUKS).
* Details: [Security Architecture](docs/SECURITY_ARCHITECTURE.md).

**Always up to date**
* All eZy files ship as the **`ezy-desktop`** Debian package. Each GitHub
  release publishes a new version; eZy Center and the update notifier show
  its release notes and install it with one click. See
  [How updates reach users](docs/DEVELOPER_GUIDE.md#3-how-updates-reach-installed-pcs).

---

## 📂 Project Structure

```text
ezy-os/
├── .github/workflows/build-iso.yml   # Cloud build (Debian 13 container) + release
├── apps/
│   ├── ezy-browser/                 # eZy Browser UI + local server + launcher
│   └── ezy-center/                 # eZy Center (updates, security, welcome)
├── branding/                         # logo, wallpaper, boot splash (SVG sources)
├── config/                           # os-release, sysctl, GRUB, NetworkManager, apt,
│                                     # LightDM, polkit, Plymouth, update source
├── desktop/                          # menu entries + autostart entries
├── packages/
│   ├── package-list.chroot           # Debian packages in the ISO
│   └── calamares/                    # installer sequence, modules, branding
├── scripts/
│   ├── build-ezy-desktop-deb.sh    # builds ezy-desktop_<ver>_all.deb
│   ├── ezy-center                  # eZy Center launcher
│   ├── ezy-update                  # root updater (runs via pkexec)
│   ├── ezy-update-notifier         # "updates available" notifications
│   └── ezy-session-setup           # per-login desktop setup
├── build.sh                          # master ISO build script
├── CHANGELOG.md                      # shown in eZy Center → What's new
└── VERSION
```

---

## 🚀 Building the ISO

`build.sh` must run on **Debian** with Debian's live-build. Ubuntu's `live-build`
is a 2012 version (3.0~a57) that produces a broken, BIOS-only ISO — the script
refuses to use it.

### 1. GitHub Actions (recommended)
Push the repository to GitHub, then **Actions → Build eZy OS ISO → Run workflow**,
or push a tag (`git tag v2.0.1 && git push origin --tags`) to also publish a Release
(ISOs over 2 GiB are split into parts: rejoin with `cat ezy-os-*.iso.part-* > ezy-os.iso`).

### 2. Locally, any Linux with Docker
```bash
sudo docker run --rm --privileged -v "$PWD":/src -w /src debian:trixie ./build.sh
```

### 3. Locally on Debian 13
```bash
sudo ./build.sh
```

---

## 📚 Documentation
* [📖 Installation & Flashing Guide](docs/INSTALLATION_GUIDE.md)
* [🛡️ Security Architecture & Hardening](docs/SECURITY_ARCHITECTURE.md)
* [🛠️ Developer & Maintainer Guide](docs/DEVELOPER_GUIDE.md)

## 📜 License
eZy OS is licensed under the MIT License. The Linux kernel and upstream components keep their own (GPL and other open-source) licenses.
