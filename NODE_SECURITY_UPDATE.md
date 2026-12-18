# LoopForge Node.js security update

19 December 2026 · Linux amd64 · Based on `afb090a` with the changes below

**Hold production deployment.** The Node.js update passed functional verification. The existing Nginx image still carries critical and high findings on an unsupported Alpine release. Review and remediate those separately before approving a release. No image was published and no production services, volumes, secrets or host installations were changed.

## Version decision

| Stage | Before | Verified candidate |
| --- | --- | --- |
| Vite build | `node:20-alpine` resolved to v20.20.2 when pulled | `node:22.24.0-alpine`, Node v22.24.0, npm 10.9.9 |
| Static file server | `nginx:1.27-alpine` | Same tag, Nginx 1.27.5 on Alpine 3.21.3. No Node or npm on PATH. |

The old tag floated, so its current resolution cannot establish the exact patch used by a historical build. The production host was not queried. [Node 20 support ended on 30 April 2026](https://raw.githubusercontent.com/nodejs/Release/main/schedule.json). Node 22 is the nearest supported LTS line and reaches end of life on 30 April 2027.

The builder removes the vulnerable Brotli decoder present in [20.20.2](https://www.herodevs.com/blog-posts/cve-2026-111497-node2shell-node-js-brotli-rce). [22.23.4 fixed CVE-2026-111497](https://nodejs.org/en/blog/release/v22.23.4). The [22.24.0 release notes](https://nodejs.org/en/blog/release/v22.24.0) list the following additional fixes. Exploitability in LoopForge depends on which code paths the build uses.

- High severity — HTTP/2 file reads (CVE-2026-143941), TLS renegotiation and IPv6 identity checks (CVE-2026-143942, CVE-2026-143943), and PEM parsing (CVE-2026-143948).
- Medium severity — HTTP/2, TLS, HTTPS and proxy handling (CVE-2026-143884, CVE-2026-143936, CVE-2026-143937, CVE-2026-143938, CVE-2026-143940, CVE-2026-143947, CVE-2026-144275, CVE-2026-144276, CVE-2026-144277, CVE-2026-144283). The [general advisory](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) lists only 24 and 26 as affected by CVE-2026-143936.
- Low severity — heap snapshot path permissions (CVE-2026-123873).

The [17 December JSON.parse advisory](https://nodejs.org/en/blog/vulnerability/december-2026-json-parse-vulnerability) excludes 22.x. The separate Windows installation observed here, 26.13.1, falls within the affected range for CVE-2026-143945. Update that installation separately to 26.15.1 or later on its major line. The browser test used portable 22.24.0.

## Changes and tests

- `Dockerfile` and `.nvmrc` select 22.24.0. `package.json` and the lockfile root declare `^22.24.0`. All 221 dependency entries are unchanged. `README.md` covers installation and fresh builds. `NODE_SECURITY_UPDATE.md` records this review and the rollback procedure. No Compose files, CI workflows or other runtime pins were present.
- Used a disposable local Docker engine under WSL because Docker Desktop denied access. Pulled both bases from Docker Hub and built both targets with `--platform linux/amd64 --pull --no-cache`. Verified versions by running containers. The Node base index digest was `sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400`. The Nginx base was `sha256:65645c7bb6a0661892a8b03b89d0743208a18dd2f3f17a54ef4b76fb8e2f2a10`.
- Passed `npm ci`, offline `npm ci --engine-strict`, `npm ls --all`, forced TypeScript build and Vite production build. Loaded the Rollup 4.60.0 musl binding and ran an esbuild 0.21.5 TypeScript transform. Build warnings covered stale Browserslist data and a chunk over 500 kB.
- No repository test suite was defined. All 48 temporary Node tests passed for generation, transposition, tempo changes and drum rerolls across 12 keys, two scales and both loop lengths.
- Passed `nginx -t`, HTTP checks for the root, SPA fallback, missing assets, JS, CSS, samples and Dropbox callback page. All 28 generated files matched the builder by SHA-256. A fresh Chrome profile verified generation, editing, saving, playback controls, five-track MIDI, nonempty WAV and library persistence after reload. No external account or sync was used.
- Verified archive load and matching Trivy findings. Rehearsed the commands below against a disposable container serving the repository's existing static files, bound to loopback. Rollback restored the original fixture image ID and byte-identical home page.

## Remaining findings

Trivy 0.77.0 used the 18 December 2026 19:11 UTC vulnerability database. Counts are package findings and can repeat a CVE across packages. The rows overlap.

| Scan | Critical | High | Medium | Low | Total | Unique IDs |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Old Node base | 2 | 55 | 48 | 48 | 153 | 103 |
| New Node base | 1 | 37 | 22 | 4 | 64 | 55 |
| Completed builder | 4 | 78 | 83 | 12 | 177 | 165 |
| **Nginx runtime** | **3** | **77** | **109** | **49** | **238** | **164** |

The new Node base dropped 61 previously reported IDs and added 13. Trivy did not recognize Alpine 3.25 in its lifecycle table. Node core coverage was checked against upstream advisories separately.

- **Runtime.** CVE-2026-111497 remains in the separate Alpine `brotli-libs` package. CVE-2026-31789 appears against both `libcrypto3` and `libssl3`. [OpenSSL limits this issue to 32-bit platforms](https://openssl-library.org/news/vulnerabilities-3.3/), so it does not apply to this amd64 build. [Alpine 3.21 lost regular support on 1 November 2026](https://alpinelinux.org/releases/). Scanner coverage may be incomplete. Review the [Nginx advisories](https://nginx.org/en/security_advisories.html) as well. A separate Nginx base update and fresh scan are recommended.
- **Builder.** Critical matches include [Vite CVE-2026-140097](https://github.com/advisories/GHSA-p4f5-76q4-ffq7) for network-exposed development servers, [Windows-specific cross-spawn CVE-2026-137199](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) in npm, and CVE-2024-24790 and CVE-2025-68121 in the Go standard library bundled in esbuild. Keep the dev server local. These tools stay in the builder.
- **npm audit.** Zero production dependency findings. The full audit found 10 affected packages (1 critical, 4 high, 4 moderate, 1 low). The development dependency upgrades were left for separate review. The verification bundle includes the full Trivy and npm JSON reports.

## Deploy on Ubuntu after approval

Use only for the confirmed standalone Docker setup with `--rm -p 8080:80`, no mounts or custom settings, and Linux amd64. The commands require Docker access and curl 7.71 or later. They briefly interrupt service. Preserve the existing hostname and port so browser storage stays accessible.

After verification and explicit approval of this exact image, transfer `loop-forge-node-22.24.0.tar` to a new private directory on the Ubuntu host. This procedure is specific to the tested archive. A rebuild, including a Dockube publish, requires new checksums and verification. Use a fresh shell in that directory. The old container is automatically removed on stop, so the commands save its image first. If a check fails before the stop, leave the running container alone. After the stop, use rollback if startup or either HTTP check fails.

```bash
set -eu
umask 077
echo '1222df566819c29c19dfa97baec6341b08601828ea04f3668c660ead5b803d68  loop-forge-node-22.24.0.tar' | sha256sum -c -
old=$(docker ps --format '{{.ID}} {{.Ports}}' | awk '/:8080->80\/tcp/ {print $1}')
test "$(docker inspect -f '{{.HostConfig.AutoRemove}} {{len .Mounts}}' "$old")" = 'true 0'
docker exec "$old" grep -q '<title>Loop Forge</title>' /usr/share/nginx/html/index.html
test ! -e previous.tar
test ! -e candidate.id
test -z "$(docker image ls -q loop-forge:before-22.24.0)"
docker tag "$(docker inspect -f '{{.Image}}' "$old")" loop-forge:before-22.24.0
docker save -o previous.tar loop-forge:before-22.24.0
sha256sum previous.tar > previous.tar.sha256
docker load -i loop-forge-node-22.24.0.tar
docker run --rm --network none loop-forge:node-22.24.0 nginx -t
docker stop "$old"
docker run -d --rm -p 8080:80 loop-forge:node-22.24.0 > candidate.id
curl -fsS --retry 5 --retry-all-errors http://127.0.0.1:8080/ -o candidate.html
echo '3efc7ac8900795189ab93399d7157efd0cb52b45ce31b52df7282a6b2edf9925  candidate.html' | sha256sum -c -
curl -fsS http://127.0.0.1:8080/assets/index-Jqim3UVu.js -o candidate.js
echo 'a7a85fbc88714b09b37f771062a1db97b0086139d539a1a2501d201038003948  candidate.js' | sha256sum -c -
```

Open the normal application URL in a fresh browser profile, generate a loop and export MIDI. Keep `previous.tar`, `previous.tar.sha256` and `candidate.id` together for rollback.

## Roll back on Ubuntu

Run in a fresh shell from the same directory. This loads the saved image, stops only the recorded candidate if present and restores the original port mapping. It does not rebuild the obsolete Node image or remove volumes.

```bash
set -eu
sha256sum -c previous.tar.sha256
docker load -i previous.tar
if [ -s candidate.id ] && docker container inspect "$(cat candidate.id)" >/dev/null 2>&1
then
  docker stop "$(cat candidate.id)"
fi
docker run -d --rm -p 8080:80 loop-forge:before-22.24.0
curl -fsS --retry 5 --retry-all-errors http://127.0.0.1:8080/ -o restored.html
grep -q '<title>Loop Forge</title>' restored.html
```

Recheck loop generation and export at the normal application URL.
