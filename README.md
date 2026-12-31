<p align="center">
  <img src="public/icon-512.png" alt="Event Song app icon: a chord sheet on teal" width="120" height="120">
</p>

<h1 align="center">Event Song for ChurchTools</h1>

<p align="center">
  <strong>Chord sheets, song PDFs and SongBeamer files straight from <a href="https://church.tools">ChurchTools</a>, for the whole worship team.</strong>
</p>

<p align="center">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-006780?logo=react&logoColor=white">
  <img alt="Docker: one container" src="https://img.shields.io/badge/Docker-one_container-006780?logo=docker&logoColor=white">
  <img alt="Installable PWA" src="https://img.shields.io/badge/PWA-installable-1eb1c6">
  <img alt="Login with ChurchTools" src="https://img.shields.io/badge/login-ChurchTools_account-1eb1c6">
</p>

<p align="center">
  <a href="#-what-it-does">What it does</a> ·
  <a href="#-try-it-in-one-minute">Try it</a> ·
  <a href="#-run-it-for-your-church">Run it</a> ·
  <a href="#-documentation">Docs</a>
</p>

---

**Setting it up for a church?** Start with [architecture](architecture/README.md): one drawing and the steps for the server,
the church computer, the iPads and the phone of the Music Director.

A self-hosted web app that puts itself in front of your church's ChurchTools instance. Musicians open the
next service on their phone or iPad and get exactly the songs on its agenda, in order, in the planned
arrangement. The tech team keeps the SongBeamer song folder in sync. Everyone logs in with their own
ChurchTools account, so the app stores **no passwords and no API keys**.

## ✨ What it does

### 🎸 Live: chord sheets on stage

The heart of the app, and the start page once it is installed on a tablet.

- **The service's songs, side by side.** Pick an event and swipe through its songs in agenda order. The
  sheets are rendered from the ChordPro files (`.cho`, `.chordpro`, `.crd` …) stored in ChurchTools.
- **Any key, with capo.** Transpose with one tap. The app shows the capo that keeps the song in its
  original key with the new chords (a song in F played in E: capo 1), and remembers your choice per song.
- **Hands-free page turning.** Bluetooth footswitches and page turners (e.g. Lekato) scroll exactly one
  screen, so a verse is never split, and move on to the next song at the end. It works on iPadOS 18 too,
  and there is a built-in footswitch test.
- **Turn pages together.** Switch on *Sync pages* and everyone who has the same event open
  follows whoever turns the page: same song, same place. On screens of different sizes, the smallest sets the
  pace, small name badges show where the others' screens end, and the next song waits until everyone is at the end.
  It is opt-in per device. Devices in the same Wi-Fi are connected directly, so pages turn at once even if
  the internet is slow, and keep turning if it fails.
- **Follows the click.** Connected to the ClickTrack app, the sheets scroll to the next verse or chorus by themselves,
  a second before it starts, and only if it is not on the screen yet.
- **Uses the whole screen.** A tap hides the bars. On a wide screen, a long song is laid out in columns if
  it then fits on one screen.
- **Works offline.** Installable as an app (PWA); opened events stay on the device for the rehearsal room
  without Wi-Fi.

### 📡 Offline hub: no internet at church

While the church computer (Windows or Mac) has internet, one click on it downloads the service with its lyrics, chords and
click tracks. After that it needs no internet: the iPads in the same Wi-Fi scan a QR code, open the service and turn pages
together. The Music Director plays the click on a phone, and the pages and the slides in FreeShow follow. One installer,
**Songs Hub**, brings this app and ClickTrack: see [how everything is set up](architecture/README.md#2-the-church-computer).

### ✏️ Edit chord sheets

Spotted a wrong chord? Users with edit rights in ChurchTools can correct the ChordPro file under
**Settings → Chord sheets**, or from the settings menu of the song on screen. Chords, headings and comments
have the colours of the chord sheet while you type, and saving puts the file back into ChurchTools.
Key, tempo and time missing at the top of a file are filled in from the song's arrangement.

### 📄 Song PDFs in one file

Tap one of the upcoming services: its songs open right below it. Download the PDFs of the **planned arrangements** of
its songs, merged into **one PDF** in agenda order, ready for forScore, OnSong or any PDF viewer.

### 📽️ SongBeamer export

One button next to the PDF download downloads a ZIP with the SongBeamer schedule
(`Schedule.col`) and the `.sng` files of all planned songs.

### 🔄 Song folder sync

A settings page mirrors all song files (by default `.sng`) from ChurchTools into a folder on the server,
for example one that SongBeamer reads. It answers one question first, *"Is everything in sync?"*, and
lists the exceptions on demand. Users with edit rights in ChurchTools can upload single files back.

### 👋 Shows new people around

Each page introduces itself in a few short steps the first time it is opened. Skip it whenever you like, and start it
again in the settings.

### 🌍 English and German

The app speaks the language of your browser (English for any language it doesn't know yet) and can be
switched any time under **Settings → Language**, also right in the song view. The Live section picks its
language on the device, so this works offline too.

### 🔐 Your login, nothing stored

- Each user logs in with their own ChurchTools account, including two-factor authentication.
- The password is never stored or logged. The session lives in an encrypted cookie.
- Everyone sees and may do exactly what ChurchTools allows them.
- The browser only talks to this app; the server talks to ChurchTools. ChurchTools needs no CORS or
  third-party-cookie changes.

## 🚀 Try it in one minute

A built-in mock ChurchTools server comes with events, agendas, chord sheets and about 1,500 songs, so you
don't need a real instance.

```bash
docker compose -f docker-compose.mock.yml up --build
```

Open <http://localhost:3000> and log in:

| User | Password | |
|---|---|---|
| `demo` | `demo` | regular user |
| `totp` | `totp` | with 2FA, the code is `123456` |
| `viewer` | `viewer` | may view but not edit songs |
| `band1` … `band8` | same as the name | a band with the same permissions, to try several users at once |

## 🏠 Run it for your church

```bash
cp .env.example .env      # set CHURCHTOOLS_URL and SESSION_SECRET
docker compose up -d --build
```

That's all: one container, no database. The only data is the synchronized song folder (a Docker volume).
Put it behind your HTTPS reverse proxy to use it on the internet. Keep it to **one instance**: page sync
lives in the container's memory.

## 📚 Documentation

| | |
|---|---|
| [Documentation](DOCUMENTATION.md) | Features in detail, configuration, local development, API reference, security notes, troubleshooting |
| [Architecture](architecture/README.md) | Server, church computer, iPads and phone: what runs where, and what to do before and during a service, with a drawing |
| [Production deployment](README.Production.md) | Step by step on a server with Traefik (Docker labels, Let's Encrypt) |
| [Product notes](PRODUCT.md) | Who the app is for and the design principles |

**Built with** Next.js (App Router) · React · MUI · iron-session · pdf-lib ·
[@churchtools/churchtools-client](https://www.npmjs.com/package/@churchtools/churchtools-client).
The UI is in English and German; code and docs are in English.

<details>
<summary><strong>Former .NET tools</strong></summary>

<br>

This repository used to contain the .NET projects `ChurchToolsExtentions`, `DownloadAllSongBeamerFiles`
(CLI) and `EventSongDownloader` (ASP.NET + React). Their functionality has been ported to the app above
and they were removed. The last version is in the git history (commit `9586041` and earlier), e.g.:

```bash
git show 9586041:ChurchToolsExtentions/FileFormatter.cs
```

Not ported yet: the `.sng` formatter (`--maxNumberOfLinesPerSngSlide`), unattended scheduled runs of the
download, and writing the day's `Schedule.col` files into a local folder (`--agendaPath`).

</details>

---

<p align="center">
  <img src="public/icon-192.png" alt="" width="40" height="40"><br>
  <sub>Made for worship teams that plan their services in ChurchTools.</sub>
</p>
