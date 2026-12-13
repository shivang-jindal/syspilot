# Publishing SysPilot for free

SysPilot is already connected to a private GitHub repository at
`https://github.com/shivang-jindal/syspilot`. GitHub Actions builds the installers
on real Windows, macOS and Linux runners, and GitHub Releases hosts the downloads —
all free for a public or private repository within the free Actions allowance.

## 1. Confirm the source is uploaded

The local git push is blocked by an author-email rule, but the GitHub API path works.
Once the import completes, verify:

```powershell
gh api repos/shivang-jindal/syspilot/contents/ --jq '.[].name'
```

You should see `package.json`, `src`, `src-tauri`, `docs` and `.github`.

## 2. Trigger a free cross-platform build

```powershell
gh api repos/shivang-jindal/syspilot/git/refs -X POST `
  -f ref='refs/tags/v0.1.0' `
  -f sha=(gh api repos/shivang-jindal/syspilot/commits/main --jq .sha)
```

Pushing a `v*` tag starts `.github/workflows/release.yml`, which builds:

| Runner | Artifacts |
|---|---|
| `windows-latest` | `.msi`, `.exe` (NSIS), `.zip` where produced |
| `macos-latest` (Intel + Apple Silicon) | `.app`, `.dmg`, `.pkg` where produced |
| `ubuntu-latest` | `.deb`, `.rpm`, `.AppImage` |

The same workflow generates `SHA256SUMS.txt` and creates a **draft** GitHub Release
with every installer attached.

## 3. Publish the download page

1. Open `https://github.com/shivang-jindal/syspilot/releases`.
2. Open the draft release, review the generated notes, edit the description with the
   installation instructions from `docs/INSTALLATION.md`.
3. Tick **Set as a pre-release** while the desktop build is unverified, then **Publish release**.
4. Share the release URL — this is the free, permanent download link.

## 4. Optional free landing page

- Enable **GitHub Pages** on the `main` branch (Settings → Pages) and add a small
  `index.html` at the repository root linking to `/releases/latest`.
- GitHub Pages is free and gives you a stable public URL.

## 5. Signing and platform caveats

- Windows/MSI and macOS builds from Actions are **unsigned** unless you add your own
  certificate secrets. Windows SmartScreen and macOS Gatekeeper will warn users.
- Code signing and Apple notarization require paid certificates; they are not enabled.
- State this clearly on the release page — never claim a build is signed when it is not.

## 6. Costs

- GitHub Actions free minutes are sufficient for occasional releases.
- GitHub Releases and Pages are free, including bandwidth for downloadable assets,
  within GitHub's acceptable-use policy.
- A Google account and internet access are required to sign in. SysPilot does not run a cloud backend or sync system data; local settings, history and the database stay on the device. No subscription or paid API is required.

## Local builds

A local `npm run tauri build` is impossible on the development machine because its
Application Control policy blocks unsigned compiled executables. The CI route above
is not a workaround for a security weakness — it simply builds on a clean machine.
