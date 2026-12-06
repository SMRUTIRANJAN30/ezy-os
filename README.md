<div align="center">

<img src="branding/logo.svg" width="120" alt="eZy OS logo">

# eZy OS

**Easy · Private · Secure**

A free desktop operating system for everyone, built on **Debian 13**,
with its own **eZy Browser**, **eZy Center** and automatic updates.

[**⬇ Download eZy OS**](https://github.com/SMRUTIRANJAN30/ezy-os/releases/latest) ·
[What's new](CHANGELOG.md) ·
[Install guide](docs/INSTALLATION_GUIDE.md) ·
[Report a problem](https://github.com/SMRUTIRANJAN30/ezy-os/issues)

</div>

---

## Why eZy OS

| | |
|---|---|
| 🧭 **Easy from the first minute** | A clean dark desktop with one taskbar at the bottom and a start menu on the **Windows key**. eZy Center welcomes you and keeps everything in one place. |
| 🌐 **eZy Browser built in** | eZy OS's own browser, private by default: HTTPS-only, third-party cookies blocked, no telemetry, no sign-in sync, WebRTC IP-leak protection and DuckDuckGo search. |
| 🛡️ **Secure without effort** | Firewall on, AppArmor app confinement, kernel and network hardening, random Wi-Fi address per network, optional full-disk encryption, and **security updates installed automatically every day**. |
| 🔄 **Always up to date** | eZy Center checks for updates by itself and installs them with one click. New eZy OS versions arrive from this page's Releases. |
| 💻 **Runs almost anywhere** | Modern UEFI PCs (Secure Boot) and older BIOS PCs, from a USB stick or in a virtual machine. In VirtualBox the screen fits the window and copy/paste works. |
| 🧰 **Everything you need** | App store (Debian + Flathub), media codecs, Wi-Fi firmware, printers, Bluetooth, and Timeshift snapshots to undo a bad change. |

## Get eZy OS

1. Download **`ezy-os-<version>-amd64.iso`** from the
   [latest release](https://github.com/SMRUTIRANJAN30/ezy-os/releases/latest)
   (and check it with the `.sha256` file next to it).
2. **Try it** in a virtual machine, or write it to a USB stick with
   [balenaEtcher](https://etcher.balena.io/) or [Rufus](https://rufus.ie/) and start your PC from it.
3. Click **Install eZy OS** on the desktop and follow the steps.

**Try it in VirtualBox:** New VM → type *Linux / Debian (64-bit)*, **4 GB RAM**,
**2 CPUs**, **25 GB disk**, tick **Enable EFI**, attach the ISO, Start.
The menu starts eZy OS automatically after 5 seconds.

> **Windows tip:** if VirtualBox is slow or freezes, Windows' Hyper-V is in the
> way (Memory Integrity, WSL2, Virtual Machine Platform). VirtualBox then shows
> a green turtle icon in its status bar. See the [install guide](docs/INSTALLATION_GUIDE.md).

**Minimum:** 64-bit PC, 2 GB RAM (4 GB recommended), 20 GB disk.

## What's inside

* **eZy Center**: welcome, updates (system, apps and eZy OS), security status, backups, printers, Bluetooth,
  and **Help & support** (first steps, keyboard shortcuts, common problems, support contact).
* **eZy Browser**: the eZy start page and privacy settings on the Chromium engine.
* **XFCE desktop** with the eZy dark theme, Papirus icons and Noto fonts.
* **Calamares installer**: guided install, dual boot with Windows, encryption.
* Details: [Security architecture](docs/SECURITY_ARCHITECTURE.md).

---

## For developers

Every eZy file ships in one Debian package, **`ezy-desktop`**. Pushing a tag
`vX.Y.Z` makes GitHub build the ISO and publish a release with the ISO and the
package; installed PCs then offer the update in eZy Center.
See the [developer guide](docs/DEVELOPER_GUIDE.md).

```text
ezy-os/
├── .github/workflows/build-iso.yml  # cloud build (Debian 13 container) + release
├── apps/ezy-browser/                # eZy Browser start page, settings, launcher
├── apps/ezy-center/                 # eZy Center
├── branding/                        # logo, wallpaper, boot screens (SVG)
├── config/                          # system, security, desktop and update settings
├── desktop/                         # menu and autostart entries
├── packages/                        # package list + installer (Calamares) config
├── scripts/                         # package builder, updater, installer launcher
├── build.sh                         # builds the ISO
├── CHANGELOG.md                     # shown in eZy Center → What's new
└── VERSION
```

**Build the ISO yourself** (needs Debian's live-build; Ubuntu's is too old):

```bash
# any Linux with Docker
sudo docker run --rm --privileged -v "$PWD":/src -w /src debian:trixie ./build.sh
# or on Debian 13
sudo ./build.sh
```

## License

eZy OS's own files are under the [MIT License](LICENSE). Debian, the Linux
kernel and the other included software keep their own open-source licenses.

## Credits

eZy OS is created and developed by **Smrutiranjan Sahoo** (founder and main developer).

<div align="center"><sub>Made by Smrutiranjan Sahoo · eZy OS is not affiliated with Debian.</sub></div>
