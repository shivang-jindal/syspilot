//! Windows privacy controls inspired by the categories documented by
//! O&O ShutUp10++, rewritten in plain language and limited to a curated,
//! reversible set of privacy/convenience settings.
//!
//! IMPORTANT: This module deliberately EXCLUDES anything that weakens
//! security (Defender, firewall, BitLocker, UAC, SmartScreen, OS updates).
//! HKLM settings are read-only here; changing them requires separate elevation.

use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::process::Command;

use serde::Serialize;
use serde_json::Value;

use crate::error::{AppError, Result};
use crate::platform::common::ActionOutcome;
use crate::platform::SupportState;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Recommendation {
    PrivacyFirst,
    Balanced,
    Convenience,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrivacyControl {
    pub id: String,
    pub category: String,
    pub title: String,
    pub what_it_is: String,
    pub why_it_matters: String,
    pub when_on: String,
    pub when_off: String,
    pub recommendation: Recommendation,
    pub scope: String,
    pub requires_elevation: bool,
    pub current_state: SupportState<String>,
    pub setting_key: String,
}

#[derive(Debug, Clone)]
struct Definition {
    id: &'static str,
    category: &'static str,
    title: &'static str,
    what: &'static str,
    why: &'static str,
    on: &'static str,
    off: &'static str,
    rec: Recommendation,
    path: &'static str,
    value: &'static str,
    protected: &'static str,
    default: &'static str,
    dword: bool,
}

/// Curated catalog. `protected` is the value that means "privacy protection ON".
const CONTROLS: &[Definition] = &[
    Definition {
        id: "telemetry-level", category: "Diagnostics & feedback",
        title: "Send less diagnostic data to Microsoft",
        what: "Windows sends reports about how the PC is used — which apps crash, how fast it runs, and what features you open. This is called diagnostic data or telemetry.",
        why: "That data helps Microsoft fix bugs, but it also means information about your habits leaves your computer. Sending less keeps more of your activity private.",
        on: "Windows sends only the minimum required data. You may see fewer personalized tips, and Microsoft has less information to diagnose problems specific to your PC.",
        off: "Windows uses its normal diagnostic level and sends more detail. Personalized recommendations work better.",
        rec: Recommendation::Balanced,
        path: "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DataCollection", value: "AllowTelemetry",
        protected: "0", default: "3", dword: true,
    },
    Definition {
        id: "advertising-id", category: "Ads & personalization",
        title: "Stop Windows from building an advertising profile for you",
        what: "Windows gives each user a hidden 'advertising ID'. Apps and advertisers can use it to show ads based on what you do, without using your name.",
        why: "It is not your name, but it can still build a picture of your interests. Turning it off makes ads less targeted.",
        on: "The advertising ID is turned off. Ads still appear, but they are less likely to be chosen based on your activity.",
        off: "Windows keeps the advertising ID so apps can personalize ads.",
        rec: Recommendation::PrivacyFirst,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo", value: "Enabled",
        protected: "0", default: "1", dword: true,
    },
    Definition {
        id: "feedback-prompts", category: "Diagnostics & feedback",
        title: "Stop Windows repeatedly asking for feedback",
        what: "Windows sometimes pops up a 'How is everything going?' or 'Send feedback?' message.",
        why: "These notices are harmless but can be distracting and are another way Windows collects opinions and usage details.",
        on: "Those feedback pop-ups stop appearing. Nothing else changes.",
        off: "Windows may occasionally ask you for feedback again.",
        rec: Recommendation::Convenience,
        path: "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DataCollection", value: "DoNotShowFeedbackNotifications",
        protected: "1", default: "0", dword: true,
    },
    Definition {
        id: "error-reporting", category: "Diagnostics & feedback",
        title: "Stop sending crash reports automatically",
        what: "When a program crashes, Windows can silently send a report about the crash to Microsoft.",
        why: "Crash reports help fix software, but they can include details about what you were doing. Sending fewer keeps those details on your PC.",
        on: "Windows keeps crash information locally and does not send it automatically. You can still see errors in the Diagnostics Center.",
        off: "Windows sends crash reports to Microsoft automatically where supported.",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\Windows Error Reporting", value: "Disabled",
        protected: "1", default: "0", dword: true,
    },
    Definition {
        id: "bing-search", category: "Search & cloud",
        title: "Keep search results on this PC",
        what: "When you type in the Windows search box, Windows can also show web results from Bing and the internet.",
        why: "Web search sends what you type to Microsoft. Keeping search local means your search terms stay on your machine.",
        on: "Search looks mainly at files and apps on your PC. Web results are not shown.",
        off: "Search includes web results and sends your search text to Microsoft to fetch them.",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Search", value: "BingSearchEnabled",
        protected: "0", default: "1", dword: true,
    },
    Definition {
        id: "cortana-consent", category: "Search & cloud",
        title: "Turn off cloud-based assistant features",
        what: "Some Windows search and assistant features send what you type or say to Microsoft's servers so they can understand it better.",
        why: "This can improve voice and search results, but it means your words may leave the computer. Turning it off keeps them local.",
        on: "Cloud-based personalization in search and voice input is reduced or disabled.",
        off: "Windows can use cloud services to improve recognition and suggestions.",
        rec: Recommendation::PrivacyFirst,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Search", value: "CortanaConsent",
        protected: "0", default: "1", dword: true,
    },
    Definition {
        id: "location-device", category: "Location & sensors",
        title: "Turn off location for the whole PC",
        what: "Windows can work out where your computer is using Wi-Fi networks and other signals, then share that with apps like weather or maps.",
        why: "If you do not use maps, weather widgets or 'find my device', there is no reason for Windows to track location.",
        on: "Apps and services cannot get this device's location. Location-based features stop working.",
        off: "Windows can provide location to apps that ask for it (they may still ask your permission).",
        rec: Recommendation::PrivacyFirst,
        path: "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\location", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "camera-access", category: "App permissions",
        title: "Block apps from using the camera",
        what: "Apps can ask to use your webcam for video calls or photos.",
        why: "A camera is a sensitive sensor. Blocking access by default means no app can switch it on without you changing this first.",
        on: "Apps cannot use the camera. Video calls will not work until you turn this back off.",
        off: "Apps can ask for camera access (Windows still shows a permission prompt where supported).",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\webcam", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "microphone-access", category: "App permissions",
        title: "Block apps from using the microphone",
        what: "Apps can ask to listen through your microphone for voice chat, recordings or voice commands.",
        why: "A microphone can pick up private conversations. Blocking it by default means nothing listens unless you allow it.",
        on: "Apps cannot use the microphone. Voice chat and recording will not work until you allow it again.",
        off: "Apps can ask for microphone access (Windows still shows a permission prompt where supported).",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "contacts-access", category: "App permissions",
        title: "Block apps from reading your contacts",
        what: "Some apps ask to see your address book so they can find friends or suggest people to message.",
        why: "Your contacts are other people's private information too. Blocking access means apps must work without it.",
        on: "Apps cannot read your contacts. Features that suggest friends may stop working.",
        off: "Apps can ask to read contacts (Windows still shows a permission prompt where supported).",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\contacts", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "calendar-access", category: "App permissions",
        title: "Block apps from reading your calendar",
        what: "Apps can ask to read your appointments so they can remind you about events or meetings.",
        why: "Calendars often contain private plans. Blocking access keeps those details to yourself.",
        on: "Apps cannot read your calendar. Calendar-based reminders may stop working.",
        off: "Apps can ask to read your calendar (Windows still shows a permission prompt where supported).",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\appointments", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "app-launch-history", category: "Search & cloud",
        title: "Stop Windows remembering which programs you open",
        what: "Windows keeps a list of apps you use so Start menu suggestions can show your favourites.",
        why: "That list can reveal your habits to anyone who uses the same PC. Turning it off makes Start less personalized but more private.",
        on: "Windows stops recording app launches for Start menu suggestions.",
        off: "Start menu can show frequently used apps and recently opened items.",
        rec: Recommendation::PrivacyFirst,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced", value: "Start_TrackProgs",
        protected: "0", default: "1", dword: true,
    },
    Definition {
        id: "recent-documents", category: "Search & cloud",
        title: "Stop Start menu showing your recent documents",
        what: "The Start menu can list files you recently opened so you can get back to them quickly.",
        why: "Anyone who uses your PC could see those file names. Hiding them keeps your recent work to yourself.",
        on: "Recently opened files are no longer listed in Start.",
        off: "Start shows your recently opened files again.",
        rec: Recommendation::PrivacyFirst,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced", value: "Start_TrackDocs",
        protected: "0", default: "1", dword: true,
    },
    Definition {
        id: "email-access", category: "App permissions",
        title: "Block apps from reading your email",
        what: "Some apps ask to read email messages stored on this PC.",
        why: "Email often contains private conversations and codes. Blocking it keeps mail apps from reading it without permission.",
        on: "Apps cannot read email stored on the device. Mail apps may need you to re-allow access.",
        off: "Apps can ask to read email (Windows still shows a permission prompt where supported).",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\email", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "chat-access", category: "App permissions",
        title: "Block apps from reading your messages",
        what: "Chat and messaging apps can ask to see your conversations.",
        why: "Messages are private. Blocking access by default means nothing reads them unless you allow it.",
        on: "Apps cannot read chat messages. Messaging features may stop working until you allow it.",
        off: "Apps can ask to read messages (Windows still shows a permission prompt where supported).",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\chat", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "photos-access", category: "App permissions",
        title: "Block apps from reading your pictures",
        what: "Apps can ask to look through your photo library.",
        why: "Photos can be personal. Blocking access means an app only sees pictures you explicitly give it.",
        on: "Apps cannot browse your pictures. Photo editing or sharing may need access re-enabled.",
        off: "Apps can ask to read pictures (Windows still shows a permission prompt where supported).",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\images", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "documents-access", category: "App permissions",
        title: "Block apps from reading your documents",
        what: "Apps can ask to open files in your Documents folder.",
        why: "Documents may contain private work or personal details. Blocking access keeps them closed by default.",
        on: "Apps cannot read your Documents folder. File-picker access still works when you choose a file yourself.",
        off: "Apps can ask to read documents (Windows still shows a permission prompt where supported).",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\documents", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "account-info", category: "App permissions",
        title: "Block apps from reading your account details",
        what: "Apps can ask for your name, picture and other account information.",
        why: "That information can be used to identify you. Blocking it means apps do not get it automatically.",
        on: "Apps cannot read your account details. Some apps may show a generic name instead.",
        off: "Apps can ask for account details (Windows still shows a permission prompt where supported).",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\userAccountInformation", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "settings-suggestions", category: "Updates & recommendations",
        title: "Stop suggestions appearing in Windows Settings",
        what: "Windows can show recommended settings and promotions inside the Settings app.",
        why: "These notices can nudge you toward cloud services or features you did not ask for. Hiding them keeps Settings calm.",
        on: "Suggested content in Settings is hidden. Nothing else changes.",
        off: "Windows shows its normal suggestions in Settings again.",
        rec: Recommendation::Convenience,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager", value: "SystemPaneSuggestionsEnabled",
        protected: "0", default: "1", dword: true,
    },
    Definition {
        id: "lockscreen-tips", category: "Updates & recommendations",
        title: "Stop tips and ads on the lock screen",
        what: "Windows can show fun facts, weather and occasionally promotional content on the lock screen.",
        why: "It is harmless but can be distracting, and some of it is personalized. Turning it off gives you a plain lock screen.",
        on: "The lock screen stops rotating tips and promotional content.",
        off: "Windows shows its normal lock-screen tips again.",
        rec: Recommendation::Convenience,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager", value: "RotatingLockScreenEnabled",
        protected: "0", default: "1", dword: true,
    },
    Definition {
        id: "suggested-apps", category: "Updates & recommendations",
        title: "Stop suggested apps being offered",
        what: "Windows can recommend apps you might like in the Start menu and elsewhere.",
        why: "These suggestions are based on how you use the PC. Turning them off reduces personalized advertising.",
        on: "Suggested app promotions are reduced or hidden.",
        off: "Windows shows its usual app suggestions again.",
        rec: Recommendation::Convenience,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager", value: "SubscribedContent-338389Enabled",
        protected: "0", default: "1", dword: true,
    },
    Definition {
        id: "wifi-hotspot-reporting", category: "Network & sharing",
        title: "Stop automatically sharing Wi-Fi with contacts",
        what: "Some Windows versions can share saved Wi-Fi network details with your contacts so they can connect easily.",
        why: "This can hand over access to your network without a clear warning. Turning it off keeps your Wi-Fi details private.",
        on: "Automatic Wi-Fi password sharing with contacts is disabled where the feature exists.",
        off: "Windows may offer to share saved Wi-Fi details with contacts where supported.",
        rec: Recommendation::PrivacyFirst,
        path: "HKLM:\\SOFTWARE\\Microsoft\\PolicyManager\\default\\WiFi", value: "AllowAutoConnectToWiFiSenseHotspots",
        protected: "0", default: "1", dword: true,
    },
    Definition {
        id: "phone-call-history", category: "App permissions",
        title: "Block apps from reading phone call history",
        what: "Some apps ask to see the record of phone calls made from this device.",
        why: "Call history shows who you speak to and when. Blocking it keeps that record private.",
        on: "Apps cannot read call history. Dialler and contacts features may need access re-enabled.",
        off: "Apps can ask to read call history (Windows still shows a permission prompt where supported).",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\phoneCall", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "tasks-access", category: "App permissions",
        title: "Block apps from reading your tasks",
        what: "Apps can ask to see to-do items and reminders stored on this PC.",
        why: "Tasks can reveal plans and appointments. Blocking keeps them to yourself.",
        on: "Apps cannot read your task list.",
        off: "Apps can ask to read tasks (Windows still shows a permission prompt where supported).",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\tasks", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "videos-access", category: "App permissions",
        title: "Block apps from reading your videos",
        what: "Apps can ask to browse the Videos folder.",
        why: "Video collections can be personal. Blocking means apps only see files you hand them directly.",
        on: "Apps cannot browse your video library.",
        off: "Apps can ask to read videos (Windows still shows a permission prompt where supported).",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\videos", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "music-access", category: "App permissions",
        title: "Block apps from reading your music",
        what: "Apps can ask to browse the Music folder.",
        why: "Music libraries can reveal tastes and habits. Blocking keeps that private.",
        on: "Apps cannot browse your music library.",
        off: "Apps can ask to read music (Windows still shows a permission prompt where supported).",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\music", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "removable-storage", category: "App permissions",
        title: "Block apps from reading removable drives",
        what: "Apps can ask to read USB sticks and other removable storage.",
        why: "Removable drives often hold private files. Blocking stops background access to them.",
        on: "Apps cannot read removable storage automatically.",
        off: "Apps can ask to read removable drives (Windows still shows a permission prompt where supported).",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\removableStorage", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "radios-access", category: "App permissions",
        title: "Block apps from controlling Wi-Fi and Bluetooth radios",
        what: "Apps can ask to turn Wi-Fi or Bluetooth on and off.",
        why: "An app changing your radios can connect you to networks you did not choose. Blocking keeps control with you.",
        on: "Apps cannot change radio state automatically.",
        off: "Apps can ask to control radios (Windows still shows a permission prompt where supported).",
        rec: Recommendation::PrivacyFirst,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\radios", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "bluetooth-devices", category: "App permissions",
        title: "Block apps from discovering Bluetooth devices",
        what: "Apps can ask to see nearby Bluetooth devices such as headphones or phones.",
        why: "Device lists can reveal where you are and what you own. Blocking keeps them hidden.",
        on: "Apps cannot discover Bluetooth devices automatically.",
        off: "Apps can ask to see nearby Bluetooth devices where supported.",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\bluetooth", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "notification-access", category: "App permissions",
        title: "Block apps from reading your notifications",
        what: "Some apps ask to read messages shown in the Windows notification centre.",
        why: "Notifications can contain private text such as message previews or codes. Blocking keeps them out of apps.",
        on: "Apps cannot read your notifications.",
        off: "Apps can ask to read notifications where supported.",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\userNotificationListener", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "objects-3d", category: "App permissions",
        title: "Block apps from reading 3D objects",
        what: "Apps can ask to browse your 3D Objects folder.",
        why: "A small but real file location; blocking avoids giving apps an extra place to look.",
        on: "Apps cannot browse your 3D Objects folder.",
        off: "Apps can ask to read 3D objects where supported.",
        rec: Recommendation::Convenience,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\objects3D", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "tailored-experiences", category: "Diagnostics & feedback",
        title: "Stop diagnostic data being used for tailored experiences",
        what: "Windows can use diagnostic data to offer personalised tips and recommendations.",
        why: "Turning this off means your usage data is not used to personalise suggestions.",
        on: "Tailored experiences based on diagnostic data are disabled.",
        off: "Windows may personalise tips and suggestions using diagnostic data.",
        rec: Recommendation::PrivacyFirst,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Privacy", value: "TailoredExperimentsWithDisabled",
        protected: "1", default: "0", dword: true,
    },
    Definition {
        id: "online-speech", category: "Search & cloud",
        title: "Stop sending voice input to the cloud",
        what: "Online speech recognition sends what you say to Microsoft's servers so it can be understood more accurately.",
        why: "Voice can contain very personal information. Turning this off keeps speech processing on the device where supported.",
        on: "Cloud-based speech recognition is disabled; local speech features may still work.",
        off: "Windows may send voice input to cloud services for better recognition.",
        rec: Recommendation::PrivacyFirst,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Privacy", value: "OnlineSpeechDisabled",
        protected: "1", default: "0", dword: true,
    },
    Definition {
        id: "lockscreen-overlay", category: "Updates & recommendations",
        title: "Remove promotional overlay from the lock screen",
        what: "Windows can draw tips and promotional content over your lock-screen picture.",
        why: "It is distracting and sometimes personalised. Turning it off leaves a plain lock screen.",
        on: "The promotional overlay is hidden.",
        off: "Windows shows its normal lock-screen overlay again.",
        rec: Recommendation::Convenience,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager", value: "RotatingLockScreenOverlayEnabled",
        protected: "0", default: "1", dword: true,
    },
    Definition {
        id: "silent-app-installs", category: "Updates & recommendations",
        title: "Stop silent suggested app installs",
        what: "Windows can quietly install suggested apps in the background.",
        why: "Unexpected apps take space and can change behaviour. Turning this off keeps your app list under your control.",
        on: "Background installation of suggested apps is disabled.",
        off: "Windows may install suggested apps silently again.",
        rec: Recommendation::PrivacyFirst,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager", value: "SilentInstalledAppsEnabled",
        protected: "0", default: "1", dword: true,
    },
    Definition {
        id: "autoplay", category: "Network & sharing",
        title: "Stop AutoPlay running automatically",
        what: "When you plug in a USB stick or disc, Windows can automatically open it or run an action.",
        why: "AutoPlay can launch software without asking. Turning it off means you decide what opens.",
        on: "AutoPlay no longer starts automatically; you still open drives yourself.",
        off: "Windows may automatically act when media is inserted.",
        rec: Recommendation::PrivacyFirst,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\AutoplayHandlers", value: "DisableAutoplay",
        protected: "1", default: "0", dword: true,
    },
    Definition {
        id: "game-dvr", category: "Updates & recommendations",
        title: "Stop background game recording",
        what: "Game Bar can record video or capture screenshots in the background while you play.",
        why: "Recording uses resources and can capture more than you intended. Turning it off stops automatic capture.",
        on: "Background game recording and capture are disabled.",
        off: "Game Bar may record or capture automatically again.",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR", value: "AppCaptureEnabled",
        protected: "0", default: "1", dword: true,
    },
    Definition {
        id: "search-history", category: "Search & cloud",
        title: "Stop saving device search history",
        what: "Windows can keep a record of searches performed on this device.",
        why: "Search history can reveal what you look for. Turning it off avoids keeping that list.",
        on: "Device search history is not kept.",
        off: "Windows keeps a local search history again.",
        rec: Recommendation::PrivacyFirst,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Search", value: "IsDeviceSearchHistoryEnabled",
        protected: "0", default: "1", dword: true,
    },
    Definition {
        id: "onedrive-sync", category: "Cloud & account",
        title: "Stop OneDrive being set up automatically",
        what: "Windows can prompt to connect OneDrive and start syncing files to the cloud.",
        why: "Automatic sync can upload files before you decide. Turning this off does not delete anything already synced.",
        on: "Automatic OneDrive setup/sync prompting is disabled where the policy applies.",
        off: "Windows may offer or start OneDrive sync again.",
        rec: Recommendation::Balanced,
        path: "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\OneDrive", value: "DisableFileSyncNGSC",
        protected: "1", default: "0", dword: true,
    },
    Definition {
        id: "diagnostic-viewer", category: "Diagnostics & feedback",
        title: "Disable the local Diagnostic Data Viewer pipeline",
        what: "Windows can collect and store diagnostic data locally so the Diagnostic Data Viewer can display it.",
        why: "Storing less diagnostic data on the device reduces what could be read by others. It does not remove existing logs.",
        on: "The local diagnostic data collection pipeline is disabled where the policy applies.",
        off: "Windows may collect and store diagnostic data for the viewer again.",
        rec: Recommendation::PrivacyFirst,
        path: "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DataCollection", value: "DisableDiagnosticDataViewer",
        protected: "1", default: "0", dword: true,
    },
    Definition {
        id: "activity-feed", category: "App permissions",
        title: "Block apps from reading your activity feed",
        what: "Apps can ask to see your activity history — recently opened files and actions.",
        why: "Activity history can reveal what you do on this PC. Blocking keeps it private.",
        on: "Apps cannot read your activity feed.",
        off: "Apps can ask to read activity history where supported.",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\activity", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "cellular-data", category: "App permissions",
        title: "Block apps from using cellular data",
        what: "On devices with mobile data, apps can ask to send data over the cellular connection.",
        why: "Cellular data can cost money and reveal usage. Blocking keeps that under your control.",
        on: "Apps cannot use cellular data automatically.",
        off: "Apps can ask to use cellular data where supported.",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\cellularData", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "documents-library", category: "App permissions",
        title: "Block apps from reading the Documents library",
        what: "Apps can ask to browse the Documents library, not just individual files you pick.",
        why: "Broad library access can expose many private files at once. Blocking keeps it to files you choose.",
        on: "Apps cannot browse the Documents library.",
        off: "Apps can ask to read the Documents library where supported.",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\documentsLibrary", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "generative-ai", category: "App permissions",
        title: "Block apps from using generative AI features",
        what: "Some apps can ask to access on-device or cloud generative AI capabilities.",
        why: "AI features can process your content. Blocking keeps that access off unless you allow it.",
        on: "Apps cannot use generative AI capabilities automatically.",
        off: "Apps can ask to use generative AI features where supported.",
        rec: Recommendation::PrivacyFirst,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\generativeAI", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "graphics-capture", category: "App permissions",
        title: "Block programmatic screen capture",
        what: "Apps can ask to capture what is on your screen without showing a border.",
        why: "Silent screen capture can expose private windows. Blocking stops that by default.",
        on: "Apps cannot capture the screen programmatically.",
        off: "Apps can ask for screen-capture access where supported.",
        rec: Recommendation::PrivacyFirst,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\graphicsCaptureProgrammatic", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "human-presence", category: "App permissions",
        title: "Block apps from reading presence sensors",
        what: "Apps can ask whether a person is in front of the device using presence sensors.",
        why: "Presence data reveals where you are. Blocking keeps it private.",
        on: "Apps cannot read presence sensors.",
        off: "Apps can ask for presence data where supported.",
        rec: Recommendation::PrivacyFirst,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\humanPresence", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "passkeys-enumeration", category: "App permissions",
        title: "Block apps from listing your passkeys",
        what: "Apps can ask to see which passkeys are stored on this device.",
        why: "Even a list of passkeys can reveal which services you use. Blocking keeps it hidden.",
        on: "Apps cannot enumerate your passkeys.",
        off: "Apps can ask to list passkeys where supported.",
        rec: Recommendation::PrivacyFirst,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\passkeysEnumeration", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "serial-communication", category: "App permissions",
        title: "Block apps from using serial devices",
        what: "Apps can ask to communicate with devices over serial ports.",
        why: "Serial access can reach hardware you did not intend. Blocking keeps it off by default.",
        on: "Apps cannot access serial devices automatically.",
        off: "Apps can ask for serial access where supported.",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\serialCommunication", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "wifi-data", category: "App permissions",
        title: "Block apps from reading Wi-Fi network data",
        what: "Apps can ask to see Wi-Fi network information and credentials stored on the device.",
        why: "Network details can reveal locations and expose passwords. Blocking keeps them private.",
        on: "Apps cannot read Wi-Fi data automatically.",
        off: "Apps can ask for Wi-Fi data where supported.",
        rec: Recommendation::PrivacyFirst,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\wifiData", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "music-library", category: "App permissions",
        title: "Block apps from reading the Music library",
        what: "Apps can ask to browse the Music library directly.",
        why: "Library access is broader than picking one file. Blocking keeps your collection private.",
        on: "Apps cannot browse the Music library.",
        off: "Apps can ask to read the Music library where supported.",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\musicLibrary", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
    Definition {
        id: "videos-library", category: "App permissions",
        title: "Block apps from reading the Videos library",
        what: "Apps can ask to browse the Videos library directly.",
        why: "Videos can be personal. Blocking keeps the library closed to apps by default.",
        on: "Apps cannot browse the Videos library.",
        off: "Apps can ask to read the Videos library where supported.",
        rec: Recommendation::Balanced,
        path: "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\videosLibrary", value: "Value",
        protected: "Deny", default: "Allow", dword: false,
    },
];

fn backup_file() -> PathBuf {
    dirs::data_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("syspilot")
        .join("privacy_backups.json")
}

fn read_backups() -> HashMap<String, String> {
    fs::read_to_string(backup_file())
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn write_backups(map: &HashMap<String, String>) -> Result<()> {
    let path = backup_file();
    if let Some(p) = path.parent() {
        fs::create_dir_all(p)?;
    }
    fs::write(path, serde_json::to_string_pretty(map)?)?;
    Ok(())
}

fn q(s: &str) -> String {
    format!("'{}'", s.replace('\'', "''"))
}

fn read_registry(def: &Definition) -> Option<String> {
    let script = format!(
        "$v=(Get-ItemProperty -Path {} -Name {} -ErrorAction SilentlyContinue).{}; if ($null -eq $v) {{ 'MISSING' }} else {{ $v | ConvertTo-Json -Compress }}",
        q(def.path), q(def.value), q(def.value),
    );
    let out = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", &script])
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    let trimmed = text.trim();
    if trimmed == "MISSING" || trimmed.is_empty() {
        return None;
    }
    let v: Value = serde_json::from_str(trimmed).ok()?;
    Some(match v {
        Value::String(s) => s,
        Value::Bool(b) => b.to_string(),
        Value::Number(n) => n.to_string(),
        _ => trimmed.to_string(),
    })
}

fn definition(id: &str) -> Result<&'static Definition> {
    CONTROLS
        .iter()
        .find(|d| d.id == id)
        .ok_or_else(|| AppError::InvalidArgument(format!("Unknown privacy control '{id}'")))
}

fn state_label(def: &Definition, raw: Option<&String>) -> SupportState<String> {
    match raw {
        None => SupportState::available("Not set — Windows is using its normal default".into()),
        Some(v) if v == def.protected => {
            SupportState::available("ON — privacy protection is active".into())
        }
        Some(v) if v == def.default => {
            SupportState::available("OFF — Windows default behaviour".into())
        }
        Some(v) => SupportState::available(format!("Custom value ({v})")),
    }
}

pub fn list() -> Vec<PrivacyControl> {
    CONTROLS
        .iter()
        .map(|d| {
            let raw = read_registry(d);
            PrivacyControl {
                id: d.id.into(),
                category: d.category.into(),
                title: d.title.into(),
                what_it_is: d.what.into(),
                why_it_matters: d.why.into(),
                when_on: d.on.into(),
                when_off: d.off.into(),
                recommendation: d.rec,
                scope: if d.path.starts_with("HKCU") {
                    "This user".into()
                } else {
                    "Everyone on this PC".into()
                },
                requires_elevation: d.path.starts_with("HKLM"),
                current_state: state_label(d, raw.as_ref()),
                setting_key: format!("{}\\ {}", d.path, d.value),
            }
        })
        .collect()
}

pub fn set(id: &str, enable_protection: bool) -> Result<ActionOutcome> {
    let def = definition(id)?;
    if def.path.starts_with("HKLM") {
        return Ok(ActionOutcome {
            success: false,
            message: "This setting affects everyone on the PC and needs administrator rights. SysPilot shows it but will not change it silently.".into(),
            requires_elevation: true,
        });
    }
    let previous = read_registry(def);
    let mut backups = read_backups();
    backups.insert(
        id.to_string(),
        previous.clone().unwrap_or_else(|| "MISSING".into()),
    );
    write_backups(&backups)?;

    let target = if enable_protection {
        def.protected
    } else {
        def.default
    };
    // New-ItemProperty -Force creates or overwrites with an explicit type.
    // Set-ItemProperty has no -Type parameter, so it cannot be used here.
    let (value_expr, kind) = if def.dword {
        (target.to_string(), "DWord")
    } else {
        (q(target), "String")
    };
    let script = format!(
        "New-Item -Path {} -Force | Out-Null; New-ItemProperty -Path {} -Name {} -Value {} -PropertyType {} -Force -ErrorAction Stop | Out-Null; 'OK'",
        q(def.path), q(def.path), q(def.value), value_expr, kind,
    );
    let out = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", &script])
        .output()?;
    if out.status.success() && String::from_utf8_lossy(&out.stdout).contains("OK") {
        Ok(ActionOutcome::ok(format!(
            "'{}' — {}",
            def.title,
            if enable_protection {
                "privacy protection turned ON"
            } else {
                "returned to Windows default"
            }
        )))
    } else {
        Ok(ActionOutcome {
            success: false,
            message: String::from_utf8_lossy(&out.stderr).trim().to_string(),
            requires_elevation: false,
        })
    }
}

pub fn restore(id: &str) -> Result<ActionOutcome> {
    let def = definition(id)?;
    let backups = read_backups();
    let old = backups
        .get(id)
        .ok_or_else(|| AppError::InvalidArgument("No saved value for this setting".into()))?;
    if def.path.starts_with("HKLM") {
        return Ok(ActionOutcome {
            success: false,
            message: "Restoring this setting needs administrator rights.".into(),
            requires_elevation: true,
        });
    }
    let script = if old == "MISSING" {
        format!(
            "Remove-ItemProperty -Path {} -Name {} -ErrorAction SilentlyContinue; 'OK'",
            q(def.path),
            q(def.value)
        )
    } else {
        let (value_expr, kind) = if def.dword {
            let numeric = old.parse::<u32>().map(|n| n.to_string()).map_err(|_| {
                AppError::InvalidArgument("Saved value is not a valid DWORD".into())
            })?;
            (numeric, "DWord")
        } else {
            (q(old), "String")
        };
        format!("New-Item -Path {} -Force | Out-Null; New-ItemProperty -Path {} -Name {} -Value {} -PropertyType {} -Force -ErrorAction Stop | Out-Null; 'OK'",
            q(def.path), q(def.path), q(def.value), value_expr, kind)
    };
    let out = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", &script])
        .output()?;
    if out.status.success() {
        Ok(ActionOutcome::ok(format!(
            "Restored '{}' to its previous value",
            def.title
        )))
    } else {
        Ok(ActionOutcome {
            success: false,
            message: String::from_utf8_lossy(&out.stderr).trim().to_string(),
            requires_elevation: false,
        })
    }
}
