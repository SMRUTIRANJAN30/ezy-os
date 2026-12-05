# 🛡️ eZy OS - Security Architecture & Hardening Guide

**eZy OS** is designed with defense-in-depth principles based on the CIS Linux Benchmarks and NSA hardening guidelines.

---

## 1. Kernel-Level Hardening (`99-ezy-security.conf`)

eZy OS enforces strict kernel parameter policies at boot time:

### Memory Protection & Exploit Mitigation
* **Full ASLR (`kernel.randomize_va_space = 2`):** Randomizes stack, virtual dynamic shared objects (VDSO), shared memory page, and data segments, neutralizing buffer-overflow ROP (Return-Oriented Programming) chains.
* **Kernel Pointer Hiding (`kernel.kptr_restrict = 2`):** Completely masks memory addresses of kernel functions from unprivileged users to defeat kernel privilege escalation exploits.
* **eBPF Lockdown (`kernel.unprivileged_bpf_disabled = 1`):** Prevents unprivileged processes from injecting or loading BPF programs into kernel space.
* **JIT Hardening (`net.core.bpf_jit_harden = 2`):** Blinds BPF JIT compiler against constant-spray attacks.
* **Restricted `dmesg` (`kernel.dmesg_restrict = 1`):** Prevents non-root users from reading kernel ring buffers to gather system information.
* **YAMA Ptrace Scope (`kernel.yama.ptrace_scope = 2`):** Processes cannot attach to, monitor, or inject code into other processes unless running as `root`.
* **Userfaultfd Disabled (`vm.unprivileged_userfaultfd = 0`):** Blocks race condition exploits targeting kernel page faults.

---

## 2. Network & Transport Security

* **SYN Flood DDoS Protection (`net.ipv4.tcp_syncookies = 1`):** Mitigates SYN flood denial-of-service attempts by replying with cryptographic cookies without allocating half-open state buffers.
* **Strict Reverse Path Filtering (`rp_filter = 1`):** Rejects any incoming packets where the source IP does not match the reverse route on the receiving interface, completely eliminating IP spoofing.
* **ICMP Shielding:**
  * Broadcast ICMP echoes are dropped (anti-Smurf attack).
  * ICMP route redirects are rejected and never transmitted (preventing MITM route tampering).
* **IPv6 Privacy Extensions (`use_tempaddr = 2`):** Periodically changes the host IPv6 address to prevent tracking across network sessions.
* **Firewall (UFW):**
  * Default policy: `DENY` incoming, `ALLOW` outgoing.
  * Stateful packet inspection blocks rogue unsolicited connections.

---

## 3. Mandatory Access Control (MAC)

* **AppArmor:** Activated and enforced by default for network-facing processes and browsers.
* **Privilege Separation:** System services run under distinct system accounts with minimum POSIX capabilities (`cap_net_bind_service`, etc.) rather than root.

---

## 4. Boot-time Kernel Hardening

Added to the kernel command line (live ISO and installed system, via
`/etc/default/grub.d/ezy.cfg`), chosen to cost no app compatibility:
`slab_nomerge`, `page_alloc.shuffle=1`, `randomize_kstack_offset=on`
(harder heap/stack exploitation), `vsyscall=none` (no fixed-address exploit
target), `debugfs=off` (hides kernel internals).
Not enabled on purpose: `lockdown=` (blocks unsigned drivers such as NVIDIA and
VirtualBox, and hibernation).

---

## 5. Updates

* **unattended-upgrades** installs Debian security fixes every day
  (`/etc/apt/apt.conf.d/21ezy-auto-upgrades`); paused inside the live USB session.
* eZy Center + `ezy-update-notifier` show all other updates and new eZy
  releases. Root work runs only in `/usr/lib/ezy/ezy-update` through
  `pkexec` (password prompt, polkit action `org.ezy.update`), which accepts
  just two fixed commands (`system`, `ezy`).

---

## 6. Firewall, Privacy & Disk Encryption

* **UFW** is enabled on first install: incoming connections denied, outgoing allowed.
  (`ufw enable` cannot run inside the image build, so `ENABLED=yes` is set in
  `/etc/ufw/ufw.conf` and `ufw.service` is enabled.)
* **Wi-Fi MAC randomisation**: random MAC while scanning and a different, stable
  MAC per Wi-Fi network (`/etc/NetworkManager/conf.d/90-ezy-privacy.conf`).
* **Full-disk encryption (LUKS)**: "Encrypt system" in the installer.
* **Secure Boot**: the ISO and installed GRUB use Debian's signed shim/GRUB.

---

## 7. eZy Apps (eZy Browser, eZy Center)

* Both local servers listen on loopback only (`127.0.0.1:3030` / `:3040`) and
  reject actions requested by other websites (`Sec-Fetch-Site` check).
* Real web pages are rendered by the Chromium engine with its own sandbox, in a
  separate profile (`~/.config/ezy-browser/engine`).
* eZy does not proxy or rewrite websites (the old open proxy, which stripped
  sites' security headers and was reachable from the network, was removed).
