# Privacy Center — Plain-Language Privacy Controls

## Where the idea came from

The categories and the idea of "recommended privacy settings with clear explanations" are inspired by the documentation published for **O&O ShutUp10++** (O&O Software GmbH, version 3.7.1143, 11 Oct 2026), specifically its feature categories: telemetry control, location services, app permissions, search/cloud, advertising, updates/recommendations, security/network and OneDrive integration.

Sources consulted:
- `https://www.oo-software.com/en/shutup10`
- `https://www.oo-software.com/en/shutup10/features`
- `https://manuals.oo-software.com/ooshutup10/en/docs/features/telemetry-control/`
- `https://manuals.oo-software.com/ooshutup10/en/docs/features/location-services/`

SysPilot's explanations, wording, scope and implementation are original. This is **not** a copy of ShutUp10, does not bundle it, and does not claim coverage of all of its settings.

## Deliberate safety limits

- **No security protection is weakened.** Firewall, Microsoft Defender, BitLocker, UAC, SmartScreen and the installation of OS security updates are excluded entirely.
- **Settings affecting all users (HKLM) are read-only here.** They are displayed with an "Admin" badge; SysPilot will not silently elevate or change them.
- **Every change is reversible.** The previous registry value is saved to `privacy_backups.json` in the app data folder before a change, and a Restore button reinstates it.
- **Every change is audited** through the central privilege broker (`privacy.change`) and appears in the audit log.
- No "apply recommended set" one-click mass change — you choose each setting after reading what it does.

## Reading the interface

For every setting the UI shows:

| Field | Meaning |
|---|---|
| **What this is** | A plain-English description of the Windows feature, using an everyday analogy where useful. |
| **If you turn privacy protection ON** | Exactly what will change and what you may notice (including anything that stops working). |
| **If you turn it OFF (normal Windows)** | What comes back when you return to Windows' default behaviour. |
| **Why does this matter?** | Expandable reasoning: what data is involved and why you might care. |
| **Current state** | ON (protection active), OFF (Windows default), not set, custom, or unavailable. Never invented. |
| **Applies to** | Just this user, or everyone on the PC (admin). |

The switch is labelled **"Privacy ON"**. Turning it ON always means *more privacy*, never "enable data collection".

## Settings included

| Setting | Category | Applies to | Plain-language purpose |
|---|---|---|---|
| Send less diagnostic data | Diagnostics & feedback | All users (admin) | Reduce how much usage/crash data Windows sends to Microsoft. |
| Stop advertising profile | Ads & personalization | This user | Turn off the hidden advertising ID used for targeted ads. |
| Stop repeated feedback prompts | Diagnostics & feedback | All users (admin) | Remove "send feedback?" pop-ups. |
| Stop automatic crash reports | Diagnostics & feedback | This user | Keep crash details on the PC instead of sending them. |
| Keep search on this PC | Search & cloud | This user | Stop sending typed search terms to Bing for web results. |
| Turn off cloud assistant features | Search & cloud | This user | Reduce cloud processing of typed/spoken input. |
| Turn off device location | Location & sensors | All users (admin) | Stop Windows and apps from getting the PC's location. |
| Block camera | App permissions | This user | Apps cannot use the webcam until you allow it. |
| Block microphone | App permissions | This user | Apps cannot listen until you allow it. |
| Block contacts / calendar | App permissions | This user | Apps cannot read your address book or appointments. |
| Stop app-launch history | Search & cloud | This user | Windows stops recording which programs you open. |
| Stop recent documents in Start | Search & cloud | This user | Hide the list of files you recently opened. |
| Block email / messages / photos / documents / account info | App permissions | This user | Stop apps reading mail, chats, pictures, files and account details. |
| Stop Settings suggestions | Updates & recommendations | This user | Hide promotional notices inside the Settings app. |
| Stop lock-screen tips | Updates & recommendations | This user | Remove rotating tips and promotional content from the lock screen. |
| Stop suggested apps | Updates & recommendations | This user | Reduce personalized app promotions. |
| Stop Wi-Fi sharing with contacts | Network & sharing | All users (admin) | Keep saved Wi-Fi passwords private where the feature exists. |

Additional settings now covered: phone-call history, tasks, video/music/3D-object libraries, removable storage, radios, Bluetooth devices, notification access, tailored experiences, online speech, lock-screen overlay, silent app installs, AutoPlay, background game recording, device search history, OneDrive sync prompting and the local diagnostic data viewer.

A further eleven consent-store settings (activity feed, cellular data, document/music/video libraries, generative AI, graphics capture, presence sensors, passkeys, serial devices, Wi-Fi data) were added from setting names extracted from the official tool.

Each registry key is shown in the expanded detail view so the change is transparent and auditable. The catalog currently contains **51 settings** across eleven categories. The Guide's "ShutUp10 catalogue" tab lists all **112 real setting identifiers** extracted from the official engine assembly; the remaining ones are either security-weakening (deliberately excluded) or do not have a safely verifiable registry mapping.

## Known limitations

- Windows only. On macOS/Linux the command returns an explicit `Unsupported` result.
- The registry keys used are documented Windows policy/consumer keys; Windows versions and editions differ, and updates can reset values. This is why each setting shows its **actual current state** on every refresh.
- Blocking camera/microphone/contacts at the global consent-store level does not replace per-app permission prompts in Windows Settings.
- SysPilot does not continuously re-apply these settings after Windows updates (that is a Premium feature of the referenced product). Re-check the Privacy Center after major updates.
- This is not a complete reproduction of ShutUp10's 100+ toggles. Its full key list is not published in its documentation, the tool was not run here, and options that weaken security (Defender, firewall, UAC, SmartScreen, OS update installation) are intentionally excluded.
- Rust implementation is currently unverified on this host because of the toolchain blocker described in `TEST_REPORTS.md`.
