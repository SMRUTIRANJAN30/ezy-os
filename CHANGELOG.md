# eZy OS — What's new

## 2.2.1 "Apex" (2026-12)

### Fixed
- **The clock now sets itself from the internet.** eZy OS had no time-sync
  service, so the clock could drift and HTTPS sites and updates could fail.
- **Dual boot with Windows shows the right time in both.** When the installer
  finds Windows, eZy OS keeps the PC's clock in local time, as Windows does.

### Faster and safer
- **Faster downloads:** TCP timestamps are back on (modern kernels randomise
  them, so they no longer reveal how long the PC has been running).
- **Code editors and sync tools keep working with big folders:** the
  file-watching limit is raised from about 30,000 to 524,288.
- **Compressed memory (zram) is always on** and uses zstd, which fits more
  into RAM on PCs with little memory.
- **The EFI boot partition is readable by the administrator only.**

## 2.2.0 "Apex" (2026-12)

### A new look
- **New eZy colours:** calm graphite surfaces with one jade accent and warm amber
  for things that need attention, everywhere: desktop, windows, menus, login
  screen, boot menu, installer, eZy Center and eZy Browser.
- **eZy-Dark desktop theme** and **teal folder icons** replace the blue ones.
- **New wallpaper:** graphite hills at dawn.
- **New eZy logo:** a clean, flat shield.
- **eZy Center redesigned:** clear line icons instead of emoji, a welcome header,
  smooth page and card animations, live status lights on the Security page.
  Animations switch off when the system asks for reduced motion.
- **New boot animation:** an eZy spinner while starting, and a ring that
  completes when eZy OS is ready.

### Removed
- The "Private AI" assistant panel in eZy Browser. It could not summarise
  pages and only ran a web search, so it is gone.

### Help, support and credits
- **Help & support** page in eZy Center (also in the menu as *eZy Help & Support*):
  first steps, keyboard shortcuts, answers to common problems, a support
  contact and a "Copy system details" button for support requests.
- **About** page: eZy OS is created and developed by **Smrutiranjan Sahoo**.

### Fixed
- **VirtualBox:** the screen now really fits the VirtualBox window and copy/paste
  works. The VirtualBox guest programs were missing in 2.1.0 (Debian 13 no longer
  ships them); they now come from Oracle's Guest Additions, checked by checksum.
- **Boot menu entries are readable** when the menu falls back to text mode.
- **Faster start:** a 6-second library cache rebuild no longer runs at every
  start of the live system, and fewer boot messages are shown.
- **eZy Center opens faster:** the Welcome page no longer waits for the full
  update list.
- The eZy menu shows the eZy logo as your picture instead of Debian's.

### Lighter and smoother
- fail2ban removed (it guards remote logins, which a desktop does not offer).
- Better use of compressed memory (zram) on PCs with little RAM.
- System logs are limited to 200 MB.

## 2.1.0 "Apex" (2026-12)

### New look
- **eZy dark theme** (Arc-Dark) with Papirus icons and Noto fonts, also on the login screen.
- **One taskbar at the bottom**: eZy menu, open windows, tray, volume, battery,
  notifications, clock and show-desktop.
- **The Windows key opens the eZy menu**, with eZy Browser, eZy Center, Files,
  Terminal, Software and Settings as favourites.

## 2.0.1 "Apex" (2026-12)

### Fixed
- **Screen size in VirtualBox:** the screen now resizes to fit the VirtualBox
  window (VirtualBox guest programs included), and copy/paste works between
  Windows and eZy OS. On real PCs and other hypervisors nothing changes.
- **Boot menu starts eZy OS automatically** after 5 seconds instead of waiting.
- **Faster start-up:** the system image uses zstd compression (much quicker to
  read than xz), and GNOME Software no longer starts in the background at login.
- **Browser error at start-up removed:** uBlock Origin is no longer included
  (Debian 13's version does not work with Chromium 156).
- **"Check for updates" now really checks online** (it only re-read the old
  list before), with no password needed. The Updates page also checks by
  itself when the last check is older than 6 hours.
- **"Install eZy OS update" no longer shows when you are up to date** (hidden
  buttons were still visible), and the live session explains that updates
  work after installing instead of failing.
- **Installer starts the safe way:** a clean administrator session (pkexec,
  like Debian), the stale live /etc/fstab moved aside, and only one installer
  can run at a time (a second click used to start a second installer).
- **Updates:** eZy OS releases are published at
  github.com/SMRUTIRANJAN30/ezy-os, where eZy Center looks for new versions.

## 2.0.0 "Apex" (2026-12)

**New name: eZy OS** (formerly Pikun OS).

**New base: Debian 13 "Trixie"** — the current Debian stable release, supported
with security updates until about 2030 (Pikun OS 1.0 used Debian 12, whose regular
security support ended in June 2026).

### Easy to use
- **eZy Center**: one place for updates, security status, help and tools.
  Opens on first login with a welcome screen.
- **Update notifications**: eZy tells you when system, app or eZy OS
  updates are ready, and installs them with one click.
- **Software app store** (GNOME Software + Flathub) for one-click apps.
- **Timeshift backups**: undo a bad update or change with a system snapshot.
- Printers, Bluetooth, media codecs and Wi-Fi firmware included.
- Dual-boot friendly: Windows appears in the boot menu automatically.

### eZy Browser
- The built-in browser is now **eZy Browser** (formerly Nova) with a new icon.
- It opens real websites in a hardened Chromium engine, with protections set
  for the whole system: HTTPS-only, third-party cookies blocked, no telemetry
  or sign-in sync, WebRTC IP-leak protection, DuckDuckGo search, and location
  and notification requests blocked.
- History and bookmarks are saved on your PC; invented statistics and demo
  pages were removed, so everything it shows is real.

### Security
- Automatic daily security updates (unattended-upgrades).
- Firewall (UFW) really switched on — it was silently off in 1.0.
- AppArmor app confinement, kernel & network hardening (sysctl).
- Extra kernel hardening boot options (heap/stack randomisation, no vsyscall).
- Wi-Fi privacy: random MAC address per network.
- Optional full-disk encryption (LUKS) in the installer.

### Fixed
- The ISO now boots on modern **UEFI** PCs (1.0 was BIOS-only).
- The installer no longer crashes at start, and installs the bootloader offline.
- eZy Browser now opens real websites and searches.
- eZy branding everywhere: boot menu, boot splash, login screen, wallpaper.
- The installer removes itself and the live-session tools from the installed PC,
  and uses a swap file instead of a large swap partition.

## 1.0.0 "Apex"
- First release, as Pikun OS (Debian 12 based).
