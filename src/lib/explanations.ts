/** Plain-language explanations used by the Guide and contextual help. */
export interface Explanation {
  title: string;
  plain: string;
  why: string;
  good: string;
  bad: string;
}

export const EXPLANATIONS: Record<string, Explanation> = {
  cpu: {
    title: 'CPU usage',
    plain: 'The CPU is the computer\'s brain. This number shows how busy it is right now.',
    why: 'A consistently high number can mean an app is stuck, too many things are open, or the machine is too small for the work.',
    good: 'Below about 70% — the machine has spare thinking power.',
    bad: 'Above 85% for a long time — things may feel slow.',
  },
  memory: {
    title: 'Memory (RAM)',
    plain: 'RAM is the computer\'s short-term desk. Used memory is what is currently on the desk; available memory is free space.',
    why: 'When the desk is full, Windows starts using the disk as a substitute, which is much slower.',
    good: 'Plenty of memory available.',
    bad: 'Little memory available — apps may slow down or close.',
  },
  network: {
    title: 'Network traffic',
    plain: 'This is how much data is coming in and going out over the network right now, per second.',
    why: 'A sudden large spike can mean a download, a backup, or something unexpected using the connection.',
    good: 'Steady, expected traffic.',
    bad: 'Sustained high traffic you cannot explain.',
  },
  disk: {
    title: 'Disk activity',
    plain: 'How fast data is being read from and written to the storage drive.',
    why: 'Heavy disk activity makes everything feel slow, especially if it continues when you are not doing anything.',
    good: 'Short bursts during normal work.',
    bad: 'Constant heavy activity while idle.',
  },
  storage: {
    title: 'Free storage space',
    plain: 'How much room is left on a drive.',
    why: 'Windows needs free space for updates, temporary files and normal operation. A nearly full drive causes problems.',
    good: 'At least 15–20% of the drive is free.',
    bad: 'Less than 10% free — updates and apps may fail.',
  },
  uptime: {
    title: 'Uptime',
    plain: 'How long the computer has been on since it was last restarted.',
    why: 'A very long uptime can mean pending updates or small problems have built up.',
    good: 'Days, with no pending restart.',
    bad: 'Weeks, or a pending restart waiting.',
  },
  processes: {
    title: 'Processes',
    plain: 'A process is a program that is currently running. Some belong to Windows itself and are marked as protected.',
    why: 'Looking here helps you find what is using CPU or memory. SysPilot never injects code into processes.',
    good: 'Names and numbers you recognise.',
    bad: 'An unknown process using lots of resources.',
  },
  services: {
    title: 'Services',
    plain: 'Services are programs that run in the background without a window, such as printing or networking.',
    why: 'Stopping the wrong one can break Windows features, so critical services are protected.',
    good: 'Running or stopped as expected.',
    bad: 'A service that should be running has failed.',
  },
  updates: {
    title: 'Updates',
    plain: 'Updates are fixes and improvements from the operating system maker.',
    why: 'Security updates protect you. SysPilot only reports them — it never installs updates or restarts the device for you.',
    good: 'Up to date, no restart pending.',
    bad: 'Important updates waiting, or a restart pending.',
  },
  security: {
    title: 'Security signals',
    plain: 'These are read-only checks such as firewall and encryption status.',
    why: 'They are hints, not a guarantee. SysPilot never says a device is "fully secure" based on a few checks.',
    good: 'Verified signals with no warnings.',
    bad: 'Warnings you have not reviewed.',
  },
  palette: {
    title: 'Command palette',
    plain: 'Press Ctrl+K (or Cmd+K) to open a search box for every module and common action. Type a few letters, then press Enter.',
    why: 'It lets you move around the app without using the mouse, which is faster and more accessible.',
    good: 'The command you want appears in the first few results.',
    bad: 'No results — try a module name such as "storage" or an action such as "theme".',
  },
  csv: {
    title: 'Performance history export',
    plain: 'The CSV button in Command Center saves the metrics collected on this device as a spreadsheet file in your Documents folder.',
    why: 'It lets you keep your own records or open the data in another tool. Nothing is uploaded.',
    good: 'A timestamped CSV you can open in Excel or any spreadsheet app.',
    bad: 'No rows yet — metrics are collected while monitoring is running.',
  },
  notifications: {
    title: 'Notification centre',
    plain: 'The bell in the top bar collects short notes about things that need attention on this computer, such as a pending restart or low disk space.',
    why: 'It keeps warnings in one place without popping up constantly. All notes are generated locally from readings on this device.',
    good: 'No unread notes, or only useful information.',
    bad: 'Warnings you have not reviewed yet.',
  },
  signin: {
    title: 'Google sign-in gate',
    plain: 'SysPilot does not open its control center until Google confirms who you are. This protects the local settings and data on this device from casual access.',
    why: 'There is no public SysPilot server to log in to. The check happens between this app and Google; nothing is sent to us.',
    good: 'A valid Google session is present and the workspace opens.',
    bad: 'Sign-in is blocked — check your internet connection and that the Firebase project is configured for this app.',
  },
  abuse: {
    title: 'Failed sign-in protection',
    plain: 'After three failed sign-in attempts, the button pauses for a while. The pause gets longer if attempts keep failing.',
    why: 'This slows down automated guessing and stops a person or script from hammering the sign-in button. It is a local measure, not a server firewall.',
    good: 'A short pause after failures, then normal sign-in.',
    bad: 'Repeated failures — recheck your Google account or Firebase settings rather than retrying quickly.',
  },
  localOnly: {
    title: 'Local-first operation',
    plain: 'Almost everything SysPilot does happens on this computer. The database, audit log and snapshots live in your application-data folder.',
    why: 'Local-first means less exposure of your information and no dependency on a cloud service for normal use.',
    good: 'The app works with no network connection after sign-in.',
    bad: 'No network means Google sign-in cannot complete — but existing sessions persist.',
  },
  health: {
    title: 'System health score',
    plain: 'A simple 0–100 guide that adds up a few everyday signals: memory, disk space, updates and security warnings.',
    why: 'It is a quick way to notice when something needs attention. It is a guide, not a professional diagnosis, and it never makes up data.',
    good: '80 or above — nothing obvious needs attention.',
    bad: 'Below 60 — check the listed reasons.',
  },
};
