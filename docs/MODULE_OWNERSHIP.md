# Module Ownership — SysPilot vs Digital Guardian

**Date:** 4 Dec 2026. Purpose: no two competing implementations of one system operation.

Evidence reviewed: `E:\Downloads\Digital Guardian` (`nalorel`, Electron, 4 modules: Detect / Verify / Protect / Moderate), its `ARCHITECTURE.md`, `IMPLEMENTATION_STATUS.md`, and IPC surface in `client/src/api.ts`.

## Ownership map

| Domain | Owner | Other app's role |
|---|---|---|
| Device health | **SysPilot** — Health Score, performance budgets, hardware info, daily digest | DG has none |
| Privacy configuration | **SysPilot** — OS-level settings (52 working toggles, 112 catalogued) | DG "Protect" only *summarises* a privacy policy and tracks a checklist; it does not change OS settings |
| Security monitoring | **Digital Guardian** — Detect, Verify, Moderate, own AV engine, protection service | SysPilot exposes read-only security signals (Defender status, OS firewall status) only |
| System maintenance | **SysPilot** — startup, services, cleanup, updates, snapshots, processes, event log | DG has none |
| Firewall management | **Digital Guardian** — `firewallSetProfile`, `ourAvFirewallAdd/Remove/Toggle/Sync/Revert` (**write**) | SysPilot is **read-only** `firewallStatus`; it must never add/remove rules or toggle profiles |

## Rules

1. Only one app may write to a given OS surface. DG owns firewall writes and its own AV engine; SysPilot owns startup/services/privacy/cleanup writes.
2. SysPilot's firewall view is informational and must not present controls that compete with DG's engine.
3. Both apps require Google sign-in locally; that is shared policy, not shared data — neither syncs user data.
4. If a capability is needed in the other app, it calls into the owner's documented interface rather than re-implementing it.
5. Any future overlap is resolved by updating this table before code is written.

## Result

Five domains have a single owner. The one real overlap — firewall — is resolved by splitting read (SysPilot) from write (DG). No duplicate system operation remains.
