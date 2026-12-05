# 🛠️ eZy OS - Developer & Maintainer Guide

This guide is for developers and maintainers of **eZy OS** to add new software, patch bugs, upgrade components, and release new ISO versions.

---

## 1. Versioning Strategy

eZy OS follows **Semantic Versioning** (`MAJOR.MINOR.PATCH`):
* **MAJOR (e.g., 2.0.0):** Significant redesign, new base Debian release (e.g., Trixie/Forky), or major architectural overhaul.
* **MINOR (e.g., 1.1.0):** New software additions, desktop environment upgrades, feature releases.
* **PATCH (e.g., 1.0.1):** Security patches, bug fixes, package updates.

Current Version: `2.1.0` (tracked in `VERSION`; it is also the `ezy-desktop` package version).

---

## 2. How to Add New Software or Apps

To bundle a new custom app or software in the next ISO build:

1. **Add App Source Files:**
   * Place your app folder inside `apps/<your-app-name>/`.
2. **Create a Desktop Entry (`.desktop`):**
   * Add a file `apps/<your-app-name>/<app-name>.desktop`:
     ```ini
     [Desktop Entry]
     Type=Application
     Name=My App
     Exec=/usr/local/bin/<app-name>
     Icon=utilities-terminal
     Categories=Utility;
     ```
3. **Register in `scripts/build-ezy-desktop-deb.sh`** (so it is part of the
   `ezy-desktop` package and reaches installed PCs as an update):
     ```bash
     put 0644 "${ROOT}/apps/my-app/index.html" /usr/share/ezy-os/apps/my-app/index.html
     put 0644 "${ROOT}/apps/my-app/my-app.desktop" /usr/share/applications/my-app.desktop
     ```
4. **If App Needs Debian Packages:**
   * Add the package name directly to `packages/package-list.chroot`.

---

## 3. How Updates Reach Installed PCs

eZy OS gets updates from two places:

| What | Where it comes from | How it is installed |
|------|---------------------|---------------------|
| Debian packages (kernel, apps, security fixes) | Debian 13 mirrors | **Automatically every day** for security fixes (unattended-upgrades); everything else via **eZy Center → Updates** |
| Flatpak apps | Flathub | eZy Center → Updates, or the Software app |
| **eZy OS itself** (branding, eZy Browser, eZy Center, security defaults) | the **`ezy-desktop`** package attached to your **GitHub Releases** | eZy Center shows the release notes and installs it with one click |

Every installed PC runs `ezy-update-notifier`, which checks every 6 hours and
shows a desktop notification when updates or a new eZy release are available.

**So anything you change in this repository reaches users like this:**
1. Change files (e.g. `apps/ezy-browser/`, `config/`, `branding/`).
2. Bump `VERSION` (e.g. `2.0.0` → `2.1.0`) and describe the change at the top of
   `CHANGELOG.md` (users see it under **eZy Center → What's new**).
3. Commit, tag and push:
   ```bash
   git commit -am "eZy OS 2.1.0: <what changed>"
   git tag v2.1.0
   git push origin main --tags
   ```
4. GitHub Actions builds the new ISO **and** `ezy-desktop_2.1.0_all.deb` (+ `.sha256`)
   and attaches them to the Release. **Write the release notes in the GitHub Release**:
   that text is what eZy Center shows next to "eZy OS 2.1.0 is available".
5. Installed PCs see the update within 6 hours; the user clicks **Install**.

The update source is set in `config/ezy/update.conf` (`EZY_REPO="owner/repo"`).
**Set it to your real GitHub repository before the first release.**

> **Security note:** eZy updates are downloaded only over HTTPS from
> `github.com/<EZY_REPO>/releases/download/…` and checked against their
> `.sha256`. Both files come from the same GitHub Release, so this protects
> against corrupted downloads, not against a compromised GitHub account. The
> stronger next step is a **GPG-signed APT repository** for `ezy-desktop`
> (e.g. on GitHub Pages with `reprepro`): then updates arrive through normal
> `apt` and are verified by a key that never leaves your control.

---

## 4. How to Build the ISO Locally

`build.sh` needs **Debian** with Debian's `live-build` (Ubuntu's `live-build`
3.0~a57 is from 2012 and makes broken, BIOS-only ISOs; the script refuses it).

* **Any Linux / WSL with Docker** (recommended):
  ```bash
  sudo docker run --rm --privileged -v "$PWD":/src -w /src debian:trixie ./build.sh
  ```
* **Debian 13 machine or VM:** `sudo ./build.sh`

Outputs in the project folder: `ezy-os-<version>-amd64.iso`, its `.sha256`,
and `ezy-desktop_<version>_all.deb`. Expect 30–60 minutes and ~15 GB of disk.

---

## 5. Testing the ISO in VirtualBox / QEMU

To test the ISO without flashing a physical USB:
* **In QEMU (Linux/WSL):**
  ```bash
  qemu-system-x86_64 -m 4G -enable-kvm -cdrom ezy-os-2.1.0-amd64.iso -boot d
  ```
* **In VirtualBox (Windows):**
  1. Create a new VM: Type `Linux`, Version `Debian (64-bit)`.
  2. Memory: `4096 MB`, Processors: `2 cores`.
  3. Under **Storage**, attach `ezy-os-2.1.0-amd64.iso` to the Optical Drive.
  4. Under **System**, enable **EFI (special OSes only)**.
  5. Start the VM.

