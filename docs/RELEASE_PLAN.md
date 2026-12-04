# Cross-Platform Release Plan — SysPilot 0.1.0

**Date:** 4 Dec 2026 · **Status:** planned, not executed. No installer or checksum exists yet.

## 1. Independent platform gates

Each gate must pass on its own. One passing does not unlock another.

| Gate | Pass condition |
|---|---|
| Windows | Native MSVC build; service/startup/registry/event-log/winget commands verified; UAC path verified; MSI + NSIS produced; upgrade and uninstall tested. |
| macOS | Native build for x86_64 and aarch64; launchd/system_profiler/scutil verified; permissions confirmed; DMG + PKG produced; signing/notarisation only with credentials. |
| Linux | Builds on Debian/Ubuntu and Fedora; systemd and non-systemd detection verified; apt/dnf/pacman adapters verified; DEB/RPM/AppImage produced; desktop integration checked. |

No platform is reported as supported on the strength of an adapter interface alone. See `PLATFORM_COMPATIBILITY.md`.

## 2. Free build pipeline (GitHub Actions)

Workflow: `.github/workflows/release.yml` — triggered by a `v*` tag or manual dispatch.

1. Verify the linked account email at `github.com/settings/emails`. Until then every run fails at `startup_failure` with zero jobs; the source is present but no job starts. **This is the current blocker.**
2. Push the source and tag `v0.1.0` (already created).
3. Actions build on `windows-latest`, `macos-latest` (two targets) and `ubuntu-latest` with `npm ci` and `npm run tauri build`.
4. Artifacts upload; the `publish` job generates `SHA256SUMS.txt` and opens a **draft** Release with all assets.
5. Before publishing: open each artifact on a real machine per gate above, verify checksums, then flip draft → published.

Free-runner limits: no signing identity, no notarisation credentials, no guaranteed macOS cross-compile. Unsigned artifacts will trigger OS warnings; that must be stated in release notes, not hidden.

## 3. Acceptance criteria mapping

- "All claimed native commands execute successfully" → Phase 2 table per platform, filled only from real runs. Currently 0/59 executed.
- "Reproducible builds" → same tag, repeated Actions run, matching checksums.
- "Every privileged operation audited" → privilege broker writes `audit_log`; verified by a targeted audit query on each platform.
- "Changes have recovery procedures" → migration 3 `service_rollback` plus startup/privacy backups and named snapshots.
- "No unsupported platform advertised as complete" → compatibility matrix labels all platforms as implemented-only until gates pass.

## 4. Current blockers (external, not bypassed)

- Host Application Control (`os error 4551`) blocks local native compilation; no bypass attempted.
- GitHub account email unverified blocks Actions.
- No macOS/Linux host for direct verification.

## 5. Next action

Verify GitHub email → re-run the workflow → record real results in the matrix and release notes. Until then: **no build, no installer, no checksums, no supported-platform claim.**
