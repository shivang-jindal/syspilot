# Feature Completion Matrix

Labels (as required by the job specification):
- **Completed and tested** — implemented and an automated test actually executed successfully.
- **Implemented but not fully tested** — source written; no successful automated/local execution in this environment.
- **Partially implemented** — subset of the requirement is present.
- **Not implemented** — no source.
- **Unsupported on this OS** — deliberately reported through `SupportState`.

> Environment note: the host machine's Application Control policy blocks every C compiler/linker and the GNU Rust toolchain. Therefore **no Rust test was executed**. Frontend tests and the production frontend build *were* executed successfully — see [TEST_REPORTS.md](TEST_REPORTS.md).

## Module 1 — System Command Center
| Feature | Status |
|---|---|
| CPU / RAM / memory availability / storage / network / uptime / version / architecture | Implemented but not fully tested |
| Historical performance charts, configurable refresh, pause/resume | Implemented but not fully tested (frontend interaction tests executed for theme/pause wiring) |
| Disk activity counters | Implemented but not fully tested (Windows WMI, Linux `/proc/diskstats`; macOS reports explicit unsupported) |
| GPU info | Partially implemented (WMI / system_profiler / lspci names) |

## Module 2 — Process Manager
| Feature | Status |
|---|---|
| Live inventory, PID/name/CPU/memory/parent/status/search/sort/details | Implemented but not fully tested (frontend rendering/search/termination confirmation tests executed; native operation unverified) |
| Owner / executable path | Partially implemented — Windows WMI owner (15 s cache); other OSes use explicit unavailable state |
| Normal vs forced termination, confirmation, protected processes | Implemented but not fully tested (frontend confirmation and protected-process tests executed; native operation unverified) |

## Module 3 — Startup Manager
| Feature | Status |
|---|---|
| Inventory (user folder/Run keys; LaunchAgents; XDG) | Implemented but not fully tested |
| Enable/disable, restore, search, entry details | Partially implemented (user-scope changes only; registry-backed changes return an elevated request outcome) |

## Module 4 — Services Manager
| Feature | Status |
|---|---|
| Inventory, status, start type, filters, details | Implemented but not fully tested |
| Authorized start/stop/restart and saved-state restore | Implemented but not fully tested (restore confirmation tested in UI; native operation unverified) |
| Dependencies (Windows) & action history in UI | Implemented but not fully tested |

## Module 5 — Application Manager
| Feature | Status |
|---|---|
| Inventory (registry / bundles / dpkg-rpm-pacman), search, details | Implemented but not fully tested |
| Native uninstall via Apps & features / Trash / package manager | Implemented but not fully tested |
| winget integration | Implemented but not fully tested (optional detect/merge/update-status/uninstall) |
| Update status | Partially implemented — `unknown` where no native source exists |

## Module 6 — Storage Manager
| Feature | Status |
|---|---|
| Volumes, folder sizes, large files, duplicates, type breakdown | Implemented but not fully tested |
| Cancelable async scan, safe traversal, exclusions | Implemented but not fully tested |
| Cleanup recommendations & preview-before-delete | Partially implemented — previews shown; no deletion feature exists (by design) |

## Module 7 — Hardware Manager
| Feature | Status |
|---|---|
| CPU, memory, storage, GPU, motherboard, battery, sensors | Partially implemented — platform-dependent fields use `SupportState` |
| Health measurements / firmware operations | Unsupported on this OS (deliberately absent) |

## Module 8 — Network Manager
| Feature | Status |
|---|---|
| Interfaces, IP/DNS/gateway, throughput | Implemented but not fully tested |
| Ping (latency/packet loss), bandwidth | Ping implemented; bandwidth reports explicit unsupported state |
| Unauthorized scanning / traffic capture | Unsupported on this OS (deliberately absent) |

## Module 9 — Update Manager
| Feature | Status |
|---|---|
| OS version, update records, last check, native UI | Partially implemented (Windows HotFix history; macOS check timestamp; Linux detection) |
| Available updates & pending restart | Implemented but not fully tested (Windows Update Agent COM + registry indicators) |

## Module 10 — Security Center
| Feature | Status |
|---|---|
| Firewall, endpoint, encryption, device protection, updates | Implemented but not fully tested (Windows/macOS/Linux read-only signals) |
| Verified/Warning/Unknown/Unsupported states | Implemented but not fully tested |

## Module 10b — Privacy Center (ShutUp10-inspired)
| Feature | Status |
|---|---|
| Plain-English purpose / why / ON / OFF explanations per setting | Implemented but not fully tested (4 frontend tests executed) |
| Reversible user-level changes with backup + restore + audit | Implemented but not fully tested |
| Admin-only settings shown read-only, never silently elevated | Implemented but not fully tested |

## Module 11 — Diagnostics Center
| Feature | Status |
|---|---|
| Local event summaries, filters, grouping, export | Implemented but not fully tested (Windows Event Log + redacted local events; grouping by source/category/severity) |
| Log privacy redaction | Implemented but not fully tested |

## Module 12 — Automation Center
| Feature | Status |
|---|---|
| Predefined tasks, enable/disable, run-now, history | Implemented but not fully tested |
| Arbitrary command execution | Unsupported on this OS (deliberately absent) |

## Module 13 — Settings & Application Control
| Feature | Status |
|---|---|
| Theme, monitoring, notifications, startup preference, DB path, privacy, about | Implemented but not fully tested |
| Export, backup/restore, audit log | Implemented but not fully tested |
| Restore application settings (reset to defaults) | Implemented but not fully tested |

## Cross-cutting
| Feature | Status |
|---|---|
| Shared `OsAdapter` contract + 3 adapters | Implemented but not fully tested |
| Capability registry | Implemented but not fully tested |
| Privilege broker + audit log | Implemented but not fully tested |
| SQLite 17 tables + migrations + integrity + backup/restore | Implemented but not fully tested |
| Design system, navigation, dialogs, loading/error/empty states | Implemented but not fully tested (frontend build + 26 tests executed) |
| Rust unit/integration tests | Implemented but not fully tested (blocked toolchain) |
| Frontend component/interaction/navigation tests | **Completed and tested** (26/26 passed) |
| Windows / macOS / Linux builds | Not implemented in this environment (no verified artifacts) |
| Signed / notarized installers | Not implemented (no certificates) |
| Checksums for release artifacts | Not implemented (no artifacts) |
