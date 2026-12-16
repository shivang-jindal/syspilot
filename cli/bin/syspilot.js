#!/usr/bin/env node
// Downloads the SysPilot desktop build for this platform from the public
// GitHub Releases page (free, no account) and launches or unpacks it.
import { createWriteStream } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import os from 'node:os';
import path from 'node:path';

const REPO = 'shivang-jindal/syspilot';
const RELEASES_API = `https://api.github.com/repos/${REPO}/releases?per_page=20`;

function fail(message) {
  console.error(`syspilot: ${message}`);
  process.exit(1);
}

async function latestRelease() {
  const res = await fetch(RELEASES_API, { headers: { 'user-agent': 'syspilot-cli' } });
  if (!res.ok) fail(`could not read releases (HTTP ${res.status}). Check your internet connection.`);
  const releases = (await res.json()).filter((r) => !r.draft && r.assets.length > 0);
  if (releases.length === 0) fail('no published release with downloadable files was found yet.');
  return releases.find((r) => !r.prerelease) ?? releases[0];
}

function pickAsset(release) {
  const names = release.assets.map((a) => a.name);
  if (process.platform === 'win32') {
    const setup = release.assets.find((a) => /^SysPilot\.Preview\.Setup.*\.exe$/i.test(a.name));
    return setup ?? release.assets.find((a) => a.name === 'windows.tar.gz');
  }
  if (process.platform === 'darwin') {
    const arch = process.arch === 'arm64' ? 'aarch64' : 'x86_64';
    return release.assets.find((a) => a.name === `macos-${arch}-apple-darwin.tar.gz`);
  }
  const linux = release.assets.find((a) => a.name === 'linux.tar.gz');
  if (!linux) fail(`no Linux build in release ${release.tag_name}. Available: ${names.join(', ')}`);
  return linux;
}

async function download(asset, dest) {
  const res = await fetch(asset.browser_download_url, { headers: { 'user-agent': 'syspilot-cli' } });
  if (!res.ok || !res.body) fail(`download failed (HTTP ${res.status}) for ${asset.name}`);
  const total = Number(res.headers.get('content-length')) || asset.size || 0;
  let seen = 0;
  let lastReport = 0;
  const progress = new TransformStream({
    transform(chunk, controller) {
      seen += chunk.length;
      if (total && Date.now() - lastReport > 1500) {
        lastReport = Date.now();
        process.stderr.write(`\r  ${(seen / 1048576).toFixed(1)} / ${(total / 1048576).toFixed(1)} MB`);
      }
      controller.enqueue(chunk);
    },
  });
  await pipeline(Readable.fromWeb(res.body), progress, createWriteStream(dest));
  if (total) process.stderr.write(`\r  ${(total / 1048576).toFixed(1)} MB downloaded\n`);
  return dest;
}

function run(file, args = []) {
  const child = spawn(file, args, { detached: true, stdio: 'ignore' });
  child.unref();
}

const urlOnly = process.argv.includes('--url');
const release = await latestRelease();
const asset = pickAsset(release);
if (!asset) fail(`no build for ${process.platform}/${process.arch} in release ${release.tag_name}`);

if (urlOnly) {
  console.log(`Release: ${release.html_url}`);
  for (const a of release.assets) console.log(`${a.name}\t${a.browser_download_url}`);
  process.exit(0);
}

const dir = path.join(os.tmpdir(), `syspilot-${release.tag_name}`);
await mkdir(dir, { recursive: true });
const dest = path.join(dir, asset.name);
console.log(`Downloading ${asset.name} (${release.tag_name}) from GitHub Releases...`);
await download(asset, dest);

if (process.platform === 'win32' && asset.name.toLowerCase().endsWith('.exe')) {
  console.log(`Launching the installer: ${dest}`);
  run(dest);
} else {
  const outDir = path.join(dir, 'unpacked');
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  await new Promise((resolve, reject) => {
    const tar = spawn('tar', ['-xzf', dest, '-C', outDir], { stdio: 'inherit' });
    tar.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`tar exited ${code}`))));
    tar.on('error', reject);
  }).catch((e) => fail(e.message));
  console.log(`Unpacked to: ${outDir}`);
  console.log('Open the installer or app bundle in that folder to finish installing.');
}
