# Cross-Platform Release Status — SysPilot 0.1.0

**Updated:** 14 Dec 2026 · **Status:** CI green, installers built and published as a **draft** release. Not signed/notarized and not device-verified interactively.

## 1. Independent platform gates

| Gate | Status |
|---|---|
| Windows | Build ✅ (MSI + NSIS EXE produced in CI). Interactive UAC/service/registry verification ⚠️ not yet performed on a real device. |
| macOS | Builds ✅ for x86_64 and aarch64. Signing/notarisation ❌ no credentials. |
| Linux | Build ✅ (DEB/RPM/AppImage produced). Multiple distros and desktop integration ⚠️ not device-tested. |

No platform is called "complete" merely because an adapter exists; see `PLATFORM_COMPATIBILITY.md`.

## 2. Build pipeline that actually ran

Workflow: `.github/workflows/release-build.yml` (triggered by `v*` tags or manual dispatch).

- Green run: **49243940799** at commit `c50df07e`.
- Green CI run: **49243922983** (frontend + Windows/macOS/Linux backends: fmt, 12/12 Rust tests, Clippy).
- Artifacts: `windows.tar.gz`, `macos-x86_64-apple-darwin.tar.gz`, `macos-aarch64-apple-darwin.tar.gz`, `linux.tar.gz`, `SHA256SUMS.txt`.
- A **draft** GitHub release `preview-49243940799` contains those five assets. It is not published.
- Windows installer also downloaded locally under `artifacts/windows/` (`SysPilot_0.1.0_x64-setup.exe`, `SysPilot_0.1.0_x64_en-US.msi`).

Archive format is used because per-platform bundles contain duplicate filenames (`syspilot`, `copyright`, etc.) that GitHub Releases rejects as duplicate assets.

## 3. Acceptance criteria mapping

- "All claimed native commands execute successfully" → **not claimed yet**; 12/12 Rust unit tests pass in CI, but individual native operations have not been device-verified.
- "Reproducible builds" → same commit produced repeatable green builds; checksums in `SHA256SUMS.txt`.
- "Every privileged operation audited" → broker writes `audit_log`; still requires an on-device audit query.
- "Changes have recovery procedures" → migration 3 `service_rollback` plus startup/privacy backups and snapshots.
- "No unsupported platform advertised as complete" → matrix labels build success separately from device verification.

## 4. Remaining limits (not bypassed)

- Host Application Control (`os error 4551`) still prevents compiling on this PC; CI runners do compile.
- Unsigned EXE/MSI and unnotarized macOS builds will trigger OS warnings.
- No interactive GUI test of the installed app.
- Two older draft releases from failed attempts remain on GitHub; they are harmless but should be deleted before publishing a final release.

## 5. Next action

Run the downloaded installer on a real machine, exercise privileged/native modules, verify the audit log, then sign/notarize and publish the final release.
