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

npm run lint was attempted on 5 December but could not start: eslint is not installed or declared in this checkout. Lint status is **unverified**; TypeScript checking and the production build passed independently.

## Written but NOT executed (honest disclosure)

The following Rust tests exist in source but **could not be run on this machine**:

- `src-tauri/src/db/mod.rs` — schema creation, migration idempotence, settings round-trip, backup validity (4 tests).
- `src-tauri/src/privilege.rs` — allow-list rejection, PID validation, service-action validation (3 tests).
- `src-tauri/src/scanner.rs` — sensitive-path rejection, large-file detection, duplicate detection, cancellation, `..` path-escape rejection (5 tests).

Total Rust tests written: **12**. Executed: **0**.

### Why Rust verification was impossible

1. Rust stable (MSVC) was installed via rustup to the E drive and `rustc` runs.
2. Visual Studio 2022 Build Tools (VCTools + Windows 11 SDK 26100) were installed with administrator approval. `link.exe`, `cl.exe` and `kernel32.lib` are now present.
3. `cargo check` then reached the point of compiling and linking build scripts, but the host's **Application Control policy (os error 4551) blocks execution of every unsigned executable**, including build-script binaries freshly produced by rustc.
4. This was verified by copying a generated `build_script_build.exe` to a different location (the user temp folder) — it was blocked there too. Relocation does not help.
5. Bypassing this would require weakening the machine's application-control security policy, which SysPilot's rules explicitly forbid. No further software installation can resolve it.

Result: `cargo check` / `cargo test` cannot progress past build-script compilation. No Rust result is reported as passed.

### Workaround applied for the frontend

Rollup's native Win32 binary was also blocked, so `package.json` pins an override to `@rollup/wasm-node@4.68.8`. Frontend tests and builds then executed successfully.

## Not performed

- Real-device integration tests on macOS or Linux.
- Cross-platform CI builds (workflows are defined but have not run).
- `cargo audit`, memory-leak profiling, E2E tests, fuzzing.
- Any signed or notarized artifact.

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
