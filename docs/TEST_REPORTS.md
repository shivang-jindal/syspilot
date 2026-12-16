# Test Reports

Machine used for all executed tests: **Windows 11 Home, build 26200**, x86_64, Node v24.20.0, npm 11.19.0.

Verification rerun: **6 December 2026**, after module-level lazy loading and
the lightweight SVG performance charts were added.

## Executed and passed

### Frontend/native IPC source contract
Command: `npm run verify:ipc`

```
frontend=59 rust=59 registered=59
```

All frontend command names are registered by Tauri, every registration points
to a Rust command function, and every Rust command function is registered.
This is a source-level integration check; it does not replace `cargo test` or a
real packaged Tauri run.

### Frontend unit / component / interaction / navigation tests
Command: `npm test` (Vitest 3, jsdom)

```
> vitest run

 Test Files  6 passed (6)
      Tests  26 passed (26)
 Duration  ~49 s
```

Covered:
- `src/modules/NewFeatures.test.tsx` — snapshot creation and new feature flows.
- `src/components/ui.test.tsx` — support-state rendering (available/unsupported/unavailable), byte/rate/uptime formatters, KPI clamping, dialog confirm/cancel.
- `src/modules/Processes.test.tsx` — live inventory rendering, protected-process disabling, server-side search filter contract, confirmation-before-termination.
- `src/modules/Services.test.tsx` — displays the saved pre-change service state and confirms restore through the existing authorized and audited control path.
- `src/modules/Navigation.test.tsx` — all 13 sidebar modules rendered, module navigation on click, theme toggle.
- `src/modules/Privacy.test.tsx` — privacy-control explanations and reason disclosure.

### Frontend production build / type check
Command: `npm run build` (`tsc --noEmit && vite build`)

```
✓ 2043 modules transformed
dist/index.html                    0.45 kB │ gzip:   0.28 kB
dist/assets/index-*.css           24.29 kB │ gzip:   5.07 kB
dist/assets/index-*.js           392.72 kB │ gzip: 102.18 kB
✓ built in ~13.7 s
```

The app screens now load on demand, and the Command Center history charts use
native SVG instead of Recharts. No JavaScript chunk exceeds Vite's 500 kB
advisory threshold.

### Lint

Lint: ESLint is not part of this project's toolchain (the dead `lint` script was removed). TypeScript strict checking (`tsc --noEmit`) runs as part of `npm run build`, and Rust Clippy runs with `-D warnings` in CI.

## Rust verification in GitHub Actions (executed)

Local `cargo` remains blocked by this machine's Application Control policy (os error 4551); no bypass was attempted. The identical source was compiled and tested on free GitHub runners:

- `cargo fmt --all -- --check` — passed on Windows, macOS and Ubuntu.
- `cargo test --all-targets` — **12 passed, 0 failed** on each of the three runners.
- `cargo clippy --all-targets -- -D warnings` — passed on all three.
- Final green CI run: **49243922983** at commit `c50df07e` (frontend + all three backends).

Executed tests: DB 4, privilege 3, scanner 5 (including the `..` path-escape regression).

### Why it is not executed on this particular PC

1. Rust stable (MSVC) and the VS 2022 Build Tools are installed, but Application Control blocks execution of freshly compiled build-script executables (os error 4551).
2. Relocating the blocked binary does not help. Weakening the policy is forbidden by SysPilot's own rules; no bypass was attempted.
3. CI uses clean runners where the same toolchain is permitted, so the Rust results above are real compiler/test results, not static claims.

### Workaround applied for the frontend

Rollup's native Win32 binary was also blocked, so `package.json` pins an override to `@rollup/wasm-node@4.68.8`. Frontend tests and builds then executed successfully.

## Not performed

- Interactive real-device testing of the installed desktop app (CI runners built and tested the binaries, but no human exercised the GUI).
- `cargo audit`, memory-leak profiling, E2E tests, fuzzing.
- Any signed or notarized artifact — the Windows EXE/MSI are unsigned and will trigger OS warnings.

## How to reproduce the full suite on a capable machine

```bash
# Windows (with VS C++ Build Tools), macOS, or Linux
npm install
npm test
npm run build
cd src-tauri
cargo test --all-targets
cargo clippy --all-targets -- -D warnings
cd ..
npm run tauri build
```
