# Event Song for ChurchTools: documentation

A standalone Next.js app in front of a ChurchTools instance, for the worship team: **Live chord sheets** of an event's songs (transpose, footswitch, page sync between devices, offline as an installable app), the songs of an agenda as **one merged PDF**, a **SongBeamer export**, and a **song folder sync** for SongBeamer. It replaces the former .NET tools of this repository (`EventSongDownloader`, `DownloadAllSongBeamerFiles`; removed, see the git history), with one important difference: **no ChurchTools credentials are stored anywhere**. Each user logs in with their own ChurchTools account, and the app runs as a single Docker container that can be hosted on the internet. For an overview, see the [README](README.md); for what runs where and how to set it up at a church, with a drawing, see [architecture](architecture/README.md).

- Per-user ChurchTools login (username/password, including two-factor authentication with a TOTP code)
- No credentials in config files or environment; the password is never stored or logged
- The upcoming events with songs, with the same list and filter as in Live (weekdays and weeks ahead); an event opens its songs right below it
- For each song the PDF of the **planned arrangement** is used, in **agenda order**; all songs are preselected
- One click merges the selected PDFs into a single PDF that you can import into your song app or PDF viewer
- **SongBeamer export**: the "SongBeamer ZIP" button above an event's songs downloads its agenda as a ZIP with the SongBeamer schedule (`Schedule.col`) and the `.sng` files of all planned songs. This replaces the "today's agendas" step of the old `DownloadAllSongBeamerFiles` tool.
- **Song synchronization** (settings page, successor of the .NET `DownloadAllSongBeamerFiles` tool): mirrors all song files (default `.sng`) from ChurchTools into a folder on the server, using the logged-in user's session; the page says at a glance whether everything is in sync and lists the exceptions grouped by status; uploads are limited to users who may edit songs in ChurchTools
- **Live** (`/live`, also the start page of the installed app): lists the events with songs (filter: weekdays and weeks ahead, default all days and 4 weeks). While the list loads, or if it cannot be loaded (poor connection, server error), the events saved on the device are listed, so they can be opened at once. An event opens as chord sheets, all songs in agenda order side by side; a long song scrolls down. On a wide screen (an iPad in landscape, a laptop) a song that is taller than the screen is laid out in columns side by side if it then fits on the screen without scrolling; a column is never narrower than the song's widest line, so the lines wrap no more than in one column. Swipe sideways to change songs, or use a Bluetooth page turner / footswitch (arrow keys, Page Up/Down or Space): it scrolls the song down by a screen and, at its end, moves on to the next song. Since iPadOS 18, pedals like the Lekato (CubeTurner chip) deliver their keys only to a focused text field, so the song view keeps a hidden one focused (a tap on the sheet sets it again); the settings have a footswitch test that lists every input that arrives. The sheets are rendered from the songs' ChordPro files (`.cho`, `.chordpro`, `.chopro`, `.crd`) in ChurchTools: the planned arrangement's file first, else the default or any other arrangement's. The top bar shows the song, tempo and time; its "Key" button (German: "Tonart") moves the chords into another key and shows the capo with which those chords still sound in the song's key (the planned key, else the file's): a song in F shown in E is capo 1. The settings button holds the text size and the song's details (authors, arrangement, copyright). "Sync pages" in the settings (German: "Seite synchronisieren") (off by default, per device) lets everyone who has the same event open and switched it on follow one another: whoever turns the page (footswitch, swipe, scroll, song list) moves the others to the same song and line, and a device that joins lands where the group is. Screens of different sizes stay together: every device reports which lines it sees, and a page turn (footswitch) goes only as far as the device that sees the least can follow. A larger screen that is already at the end of the song stays there while the others move on, and the next song comes only once everyone has reached the end; a swipe to the next song turns the page for the group until then. The song list, the dots and the arrow buttons at the bottom still jump to a song at once. Where somebody sees less than this device, small, faint badges with the person's name at the right edge show where their screen starts (line on top of the badge) and ends (line below it). It uses Server-Sent Events and keeps the rooms in the server process's memory, so the app must run as one instance (as the single container does). With [ClickTrack](#page-cues-from-clicktrack) connected, the click track of a song turns these devices' pages, too. The key choice, the text size, the sync switch and the filter are kept on the device; opened events are saved on the device too, so they open offline.
- **Installable app (PWA)**: manifest, icons and a service worker (`scripts/sw.src.js`, built into `public/sw.js` by `npm run build`) that keeps the Live section on the device. Install hints for Chrome/Edge/Android and iPhone/iPad, and an update banner, are shown in the Live event list. Icons: `node scripts/make-icons.mjs`.

## How it works

```text
 Browser                      Next.js server (Node)                         ChurchTools
+-----------------+          +---------------------------------------+     +----------------+
| React UI (MUI)  |  HTTPS   | API routes  /api/*                    |     | /api/login     |
| events, songs   | <------> | @churchtools/churchtools-client (REST)| <-> | /api/events/.. |
|                 |          | pdf-lib (merge)                       |     | file downloads |
+-----------------+          | iron-session (encrypted cookie)       |     +----------------+
                             +---------------------------------------+
```

The browser only ever talks to the Next.js app (same origin). The server talks to ChurchTools.

### Why a Node backend instead of browser-only JavaScript?

The ChurchTools client could in principle run in the browser, but that does not work well for a hosted tool:

- Every ChurchTools instance would have to allow the app's origin in its **CORS allowlist**.
- ChurchTools session cookies would be **third-party cookies** for the app, which browsers increasingly block.
- The song PDFs are served from the ChurchTools host and would have to be fetched **cross-origin** from the browser.

With a backend, the browser sees only same-origin requests, and the server fetches and merges the PDFs.

### Authentication

1. The user submits username and password to `POST /api/auth/login` (once).
2. The server logs into ChurchTools with a fresh, per-request client. If 2FA is required, the server keeps the (not yet authenticated) ChurchTools cookies plus the person id in the session, and the UI asks for the code (`POST /api/auth/totp`).
3. After a successful login, the server keeps **only the ChurchTools session cookie** (serialized cookie jar) and the user's name/id. These are stored in an **encrypted, httpOnly cookie** (`esd_session`, [iron-session](https://github.com/vvo/iron-session)) in the browser. There is no server-side session store.
4. On every later request the server restores the ChurchTools cookies from that cookie and calls ChurchTools on behalf of the user.
5. The password is not stored and not logged. If the ChurchTools session expires (ChurchTools answers 401), the app clears its session and the user logs in again.

### Song synchronization

The settings page (`/settings`, gear icon in the header) ports the .NET `FileSynchronizer` /
`DownloadAllSongBeamerFiles` CLI to the server. Instead of a stored ChurchTools password it uses the
session of the user who presses **"Sync now"** (German: "Jetzt synchronisieren"):

1. The job takes a snapshot of that user's ChurchTools cookies and runs **in the background** inside the
   server process (one job at a time; the page polls the progress, the user may leave the page).
2. It pages through `GET /api/songs?limit=100&page=N` (all songs) and takes the files of all arrangements
   whose extension is configured (default `.sng`, editable on the settings page).
3. Duplicate file names are reported as warnings; only the first file per name is used (the C# tool
   downloaded both and the last one won).
4. Only new or changed files are downloaded: a file is skipped when it exists locally and its ChurchTools
   `meta.modifiedDate` equals the one recorded in the manifest (same rule as the C# `lastFetch.json`).
   A local file that was changed in the store **and** in ChurchTools is not overwritten (warning).
5. If ChurchTools answers 401 during the job, it stops with *"Session expired – please sign in again …"* (German: *"Sitzung abgelaufen – bitte neu anmelden …"*);
   the next request of that user then leads to the login page.

The store is a flat folder (`SONGS_DIR`) that contains only the song files, so it can be used directly
by SongBeamer (e.g. shared via a file sync tool). Metadata lives in its hidden subfolder `.songsync/`:

| File | Content |
|---|---|
| `manifest.json` | per local file: song/arrangement/category, ChurchTools file id + URL, `meta.modifiedDate`, size, SHA-256 and mtime at download time |
| `catalog.json` | the last ChurchTools listing (all files of all arrangements) |
| `settings.json` | file extensions |
| `last-job.json` | result, counters and warnings of the last job |

File names from ChurchTools are mapped to safe local names (characters like `/ \ : * ? " < > |` become
`_`, no leading dot, NFC); the mapping is kept in the manifest.

The page answers one question first: a status sentence ("All in sync" or "27 of 1,778 files differ",
compared with the last ChurchTools listing) next to the one button **"Sync now"**. Details of the last run
(counters, warnings) open on request; file types, the store location and "Reload list" (compare without
downloading) are in the **Options** dialog.

Below the status the files are listed **grouped by status**, the groups that need attention open and
the in-sync majority folded. The list is paged on the server and virtualized in the browser (thousands
of files); the search opens every group (`/settings/files` redirects here):

| Group (German) | Meaning | Action on the row |
|---|---|---|
| Conflict (*Konflikt*) | changed locally and in ChurchTools | **Resolve …**: load the ChurchTools version or upload the local one |
| Changed locally (*Lokal geändert*) | the local file differs from what was downloaded (or was uploaded into the store) | **Upload** to ChurchTools |
| Newer in ChurchTools (*In ChurchTools neuer*) | ChurchTools has a newer version | **Load** into the store |
| Only in ChurchTools (*Nur in ChurchTools*) | not downloaded yet | **Load** |
| Local only (*Nur lokal*) | not (or no longer) in ChurchTools | **Upload** when the arrangement is known |
| Synchronized (*Synchron*) | unchanged locally, same `modifiedDate` in ChurchTools | – |

Each row shows one status-dependent date line ("Neu in ChurchTools heute, 17:12 · Hier: Version
28.06.2024"); the ⋯ menu holds the other actions, e.g. downloading the stored file to the browser.
Overwriting local changes and every upload to ChurchTools ask for confirmation. Uploading to
ChurchTools replaces the arrangement's file (`POST /api/files/song_arrangement/{id}` with `files[]`, then
`DELETE /api/files/{oldId}`; ChurchTools has no "replace" endpoint).

**Permissions** come from ChurchTools (`GET /api/permissions/global`, `churchservice` → `view songcategory`
/ `edit songcategory`, lists of song category ids; cached per user for 5 minutes):

- *view songcategory* for a category: see its files, synchronize, load from ChurchTools, download to the
  browser. Files of other categories are hidden.
- *edit songcategory* for the song's category: upload the file to ChurchTools. Editing at least one
  category: upload a file from the browser into the store and change the file types. Users without it
  see no upload controls, and the server answers `403`.

Being a ChurchTools administrator is not enough: the category rights must be granted to the person, as ChurchTools
checks them too when a file is uploaded. With an expired login ChurchTools answers this request with `200` and empty lists;
the app then checks `GET /api/whoami` and goes to the login page instead of reporting missing permissions.

The job sees only the songs the starting user may view. If someone with fewer categories synchronizes,
files of the other categories stay in the store but show as *Local only* until a full sync.

### Chord sheet editor

`/settings/chords` lists the ChordPro files (`.cho`, `.chordpro`, `.chopro`, `.crd`) in ChurchTools and edits them. It is
offered only to users with *edit songcategory* for the song's category: on the settings page, and for the song on
screen in the settings menu of the Live song view (not while offline). The server checks the permission again when a file is
opened and saved.

- The list comes from the last ChurchTools listing (the one the synchronization uses); "Reload list" refreshes it.
  Opening and saving always work on the current file in ChurchTools, not on the song store.
- Saving asks for confirmation, uploads the file under its old name and then deletes the previous version. If the
  file was changed in ChurchTools since it was opened, the editor asks before overwriting it.
- If the top of the file (before the first section or chord line) does not state `{key}`, `{tempo}` or `{time}`, the
  editor adds them from the file's arrangement in ChurchTools (key, BPM, beat) and says so. They reach the file only
  when the user saves. Values ChurchTools does not have are not added. With a `{capo}`, the key is the one the chords are
  written in, i.e. lower than the key in ChurchTools. If Live took the chords to be in another key so far, the editor
  asks to check the added one, because Live transposes from the file's key.
- Files are saved as UTF-8 and keep their line ends and byte order mark.
- Unsaved text stays in the browser tab (`sessionStorage`), so it survives leaving the page or an expired login.

## Languages

The UI is in English and German. Each page uses:

1. the language chosen under **Settings → Language** (also in the song view's settings), kept in the cookie
   `esd_lang` (`en` / `de`; no cookie = automatic);
2. otherwise the browser's language: `Accept-Language` on the server, `navigator.languages` in the browser;
3. otherwise English.

Server-rendered pages (download, login, settings) get the language from the server. The Live section is a
static page that also works offline, so it picks the language in the browser. Error messages of the API follow
the language of the request; warnings of the background synchronization are stored in both languages, so every
user reads them in their own.

The texts live in `src/i18n/messages/<language>/<area>.ts` (areas: `common`, `header`, `login`, `download`,
`events`, `live`, `settings`, `chordEditor`, `tour`, `server`). English defines the shape; TypeScript reports every text a language is missing.
A text with values is a function, e.g. `songOf(i, n)` gives "Song 2/5", so plurals and word
order belong to each language. To add a language: copy `src/i18n/messages/en`, translate it, and add it to
`LOCALES` and `LOCALE_NAMES` in `src/i18n/config.ts` and to `messages` in `src/i18n/messages/index.ts`.

## The tour for new users

Every page introduces itself the first time a person opens it on a device: two to six short steps, drawn by
[driver.js](https://driverjs.com). The pages themselves carry no explaining subtitles, so what a control does belongs here.

- *Skip tour* (or Escape) turns it off on all pages. **Settings → Show the tour again**, also in the song view's
  settings and on the page of the [offline hub](#offline-hub), starts it from the beginning.
- What a person has seen is kept on the device (IndexedDB, per ChurchTools user), nothing is sent to the server.
- A step is left out when the thing it points at is not on the screen, e.g. without the permission for it.
- **Add a step:** mark the element with `{...tourMark("name")}`, add the step to `TOURS` in
  `src/lib/client/tourSteps.ts` and its texts to `src/i18n/messages/{en,de}/tour.ts`.
- **Show it to everyone again:** raise the number in `tour-v1` in `src/lib/client/tour.ts`.

## Configuration

Configuration is done via environment variables. They are validated on first use (not at build time), so `next build` works without them.

| Variable | Required | Default | Description |
|---|---|---|---|
| `CHURCHTOOLS_URL` | yes, except in hub mode | – | Base URL of your ChurchTools instance, no trailing slash, e.g. `https://mychurch.church.tools`. `http://` is allowed (used by the mock). In hub mode: lets a browser on the hub computer itself sign in, download events and merge PDFs; not set, or not a valid address: the hub knows only what is saved. |
| `SESSION_SECRET` | yes | – | At least 32 characters, not the example value; encrypts the session cookie. |
| `COOKIE_SECURE` | no | `true` | Send the session cookie only over HTTPS. Set to `false` **only** for plain-http local testing. |
| `SESSION_TTL_DAYS` | no | `14` | How long a login stays valid when "Eingeloggt bleiben" is checked. |
| `SESSION_TTL_HOURS_SHORT` | no | `12` | Max. lifetime (hours) of a login without "Eingeloggt bleiben" (browser-session cookie). |
| `CHURCH_NAME` | no | from ChurchTools | Church name shown on the login screen. Default: `siteName` from `<CHURCHTOOLS_URL>/api/info`. |
| `CHURCH_LOGO_URL` | no | ChurchTools logo | Absolute http(s) URL of a logo image (max. 2 MB) shown on the login screen. Default: the instance logo `<CHURCHTOOLS_URL>/logo`. Served via `/api/branding/logo`. |
| `SONGS_DIR` | no | `./data/songs` (Docker image: `/data/songs`) | Folder of the song store used by the synchronization. Must be writable by the app. The compose files mount the named volume `songs` there. |
| `CLICKTRACK_CUE_SECRET` | no | – | Lets the ClickTrack app turn the pages (see [Page cues from ClickTrack](#page-cues-from-clicktrack)). At least 32 characters, the same value as `EVENTSONG_CUE_SECRET` there; generate it like `SESSION_SECRET`, but use another value. Not set: the route answers `404`. |
| `HUB_MODE` | no | – | `offline`: run as the [offline hub](#offline-hub). `COOKIE_SECURE` is then ignored; `SESSION_SECRET` is still required. |
| `HUB_DATA_DIR` | no | `./data/hub` next to `server.js` | Folder of the events prepared for the offline hub. If it is not writable (as in the Docker image, unless a volume is mounted), "Download for offline" is not offered. |
| `HUB_PAIRING_CODE` | no | new at each start | Fixed code for joining the offline hub: 6 to 32 letters and digits; capital letters, spaces and hyphens do not matter. |
| `HUB_CUE_ORIGINS` | no | – | Hub mode only: origins of the ClickTrack app, separated by commas, e.g. `https://click.example.org`. Its page may then send cues from a browser on the hub computer without the secret. Not set: off. |
| `HUB_FREESHOW_URL` | no | – | Hub mode only: address of FreeShow's API on the hub computer, `http://localhost:5506`; it then [shows the slides with the click](#slides-in-freeshow). Only `localhost`, `127.0.0.1` or `[::1]` with a port; anything else is ignored with an error in the log. Not set: off. |
| `HUB_CLICKTRACK_URL` | no | – | Hub mode only: address of ClickTrack in its own hub mode on the hub computer, `http://localhost:3001`; the hub page then shows [a QR code for the phone of the Music Director](#clicktrack-on-the-phone-of-the-music-director), and [the slides in FreeShow](#slides-in-freeshow) follow the words that its click tracks have. Only `localhost`, `127.0.0.1` or `[::1]` with a port. Not set: off. |
| `CLICKTRACK_ONLINE_URL` | no | – | Address of the online ClickTrack, `https://…` without a path. With `HUB_CLICKTRACK_URL` and `CLICKTRACK_CUE_SECRET`, "Download for offline" then [brings the click tracks along](#click-tracks-with-the-download). `http://` only for this computer (tests). Not set: off. |
| `HUB_FREESHOW_LEAD_MS` | no | `1000` | How long before the first click of a section its slide appears, in milliseconds (0 to 3000). |
| `HUB_LINK_URL` | no | – | On the normal server only, not on the hub: address of the hub in the church Wi-Fi, e.g. `http://192.168.1.20:3000`. The Live list then shows **Hub at church** (see [Offline hub](#offline-hub)). Not set: no entry. |
| `HOSTNAME` | no | `0.0.0.0` | Address the server listens on; `0.0.0.0` = reachable from other devices. |
| `DEV_ORIGINS` | no | – | Development only: host names, comma-separated, from which tablets and phones may use the dev server, e.g. `192.168.2.*` (see [below](#test-on-a-tablet-or-phone)). |
| `PORT` | no | `3000` | Port the server listens on inside the container. |

Generate a `SESSION_SECRET`:

```bash
openssl rand -base64 32
# or, without openssl
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

## Quick start with Docker and the mock server (no real ChurchTools needed)

The repository contains a small fake ChurchTools server (`scripts/mock-churchtools.mjs`, no dependencies) so you can try everything locally.

```bash
docker compose -f docker-compose.mock.yml up --build
```

Open <http://localhost:3000> and log in with:

| User | Password | Notes |
|---|---|---|
| `demo` | `demo` | no 2FA |
| `totp` | `totp` | 2FA, the code is `123456` |
| `viewer` | `viewer` | may view but not edit songs (no upload controls on the settings page) |
| `band1` … `band8` | same as the name | a band with the same permissions, to try several users at once |

Test data generated by the mock (relative to today):

- Every **Sunday** has a "Gottesdienst" event with an agenda; every song has several arrangements and the *planned* one is never the first.
- Every **Wednesday** has a "Lobpreisabend" event **without an agenda** (tests the empty state).
- Every **Sunday** also has a "Jugendgottesdienst" in the evening with its own agenda (two events on one day).
- Some Sundays contain a song **without a PDF** ("Nur Beamer", only an `.sng` file).
- On some Sundays the same song is planned **twice** (duplicated song).
- The Sunday about **three weeks out** contains a song whose "PDF" is garbage (tests the error handling).
- Songs 1-8 have a ChordPro file (placeholder lyrics) in their first arrangement (key G); songs 1-4 also in the planned one. Songs 5-8 thereby show the fallback to another arrangement, "How Great Is Our God" has `{capo: 2}` in its first file, "Gott ist gut" uses German chord names (H), "Reckless Love" and "Nur Beamer" have none. The planned file of "Amazing Grace" states no key, tempo and time (the editor adds them).
- `http://localhost:4000/__mock/info` lists the concrete dates and ids.
- For the song synchronization the mock serves **~1,500 songs** (`GET /api/songs`, paginated) with `.sng`
  (and some `.pdf`) files carrying `meta.modifiedDate`, a few **duplicate file names**, names with
  characters that are invalid in file names (`?`, `/`, `:`), and in-memory upload/delete endpoints that
  require the CSRF token like ChurchTools. Helpers (no login needed):
  - `http://localhost:4000/__mock/songs`: counts, duplicate and special names
  - `http://localhost:4000/__mock/touch?count=25`: "edits" 25 `.sng` files in ChurchTools (newer `modifiedDate`), then reload the ChurchTools listing in the app to see *Newer in ChurchTools*
  - `http://localhost:4000/__mock/expire-sessions`: logs everybody out of the mock (tests *Session expired*)
  - `GET /api/permissions/global` answers *view* and *edit songcategory* for all categories (`viewer`: view only); uploads and deletes as `viewer` get `403`. Without a login it answers `200` with empty lists and `whoami` the person `-1`, like ChurchTools
  - Env: `MOCK_SONG_COUNT` (default 1500), `MOCK_SONGS_PAGE_DELAY_MS` (200) and `MOCK_FILE_DELAY_MS` (20) slow the mock down so the progress is visible.
  - `MOCK_RATE_LIMIT` (default 0 = off): requests answered per 10 seconds, the others get `429`; `GET /__mock/rate-limit?max=N` changes it while running
- The song store lives in the volume `songs` of the mock project; `docker compose -f docker-compose.mock.yml down -v` removes it.

Stop it with:

```bash
docker compose -f docker-compose.mock.yml down
```

The mock stack uses its own compose project (`eventsong-mock`), so it can run next to the real
stack. Port 3000 is then taken, so pick another one: `MOCK_APP_PORT=3001 docker compose -f docker-compose.mock.yml up --build`
(PowerShell: `$env:MOCK_APP_PORT=3001; docker compose -f docker-compose.mock.yml up --build`).

## Run against your real ChurchTools with Docker

```bash
cp .env.example .env
# edit .env: set CHURCHTOOLS_URL and SESSION_SECRET
docker compose up -d --build
```

The app is then available on <http://localhost:3000>. For local testing over plain http, also set `COOKIE_SECURE=false` in `.env`, otherwise the browser will not send the session cookie back. Do not do this on the internet.

No secrets are baked into the image; everything is provided at runtime via `.env`.

The synchronized songs are stored in the named volume `songs` (mounted at `/data/songs`), so they survive
`docker compose down`/`up` and image updates. `docker compose down -v` deletes them. To use a host folder
instead (e.g. to share it with SongBeamer), replace the volume by a bind mount such as
`./songs:/data/songs` and make the folder writable for uid 1001 (`chown 1001:1001 songs`).

## Local development without Docker

Requires a current Node.js (the Docker image uses Node 24).

Start the mock server and the app in two terminals.

Windows PowerShell:

```powershell
npm install

# terminal 1: mock ChurchTools on http://localhost:4000
node scripts/mock-churchtools.mjs

# terminal 2: create .env.local, then start the dev server
@"
CHURCHTOOLS_URL=http://localhost:4000
SESSION_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))")
COOKIE_SECURE=false
"@ | Set-Content -Encoding ascii .env.local
npm run dev
```

bash:

```bash
npm install

# terminal 1: mock ChurchTools on http://localhost:4000
node scripts/mock-churchtools.mjs

# terminal 2
cat > .env.local <<EOF
CHURCHTOOLS_URL=http://localhost:4000
SESSION_SECRET=$(openssl rand -base64 32)
COOKIE_SECURE=false
EOF
npm run dev
```

Open <http://localhost:3000>. To use your real instance, point `CHURCHTOOLS_URL` at it instead (and keep `COOKIE_SECURE=false` while on http).

The song store of the synchronization goes to `./data/songs` (git-ignored); set `SONGS_DIR` in `.env.local` to use another folder.

### Test on a tablet or phone

Next.js serves the dev server's scripts only to `localhost`: a tablet that opens `http://<ip of the computer>:3000`
would show a page on which nothing works. Add the home network to `.env.local`, e.g. `DEV_ORIGINS=192.168.2.*` for
addresses like 192.168.2.40, and start the dev server again. The variable has no effect on a production build.

| Script | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Production build (standalone output) |
| `npm start` | Start the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |

> This project uses a recent Next.js version (App Router) with breaking changes compared to older releases. See `AGENTS.md` and `node_modules/next/dist/docs/` before changing framework-level code.

## Deploying on the internet

> **Behind Traefik:** a step-by-step guide for a server that already runs Traefik (Docker labels,
> Compose v1, image transfer via `docker save`/`scp`) is in [README.Production.md](README.Production.md).
> The notes below cover any reverse proxy.

- Run the container behind a **reverse proxy with HTTPS** and keep `COOKIE_SECURE=true`. A minimal Caddyfile (Caddy obtains the certificate automatically):

  ```text
  songs.example.org {
      reverse_proxy localhost:3000
  }
  ```

- Consider **rate-limiting `/api/auth/login`** (and `/api/auth/totp`) at the proxy to slow down password guessing. The app itself does not rate-limit; ChurchTools may answer with 429, which is passed on to the user.
- **Healthcheck:** `GET /api/health` returns `{"ok":true}` without authentication. The Dockerfile already defines a `HEALTHCHECK` using it.
- **Logs:** `docker logs <container>` (or `docker compose logs -f app`). Errors are logged in a sanitized form; credentials are never logged.
- **Rotating `SESSION_SECRET`** invalidates all sessions; everybody has to log in again.
- One deployment serves exactly one ChurchTools instance (`CHURCHTOOLS_URL`).

## Cache for services and files

ChurchTools limits how many requests it answers (`429 Too many requests`). What the app reads for the services is therefore
kept in the server's memory (`src/lib/server/ctCache.ts`, `source/churchtools/serviceData.ts`), so a whole band opening the same event
causes one request instead of one per device.

- **Refresh**: events, agendas and their songs are read again at most every 15 seconds, when somebody asks for them.
  Requests arriving at the same time share one answer. A change made in ChurchTools shows up after 15 seconds at the
  latest (reload the page); a file saved or uploaded through this app shows up at once.
- **Files**: chord sheets and PDFs are downloaded once and again only when their date in ChurchTools changes. At most
  64 MB are kept; the files not used for the longest time go first.
- **Preloading**: when somebody opens the Live event list, the listed setlists of the next 4 weeks are loaded with their chord
  sheets in the background, one after the other (each at most every 15 minutes). PDFs are not preloaded.
- **ChurchTools busy or down**: the last known state is used for up to an hour, and after a `429` it is not refreshed
  for 30 seconds. Without a known state the user gets `429` with a clear message.
- **Permissions**: the event list is cached per user. Agendas and songs are shared only by users who see the event and have the
  same ChurchTools permissions for services and calendars; users assigned to the event share a separate copy. A changed permission
  takes effect within 5 minutes.

A restart empties the cache.

## API reference

All errors are JSON `{ "error": "<message>" }`. A missing/expired session yields `401 {"error":"unauthenticated"}` and the session is cleared. Mutating routes require `Content-Type: application/json` (otherwise `415`). Responses are sent with `Cache-Control: no-store`.

| Method | Path | Body / query | Success response |
|---|---|---|---|
| `POST` | `/api/auth/login` | `{ username, password }` | `200` `{ status: "success", user }` or `{ status: "totp" }`; `401` with the ChurchTools message on bad credentials; `400` on missing fields |
| `POST` | `/api/auth/totp` | `{ code }` (6-8 digits) | `200` `{ status: "success", user }`; `400` if no 2FA login is pending; `401` on a wrong code |
| `POST` | `/api/auth/logout` | – | `204`, session destroyed |
| `GET` | `/api/auth/me` | – | `200` `{ user }` or `401` |
| `GET` | `/api/events/{id}/agenda` | – | `200` agenda with items (and song references); `404 {"error":"No agenda"}` |
| `GET` | `/api/events/{id}/songs` | – | `200` songs with arrangements and files; `[]` if the event has no agenda |
| `POST` | `/api/songs/merge` | `{ fileUrls: string[], fileNames?: string[], fileName?: string }` | `200` `application/pdf` as attachment (`songs.pdf` if no name is given) |
| `POST` | `/api/songbeamer/export` | `{ eventIds: number[] (1-10), fileName?: string }` | `200` `application/zip` as attachment: one event = the ChurchTools SongBeamer export as-is (`Schedule.col` + `.sng` files); several events = one ZIP with a folder per agenda |
| `GET` | `/api/live/events` | `?from&to&days&tz` (ISO dates, max. 62 days; weekdays 0-6 comma-separated) | `200` events with at least one song in their agenda; in hub mode the prepared ones, or with `&source=churchtools` those of ChurchTools, only in a browser on the hub computer |
| `GET` | `/api/live/events/[id]` | – | `200` the event and its songs in agenda order, each with its ChordPro text |
| `GET` | `/api/live/sync/[id]` | `?client=<device id>` | `200` `text/event-stream`: `hello` (first; names the server's process, by whose steady clock all times are), `state` (the group's place, after connecting), `move` (another device turned the page), `view` (what another device sees changed), `presence` (devices following along and what they see), `signal` (another device wants to connect directly), `cue` (where the click track is, with `sentAt`, `replay` and `lost` [added](#format-of-a-cue); also right after connecting), `ping` (every 2 s, with the time on the server's steady clock). `&seq=` highest number of a page turn the device knows, `&direct=1` if it supports direct connections |
| `POST` | `/api/live/sync/[id]` | `{ client, position, songId, index, block, line?, end?, view? }`, or only `{ client, view }`, or `{ client, to, signal }` for one other device (WebRTC offer/answer); `seq?` = number of the page turn, one that is not newer than the group's place is ignored, one more than 10,000 ahead of it refused with `400`; `view` = `{ position, songId, first, last, atStart, atEnd, place }` (first and last line on the screen, and the place of the group it belongs to) | `204`; the other devices of the event get a `move`, or a `view` (`409` if the device is not listening, `429` if page turns follow each other too fast) |
| `GET` | `/api/live/offline` | – | `200` `{ canPrepare, copies: [{ id, savedAt, failed }] }`: the events saved on the server for the offline hub (`failed`: chord sheets that could not be loaded); `hubLink`: `HUB_LINK_URL`, if set; `nothingPrepared: true` in hub mode without an upcoming event |
| `POST` | `/api/live/events/[id]/offline` | `{}` | `200` `{ id, savedAt, failed, tracks? }`; saves the event with its chord sheets on the server for the offline hub, and [its click tracks](#click-tracks-with-the-download) (`tracks`: `saved`, `tooOld`, `unreachable`, `refused` or `notTaken`; missing if that is not set up); `403` no access, `404` no songs, `502` if ChurchTools does not answer (an event saved earlier stays as it was) |
| `GET` | `/hub/join` | `?code=&next=` | hub mode only: `303` to `next` (default `/live`) with a session cookie, or to `/login` if the code is wrong |
| `POST` | `/api/live/cue/[id]` | for ClickTrack's server, with `Authorization: Bearer <CLICKTRACK_CUE_SECRET>` instead of a login: a [cue](#format-of-a-cue), max. 16 KB | `204`; the devices in the event's group get a `cue`, if there are any and it is not [dropped](#who-leads-and-how-fast) (`400` malformed, `401` wrong secret, `404` if the variable is not set, `413` too large). In hub mode also without the secret, with CORS, for a page of `HUB_CUE_ORIGINS` in a browser on the hub computer: `403` for any other origin or device, `404` if the event is not prepared |
| `GET` | `/api/hub/status` | hub mode only, for a page of `HUB_CUE_ORIGINS` in a browser on the hub computer | `200` `{ ok: true, events: [<ids of the prepared events>], clickTrack?: <HUB_CLICKTRACK_URL>, freeShow: { state, failed, unmatched: [{ event, songs: [<titles>] }], services } }` (`state`: `off`, `ok` or `unreachable`; `failed`: slides not shown since the start because FreeShow did not answer; `unmatched`: songs of upcoming events that FreeShow does not have; `services`: `complete` if each event has its project with all songs, `outdated` if shows of an earlier import would get other slides now, else `incomplete`, or `none` without songs); `403` for any other origin or device |
| `GET` | `/api/hub/now-playing` | hub mode only, for the hub page in a browser on the hub computer | Server-Sent Events: the song that plays now, `{ play, title, byHand, now, next, sinceMs, untilMs }` (`NowPlaying` in `src/lib/liveTypes.ts`), or `null`; right after connecting and with every change. `byHand`: it plays [without sections](#songs-without-a-click-track). `404` on another device |
| `POST` | `/api/hub/freeshow/import` | hub mode with `HUB_FREESHOW_URL` only, `{}` from the hub page in a browser on the hub computer | `200` `{ imported: [<titles>], updated: [<titles>], projects: [<names>], failed: [{ title, problem }] }`; makes a project in FreeShow for each upcoming prepared event, with all its songs, and a show for each song that it does not have, and new slides in shows of an earlier import that would get others now (`updated`; `projects`: those that are new or got songs; `problem`: `noSheet`, `noWords`, `nameTaken`, `notCreated`, `incomplete`, `onScreen` or `clickPlays` (not updated now), `notUpdated`, or `noProject` with the name of the project as `title`); a second request meanwhile gets the same answer. `403` for another origin, `404` on another device or without FreeShow, `415` if it is not JSON, `502` if FreeShow does not answer |
| `GET` | `/api/hub/settings` | [Songs Hub](#installing-the-hub-on-the-church-computer) only, as the next four: from its own page in a browser on the hub computer | `200` `{ run, addresses: { churchTools, clickTrackOnline }, servers: [{ id, state, port }], autostart }` (`run`: another one after a restart; `autostart`: `null` if it cannot be told). `404` on another device, for another host name and without Songs Hub, `403` for another origin, `502` if the launcher does not answer |
| `PUT` | `/api/hub/settings` | `{ churchTools, clickTrackOnline }` | `200` `{ problems: { churchTools?, clickTrackOnline? } }` (`missing`, `invalid`, `notHttps`, `notPlain`, `notChurchTools`, `noClickTrack`) or `{ restarts }`: whether the hub restarts now |
| `PUT` | `/api/hub/settings/autostart` | `{ on }` | `200` `{ autostart }`: how it is now |
| `POST` | `/api/hub/settings/restart` | `{}` | `200`; starts ClickTrack at once if it is down |
| `POST` | `/api/hub/off` | `{}` | `200`; turns Songs Hub off right after the answer |
| `GET` | `/api/chordpro` | `?q=` | `200` `{ items, total, fetchedAt }`: the first 100 ChordPro files the user may edit, from the last ChurchTools listing |
| `GET` | `/api/chordpro/file` | `?song=&arrangement=&name=` | `200` the file's text and `version`; `403` without *edit songcategory* for its category, `404` if it is gone |
| `PUT` | `/api/chordpro/file` | `{ songId, arrangementId, name, text, version, overwrite? }` | `200` `{ version, warning }`; replaces the file in ChurchTools; `409` if it changed since `version` and `overwrite` is not set |
| `GET` | `/api/health` | – | `200` `{ ok: true }` (no auth) |
| `GET` | `/api/sync` | – | `200` overview: `{ store: { dir, fileCount, totalBytes }, settings, catalog: { fetchedAt, fileCount }, job, counts, permissions: { canUpload } }` (`job` = running or last job, `null` if never synchronized; `counts` per status, `null` while a job runs) |
| `POST` | `/api/sync` | `{ kind?: "sync" \| "catalog" }` | `202` overview; starts the background job (`catalog` = only reload the ChurchTools listing); `409` if a job is running |
| `POST` | `/api/sync/cancel` | `{}` | `200` overview; the running job stops after the current downloads |
| `PUT` | `/api/sync/settings` | `{ extensions: [".sng", ...] }` | `200` settings; `400` invalid extension (dot + 1–10 letters/digits, max. 10); `403` without *edit songcategory* |
| `GET` | `/api/sync/files` | `?q=&status=&offset=0&limit=100` (`status`: `in-sync`, `remote-newer`, `local-changed`, `conflict`, `local-only`, `remote-only`; `limit` max. 200) | `200` `{ total, offset, items, counts, catalogFetchedAt }` |
| `POST` | `/api/sync/files/pull` | `{ name }` | `200` updated row; downloads the file from ChurchTools into the store |
| `POST` | `/api/sync/files/push` | `{ name }` | `200` updated row; uploads the stored file to its ChurchTools arrangement and deletes the previous file there |
| `POST` | `/api/sync/files/content` | `{ name }` | `200` `application/octet-stream` attachment (the stored file) |
| `POST` | `/api/sync/files/upload` | `multipart/form-data`: `file`, optional `overwrite=true` | `201` (new) / `200` (replaced) `{ name, replaced }`; `409` if the file exists and `overwrite` is missing; same-origin only |

All `/api/sync` routes require *view songcategory* for at least one category (`403` otherwise) and only return files of viewable categories; push, upload and settings need *edit songcategory* (see Permissions above). Routes that change the store answer `423` while a job is running. `name` is the file name in the store as returned by `/api/sync/files`.

`fileNames` (optional) are display names, one per URL, used only in error messages (which come in the user's language). `fileName` is the name of the resulting PDF.

Merge errors: `400` invalid or foreign URL / more than 60 files, `401` session expired, `422` a file is too large or cannot be read by pdf-lib, `502` a file could not be downloaded or is not a PDF.

SongBeamer export: the server calls `POST /api/agendas/{agendaId}/export?target=SONG_BEAMER` (`appendArrangement: false, exportSongs: true, withCategory: false`, the same options as the old .NET tool) with the user's session and downloads the ZIP ChurchTools returns. Errors: `400` no/too many/duplicate event ids, `401` session expired, `404` an event has no agenda, `422` the exports are too large, `502` ChurchTools returned no export URL or something that is not a ZIP.

## Security notes

- **Per-request ChurchTools client**: a new client and cookie jar is created for every request from the user's own session. Cookies are never shared between users.
- **Shared cache**: agendas, songs and song files are shared only between users for whom ChurchTools gives the same answer (see [Cache](#cache-for-services-and-files)). It is kept in memory only.
- **SSRF protection**: `/api/songs/merge` (and the export URL ChurchTools returns to `/api/songbeamer/export`) only accepts URLs on the same origin as `CHURCHTOOLS_URL` (relative URLs are resolved against it; credentials in URLs are rejected). Redirects are followed manually (max. 3) and must stay on that origin.
- **Limits**: max. 60 files per merge, max. 50 MB per file, 30 s timeout per file download, events range max. 62 days; SongBeamer export: max. 10 events, 50 MB and 60 s per export, 200 MB unpacked when several exports are bundled; 200 MB of PDFs per merge. Request bodies are read with a limit: 256 KB for JSON (2 MB when saving a chord sheet), 20 MB for an upload.
- **Failed logins**: after 30 refused passwords from one address, or 10 wrong two-factor codes for one person, within ten minutes, further attempts get `429`. Successful logins do not count. The address is the last one in `X-Forwarded-For`, so this limit needs a reverse proxy that sets it (Traefik does). The counts are in memory and start again with the app; `deploy/docker-compose.yml` adds a rate limit in Traefik on top.
- **Session secret**: the app does not start sessions with the example `SESSION_SECRET` from `.env.example`; whoever knows the secret could forge a login.
- **Page sync**: only users who can open the event in ChurchTools can join its group, and a device's id can be used again only by the same user. A device cannot use up the numbers of the page turns for the others: one that jumps far ahead is refused.
- **Offline hub**: only with `HUB_MODE=offline`. Devices join with the pairing code (compared in constant time, 20 wrong ones per device in ten minutes) and get only what is prepared. Everything that needs ChurchTools, the sign-in included, is refused (`403`) unless the connection comes from the hub computer itself, by the address of the connection and not by a header, *and* the address in the browser is `localhost`, `127.0.0.1` or `[::1]`, so that a website whose name was pointed at this computer gets nothing. One check does this for all routes (`requireChurchToolsAccess`), and a request from another origin, also from another port of the computer, is refused, too. The cookie of somebody signed in there is worth nothing on another device, and devices never see that person's name. See [Offline hub](#offline-hub).
- **Settings of Songs Hub**: whoever could change the address of ChurchTools would get the passwords typed into the login. So these routes and turning the hub off have the same check, answer `404` to everybody else, and need the `Origin` of the page for every change. The hub passes them on over the channel between it and the launcher, which no other program has, and the launcher checks every value again: only `https://` addresses, and none where another service answers than ChurchTools or ClickTrack. An address where nobody answers now, as without internet, is saved unchecked and not checked again later. This finds typing mistakes, not imitations.
- **Click tracks with the download**: the hub sends the person's ChurchTools cookies to the online ClickTrack, for this one request and in its body: only to the address in the settings, only the cookies that belong to ChurchTools, only after `/api/health` there has answered like a ClickTrack, following no redirect, with limits for time (45 s) and size (4 MB), and never into a log. That address gets a session with all rights of the person, so it must be the church's own ClickTrack.
- **Songs Hub and the computer's environment**: its servers always check certificates, whatever `NODE_TLS_REJECT_UNAUTHORIZED` says on the computer. They use a proxy set there for ChurchTools, but never for each other: `localhost` and `127.0.0.1` are always in their `NO_PROXY`.
- **Page cues (ClickTrack)**: the only route that needs no login. It exists only if `CLICKTRACK_CUE_SECRET` is set (or `HUB_CUE_ORIGINS` in hub mode, which lets in pages of these origins from the hub computer itself), compares the secret in constant time, checks every field, and can do nothing but open songs, scroll chord sheets show the notice about missing sections and, in the hub, choose a slide in FreeShow: it returns no data and starts no group. ClickTrack itself checks that whoever sends a cue can open the event, and says who it is. One person leads at a time, and cues that come too fast are dropped ([Who leads, and how fast](#who-leads-and-how-fast)); the devices check every cue again. Whoever knows the secret can claim to be anybody, so treat it like a password: use HTTPS between the two servers, or the internal Docker network.
- **Page sync streams**: a device that does not take what it is sent (1 MB waiting) is disconnected, so it does not fill the server's memory.
- **Return address after the login**: `/login?next=` only accepts paths of this app.
- **Direct connections (page sync)**: encrypted WebRTC data channels, set up through the server between logged-in users who have the same event open. No STUN/TURN or other third-party server is contacted, and only page positions are sent, never songs.
- **CSRF**: mutating routes require `Content-Type: application/json` (a cross-site HTML form cannot send it), and the session cookie is `sameSite=lax` and `httpOnly`. The multipart route (`/api/sync/files/upload`) and the logout instead require an `Origin` header matching the app's host (and `Sec-Fetch-Site: same-origin` if the browser sends it).
- **No temp files**: PDFs are downloaded into memory, merged, and returned directly.
- **Song store**: it is shared by all users of the app. Every `/api/sync` route reads the user's song permissions from ChurchTools (cached for 5 minutes per user), hides files of categories the user may not view and allows uploads only with *edit songcategory*; uploads to ChurchTools also run with the user's own session, so ChurchTools checks them again. File names are validated against path traversal (no separators, no leading dot, must resolve inside `SONGS_DIR`); if a file name has moved on to another song in ChurchTools, the stored file still counts for the category it came from; uploads into the store are limited to the configured extensions and 20 MB. Files are written atomically (temp file + rename).
- **Background job**: the sync job keeps an in-memory copy of the starting user's ChurchTools cookies only while it runs; nothing of it is written to disk.
- **No credentials in logs or storage**: the password is used once for the ChurchTools login; only the ChurchTools session cookie is kept, inside the encrypted session cookie. Error logging is sanitized because HTTP client errors can contain request data.
- **Security headers**: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `Permissions-Policy` (no camera, microphone, location, payment, USB), `Strict-Transport-Security` (180 days) and a `Content-Security-Policy` that allows only this app's own files and connections; the `X-Powered-By` header is disabled. Inline scripts and styles have to stay allowed, because Next.js writes them into the static pages. The image optimizer of Next.js is switched off.
- The container runs as a non-root user.

## Project structure

```text
./
├── Dockerfile, docker-compose.yml     # production-like deployment (uses .env)
├── docker-compose.mock.yml            # app + mock ChurchTools, no setup needed
├── .env.example                       # all environment variables
├── next.config.ts                     # standalone output, security headers
├── eslint.config.mjs                 # also the size rules: 300 lines per file, 120 characters per line,
│                                      # one component per file
├── scripts/
│   ├── mock-churchtools.mjs           # fake ChurchTools server: start file
│   ├── mock/                          # its data (users, events, agendas, songs, PDFs) and routes/
│   └── build-sw.mjs, sw.src.js        # service worker of the installed app
├── hub/                               # Songs Hub, the program for the computer at church
│   ├── launcher/                      # starts the servers and keeps them running, answers the hub's settings page
│   ├── build/                         # puts the installation together, tries it
│   └── windows/, macos/               # installers
├── architecture/                      # what runs where at a church and how it gets there, with a drawing
├── .github/workflows/                 # checks and releases
└── src/
    ├── app/                           # pages and route handlers; they only parse, check and call src/lib/server
    │   ├── layout.tsx, providers.tsx  # root layout, MUI theme/cache providers
    │   ├── page.tsx                   # main page (events and their songs to download)
    │   ├── live/, login/, settings/   # Live, login, settings (chords/page.tsx: chord sheet editor)
    │   └── api/                       # route handlers (see API reference)
    ├── components/                    # React UI, one component per file; here those of the main page and shared ones
    │   ├── events/                    # list of upcoming events with its filter (main page and Live)
    │   ├── login/                     # LoginScreen (the whole page), LoginCard, LoginForm and its fields
    │   ├── live/                      # LiveApp, LiveContent, Splash (logo and name until the app runs)
    │   │   ├── events/                #   the event list of Live
    │   │   ├── setlist/               #   the open event: bars, song slides, key picker, footswitch test
    │   │   ├── sheet/                 #   one chord sheet: sections, lines, columns, marks of the other devices
    │   │   ├── settings/              #   menu of the song view: details, text size, page sync
    │   │   └── pwa/                   #   hints to install and to update the app
    │   ├── settings/                  # SyncPage
    │   │   ├── sections/, status/     #   parts of the page, state of the synchronization
    │   │   ├── files/                 #   file list (virtualized, grouped by status)
    │   │   └── options/               #   options dialog
    │   ├── chordpro/                  # chord sheet editor
    │   ├── hub/                       # offline hub: its page (joining, connections, events), the join form, the settings
    │   │                              #   of Songs Hub and the button that turns it off
    │   └── tour/                      # the tour for new users: provider, restart button, driver.js and its look
    ├── hooks/                         # state and behavior of the components, one hook per file
    │   ├── live/                      #   page turning, gestures, keys, text size, page sync
    │   └── settings/                  #   sync job, file groups (server-side paging), file actions
    ├── i18n/                          # languages: config, server/client helpers, messages/{en,de}/<area>.ts
    ├── lib/
    │   ├── types.ts, syncTypes.ts …   # types shared by client and server
    │   ├── pageCue.ts                 # page cues from ClickTrack: type, limits, check (server and devices)
    │   ├── chordpro/                  # ChordPro: parsing, transposing, matching section names (page cues)
    │   ├── client/                    # browser only: API calls (api.ts, syncApi.ts), dates, page turning
    │   │   ├── clickPlan.ts           #   page cues: which section sounds when, also without connection (devices, hub page)
    │   │   ├── cueScroll.ts           #   page cues: the shortest way to a section
    │   │   └── liveSync/              #   page sync: connection (order), serverStream, serverOutbox,
    │   │                              #   directPeers (WebRTC), pages, positions and turnNumbers
    │   └── server/                    # server only
    │       ├── songs/                 # song synchronization:
    │       │   ├── store/             #   SONGS_DIR, manifest/catalog/settings JSON, safe names, atomic writes
    │       │   ├── sync/              #   the background job: plan, download, report
    │       │   ├── catalog.ts         #   reading /api/songs from ChurchTools
    │       │   ├── fileView.ts        #   file list (status, paging)
    │       │   ├── fileActions.ts     #   download, load, upload of one file
    │       │   ├── remoteFiles.ts     #   finds listed files by name, their category
    │       │   ├── chordpro.ts        #   ChordPro files: text, limits, requests of the editor
    │       │   ├── permissions.ts     #   what song permissions allow
    │       │   └── access.ts          #   reading them from ChurchTools (view/edit songcategory)
    │       ├── source/                # where services and songs come from:
    │       │   ├── types.ts           #   ChurchSource, the interface event list, Live, PDF and editor read through
    │       │   ├── index.ts           #   withSource: the source for the routes, as the logged-in user sees it
    │       │   └── churchtools/       #   ChurchTools as the source:
    │       │       ├── source.ts      #     its ChurchSource
    │       │       ├── serviceData.ts #     events, agendas, songs and files through the cache; who shares what
    │       │       ├── chordSheets.ts #     the editor's files: list, open and save
    │       │       └── mappers.ts     #     ChurchTools payloads -> types of the source
    │       ├── config.ts              # env validation (lazy)
    │       ├── session.ts             # iron-session setup
    │       ├── auth.ts                # getCurrentUser, withChurchTools (per-request client + 401 handling)
    │       ├── attemptLimit.ts        # limit of failed logins
    │       ├── churchtools.ts         # client/cookie-jar creation, event paging
    │       ├── errors.ts              # status and message of failed ChurchTools requests
    │       ├── ctCache.ts             # in-memory cache for ChurchTools answers (refresh, 429, size limit)
    │       ├── liveSync.ts            # page sync: the rooms
    │       ├── liveCue.ts             # page cues from ClickTrack (api/live/cue/[id]): secret, checks
    │       ├── cueLead.ts             # page cues: whose cues count, limits
    │       ├── cueRoom.ts             # page cues of one event: cueLead in front of cueMemory
    │       ├── cueMemory.ts, lastCue.ts # page cues: passes them on; sender gone; what a device that joins gets
    │       ├── hub/                   # offline hub: prepared events, pairing code, who is on the computer itself,
    │       │                          #   click tracks with the download, questions to the launcher of Songs Hub
    │       │   └── freeshow/          #   slides in FreeShow: its API, finding show and slide, timing, importing songs
    │       ├── download.ts            # URL validation, cookie-aware downloads from ChurchTools
    │       ├── attachment.ts          # file names and attachment responses
    │       ├── pdf.ts                 # PDF check and merge
    │       ├── songbeamer.ts          # SongBeamer agenda export and bundling of several exports
    │       ├── http.ts                # JSON helpers, error-to-response mapping, CSRF checks, body limits
    │       └── validation.ts          # input validation
    └── theme.ts                       # MUI theme
```

## Page sync between devices

With *Sync pages* on, a page turn goes out on two ways at once: **directly** to the devices in the same Wi-Fi (WebRTC)
and **through the server**. Whichever arrives first counts; page turns are numbered, so late or repeated ones are ignored.

- The server is needed to connect the devices to each other. After that they stay in sync without internet. A device that
  is opened, reloaded or wakes up during an outage can join again only once the internet is back.
- The song view's settings menu says how the others are connected: *Directly over the Wi-Fi* or *Over the internet*.
- A page turn made while neither way works is sent when the connection returns, up to 10 s later. After that the device goes to
  where the group is.
- Up to 16 devices connect directly to each other; any further ones follow through the server.

## Page cues from ClickTrack

ClickTrack, the click-track app for the same ChurchTools events, can turn the pages: while a song plays there whose
track has sections (verse 1, chorus ...), every device that has the event open here with *Sync pages* on scrolls to
the section about to start.

Set up: the same secret in `CLICKTRACK_CUE_SECRET` here and in `EVENTSONG_CUE_SECRET` there, and this app's address in
`EVENTSONG_URL` there: with `https://`, or a name in the internal Docker network if both run on one server (ClickTrack
refuses plain `http://` to anywhere else). In ClickTrack, the person who runs the click switches on "Turn pages in
EventSong" in the menu.

- **As little scrolling as possible.** A section that is completely visible moves nothing. Otherwise the sheet scrolls
  just far enough, in 0.6 s, and is there one second before the section's first click. A section taller than the
  screen starts at the top. If the sheet prints a section more than once, the nearest one counts. With "reduced
  motion" set on the device it jumps.
- **Whoever scrolls decides.** Touching the sheet or pressing a key stops the scrolling, and a section moves the sheet
  only once. While a finger is on the sheet or it still runs on from a flick, the click waits, at most until the section
  starts; then that section is skipped. Each device scrolls for itself; the others see it only in the name badges.
- When a song starts in ClickTrack, the devices open it: at once, or 2.5 s after the last touch for whoever has just
  turned the page. Whoever goes to another song meanwhile or afterwards is left alone until the next song starts.
- **Joining late.** A device that is opened or reloaded while a song plays is told where the click is, opens the song
  and goes on from there.
- **Names** are compared by meaning, in English and German (`src/lib/chordpro/sectionNames.ts`): *Verse 1*,
  *Strophe 1*, *1. Strophe* and *V1* are the same, so are *Chorus* and *Refrain*, *Pre-Chorus* and *Vorrefrain*. A
  numbered chorus or bridge that the sheet does not have falls back to the unnumbered or only one; a verse does not. A
  chorus that is only recalled (`{chorus}`) is no target, the one with the words is. Remarks in brackets and repeats
  (*2x*) do not count: *Strophe 2 (Kapo 3)* is verse 2.
- **If the names do not match**, a notice says so for some seconds when the song starts: which sections are missing (five
  by name, the others counted), or that pages are not turned for the song at all. Missing intros, instrumentals, interludes, tags, outros and endings
  are not mentioned as long as another section matches, as many sheets leave them out. A track without sections gives
  no notice. ClickTrack is not told.
- Only sections count that the sheet marks as such (`{start_of_verse: Verse 1}`, `{comment: Verse 1}`, or a heading line
  the sheet shows in bold).
- Cues go from ClickTrack's server to this one and from there to the devices. Both must be reachable; the direct
  connection in the Wi-Fi does not carry them.
- A device that connects or reloads while the click runs gets the latest cue again, brought up to date. The server
  forgets it when nothing has come for 10 minutes and the plan (below) has no section left; the devices end the song by
  the same rule.
- **If ClickTrack is gone** (its tab was closed, its computer has no network): a cue may say with `aliveMs` within which
  time the next one comes. When none has come for three times as long, the server stops the song on all devices and in
  FreeShow, as if the click had stopped; if ClickTrack is back, its next cue makes the song go on. Without `aliveMs`
  (older versions of ClickTrack) the plan goes on to its end; after 30 s of silence somebody else can [take over](#who-leads-and-how-fast).
- ClickTrack has to stay open on its screen. In the background its click may go on, but it may send no cues.

### When a device loses the connection

Every cue has the plan for the rest of the song: all sections to come, with their times. So a device that has got one
cue of the song turns its pages without the connection. All chord sheets of the event are on the device as soon as the
event is open; nothing is loaded when the song changes.

- After about 6 seconds without a word from the server (at once if the browser says that the Wi-Fi is gone) the device
  tries to connect again: after 0.2, 0.5, 1, 2 and then every 4 seconds, each up to 30 % shorter or longer so that the
  devices do not all come at once, and at once when the browser says that the Wi-Fi is back. While the click runs, a
  small line at the top of the sheet says *Following the plan, reconnecting …* (German: *Läuft nach Plan weiter,
  verbinde neu …*).
- Once connected again it gets the latest cue, brought up to date, and goes on by that. If nothing has changed, the
  sheet does not move. Cues that were stuck in the Wi-Fi count from the time they were sent, not from their arrival.
- A page that comes back from the background, or an iPad that wakes up, goes straight to the section that sounds.

What this cannot cover:

- **Unplanned changes** while the device is offline: a jump, a repeat, the endless click, another tempo or a stop. The
  device follows the old plan until it is connected again, then it catches up.
- **The next song.** Its start is a cue of its own and needs the connection. A device that is offline then stays at the
  song before, and opens the new one when it is back.
- **Reloading the page** while offline fails in the [offline hub](#offline-hub): there is no service worker over plain
  http. Leave the page open.
- If the server restarts while the click runs, it knows nothing of the click until the next cue; the devices keep their
  plan until then.

### Who leads, and how fast

The server lets one run of the click lead per event (`src/lib/server/cueLead.ts`). Only its cues reach the devices, the
memory for devices that join, and FreeShow:

- Only the person who started the leading run can go on with it, stop it, or replace it by the next song. ClickTrack's
  server says who that is (`sender`); the browser cannot. Cues without a sender all count as one person, so among them the
  run that started last leads. That is how it is in the offline hub, for the page on the hub computer and the phone of
  the Music Director.
- Somebody else can lead once that run has stopped or its sender is gone: when nothing has come for three times
  `aliveMs`, or for 30 s from a ClickTrack that sends no `aliveMs` (it repeats itself every 10 s). It has then crashed,
  lost the network or gone to the background. If it comes back and nobody has taken over, it goes on; if somebody has,
  it is heard again once they stop or are gone.
- With `aliveMs` the song stops on the devices at that moment. Without, they follow the plan to its end, and the song
  stops when somebody else takes over.
- At most 10 cues a second per event are passed on (20 at once); a stop always is. What is dropped is answered with
  `204`, too. A device opens at most one song in 0.8 s; one that starts sooner is opened when that time is over.
- Cues are numbered: one that arrives late is dropped. Only if it has the names of the sections, and they were missing so
  far, the devices are told them.

This does not decide who *may* lead: anybody who can open the event in ChurchTools can switch it on in ClickTrack, and
whoever starts first leads until they stop. A device that does not want to be led switches off *Sync pages*.

### Format of a cue

This section is the authority for both apps: `LiveCue` in `src/lib/pageCue.ts` here, `PageCue` in `src/lib/page-cue.ts`
in ClickTrack. The body is a JSON object of at most 16 KB:

| Field | | Value |
|---|---|---|
| `songId`, `arrangementId` | required | ChurchTools ids: integers from 1, and from 0 |
| `position` | required | 1-based place of the song among the songs of the agenda, up to 1,000,000 |
| `play` | required | names one run of the click, from Play (or a queued song taking over) to its end: 1-40 of `a-z 0-9 -` |
| `seq` | required | number of the cue within the run, counting up from 1, up to 1,000,000,000 |
| `sender` | server to server | ChurchTools id of the person signed in to ClickTrack, added by its server; missing: 0. Not passed on to the devices |
| `start`, `sections` | optional | `true`, and the names of the song's sections, in order: `{ kind, n? }`, at most 200; empty: the click has no sections, the song is opened at its top and [turned by hand](#songs-without-a-click-track). In the first cue of a run, and in later ones if ClickTrack repeats it; a device opens the song once per run |
| `now` | optional | the section that sounds: `{ kind, n?, index }`; missing during the count-in |
| `next` | optional | the section that comes next: `{ kind, n?, index, inMs }`; missing when nothing is known to follow |
| `ahead` | optional | the plan: the sections after `next`, as `{ kind, n?, index, inMs }`, at most 64, each later than the one before. Only counts together with `next`, and not in a `stop` |
| `stop` | optional | `true`: the click has stopped, the run is over |
| `aliveMs` | optional | the sender promises another cue of this run within so many milliseconds, 1000 to 60000; after three times as long the server ends the run. Has no effect in a `stop` |

- `kind` is one of `intro`, `verse`, `prechorus`, `chorus`, `bridge`, `instrumental`, `interlude`, `tag`, `outro`,
  `ending`; `n` is its number, 1-99; `index` its place in the track, 0-200, which tells a repeated chorus from the
  first; `inMs` the milliseconds until its first click, up to 24 hours.
- **Changing it**: unknown fields are ignored, and a new field is always optional. A new section kind is added here first,
  and deployed, before ClickTrack sends it; a kind that is not known is left out of `sections`, `now`, `next` and
  `ahead`, and the rest of the cue counts (without a known `next`, the first known section of `ahead` is next).
- If anything else is wrong with `ahead`, the cue counts without it. Anything else out of range refuses the whole cue
  (`400`).

The server passes a cue on to the devices (event `cue` of the sync stream, `StreamedCue`) without `sender`, and adds:

| Field | Value |
|---|---|
| `sentAt` | when it was sent, in milliseconds on the server's steady clock, the same as in `ping` |
| `replay` | `true`: not a new cue but the latest one again, brought up to date, for a device that has just connected (or because the names of the sections came late). Unless the click has stopped it has `start` and `sections` |
| `lost` | `true`, only with `stop`: the server has ended the run, as nothing came from ClickTrack any more; its next cue makes it go on |

ClickTrack cannot set these three; they are ignored in a request.

## Offline hub

For a church without (good) internet: a Windows or Mac computer runs this app and serves events that were downloaded
before. The iPads and the phone of the Music Director, which runs ClickTrack and controls click, pages and slides, need only
the same Wi-Fi, not the internet. ChurchTools is asked only from the computer itself, when somebody signs in there to
download events or to merge PDFs. A drawing and the steps in short: [architecture](architecture/README.md).

### Installing the hub on the church computer

**Songs Hub** is the program for the computer at church. One installer brings the hub, ClickTrack in its hub mode, and the
Node.js they need. Get it from the
[releases](https://github.com/MarkusFriesen/EventSong/releases): `Songs-Hub-<version>-windows-x64.exe`,
`…-macos-arm64.dmg` (Apple silicon) or `…-macos-x64.dmg` (Intel). It needs Windows 10 or 11 (64 bit) or macOS 13.5.

1. **Install.** The installers are not signed yet, so both systems warn. Compare the file with `SHA256SUMS.txt` of the
   release first (`certutil -hashfile <file> SHA256`, on a Mac `shasum -a 256 <file>`).
   - *Windows*: SmartScreen says "Windows protected your PC": **More info**, then **Run anyway**. It asks again for each
     new version. Windows 11 with *Smart App Control* switched on blocks unsigned programs without a way around it. The
     installer needs no administrator rights and installs for the person who runs it. It asks whether Songs Hub starts when
     you sign in to the computer.
   - *macOS*: drag **Songs Hub** to **Applications** and open it there, not in the image. macOS says that it cannot check
     the app: choose **Done**. Then open *System Settings → Privacy & Security*, scroll to *Security* and click **Open
     Anyway**; the button is there for about an hour after the attempt. This is needed again after an update.
2. **Set up.** At the first start the browser opens the settings and asks for the address of ChurchTools
   (`https://example.church.tools`; not the one of this app) and, if there is one, of the online ClickTrack
   (`https://click.example.org`). Songs Hub refuses an address where something else answers. One where nobody answers now,
   as without internet, it saves unchecked, and it does not check it later: look at it twice. On a Mac the hub
   page then asks once whether Songs Hub starts with the computer.
3. **Let the devices in.** The firewall of Windows asks at the first start whether *Node.js JavaScript Runtime* may be
   reached: allow it for **private networks**, and make sure the church Wi-Fi is set to *Private* in the network settings of
   Windows. Without this no iPad or phone reaches the hub. Whoever is no administrator needs one for this. macOS asks only
   if its firewall is switched on. The installer changes no firewall rules. For FreeShow's own ports see
   [Slides in FreeShow](#slides-in-freeshow), step 4.

**Using it.** The icon starts everything and opens the [hub page](#what-the-hub-page-says), <http://localhost:3000/hub>; so it
does while it already runs. Only this computer can open that page, and only its header has these:

- **Hub**: the devices, the connections and the events. **Sign in with ChurchTools** adds the coming events, each with
  **Download for offline** (German: *Für offline herunterladen*), which saves the chord sheets and
  [the click tracks](#click-tracks-with-the-download). Download again after changes in ChurchTools.
- **Download**: the PDFs and the SongBeamer export, as in the online app.
- The gear opens the **settings**: the two addresses, how the servers are, and *Autostart*. New addresses restart the
  servers; joined devices stay joined, and the pairing codes stay the same until Songs Hub is turned off.
- The power symbol **turns everything off**, after a question. The page then says *Turned off*, also when it is reloaded;
  once Songs Hub runs again, a reload brings the hub page back. Closing the browser ends nothing.

*Autostart* shows and changes what the system has: on Windows the same entry as in the Task Manager, on a Mac a file in
`~/Library/LaunchAgents`. Uninstalling removes the entry on Windows. On a Mac it stays when the app is dragged to the bin,
and removes itself at the next sign-in; until then the system may list it under *Login Items*. If the Wi-Fi is not there yet
when Songs Hub starts, the QR codes appear as soon as it is.

**Where things are**

| | Windows | macOS |
|---|---|---|
| Program | `%LOCALAPPDATA%\Programs\Songs Hub` | `/Applications/Songs Hub.app` |
| Data | `%LOCALAPPDATA%\Songs Hub` | `~/Library/Application Support/Songs Hub` |

The data folder holds `config.json` (addresses and ports), `secrets.json` (made at the first start; keep it to yourself),
the prepared services (`eventsong/events`), what ClickTrack stores (`clicktrack`) and the `logs`. Installing a newer version
replaces only the program, and uninstalling leaves the data folder; delete it by hand to remove everything. On a Mac, turn
Songs Hub off before replacing the app.

`config.json` may be edited while Songs Hub is turned off:

| Entry | Default | |
|---|---|---|
| `ports.hub` | `3000` | the hub, open to the Wi-Fi |
| `ports.clickTrack` | `3992` | ClickTrack for the phone, open to the Wi-Fi |
| `ports.launcher` | `3110` | this computer only: how a second click on the icon finds the running Songs Hub |
| `freeShowPort` | `5506` | REST port of FreeShow on this computer; `null`: off |

**If something is wrong**

If the hub cannot start, or runs but has not answered for 45 seconds, the browser shows a small page of Songs Hub instead,
with **Try again** and **Turn off**. It goes to the hub page by itself once that answers, and does not exist otherwise.

| What it says | What to do |
|---|---|
| Port … is used by another program | Quit that one, and Songs Hub goes on by itself, or change the port in `config.json`. |
| The offline hub does not start | The reason is in `hub.log` in the folder it names. |
| No ChurchTools at this address | Something else answers there. Use the address you see when you open ChurchTools. |
| No ClickTrack at this address | Something else answers there, or the proxy in front of a ClickTrack that is down. Use the address you see when you open the online ClickTrack. |
| ClickTrack: Restarting | The server has ended and starts again after 1 to 30 seconds, or at once with **Restart**; the reason is in its file in `logs`. |
| ClickTrack: Not installed | The installer came without it. |
| A file of Songs Hub cannot be used | The message names the file and the entry. A `config.json` that was deleted is made anew. |

How it is made: `hub/launcher` (a program without dependencies that starts the servers, keeps them running and answers the
hub's settings page over the channel between parent and child process),
`hub/build/assemble.mjs` (puts the parts together), `hub/windows` and `hub/macos` (the installers). The pages below about
starting the hub by hand say what each setting does; Songs Hub makes these settings itself. In the pipeline
`hub/build/try-installer.ps1` installs, starts, updates and uninstalls the Windows program, with and without autostart, and on
all systems `hub/build/smoke.mjs` starts the program and hands click tracks to its ClickTrack.

### Starting the hub by hand

**Install** (once, with internet; needs Node.js 20.9 or newer):

```bash
npm ci && npm run build
cp -r public .next/standalone/ && cp -r .next/static .next/standalone/.next/
```

The folder `.next/standalone` is the app; it can be moved elsewhere. Build it on the kind of computer it will run on.

**1. Start it**, on the hub computer:

```bash
# macOS
HUB_MODE=offline CHURCHTOOLS_URL=https://mychurch.church.tools SESSION_SECRET=... \
  HUB_DATA_DIR=/Users/church/songs-hub node server.js
```

```powershell
# Windows (PowerShell)
$env:HUB_MODE="offline"; $env:CHURCHTOOLS_URL="https://mychurch.church.tools"; $env:SESSION_SECRET="..."
$env:HUB_DATA_DIR="C:\songs-hub"; node server.js
```

`HOSTNAME` must be unset or `0.0.0.0`. If the firewall asks, allow Node.js in private networks. A hub started by hand has no
settings page and no off button.

**2. Prepare** (with internet). Open <http://localhost:3000/hub> on the computer (it also prints the addresses when it
starts), sign in and choose **Download for offline** at the event (German: *Für offline herunterladen*). It then says since when it
is ready; download again after changes in ChurchTools. Without `CHURCHTOOLS_URL` the hub has no sign-in; events can then be
prepared with the app started normally, with the same `SESSION_SECRET` and `HUB_DATA_DIR`, in its Live list.

**3. Join.** Connect the iPad to the same Wi-Fi as the computer and scan the QR code of the hub page with its camera, or
open the address and type the pairing code. If a device cannot open it, try one under *Other addresses* on the hub page.
The iPad stays joined for `SESSION_TTL_DAYS`, also when the hub restarts with a new code. Open the event and switch on
**Sync pages** once on each device; this is what makes it follow page turns and the click track.

Good to know:

- **Plain http.** Browsers allow some things only over https: there is no service worker (reloading the page needs the
  hub) and the app cannot keep the screen on. Set *Settings → Display & Brightness → Auto-Lock* to *Never*.
- An app on the iPad's home screen that was installed from another address knows nothing of the hub; open the hub in
  Safari.
- Devices must be able to reach each other: no guest network or "client isolation". Give the computer a fixed address in
  the router, or a new one makes the iPads join again.
- **Finding the hub from the normal app**: set `HUB_LINK_URL` on the normal server (not on the hub) to the hub's address
  in the church Wi-Fi, e.g. `http://192.168.1.20:3000`. The Live list then has **Hub at church** at the top (German:
  *Hub in der Gemeinde*): the address as a link and as a QR code for another device. A device that has seen it once
  keeps it, so the entry is also there when the installed app is opened at church without internet. It is a link only,
  the app does not switch over; the pairing code is not part of it. The hub asks for it the first time; the hub page on
  the computer shows it.
- On the devices, downloads, settings and editing are switched off. Key choices stay on each device.
- **Security**: the hub page and the code are shown only to a browser on the computer itself (by the address of the
  connection, not by `X-Forwarded-For`), so do not put a reverse proxy in front of it. Plain http can be read by others
  in the same Wi-Fi. To make all devices join again, change `SESSION_SECRET`.
- **Page cues** need no internet either: set `HUB_CUE_ORIGINS` to the address of ClickTrack (e.g.
  `https://click.example.org`) and open ClickTrack in a browser on the hub computer. Its page then sends the cues
  straight to `http://localhost`. The hub page shows when the last cue arrived. Use Chrome or
  Edge, and allow access to the local network if the browser asks; Safari may block calls from an https page to
  `http://localhost`. The way through ClickTrack's server with `CLICKTRACK_CUE_SECRET` works only if that server
  reaches the hub.

### What the hub page says

The page shows states only; this is what they mean and what to do. It updates itself every few seconds.

| Where | State | Meaning, what to do |
|---|---|---|
| Joining | No network | The computer is not connected. Connect it to the Wi-Fi or router; the QR code then appears by itself. |
| Click cues | Off | ClickTrack may not turn the pages: set `HUB_CUE_ORIGINS` to its address, or `CLICKTRACK_CUE_SECRET`. |
| | No cue yet | It may, but no cue has arrived since the start of the hub. |
| | Last cue at … | The time of the last cue. |
| ClickTrack | Off | Start ClickTrack in hub mode and set `HUB_CLICKTRACK_URL` ([below](#clicktrack-on-the-phone-of-the-music-director)). |
| | Not answering | Nothing answers at `HUB_CLICKTRACK_URL`: is ClickTrack running there, in hub mode? |
| | Cannot turn pages: secret missing | Set `CLICKTRACK_CUE_SECRET` here and the same value as `EVENTSONG_CUE_SECRET` in ClickTrack. |
| Slides in FreeShow | Off | Set `HUB_FREESHOW_URL` ([below](#slides-in-freeshow)). |
| | Not answering | Is FreeShow running, with the API switched on in *Settings → Connections*? |
| | … slides not shown | So many since the start of the hub, because FreeShow did not answer. |
| Notifications | Off | Click **Switch on notifications** and allow them in the browser ([below](#songs-without-a-click-track)). |
| | Blocked in the browser | Allow notifications for this page in the site settings of the browser. |
| At the top | Playing, in teal | This song plays now: the section that sounds on the left, the next one on the right. The line is full with the first click of the next one. As long as it moves, the click arrives. |
| | Playing, in amber: No click track: turn by hand | [This song](#songs-without-a-click-track) plays now, and nothing turns by itself. |
| Events | No upcoming event prepared | Sign in with ChurchTools and download one. |
| | Signed out of ChurchTools | The sign-in has expired. Sign in again; what is prepared is there anyway. |
| | ChurchTools is not answering | No internet, or ChurchTools is down. The list then has only the prepared events. |
| | … chord sheets missing | They could not be loaded, or only the sheet of another arrangement than the planned one. A sheet from an earlier download is kept instead and does not count as missing. Download the event again in the same way. |
| | Click tracks missing | Download the event again with internet, or [by hand](#clicktrack-on-the-phone-of-the-music-director). |
| | Click tracks older than the chord sheets | Those from before the last download are still there: it brought no new ones. They work, but may lack the latest changes. Download the event again with internet. |
| | Click tracks not fetched / not saved: … | [What went wrong](#click-tracks-with-the-download) with the last download. The chord sheets are saved. |
| | Not in FreeShow: … | **Set up the service in FreeShow** makes shows for these songs. |

### Click tracks with the download

"Download for offline" on the hub computer also fetches the click tracks of the event from the church's online ClickTrack
and gives them to the ClickTrack on this computer. Songs Hub needs only the address of the online ClickTrack in its
settings; by hand set `CLICKTRACK_ONLINE_URL`, `HUB_CLICKTRACK_URL` and `CLICKTRACK_CUE_SECRET`. The online ClickTrack must
use the same ChurchTools and be newer than version 1.1.0. It gets the ChurchTools session of the person who downloads, for
this one request, and answers what this person may see. Before that the hub asks whether a ClickTrack answers at the address
at all.

The chord sheets are saved in any case, and click tracks that are here already stay until newer ones come. If ChurchTools does
not answer, the download says so and leaves the event as it was.

| State | Meaning |
|---|---|
| Click tracks included | They are on this computer. |
| … not fetched: ClickTrack online is too old | It does not know this request yet: update it. |
| … not fetched: ClickTrack online is not answering | No connection, or the address is wrong: another service answers there. |
| … not fetched: ClickTrack online refused | It does not know the sign-in, or the person has no access there: does it use the same ChurchTools? |
| … not saved: ClickTrack on this computer did not take them | It is not running; see the settings. |

These states stand there until the page is reloaded. After that the page compares when the click tracks and the chord sheets
were saved, and says if the click tracks are [missing or older](#what-the-hub-page-says).

### ClickTrack on the phone of the Music Director

The Music Director is the person whose phone runs ClickTrack and controls click, pages and slides: the phone plays the click,
and the iPads and FreeShow follow it. A page from the internet may not call a computer in the Wi-Fi, so the hub computer
serves ClickTrack to the phone itself. Songs Hub does steps 1 and 2 by itself.

1. Start ClickTrack on the hub computer in its hub mode (see [its guide](https://github.com/MarkusFriesen/ClickTrack/blob/main/docs/guide.md#hub-mode-without-songs-hub)), for example on port 3001, with
   `EVENTSONG_URL=http://localhost:3000` and an `EVENTSONG_CUE_SECRET`.
2. Start the hub with `HUB_CLICKTRACK_URL=http://localhost:3001` and the same secret as `CLICKTRACK_CUE_SECRET`.
3. While the computer is online, download the service on the hub page: that
   [brings its click tracks along](#click-tracks-with-the-download). If that fails: open the service in the online ClickTrack in
   Chrome or Edge on the hub computer, with *Local EventSong hub* (German: *Lokaler EventSong-Hub*) in its stage menu set to
   `http://localhost:3000`; that copies them, too ([its guide](https://github.com/MarkusFriesen/ClickTrack/blob/main/docs/guide.md#by-hand-in-the-browser)).
   The hub page names the upcoming events that have none yet.
4. At church the Music Director scans the second QR code on the hub page. It has its own pairing code: an iPad that has
   joined the hub cannot start the click.

The phone must stay in the Wi-Fi to turn the pages. Without it the click itself plays on, but after 12 seconds of silence the
song ends on the iPads and in FreeShow; when the phone is back, it goes on.

### Songs without a click track

A song whose click track has only tempo and meter, no sections, starts like any other: the devices with *Sync pages* on
open it at the top, and FreeShow opens its show at the first slide. After that nobody knows where the song is, so pages
and slides are turned by hand; one that somebody turns on a device in the group is followed as always.

While such a song plays, the hub page on the computer says so at the top. With **Switch on notifications** it also
raises one notification of Windows or macOS each time such a song starts. For that the hub page has to be open in the
browser, also in the background, and the system must allow the browser to notify (on Windows not in *Do not disturb*). The
browser remembers the permission, for `http://localhost` and `http://127.0.0.1` separately.

### Slides in FreeShow

[FreeShow](https://freeshow.app) on the hub computer can show the slide of each section on the projector, moved by the
same cues as the chord sheets:

1. In FreeShow, switch on *Settings → Connections → API (WebSocket/REST)*.
2. Start the hub with `HUB_FREESHOW_URL=http://localhost:5506`. The hub page says whether FreeShow answers, and which
   songs of the prepared events it does not have.
3. On the hub page, click **Set up the service in FreeShow**. Every prepared event becomes a project, named after its date
   and name ("2027-01-03 Gottesdienst"), with all songs in the order of the setlist: those that FreeShow has, and new
   shows for the others. FreeShow then has this project open. Save there (Ctrl+S).
   - A new show has the title of the song in ChurchTools and the words of its chord sheet, without chords, on slides of at
     most four rows. A line of more than 30 letters, which would not fit across the screen, is broken into two or three
     rows, rather after a comma than elsewhere, and its rows stay together. A section gets as few slides as possible,
     which are as equal as possible; all of them are in its group. A word that the sheet divides, `Son - nen- schein`, is
     whole again; a hyphen between two words stays, like `Berg- und Talfahrt`.
   - **Repeats are written out**, so the slides come in the order in which they are sung: `|: Teil A :| Teil B` becomes
     A, A, B. That goes for `|:` … `:|` and `||:` … `:||`, also as chords, for `2x`, `x2`, `(2x)`, `(wdh.)` and
     `(Wiederholen)` (behind a line: that line; on a line of its own: the lines above it up to the empty line), and for
     endings `(1.)` and `(2.)`, also as chords. A note about another part, like `(Refrain wdh.)` below a verse, or about
     one time only, like `(3x beim letzten Mal)`, repeats nothing. No slide has lines of two parts. A heading without
     words, like `Refrain`, `Refrain 2x` or `Vers 1a` further down, gets the words of that section, as often as it says
     (of `1a` the first part, if repeats divide the verse).
   - **What is only for the band is left out**: the marks, instructions like `(Zu Refrain 1a, a cappella)`, and brackets
     that quote the last or the next sung word, like `[Bb](Wort.) [Eb]` in an interlude, where everything in brackets is
     for the band. Echoes in a verse or chorus stay: `Du bist gut (du bist gut)`, `(Halleluja)`. The iPads show all of it.
   - Click it again after changes: it adds what is missing, and gives a show that an earlier import has made the slides it
     would get today, in the same show; also one of version 1.0, which had marks and notes and no repeats written out.
     Only slides with the words of the chord sheet, section by section, count as such: one that somebody has changed
     (words, order, look of single slides, media, actions, notes, layouts) stays as it is, also if only a repeat was
     deleted. Two cases cannot be told from an old show: slides that were only divided differently, and a deleted repeat
     that the sheet has as `(2x)`, `(Wiederholen)` or marks written as chords. Nothing is changed in a show on the
     screen, or while the click runs. Save afterwards (Ctrl+S). Other projects and the order in the project stay as they
     are, too. A new song gets its place after the song before it, a show that FreeShow had goes to the end. A show that
     was deleted leaves its entry in the project: to import all songs anew, delete the project, too.
   - The page names the songs that are left out: without a ChordPro file, or if a show has the title of the song but other
     words. A song without a ChordPro file is in the project if FreeShow has exactly one show of its title.

   Or import the songs by hand in FreeShow, **from the same ChordPro files** as in ChurchTools. The name of the show must
   be the title of the song in ChurchTools or the `{title}` in its ChordPro file; capital letters, accents and
   punctuation do not matter.
4. **Close FreeShow's ports to the network.** Its API has no password: without this step every device in the same Wi-Fi
   can change what is on the projector. The hub needs the ports only on the computer itself, which stays possible.
   - Windows, in a command prompt or PowerShell opened *as administrator*, once:

     ```
     netsh advfirewall firewall add rule name="FreeShow API local only" dir=in action=block protocol=TCP localport=5505,5506
     ```

     To undo it: `netsh advfirewall firewall delete rule name="FreeShow API local only"`.
   - macOS, in the Terminal (the firewall in the system settings knows only whole apps, not ports):

     ```bash
     echo 'block in quick on ! lo0 proto tcp to any port { 5505, 5506 }' | sudo tee -a /etc/pf.conf
     sudo pfctl -ef /etc/pf.conf
     ```

     macOS does not switch this filter on by itself: repeat the second line after each restart, and both after an update
     of macOS that has reset the file.
   - To check, open `http://<address of the computer>:5506` on an iPad: it must not answer.

- A song that starts shows its first section at once, every further slide comes one second before the section's first
  click (`HUB_FREESHOW_LEAD_MS`). When the click stops, the slide stays.
- A song [without sections](#songs-without-a-click-track) shows its first slide. If it has no ChordPro file, that is the only
  show of its title.
- With its start a song is also opened in FreeShow's own window, so that the operator sees all its slides.
- **How much of a section is sung** can differ: of `|: A :| B` the band may play A, an interlude, and then A and B, and
  the click has two sections *Vers 1*. The hub goes by the first of these that says something:
  1. The words that the section itself has in the click track. The hub asks the ClickTrack on its own computer for them
     (`HUB_CLICKTRACK_URL`), at most once a minute, and never waits for them.
  2. The lengths of all sections, as the first cue tells them: the hub looks for the pace at which they fit best. All
     with its repeats is the plain way; without them, only a part, or what an earlier *Vers 1* has left count only if
     they fit clearly better. The same goes for a short and a long version of the *Refrain*, but not for sections with
     other words: of two different ones the next after the current slide is taken.
  3. Otherwise all of it.

  By the lengths it stays a guess: two parts of the same length cannot be told apart, and a tempo that changes a lot in
  the song misleads. Words in the click track are safe.
- **A section with several slides** is turned by the click, too. Each gets as much of its time as it has of the letters
  that are sung, with the same lead; this is an estimate, as the click does not know when which word is sung. In a show
  that has a repeated part only once, the click goes back to its first slide. While the length of a section is not known
  (the last one of the song, or one that repeats until somebody goes on), only its first slide comes, and the others are
  turned by hand.
- Turning slides of the song by hand is always possible. Within a section the click never takes back a slide that
  somebody has turned to early, and leaves another section of the song alone until the next section starts.
- **Whoever takes the projector keeps it**: when somebody puts another show on the output during a song, or clears it,
  the click changes no slide any more until the next song starts, which takes the projector again.
- **The words decide, not the names of the slides**: the section is looked up in the chord sheet, then the slide that
  starts with the same words. Of several (a repeated chorus) the next one after the current slide is taken.
- A section without words (intro, instrumental, or one with only notes for the band) moves the slides only if the show
  has the slides of each section of the sheet in the same order, as an imported one has, or exactly one slide for each
  section.
- **Rather nothing than something wrong**: without a show of that title with words of the chord sheet, or without a slide
  for the section, the slide stays as it is.
- FreeShow never delays the iPads. If it does not answer, its slide is skipped and the next section tries again.
- Slides that are changed or moved in FreeShow while a song plays count from the next section on, if they were changed
  at least about three seconds before it.

## Releases

Every push runs the checks (`.github/workflows/ci.yml`: types, lint, tests, build). A tag `v<version>` makes a release
(`release.yml`): the same checks, then the installers, then the Docker image, and last the release page with all files. If
one step fails, the later ones do not run.

| Result | Where |
|---|---|
| Docker image `ghcr.io/markusfriesen/eventsong`, tags `1.2.0`, `1.2`, `latest` (linux/amd64) | *Packages* of the GitHub account |
| `eventsong-1.2.0-linux-amd64.tar.gz`: the same image for `docker load` | *Releases* |
| `Songs-Hub-1.0.0-windows-x64.exe`, `…-macos-arm64.dmg`, `…-macos-x64.dmg` | *Releases* |
| `SHA256SUMS.txt` | *Releases* |

The version stands in `package.json`, and the tag must name the same one. `.nvmrc` holds the version of Node.js for the
checks and the installers; the Docker image takes the newest one of the major version in the `Dockerfile`.

### Once: ClickTrack for the installers

[ClickTrack](https://github.com/MarkusFriesen/ClickTrack) is a repository of its own. In this repository, under *Settings → Secrets and variables →
Actions → Variables*, add `CLICKTRACK_REPOSITORY` = `MarkusFriesen/ClickTrack`. Without it the installers contain only
EventSong, and the release says so. Only if that repository became private would the pipeline need a secret, too:
`CLICKTRACK_TOKEN`, a fine-grained personal access token for it with *Contents: Read-only*.

`hub/clicktrack.version` names the tag of ClickTrack that goes into the installers, now `v1.2.0`. The tag must exist before
EventSong is tagged. Every installer is tried before the release: one with a ClickTrack too old to take the click tracks of a
download fails there.

### Publish a version

1. If ClickTrack has changed: publish it first (see [Releases](https://github.com/MarkusFriesen/ClickTrack/blob/main/docs/guide.md#releases) there) and write its tag into
   `hub/clicktrack.version`.
2. Set the version, commit, push, and wait for the green check under *Actions*:

   ```bash
   npm version 1.1.0 --no-git-tag-version      # package.json and package-lock.json
   git commit -am "Version 1.1.0" && git push
   ```

3. Tag this commit and push the tag:

   ```bash
   git tag -a v1.1.0 -m "Version 1.1.0" && git push origin v1.1.0
   ```

A version such as `1.1.0-rc.1` becomes a pre-release and does not move `latest`. If a run fails because of GitHub, use
*Re-run failed jobs*. If the code has to change, publish the next number instead of moving a tag that others may have.

### Who can download the image

GitHub makes a new package **private**, also in a public repository. Either make it public: *Packages* → the package →
*Package settings* → *Change visibility* → *Public* (this cannot be undone), and everybody can pull it without a login. Or
leave it private and log in on the server once, with a personal access token (classic) that has only `read:packages`:

```bash
docker login ghcr.io -u <GitHub user>       # asks for the token; do not type it into the command
```

How the server gets a new version: [README.Production.md](README.Production.md#redeploy-from-a-release).

### Signing the installers later

Nothing in the pipeline has to change; it signs as soon as these secrets exist:

| | Secrets |
|---|---|
| Windows | `WINDOWS_CERTIFICATE` (a `.pfx` file as Base64), `WINDOWS_CERTIFICATE_PASSWORD` |
| macOS, signing | `APPLE_CERTIFICATE` (*Developer ID Application* as `.p12`, Base64), `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY` (`Developer ID Application: Name (TEAMID)`) |
| macOS, notarisation | `APPLE_ID`, `APPLE_TEAM_ID`, `APPLE_APP_PASSWORD` (an app-specific password) |

Certificates for Windows are often sold only on a hardware token or as a cloud service, not as a file. In that case replace
the function `Add-Signature` in `hub/windows/build.ps1`; everything is signed there. SmartScreen warns about a signed
installer, too, until enough people have downloaded it.

## Troubleshooting

- **Page sync says *Over the internet* although all devices are in the same Wi-Fi** (German: *Über das Internet*): the Wi-Fi keeps its devices apart. Switch off "client isolation" / "AP isolation" on the access point, or do not use the guest network. Devices in different networks or VLANs do not connect directly either.
- **Login works, but downloading fails with `The file "..." is not a valid PDF (session expired?)`** (German: `Die Datei "..." ist kein gültiges PDF (Sitzung abgelaufen?)`): ChurchTools returned something other than a PDF, typically a login page. Log out and in again. If it persists, the user probably lacks permission to view the song files in ChurchTools.
- **`Server is not configured correctly`**: `CHURCHTOOLS_URL` and/or `SESSION_SECRET` is missing or invalid (the secret needs at least 32 characters and must not be the example value). The exact reason is in the container log (`docker logs`).
- **Login seems to succeed but you are sent back to the login page (plain http)**: the session cookie is `secure` by default and the browser drops it on http. Set `COOKIE_SECURE=false` for local testing, or serve the app over HTTPS.
- **2FA**: after the password step the UI asks for the code. Wrong or expired codes return `401`; the pending login lives in the session cookie, so if it was lost, enter username and password again. Users with 2FA must enter a 6-8 digit code from their authenticator app.
- **SongBeamer export fails with `403`/`ChurchTools request failed`**: the user is probably not allowed to export the agenda in ChurchTools (the same export is in the agenda's menu in ChurchTools). Events without an agenda cannot be exported.
- **Songs are missing from the list**: only the PDF of the *planned* arrangement is used. Songs whose planned arrangement has no PDF file cannot be included.
- **Settings page: `The storage location for the songs (SONGS_DIR) cannot be created`** (German: `Der Speicherort für die Lieder (SONGS_DIR) kann nicht angelegt werden`): the folder is not writable for the app (in Docker: uid 1001). Fix the ownership of the volume/bind mount.
- **Sync ends with `Session expired`** (German: `Sitzung abgelaufen`): the ChurchTools session of the user who started it expired during the job. Log in again and start it again; files downloaded so far are kept.
- **A file stays `Changed locally` / `Conflict`** (German: `Lokal geändert` / `Konflikt`): the synchronization never overwrites local changes. Use the row's action on the settings page to load the ChurchTools version (overwrites the local file) or to upload the local file to ChurchTools.
- **`The file URL must point to the ChurchTools instance`** (German: `Die Datei-URL muss auf die ChurchTools-Instanz zeigen`): the file URL's origin differs from `CHURCHTOOLS_URL` (e.g. different host name or `http` vs `https`). Use the exact URL ChurchTools uses.
