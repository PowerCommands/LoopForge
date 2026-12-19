# LoopForge Nginx security update

19 December 2026 · Linux amd64 · Based on `e68354e`

**Ready for review. Production deployment requires approval.** The new runtime uses stable Nginx 1.30.9 on Alpine 3.24.4 Slim. Trivy reported zero known vulnerabilities in the rebuilt image and the exported archive. Nothing was published or deployed to production.

## Before and after

Both rows describe complete LoopForge images. The baseline is the verified archive from the [Node.js update](NODE_SECURITY_UPDATE.md). Its SHA-256 is `1222df566819c29c19dfa97baec6341b08601828ea04f3668c660ead5b803d68`. Production was not queried.

| Runtime | Compressed | Uncompressed | Critical | High | Medium | Low | Total | Unique CVEs |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1.27.5 on Alpine 3.21.3 | 21.38 MiB | 49.78 MiB | 3 | 77 | 109 | 49 | 238 | 164 |
| **1.30.9 on Alpine 3.24.4 Slim with security updates** | **9.80 MiB** | **22.10 MiB** | **0** | **0** | **0** | **0** | **0** | **0** |

Compressed layers shrank 54.1% and uncompressed layers shrank 55.6%. Sizes sum the gzip layer blobs and their uncompressed tar streams, excluding archive metadata. Trivy 0.77.0 scanned all images with the same database updated 19 December at 07:05 UTC. The scans included unfixed findings and all severities. A CVE can appear against multiple packages. The old OS had lost regular support, so its counts may be incomplete.

## Base selection

We tested the following [official Nginx images](https://raw.githubusercontent.com/docker-library/official-images/master/library/nginx) before applying any updates or adding LoopForge. All passed `nginx -t` with the existing server configuration.

| Base tag | Compressed | Uncompressed | OS packages | Critical | High | Total findings |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `1.30.9-alpine3.24-slim` | 7.84 MiB | 18.69 MiB | 21 | 0 | 9 | 19 |
| `1.30.9-alpine3.24` | 27.18 MiB | 66.52 MiB | 71 | 0 | 9 | 19 |
| `1.30.9-trixie` | 60.79 MiB | 158.82 MiB | 145 | 1 | 72 | 444 |
| `1.31.11-alpine3.24-slim` | 7.90 MiB | 18.80 MiB | 21 | 0 | 9 | 19 |

[Stable 1.30.9 and mainline 1.31.11](https://nginx.org/en/download.html) cover the latest upstream security fixes. Stable Slim supplies everything this static site needs. It omits [optional modules and curl](https://raw.githubusercontent.com/nginx/docker-nginx/master/stable/alpine/Dockerfile) and keeps the existing two-stage build and port 80. Run HTTP probes from the host.

[Nginx supports both distributions](https://nginx.org/en/linux_packages.html). [Alpine 3.24 main](https://alpinelinux.org/releases/) receives regular support through 1 June 2028. [Debian 13](https://www.debian.org/releases/trixie/) offers full support through 9 August 2028 and LTS through June 2030. Debian's larger package set included [CVE-2026-6653 in libxml2](https://security-tracker.debian.org/tracker/CVE-2026-6653). LoopForge does not parse user XML in Nginx. Trivy listed no fixed version for the Debian image's 73 critical and high findings. Distribution coverage and severity ratings differ, so the package counts alone do not measure exposure.

## Security review

- The three prior critical matches disappeared. Slim omits `brotli-libs` (CVE-2026-111497) and contains OpenSSL 3.5.10, beyond the [CVE-2026-31789 fix](https://openssl-library.org/news/vulnerabilities-3.3/). That 32-bit issue previously matched two packages on amd64.
- The nine high matches on each unmodified Alpine candidate were three CVEs repeated across `busybox`, `busybox-binsh` and `ssl_client`. They concern FTP resumption in wget (CVE-2026-124747), the [OpenRC BusyBox HTTP server](https://security.alpinelinux.org/vuln/CVE-2026-140044) and shell word splitting (CVE-2026-38754). Nginx serves the files. The container has no FTP workflow or OpenRC web server. The entrypoint does use a shell, so the build applies the [Alpine fixes](https://raw.githubusercontent.com/alpinelinux/aports/3.24-stable/main/busybox/APKBUILD) to all three packages, from 1.37.0-r31 to r35. It also upgrades [zlib](https://security.alpinelinux.org/vuln/CVE-2026-4738) from 1.3.2-r1 to 1.4-r0. No findings were suppressed.
- [Trivy can skip third-party packages](https://trivy.dev/docs/latest/guide/scanner/vulnerability/#third-party-packages). We independently checked the installed Nginx version against the [upstream advisories](https://nginx.org/en/security_advisories.html). Version 1.30.9 includes fixes for CVE-2026-137663, CVE-2026-141128, CVE-2026-141132, CVE-2026-141133, CVE-2026-141135 and CVE-2026-141138. No listed issue applied to this version at review time. Future advisories may change that assessment.
- The Node 22.24.0 stage and dependency files are unchanged. Production-only npm audit found zero issues. The full audit still lists 10 development packages, including [Vite](https://github.com/advisories/GHSA-p4f5-76q4-ffq7) at critical severity and Browserslist, Nano ID, PostCSS and source-map-js at high severity. Keep development servers local and process only trusted build inputs pending separate fixes. These tools stay out of the Nginx image.

## Verification

The build ran in an isolated Docker engine in temporary WSL storage because Docker Desktop denied access. We used `--platform linux/amd64 --pull --no-cache` for both targets. The selected base index was `sha256:2192246648c6f5e77d39051cc572201eca0eb006a4bad0347eeab4768415b682`. The final amd64 manifest was `sha256:f26c25b6b35195919467f7e38980a9e51c5cdc702f38704c51a71be17ad84a21`.

- Passed strict offline install, dependency tree validation, forced TypeScript build, Vite build, native Rollup and esbuild checks, and all 48 temporary Node regression cases.
- Confirmed Nginx 1.30.9, an unchanged `nginx.conf` inside the container, no Node or npm on PATH, and matching SHA-256 hashes for all 28 previous app files both on disk and over HTTP. Verified SPA fallback, missing asset 404, immutable caching, audio byte ranges and the Dropbox callback page.
- A clean Chrome profile passed generation, transposition, saving, playback controls, MIDI and WAV downloads and library persistence across reload. No external accounts were used.
- Rehearsed the commands below with loopback-only port bindings against the previous LoopForge archive. Startup retries handled brief connection resets. Rollback restored the original image ID and identical homepage bytes.

For future rebuilds, review the stable tag and OS support window, run the [fresh build and scan](README.md#docker), and recheck the package list. The tag and Alpine repositories can receive updates. Remove the targeted upgrade step when a refreshed base supplies the fixes. Each new archive needs its own verification, checksums and approval.

## Deploy on Ubuntu after approval

Only after approval of this exact archive, copy `loop-forge-nginx-1.30.9.tar` from the verification bundle to a new private directory on the Ubuntu host. Run the block there with Docker access and curl 7.71 or later. This assumes the confirmed standalone Linux amd64 setup with `--rm -p 8080:80`, no mounts and no custom flags. Stop if that configuration has changed. Keep the public hostname and port unchanged so users retain access to browser storage.

Expect a brief interruption. The current container disappears on stop because of `--rm`. The commands preserve its image first. If a check fails before the stop, leave the original service running. If startup or verification fails after the stop, use rollback.

```bash
(
set -eu
umask 077
echo '46901c0356a9ffd796f57c4da2eac7bd8b7ebb980d54921f10713bc32cc9ee69  loop-forge-nginx-1.30.9.tar' | sha256sum -c -
old=$(docker ps --format '{{.ID}} {{.Ports}}' | awk '/:8080->80\/tcp/ {print $1}')
test "$(docker container inspect -f '{{.HostConfig.AutoRemove}} {{len .Mounts}}' "$old")" = 'true 0'
docker exec "$old" grep -q '<title>Loop Forge</title>' /usr/share/nginx/html/index.html
test ! -e previous.tar
test ! -e candidate.id
test -z "$(docker image ls -q loop-forge:before-nginx-1.30.9)"
curl -fsS http://127.0.0.1:8080/ -o previous.html
docker tag "$(docker container inspect -f '{{.Image}}' "$old")" loop-forge:before-nginx-1.30.9
docker save -o previous.tar loop-forge:before-nginx-1.30.9
sha256sum previous.tar previous.html > previous.sha256
docker load -i loop-forge-nginx-1.30.9.tar
docker run --rm --network none loop-forge:nginx-1.30.9 nginx -t
docker stop "$old"
docker run -d --rm -p 8080:80 loop-forge:nginx-1.30.9 > candidate.id
curl -fsS --retry 5 --retry-all-errors http://127.0.0.1:8080/ -o candidate.html
docker exec "$(cat candidate.id)" nginx -v 2>&1 | grep -Fx 'nginx version: nginx/1.30.9'
echo '3efc7ac8900795189ab93399d7157efd0cb52b45ce31b52df7282a6b2edf9925  candidate.html' | sha256sum -c -
curl -fsS http://127.0.0.1:8080/assets/index-Jqim3UVu.js -o candidate.js
echo 'a7a85fbc88714b09b37f771062a1db97b0086139d539a1a2501d201038003948  candidate.js' | sha256sum -c -
)
```

Open the normal URL in a fresh browser profile and verify loop generation and export. Keep the directory, including `previous.tar`, `previous.html`, `previous.sha256` and `candidate.id`, for rollback.

## Roll back on Ubuntu

Run from the same directory. This verifies and loads the saved image before stopping the recorded candidate. It restores the prior service on port 8080 without deleting volumes. The previous image carries known security findings, so use it only for recovery.

```bash
(
set -eu
sha256sum -c previous.sha256
docker load -i previous.tar
docker run --rm --network none loop-forge:before-nginx-1.30.9 nginx -t
if [ -s candidate.id ] && docker container inspect "$(cat candidate.id)" >/dev/null 2>&1
then
  docker stop "$(cat candidate.id)"
fi
docker run -d --rm -p 8080:80 loop-forge:before-nginx-1.30.9
curl -fsS --retry 5 --retry-all-errors http://127.0.0.1:8080/ -o restored.html
cmp previous.html restored.html
)
```

Recheck the normal URL, generation and export. A successful `cmp` produces no output.
