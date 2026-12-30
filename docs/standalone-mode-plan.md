# Plan: standalone mode (without ChurchTools)

Status: **step 1 is done** (plan written 2026-12-29).

The app gets a second mode for churches that do not use ChurchTools: songs, services and accounts are kept on the
church's own server and are not sent to another service. ChurchTools mode stays as it is. One installation runs in one
mode, never both.

## Progress

Each step is at least one commit on the branch `feature/standalone-mode`. Tick it off here in the same commit.

- [x] Step 1: ChurchTools behind an interface
- [ ] Step 2: Mode, storage, setup and accounts
- [ ] Step 3: Song library
- [ ] Step 4: Service editor, Live and PDF
- [ ] Step 5: Backup and restore
- [ ] Step 6: Tour, texts and setup guide
- [ ] Breeze: test the access (before any code)
- [ ] Breeze: Breeze as a source (needs steps 1 and 2 only)

## Breeze

The starting point was a church that uses Breeze ChMS (now Tithely Church Management). The first version of this plan
said that Breeze offers no songs or service plans. **That was wrong** (corrected 2026-12-30): the
[documented API](https://app.breezechms.com/api) lacks them, but Breeze answers with the complete plan of an event as
JSON, "api version 2023-06-09": songs in order, planned key, PDF and ChordPro files. The documentation this answer
links to (SwaggerHub) is not public, so the endpoint counts as undocumented and can change without notice.

If the access test below succeeds, a Breeze church needs steps 1 and 2 and the Breeze step, not steps 3 to 5.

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
  getService(id)
  requireServiceAccess(id)
  getAgenda(id)               // the order of service
  getAgendaSongs(id)          // its songs with their files
  sharingKey(id)              // equal for users who get the same setlist
  isBusy()
  fileName(url)
  readFile(file, options)     // for PDF and Live
  songPermissions()
  listChordSheets(query)
  openChordSheet(ref)
  saveChordSheet(request)
}
```

It is in `src/lib/server/source/types.ts`; `withSource` (`source/index.ts`) is the place to choose another source.
Agenda and songs stayed two methods: the download page asks for them separately, and one method would have sent
ChurchTools more requests.

- [x] Record the answers of all reading routes against the mock (`scripts/mock-churchtools.mjs`) before changing anything
- [x] Turn raw ChurchTools songs and agendas into the app's own types in one place; today `live.ts` and `mappers.ts`
      each do it
- [x] Move `serviceData.ts`, `songs/catalog.ts`, `songs/access.ts` and the ChurchTools part of `songs/chordpro.ts`
      behind the interface; `live.ts` and `pdf.ts` use only the interface
- [x] Keep the cache rules of `serviceData.ts`: who may share which cached answer is a matter of access rights
- [x] Leave out of the interface: login, song sync and SongBeamer export. They stay ChurchTools only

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

## Breeze as a source (size M to L, after step 2)

### Test the access first

- [ ] Find the address of the request that returns the plan (browser tools, "Network")
- [ ] Does it answer with only the church's API key (header `Api-Key`), without a browser login? If not, stop: the app
      must not sign in with people's Breeze passwords
- [ ] Do the files on `files.breezechms.com` need a login, and does the API key count there?
- [ ] Ask Breeze support for the documentation of version 2023-06-09 and whether this use is allowed

### How the answer fits the app

| Breeze | App | Note |
|---|---|---|
| `event_instance_id` | event ID | already 9 digits, the most the app accepts: raise the limit (`parseEventId`, `LiveContent`) |
| `start_datetime`, `duration` | start, end | no time zone: needs a setting for the church's time zone |
| `segments` with type `song` | songs of the service | not sorted: order by `sort_order` |
| `song_version.song_id`, `.id`, `.version_name` | song, arrangement | |
| `meta.song_key` | key | the key planned for this service |
| `attachments` | files | `uploaded_at` tells versions apart for the cache |
| not in the answer | tempo, time signature | from the ChordPro text, if it states them |

- ChordPro files end in `.txt`: `isChordPro` does not recognise them today.
- Files are on another host than the church's address: allow exactly that host, and send the API key there only if the
  test shows it is needed.
- A song removed from the song library stays in the plan as type `general` without files: show it by its title.

### Build

- [ ] `APP_MODE=breeze` with the church's address and API key as server settings; the key never reaches the browser
- [ ] Accounts of step 2 for the login, as the API key belongs to the church and not to a person
- [ ] List of services from the documented `/api/events`, the plan per event
- [ ] Cache and few requests at once: about 20 requests a minute are reported as the limit
- [ ] Read only. Saving chord sheets to Breeze, song sync and SongBeamer export are left out
- [ ] A clear message if Breeze changes the format, and a mock of the answer with made-up songs for testing

**Done when** Live, group sync, offline use and PDF work with a real Breeze service.

Commit: `Add Breeze as a source for services and songs`

## Tests

The project has no automated tests. Add small ones for what must not break: storage (damaged file, two editors, IDs),
login and sessions, import, backup and restore. Run type-check, lint and build before every commit, and check
ChurchTools mode against the mock after every step.

## Not in the first version

- **SongBeamer export:** ChurchTools creates that file today; standalone would need its own.
- **ClickTrack page turning:** ClickTrack identifies people by their ChurchTools account and would need changes too.
- **Several arrangements per song, and a key per service.** Musicians can still change the key on their device.
- **Moving a church from ChurchTools to standalone.**

## Open questions

- Does Breeze accept the API key for plans and files (see "Test the access first")?
- Does the church this is for use SongBeamer? If so, the export belongs in the plan.
