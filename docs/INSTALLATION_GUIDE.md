# 📖 eZy OS - End-User Installation Guide

Welcome to **eZy OS**! This guide walks you through downloading, creating a bootable USB drive, testing the Live environment, and installing eZy OS permanently on your PC or in a Virtual Machine.

---

## 💻 System Requirements

| Specification | Minimum | Recommended |
| :--- | :--- | :--- |
| **Processor** | 64-bit Dual-Core x86_64 CPU | 64-bit Quad-Core CPU or better |
| **RAM** | 2 GB | 4 GB or more |
| **Storage** | 20 GB free disk space | 40 GB+ SSD |
| **USB Drive** | 4 GB flash drive | 8 GB+ USB 3.0 flash drive |
| **Firmware** | UEFI or Legacy BIOS | UEFI with Secure Boot (or disabled) |

---

## Step 1: Create a Bootable USB Drive

You will need the `ezy-os-1.0-apex-amd64.iso` file and a USB flash drive (minimum 4 GB).

### Option A: Using Rufus (Windows)
1. Download [Rufus](https://rufus.ie/).
2. Insert your USB flash drive.
3. In Rufus:
   * **Device:** Select your USB drive.
   * **Boot selection:** Click **SELECT** and choose `ezy-os-1.0-apex-amd64.iso`.
   * **Partition scheme:** Choose **GPT** for modern UEFI PCs (or **MBR** for older PCs).
   * **File system:** FAT32 (Default).
4. Click **START**. If prompted between ISO mode and DD mode, choose **ISO Image Mode (Recommended)**.
5. Wait for Rufus to finish flashing.

### Option B: Using BalenaEtcher (Windows / Mac / Linux)
1. Download [balenaEtcher](https://etcher.balena.io/).
2. Click **Flash from file** and select `ezy-os-1.0-apex-amd64.iso`.
3. Select your USB drive.
4. Click **Flash!**.

---

## Step 2: Booting into eZy OS Live Environment

1. Turn off your target computer.
2. Plug the bootable USB drive into a USB 3.0 port.
3. Power on the PC and immediately press your computer's **Boot Menu Key**:
   * **ASUS:** `F8` or `Esc`
   * **Dell:** `F12`
   * **HP:** `F9` or `Esc`
   * **Lenovo:** `F12` or `Fn + F12`
   * **Acer:** `F12`
   * **Gigabyte / MSI:** `F12` or `F11`
4. In the boot menu, select your USB flash drive (prefer the entry starting with `UEFI:`).
5. At the boot menu, choose the first **eZy OS Live** entry.
6. eZy OS starts and logs in automatically. The **eZy Center** welcome
   window opens with an **Install eZy OS** button.

> [!NOTE]
> The Live environment runs entirely in memory without modifying your hard drive. You can test your WiFi, sound, and the pre-installed **eZy Browser** safely!

---

## Step 3: Installing eZy OS to Your Hard Drive

Once on the desktop:
1. Double-click the **Install eZy OS** icon on the desktop.
2. The **Calamares Graphical Installer** will open:
   * **Welcome:** Select your language and click **Next**.
   * **Location:** Choose your timezone and city.
   * **Keyboard:** Choose your keyboard layout.
   * **Partitions:**
     * *Erase disk (Easiest):* Installs eZy OS on the entire drive. You can optionally check **Encrypt system** with LUKS for military-grade disk encryption.
     * *Install alongside:* Keeps Windows; you pick Windows or eZy at every start-up.
     * *Manual partitioning:* For advanced users.
   * **Users:** Enter your name, username, computer name, and administrator password.
   * **Summary:** Review your choices.
3. Click **Install Now**.
4. The installation typically completes in 5–10 minutes.
5. Check **Restart Now** and click **Done**. Unplug your USB drive when prompted.

Welcome to your newly installed **eZy OS**! On first login, open **eZy Center → Updates**
once, and set up **Backups** (Timeshift). Security updates then install automatically.


---

## Trying eZy OS in VirtualBox (Windows)

1. **New** virtual machine: name `eZy OS`, type **Linux**, version **Debian (64-bit)**.
2. **4096 MB** memory, **2** CPUs, tick **Enable EFI**, **25 GB** disk.
3. **Settings → Display:** Graphics Controller **VMSVGA**, Video Memory **128 MB**.
4. **Settings → Storage:** attach `ezy-os-<version>-amd64.iso` to the optical drive.
5. **Start.** eZy OS starts by itself after 5 seconds; the desktop opens without a password.
6. Resize the VirtualBox window and the eZy OS screen follows it. Copy and paste
   work between Windows and eZy OS.

### VirtualBox is very slow, freezes or the installer seems to crash

If the VirtualBox status bar shows a **green turtle** icon, Windows' own
hypervisor (Hyper-V) is running and VirtualBox has to work through it. Virtual
machines then pause for seconds or even minutes at a time, which looks like a
freeze or a crash inside eZy OS. Hyper-V is switched on by **Memory Integrity**
(Windows Security → Device security → Core isolation), **WSL2**, **Virtual
Machine Platform** and **Windows Sandbox**.

To give VirtualBox full speed (your choice, because WSL2 and Sandbox need Hyper-V):

1. Windows Security → Device security → Core isolation details → **Memory integrity: Off**.
2. Open **Terminal (Admin)** and run `bcdedit /set hypervisorlaunchtype off`.
3. Restart Windows. To undo: `bcdedit /set hypervisorlaunchtype auto` and restart.

Alternatively, use **Hyper-V Manager** (Windows Pro) to run eZy OS at full
speed without changing anything: a Generation 2 VM with Secure Boot template
"Microsoft UEFI Certificate Authority".
