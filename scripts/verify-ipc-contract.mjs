/**
 * Source-level IPC contract gate.
 *
 * This does not replace cargo test or a real Tauri run. It catches a common
 * integration failure earlier: a frontend command name that is not registered,
 * or a registered Rust command that no longer exists in the command module.
 */
import { readFileSync } from 'node:fs';

const ipc = readFileSync('src/lib/ipc.ts', 'utf8');
const rustCommands = readFileSync('src-tauri/src/commands.rs', 'utf8');
const registrations = readFileSync('src-tauri/src/lib.rs', 'utf8');

const unique = (items) => [...new Set(items)];
const frontend = unique([...ipc.matchAll(/\bcall(?:<[\s\S]*?>)?\(\s*['"]([a-z0-9_]+)['"]/g)].map((m) => m[1]));
const functions = unique([...rustCommands.matchAll(/#\[tauri::command[^\]]*\]\s*pub\s+fn\s+([a-z0-9_]+)/g)].map((m) => m[1]));
const registered = unique([...registrations.matchAll(/commands::([a-z0-9_]+)/g)].map((m) => m[1]));

const missingRegistration = frontend.filter((name) => !registered.includes(name));
const missingFunction = registered.filter((name) => !functions.includes(name));
const unregisteredFunction = functions.filter((name) => !registered.includes(name));
const duplicateFunctions = [...functions].filter((name, index) => functions.indexOf(name) !== index);

const checks = [
  ['frontend commands were found', frontend.length > 0],
  ['every frontend command is registered', missingRegistration.length === 0],
  ['every registration points to a Rust command', missingFunction.length === 0],
  ['every tauri command function is registered', unregisteredFunction.length === 0],
  ['Rust command names are unique', duplicateFunctions.length === 0],
];

for (const [label, passed] of checks) {
  console.log(`${passed ? '  ok' : '  FAIL'}  ${label}`);
}
console.log(`  info  frontend=${frontend.length} rust=${functions.length} registered=${registered.length}`);
if (missingRegistration.length) console.log(`  missing frontend registrations: ${missingRegistration.join(', ')}`);
if (missingFunction.length) console.log(`  missing Rust functions: ${missingFunction.join(', ')}`);
if (unregisteredFunction.length) console.log(`  unregistered Rust functions: ${unregisteredFunction.join(', ')}`);
process.exit(checks.every(([, passed]) => passed) ? 0 : 1);
