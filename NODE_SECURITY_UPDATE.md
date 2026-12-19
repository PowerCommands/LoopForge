# LoopForge Node.js security update

19 December 2026 · Linux amd64 · Based on `afb090a` with the changes below

**Historical review.** This report covers the Node.js update with the previous Nginx 1.27.5 runtime. The [Nginx security review](NGINX_SECURITY_UPDATE.md) supersedes the runtime findings and release instructions below. Do not deploy the old archive.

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
- Verified archive load and matching Trivy findings. Rehearsed deployment against a disposable container serving the repository's existing static files, bound to loopback. Rollback restored the original fixture image ID and byte-identical home page.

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

## Deployment and rollback

Use the current [Ubuntu deployment](NGINX_SECURITY_UPDATE.md#deploy-on-ubuntu-after-approval) and [rollback](NGINX_SECURITY_UPDATE.md#roll-back-on-ubuntu) procedures for the replacement runtime.
