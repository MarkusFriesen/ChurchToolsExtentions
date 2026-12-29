# Plan: standalone mode (without ChurchTools)

Status: **planned, nothing built yet** (written 2026-12-29).

The app gets a second mode for churches that do not use ChurchTools: songs, services and accounts are kept on the
church's own server and are not sent to another service. ChurchTools mode stays as it is. One installation runs in one
mode, never both.

## Progress

Each step is at least one commit on the branch `feature/standalone-mode`. Tick it off here in the same commit.

- [ ] Step 1: ChurchTools behind an interface
- [ ] Step 2: Mode, storage, setup and accounts
- [ ] Step 3: Song library
- [ ] Step 4: Service editor, Live and PDF
- [ ] Step 5: Backup and restore
- [ ] Step 6: Tour, texts and setup guide

## Why not Breeze

The starting point was a church that uses Breeze ChMS (now Tithely Church Management). Its
[documented API](https://app.breezechms.com/api) has events, people and volunteers, but no songs, service plans, song
files or login per person. Nearly everything this app does needs those. Standalone mode helps that church and any
other one. If Breeze ever offers such an API, it can become another source behind the interface of step 1.

## Decisions

| Topic | Decision |
|---|---|
| Choosing the mode | `APP_MODE=standalone`; default `churchtools`. A missing `CHURCHTOOLS_URL` stays an error: a typo must not open the first-time setup on a live site. |
| Songs | One version per song: title, key, tempo, time signature, one ChordPro sheet, any number of PDFs. |
| Services | Name, start, end, ordered song list. "Copy service" instead of recurring events. |
| Roles | *Editor*: songs, services, accounts, backup. *Viewer*: Live and PDF. The last editor cannot be removed or made a viewer. |
| First login | A one-time setup code in the server log, so no stranger can claim a new installation. |
| Forgotten password | An editor creates a one-time reset link. No email needed. |
| Storage | JSON files and a file folder. No database: one church, one process, as today. |

`PRODUCT.md` says "No stored credentials, ever". That then holds for ChurchTools mode only; standalone stores password
hashes (`scrypt` from `node:crypto`, no new dependency). Change the text in step 2.

## Storage

`LIBRARY_DIR`, in the Docker image `/data/library`:

```
songs.json       songs and the details of their files
services.json    services with their song lists
accounts.json    names, roles, password hashes
files/<id>       chord sheets and PDFs
snapshots/       daily copies of the JSON files
```

Must be right from the start:

1. **A damaged file must never count as empty.** `readJson` in `src/lib/server/songs/store/persistence.ts` starts fresh
   if a file is unreadable. That is fine for a copy of ChurchTools, but here the next save would overwrite the only
   copy. Standalone stops with an error instead; the snapshots are the way back.
2. **The folder needs its own Docker volume.** Only `/data/songs` is mounted today; anything else in the container is
   gone after an update. Affects `Dockerfile`, `docker-compose.yml` and `deploy/docker-compose.yml`.
3. **IDs are never used again**, not even after deleting or restoring. Devices keep offline setlists and the chosen key
   by ID (`src/lib/client/liveStore.ts`). Event IDs have at most 9 digits (`parseEventId`).
4. **Two editors at once:** every song and service has a version; saving an old one answers 409, as the chord sheet
   editor does today.

## Step 1: ChurchTools behind an interface (size M)

No visible change. The only step that restructures the code used today.

```ts
interface ChurchSource {
  listServices(from, to)
  getService(id)              // also checks access
  getSetlist(id)              // ordered songs with their files
  readFile(file)              // for PDF and Live
  songPermissions()
  listChordSheets(query)
  openChordSheet(ref)
  saveChordSheet(ref, text, version)
}
```

- [ ] Record the answers of all reading routes against the mock (`scripts/mock-churchtools.mjs`) before changing anything
- [ ] Turn raw ChurchTools songs and agendas into the app's own types in one place; today `live.ts` and `mappers.ts`
      each do it
- [ ] Move `serviceData.ts`, `songs/catalog.ts`, `songs/access.ts` and the ChurchTools part of `songs/chordpro.ts`
      behind the interface; `live.ts` and `pdf.ts` use only the interface
- [ ] Keep the cache rules of `serviceData.ts`: who may share which cached answer is a matter of access rights
- [ ] Leave out of the interface: login, song sync and SongBeamer export. They stay ChurchTools only

**Done when** the recorded answers are the same before and after, and login, 2FA, Live, PDF, chord editor, sync and
SongBeamer export work against the mock.

Commit: `Put ChurchTools behind an interface`

## Step 2: Mode, storage, setup and accounts (size L)

- [ ] `APP_MODE` and `LIBRARY_DIR` in `config.ts`; `CHURCHTOOLS_URL` is required in ChurchTools mode only, also for the
      church name and logo (`branding.ts`)
- [ ] Storage as above, with safe writing, a lock, versions and daily snapshots
- [ ] First-time setup with the code from the server log
- [ ] Login with the existing limit for failed attempts (`attemptLimit.ts`)
- [ ] Session without ChurchTools cookies: `getCurrentUser`, `withChurchTools` and `requireUser` in the Live sync route
      all expect `session.jar` today
- [ ] Check the account on every request, so removing it or changing its password ends its sessions at once
- [ ] Accounts page in the settings: add, change role, reset link, remove
- [ ] Login page without the ChurchTools links
- [ ] ChurchTools-only routes answer 404 in standalone mode, and the other way round
- [ ] Docker volume

**Done when** a new installation can be set up, removed accounts are out at once, a damaged JSON file stops the app
without being overwritten, and the data survives recreating the container.

Commit: `Add standalone mode with its own storage and accounts`

## Step 3: Song library (size L)

- [ ] "Songs" in the header for editors: list, search, song page
- [ ] Create, edit and delete songs; upload and remove PDFs
- [ ] The existing chord sheet editor opens and saves local sheets, and can start an empty one
- [ ] Import of many ChordPro files: title, key, tempo and time from the file header (`src/lib/chordpro/`), title from
      the file name if there is none
- [ ] Preview before the import: new, already there, unreadable
- [ ] Deleting a song that is in an upcoming service warns first

**Done when** a folder of ChordPro files can be imported, found, edited and deleted, and importing it again creates no
duplicates.

Commit: `Add a song library with ChordPro import`

## Step 4: Service editor, Live and PDF (size L)

- [ ] "New service" on the start page, "Copy service" and "Edit" on a service
- [ ] Song list: search and add, reorder by dragging or with up/down buttons, remove
- [ ] Editors also see services without songs; `/api/live/events` leaves those out today
- [ ] The local source fills the interface of step 1, so Live and PDF get their songs from it
- [ ] PDF merging reads local files by ID and never fetches an address in standalone mode
- [ ] `/live` is a static page for offline use, so it cannot ask the server for the mode while offline: send the mode
      with the login data and keep it on the device
- [ ] No SongBeamer button in standalone mode

**Done when** a new service opens on two devices that follow each other, also opens offline, and gives a PDF in the
right order.

Commit: `Add a service editor for standalone mode`

## Step 5: Backup and restore (size M)

- [ ] One ZIP with songs, services and files, written as a stream because PDFs add up. No passwords in it
- [ ] Restore replaces everything, after a confirmation and a snapshot of the current state
- [ ] Check the whole ZIP before changing anything: format version, sizes, paths
- [ ] Show when the last backup was made

**Done when** a backup restored on an empty server gives the same songs, services and files, and a broken ZIP changes
nothing.

Commit: `Add backup and restore for standalone mode`

## Step 6: Tour, texts and setup guide (size M)

- [ ] Tour steps for songs, services, accounts and backup, German and English. No explaining subtitles in the pages
- [ ] No text in standalone mode mentions ChurchTools (chord editor, Live, login, server messages, tour)
- [ ] `README.md`, `README.Production.md`, `DOCUMENTATION.md`, `PRODUCT.md`, `.env.example`
- [ ] Try the setup guide on an empty server

**Done when** somebody can set up the app with the guide alone.

Commit: `Finish standalone mode: tour, texts and setup guide`

## Tests

The project has no automated tests. Add small ones for what must not break: storage (damaged file, two editors, IDs),
login and sessions, import, backup and restore. Run type-check, lint and build before every commit, and check
ChurchTools mode against the mock after every step.

## Not in the first version

- **SongBeamer export:** ChurchTools creates that file today; standalone would need its own.
- **ClickTrack page turning:** ClickTrack identifies people by their ChurchTools account and would need changes too.
- **Several arrangements per song, and a key per service.** Musicians can still change the key on their device.
- **Moving a church from ChurchTools to standalone.**

## Open question

- Does the church this is for use SongBeamer? If so, the export belongs in the plan.
