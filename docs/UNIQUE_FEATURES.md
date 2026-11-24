# Five Features That Make SysPilot Distinctive

All five are local-first, explain their reasoning, and never invent data.

## 1. Explainable Health Score
A single 0–100 guide built from real signals already on the device: memory pressure (20%), free disk space (20%), pending updates (20%), security warnings (20%), recent action failures (10%) and CPU load (10%). Every contributing factor is listed with its weight and a plain-language reason. The UI states clearly that it is a guide, not a professional diagnosis, and it never changes settings.

## 2. Change Timeline
A local, filterable timeline of management actions (process termination, service control, startup changes, privacy changes, snapshots, automation runs). Grouped by day with success/failure indicators, free-text search and type/result filters. It is explicitly *not* a Windows event log and never leaves the device.

## 3. Plain-Language Guide
A searchable guide explaining what each metric and concept means in everyday words — what it is, why it matters, a good sign and a warning sign. A second tab shows the **capability transparency matrix**: every operation with its level (Available / Read-only / Needs approval / Unsupported / Not detected) and what that means in plain words.

## 4. System Snapshots
Named local rollback points containing only preferences, privacy choices and startup on/off states — never files, passwords or personal documents. Create, list, restore and delete with explicit confirmation. Restoring replaces those settings with the saved ones and never deletes anything. Each snapshot is a small JSON file under the app data folder.

## 5. Capability Transparency
One of the five features above, but worth stating separately: the app advertises what it *cannot* do. Unsupported and unavailable states are rendered explicitly instead of showing zeroes or fabricated values. This is enforced by the `SupportState<T>` type across the whole Rust↔TypeScript contract and surfaced in the Guide's capability tab.

## Five more differentiators

6. **Daily Digest** — a short, human-readable briefing generated locally from live readings: what is happening now, the busiest apps, storage headroom, update status, security warnings and recent actions. It reads like a note from a helpful friend, not a log dump.
7. **Setup Advisor** — five plain questions ("Do you use voice assistants?", "Do you use maps?", etc.) produce personalised privacy suggestions. Nothing is applied until you confirm, and admin-only settings are skipped.
8. **Performance Budgets** — you define your own limits (CPU %, memory %, network MB/s). SysPilot evaluates them locally and shows an in-app warning when crossed. No OS settings are changed and nothing is sent anywhere.
9. **Data Ledger** — a third tab in the Guide listing exactly what SysPilot stores, why, where and for how long: preferences, bounded performance samples, latest-seen inventories, audit log, privacy backups, named snapshots and local budgets.
10. **Plain-English Report Export** — a Rust command that writes a Markdown report you could hand to a friend or technician. It explains values in everyday language and explicitly says when a value is unsupported rather than printing a fake zero.

11. **Space Cleaner** — a McAfee-style junk-file finder and disk-space improver, redesigned for safety: it previews only old files in temporary folders and application logs, shows volume health, and moves selected files to the **Recycle Bin** (reversible) after an explicit confirmation. It never permanently deletes, never touches system directories, and validates every path before acting.

## Verification status
Frontend implementations are covered by automated tests. The Rust snapshot commands are written but, like the rest of the backend, remain unverified until the toolchain blocker described in `TEST_REPORTS.md` is resolved.
