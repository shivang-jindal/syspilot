# Security Architecture & Assessment

## 1. Privilege model

- The application runs with normal user privileges. The Windows binary does **not** request elevation in its manifest (`asInvoker` behaviour).
- Every state-changing operation is routed through `privilege::execute`, which:
  1. parses the operation against a hard allow-list,
  2. validates and bounds all arguments,
  3. checks the platform capability level,
  4. delegates to the adapter, where native authorization occurs (UAC / macOS user approval / polkit),
  5. returns a structured `ActionOutcome`, and
  6. writes an entry to `action_audit_log`.
- No administrator passwords are stored. No permanent root/Administrator service is installed. No hidden background service is created.
- If native authorization is denied, the failure and its message are returned and audited; the app does not retry or elevate silently.

## 2. Attack-surface controls

| Control | Implementation |
|---|---|
| No arbitrary commands from UI | All command strings in adapters are compile-time constants or validated numeric/token arguments. Hostnames are regex-validated; package and service names are token-validated. |
| No shell injection | PowerShell scripts are built from validated values using a quoting helper that escapes `'`. No free-form user string is concatenated into a command. |
| Safe filesystem traversal | `scanner.rs` refuses relative/sensitive roots, disables symlink following, caps depth, and never deletes. |
| Protected entities | Critical process and service lists prevent termination/control. The app refuses to terminate itself or PID 0. |
| Webview lockdown | Tauri capability grants only `core:default`; no filesystem/shell/network/dialog plugin access. |
| CSP | Restrictive Content-Security-Policy in `tauri.conf.json`. |
| Log privacy | `state::redact()` strips emails, `token/password/secret/api_key = …` patterns and user-home paths; messages are truncated. |
| Data locality | No network egress from the application core. Optional diagnostics are opt-in and contain no personal files. |

## 3. Things SysPilot deliberately does **not** do

- Disable firewalls, antivirus, Gatekeeper/SIP, encryption or access controls.
- Flash firmware or modify BIOS/UEFI.
- Inject code into processes, or manipulate another user's session without authorization.
- Scan networks, capture traffic or collect browsing activity.
- Delete user files automatically or execute registry `UninstallString` values (arbitrary code).
- Force OS updates or restart the device.
- Collect private documents.

## 3b. Sign-in abuse protection

SysPilot is a **local desktop application with no public web server**, so classic website anti-bot measures (WAF, server-side rate limiting, CAPTCHA on a public endpoint) are not applicable — there is no public endpoint to spam.

What is implemented locally:

- The workspace is gated behind a mandatory Firebase Google sign-in; no module renders before a verified session.
- The sign-in button is disabled while a Google popup is open, preventing duplicate submissions.
- After **three failed attempts**, the gate pauses sign-in with a visible countdown. The pause grows exponentially (30 s → 60 s → … capped at 5 minutes), slowing automated guessing.
- Attempt counters and lockout times are stored in session storage and reset on a successful sign-in.
- Firebase errors are translated into plain language so users do not repeatedly click through a misconfigured setup.

Optional server-side hardening (requires your Firebase configuration, not app code): enable **Firebase App Check** with reCAPTCHA Enterprise or Play Integrity, and restrict the API key to the appropriate origins. This is documented in `INSTALLATION.md` but cannot be enabled from source alone.

## 4. Assessment (honest status)

| Area | Status | Notes |
|---|---|---|
| Privilege broker allow-list & validation | Implemented; Rust tests **executed in CI** | 12/12 pass on Windows/macOS/Linux (see TEST_REPORTS) |
| Audit logging | Implemented | Every broker dispatch records success/failure and elevation flag |
| Webview privilege separation | Implemented | Minimal Tauri capability set |
| Sensitive-path exclusion in scanner | Implemented + regression tests | Scanner tests pass in CI, including `..` path-escape |
| Secret redaction in logs | Implemented | Regex-based; not a substitute for full DLP |
| Dependency audit | **Not performed** | Requires `cargo audit` on a working toolchain |
| Binary signing / notarization | **Not performed** | No certificates or credentials available |
| Penetration / fuzz testing | **Not performed** | Out of scope for this phase |

**No claim is made that the application is free of critical security issues.** A release security review, dependency audit and signed build are required before distribution.
