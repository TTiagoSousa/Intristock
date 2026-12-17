# 7. Releases

## Commits

[Conventional Commits](https://www.conventionalcommits.org/) in English, with a scope: `feat(finances): …`, `fix(payments): …`, `docs: …`, `ci: …`, `chore(release): vX.Y.Z`. A `!` or a `BREAKING CHANGE:` line marks a breaking change.

## Branches

`develop` (daily work) → `staging` (next release) → `main` (released, the default). Code moves forward only with `git merge --ff-only`; `staging` and `main` can't be deleted or force-pushed and need the CI to pass.

## Making a release

```bash
git checkout develop
npm run release -- --prepare          # version, package files, CHANGELOG, releases/vX.Y.Z/en.md
# write releases/vX.Y.Z/pt-PT.md
git add -A && git commit -m "chore(release): vX.Y.Z" && git push origin develop
# wait for the CI
git checkout staging && git merge --ff-only develop && git push origin staging
git checkout main && git merge --ff-only staging && git push origin main
# wait for the CI
npm run release -- --push             # signed tag vX.Y.Z, pushed once the CI passed on HEAD
```

`--push` refuses to go on unless:

- **git can sign the tag** (`user.signingkey`). SSH: `git config gpg.format ssh` and `git config user.signingkey ~/.ssh/id_ed25519.pub`; GPG: `git config user.signingkey <key id>`. `--allow-unsigned` pushes an unsigned annotated tag instead, which installs with a release key refuse.
- **the CI passed on HEAD**: `gh run list --commit <HEAD> --workflow CI` must show at least one run, none still going and all of them a success (cancelled runs aside). It needs the [GitHub CLI](https://cli.github.com) logged in (`gh auth login`); `--skip-ci-check` skips it when you checked it yourself.

The tag starts `.github/workflows/release.yml`, which checks that the tag matches the versions in the package files and is on `main`, and creates the GitHub Release with the English notes and the Portuguese ones folded below. When the repository has the release key (`deploy/proxmox/release-signers` for SSH, in `allowed_signers` format, or `deploy/proxmox/release-key.asc` for GPG), it also runs `git verify-tag` and refuses an unsigned tag; without it, it only warns.

## Release key

The public key of whoever signs the releases goes in `deploy/proxmox/release-signers` (one `allowed_signers` line, e.g. `you@example.com namespaces="git" ssh-ed25519 AAAA…`) or `deploy/proxmox/release-key.asc` (`gpg --armor --export <id>`). New installs copy it to `/etc/intristock` (`install.sh`, also from `RELEASE_SIGNERS` / `vm-create.sh`'s `RELEASE_SIGNERS_FILE`), and from then on `intristock-update` refuses a tag without a valid signature. Installs made before it only warn until the file is put in `/etc/intristock` by hand (see `deploy/proxmox/README.md`, "Tags assinadas").

## Release notes

`releases/vX.Y.Z/en.md` and `pt-PT.md`: the first line is the title (`vX.Y.Z — title`), then `### Features`, `### Fixes` and `### Improvements` with one `- ` line each. The app reads the file in the interface language and falls back to the tag message.

## How it reaches the installs

Each install reads the tags of its git origin every few minutes. The admin is told about the next version and updates from Versions → Update, one version at a time. A release that needs something new on the VM adds `deploy/proxmox/upgrades/<version>.sh` or a package in `SYSTEM_PACKAGES`.
