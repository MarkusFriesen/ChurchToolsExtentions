# Deploying behind Traefik

How to run the app in production on a Linux server, behind a Traefik instance
that already runs there. The examples use placeholders: replace `songs.example.org`,
`203.0.113.10`, the SSH user `deploy` and `your-church.church.tools` with your own values.
For what the app does and how to run it locally, see [DOCUMENTATION.md](DOCUMENTATION.md).

## The server

| | |
|---|---|
| Server | a Linux VPS with Docker, here `203.0.113.10` |
| SSH user | `deploy` |
| Deploy directory | `/home/deploy/eventsong` |
| Reverse proxy | Traefik in `network_mode: host`, Docker-label provider, HTTPS entrypoint `websecure`, cert resolver `production` (Let's Encrypt) |
| Compose | **Compose v1** – the command is `docker-compose`, not `docker compose` |
| Public URL | `https://songs.example.org` (set as `APP_HOST` in `.env`) |
| ChurchTools | `https://your-church.church.tools` |

The container publishes **no port** and joins **no shared network**. Traefik reaches it via
its Docker bridge IP and routes on the labels in [deploy/docker-compose.yml](deploy/docker-compose.yml).

The app has no database. Everything it needs is the image plus a `.env` file. Sessions live
in the users' encrypted cookies, so restarting or redeploying the container does **not** log
anyone out. The only data is the **song store** of the synchronization (settings page): the
named volume `songs` (Docker name `eventsong_songs`), mounted at `/data/songs`. It
survives `docker-compose rm -sf` / `up -d` and image updates; it can always be rebuilt with
"Sync now" (German: "Jetzt synchronisieren").

The router labels were tested against Traefik v2.11 and v3.7 (routing, TLS router, rate
limit).

```text
Browser ──HTTPS──▶ Traefik (host network, :443, Let's Encrypt)
                      │  Host(`songs.example.org`)
                      ▼
              eventsong container (:3000, bridge IP)
                      │  server-side, per user session
                      ▼
              https://your-church.church.tools
```

---

## 0. DNS (first deployment only)

Create a DNS record for the app's host name at your DNS provider:

| Type | Name | Value |
|---|---|---|
| A | `songs` | `203.0.113.10` |

Only add this record; leave the domain's other records (mail etc.) alone.

Check that it resolves **before** you start the container:

```powershell
nslookup songs.example.org 8.8.8.8     # must answer 203.0.113.10
```

Traefik requests the Let's Encrypt certificate when it first sees the container. If the name
doesn't resolve yet, the ACME challenge fails and the browser shows
`TRAEFIK DEFAULT CERT`. See [Troubleshooting](#troubleshooting) for how to retry.

## 1. Build and save the image (Windows)

Run these from the repository root:

```powershell
docker build --platform linux/amd64 -t eventsong:latest .
```

The tag **must** be `eventsong:latest`, because that is what the server compose file
references. No secrets are baked in, because `.dockerignore` excludes `.env*`.

Save the image as a tarball. In **Git Bash**:

```bash
docker save eventsong:latest | gzip > eventsong.tar.gz
```

PowerShell has no `gzip`, so save it uncompressed instead (`docker load` accepts both):

```powershell
docker save eventsong:latest -o eventsong.tar
```

Both `*.tar` and `*.tar.gz` are git-ignored.

## 2. Create the deploy directory (server)

```bash
ssh deploy@203.0.113.10
mkdir -p /home/deploy/eventsong
```

## 3. Copy the image and compose file (Windows)

```powershell
scp eventsong.tar.gz  deploy@203.0.113.10:/home/deploy/eventsong/
scp deploy/docker-compose.yml     deploy@203.0.113.10:/home/deploy/eventsong/docker-compose.yml
```

(Use `eventsong.tar` if you saved it from PowerShell.)

## 4. Write `.env`, load the image and start (server)

```bash
cd /home/deploy/eventsong

# Generate the session secret on the server. It never leaves the server.
# Hex is used so the value contains no characters that Compose v1 could misread.
cat > .env <<EOF
APP_HOST=songs.example.org
CHURCHTOOLS_URL=https://your-church.church.tools
SESSION_SECRET=$(openssl rand -hex 32)
COOKIE_SECURE=true
SESSION_TTL_DAYS=14
EOF
chmod 600 .env

docker load -i eventsong.tar.gz
docker-compose up -d
```

`APP_HOST` is the host name Traefik routes to the app (read by the compose file, not by the app).
Don't put quotes around values in `.env`, because Compose v1 can pass them through literally.

Optionally add `CHURCH_NAME=...` and/or `CHURCH_LOGO_URL=https://...` to `.env` to override the church name and logo on the login screen. Normally this is not needed: the name and logo are fetched from ChurchTools (`/api/info` and `/logo`) and cached for one hour.

## 5. Verify

```bash
docker-compose ps                     # State: Up (healthy) – takes up to ~30 s
docker-compose logs -f app            # "✓ Ready" from Next.js
curl -s https://songs.example.org/api/health    # {"ok":true}
```

Traefik only routes to the container once its Docker healthcheck reports **healthy**.
For the first ~30 seconds after a start, `404 page not found` is normal.

Then in a browser:

- `https://songs.example.org` shows the sign-in page and has a valid Let's Encrypt certificate.
- You can log in with your own ChurchTools account. 2FA accounts get asked for the code.
- Choose a Sunday, then the service. The songs appear and **Download** downloads one merged PDF.

Nothing needs to be configured in ChurchTools: no CORS entry and no API user. All
ChurchTools calls are made by the server with the logged-in user's own session, so each user
sees exactly what their ChurchTools permissions allow.

---

## Redeploy a new version

1. Windows: build and save again ([step 1](#1-build-and-save-the-image-windows)), then copy **only the image**:

   ```powershell
   scp eventsong.tar.gz deploy@203.0.113.10:/home/deploy/eventsong/
   ```

   Only copy `deploy/docker-compose.yml` again if it changed.

2. Server:

   ```bash
   cd /home/deploy/eventsong
   docker load -i eventsong.tar.gz
   docker-compose rm -sf && docker-compose up -d
   docker image prune -f                 # remove the old, now untagged image
   ```

   Use `rm -sf` followed by `up -d` instead of `up -d --force-recreate`. Compose v1 (1.29.2) on this
   host crashes with `KeyError: 'ContainerConfig'` when it recreates a container. Removing it first
   is safe because the container holds no data.

**Rollback:** before copying a new tarball, keep the current one on the server
(`mv eventsong.tar.gz eventsong.prev.tar.gz`). To roll back, run
`docker load -i eventsong.prev.tar.gz && docker-compose rm -sf && docker-compose up -d`.

### Redeploy from a release

Instead of building on your own computer, take the image of a [release](DOCUMENTATION.md#releases). The compose file stays
as it is: the image gets the name it expects.

```bash
cd /home/deploy/eventsong
docker pull ghcr.io/markusfriesen/eventsong:1.2.0     # private package: "docker login ghcr.io" first
docker tag ghcr.io/markusfriesen/eventsong:1.2.0 eventsong:latest
docker-compose rm -sf && docker-compose up -d
```

Without access to ghcr.io from the server, copy `eventsong-1.2.0-linux-amd64.tar.gz` from the release page to it;
`docker load -i` gives the image the name `eventsong:latest` by itself. To roll back, do the same with the version
before.

### Upgrading from the old name

Up to version 1.1.0 the image, the container and the deploy directory were called `event-song-downloader`. Rename
them once on the server, **before** the first deployment of `eventsong`: the old container would otherwise keep running
next to the new one, with the same Traefik routes, and the song store would start empty (Compose names the volume after
the directory).

```bash
cd /home/deploy/event-song-downloader
docker-compose down                                   # keeps the volume
cd .. && mv event-song-downloader eventsong && cd eventsong
sed -i 's/event-song-downloader/eventsong/g' docker-compose.yml    # and any deploy script of your own

# copy the song store to the volume's new name
docker volume create eventsong_songs
docker run --rm -v event-song-downloader_songs:/from:ro -v eventsong_songs:/to alpine cp -a /from/. /to/

# start the version you already have under the new name
docker tag event-song-downloader:latest eventsong:latest
docker-compose up -d
```

Once everything works: `docker volume rm event-song-downloader_songs && docker rmi event-song-downloader:latest`.

The releases up to 1.1.0 stay at `ghcr.io/markusfriesen/event-song-downloader`.

With the `docker-compose.yml` in the repository root the project name changed the same way: run
`docker compose -p event-song-downloader down`, copy the volume as above, then `docker compose up -d --build`.

## Operations

| Task | Command / action (in `/home/deploy/eventsong`) |
|---|---|
| Logs | `docker-compose logs -f --tail=200 app` |
| Status / health | `docker-compose ps` or `docker inspect -f '{{.State.Health.Status}}' eventsong` |
| Restart | `docker-compose restart app` (users stay logged in) |
| Stop | `docker-compose down` |
| Log out every user | Put a new `SESSION_SECRET` in `.env`, then `docker-compose rm -sf && docker-compose up -d` |
| Change settings | Edit `.env`, then `docker-compose rm -sf && docker-compose up -d` (a plain restart does **not** re-read `.env`) |

**Backups:** `.env` can be recreated from this file with a new secret. The song store only holds
copies of ChurchTools files, plus files changed or uploaded locally (status *Changed locally* /
*Local only* in the file view). Back those up or upload them to ChurchTools first. To back up the
whole store: `docker run --rm -v eventsong_songs:/data -v "$PWD":/backup alpine tar czf /backup/songs.tar.gz -C /data .`

**Song store size:** roughly 1–5 KB per `.sng` file, so a few MB for thousands of songs. `docker-compose down -v`
deletes it (the next synchronization downloads everything again).

**Logs and privacy:** the app never logs passwords, session cookies or request bodies. ChurchTools
errors are logged as status code plus message only.

**Rate limit:** `POST /api/auth/login` and `/api/auth/totp` are limited per client IP by a
Traefik middleware: a burst of 5, then 10 requests per minute. Beyond that Traefik answers `429`.
Change the `music-auth-ratelimit` labels in `docker-compose.yml` to adjust it. All other routes are
not limited.

### Optional: redirect http:// to https://

The router only listens on `websecure` (443). If Traefik on this host has no global
HTTP→HTTPS redirect, `http://songs.example.org` returns 404. To add a redirect for this
app only, add these labels. Check the name of the port-80 entrypoint in the Traefik
config first; it is usually `web`.

```yaml
      - "traefik.http.routers.music-http.entrypoints=web"
      - "traefik.http.routers.music-http.rule=Host(`songs.example.org`)"
      - "traefik.http.routers.music-http.middlewares=music-https-redirect"
      - "traefik.http.middlewares.music-https-redirect.redirectscheme.scheme=https"
      - "traefik.http.middlewares.music-https-redirect.redirectscheme.permanent=true"
```

---

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Browser warns about `TRAEFIK DEFAULT CERT` | The ACME challenge failed, usually because DNS didn't resolve yet. Fix DNS ([step 0](#0-dns-first-deployment-only)), then `docker-compose rm -sf && docker-compose up -d` to make Traefik retry. If you hit Let's Encrypt rate limits while experimenting, temporarily switch both `certresolver=production` labels to `staging`, then switch back. |
| `404 page not found` (plain text, from Traefik) | The container isn't healthy yet (wait ~30 s) or isn't running (`docker-compose ps`). Also check the Traefik logs for label errors. |
| `KeyError: 'ContainerConfig'` | Compose v1 recreate bug. Use `docker-compose rm -sf && docker-compose up -d`. |
| `exec format error` in the logs | The image was built for the wrong CPU architecture. Rebuild with `--platform linux/amd64`. |
| Login page: "Server is not configured correctly" | `.env` is missing, or `CHURCHTOOLS_URL` is missing or invalid, or `SESSION_SECRET` is shorter than 32 characters. Check `docker-compose logs app`. |
| Login works, but you're immediately back on the login page | `COOKIE_SECURE=true` requires HTTPS, so open the site via `https://`. Also check that the clocks of server and client are roughly right. |
| "Benutzername oder Passwort ist falsch." even though the credentials are right | ChurchTools rejected the login. Test the same credentials on `https://your-church.church.tools`. |
| Download error `… is not a valid PDF (session expired?)` (German: `… ist kein gültiges PDF (Sitzung abgelaufen?)`) | The ChurchTools session expired or the user lacks permission for that file. Log out and back in. If it persists, check the file in ChurchTools. |
| `429 Too Many Requests` on login | The Traefik rate limit. Wait a minute. |
