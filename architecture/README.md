# How everything is set up

![Before the service, with internet: the church computer downloads lyrics, chords and click tracks. During the service, without internet: Play on the phone of the Music Director turns the pages on the iPads and the slides in FreeShow.](deployment.svg)

- **EventSong** ("Songs") shows the lyrics and chords; its pages turn together on all devices. **ClickTrack** plays the
  click and, while a song plays, turns those pages.
- **Before the service**, one click on the church computer, "Download for offline", brings lyrics, chords and click tracks.
- **During the service** nothing needs the internet. The **Music Director** is the person whose phone runs ClickTrack and
  controls click, pages and slides.

| Where | What runs there | How it gets there |
|---|---|---|
| ChurchTools | services, songs, people: the source of everything | you have it |
| The church's server | EventSong and ClickTrack for everybody with a ChurchTools account | [two containers](#1-the-server) |
| Church computer | **Songs Hub**, one program with EventSong and ClickTrack in it; FreeShow next to it | [an installer](#2-the-church-computer) |
| iPads, phone of the Music Director | nothing but the browser | [a QR code](#3-ipads-and-the-phone-of-the-music-director) |

With good internet at church, the server is enough for lyrics and click. The church computer is for churches without it, and
for the slides in FreeShow.

## 1. The server

Needs Linux with Docker and a reverse proxy with https; the examples use Traefik. No database server.

1. **DNS**: a name for each app, such as `songs.example.org` and `click.example.org`.
2. **Files**: for each app a folder with its `deploy/docker-compose.yml` and a `.env`:

   | In `.env` | EventSong | ClickTrack |
   |---|---|---|
   | Public name | `APP_HOST` | `APP_DOMAIN` |
   | ChurchTools, the same for both | `CHURCHTOOLS_URL` | `CHURCHTOOLS_URL` |
   | Secret of its own, at least 32 characters | `SESSION_SECRET` | `SESSION_SECRET` |
   | The click turns the pages (optional) | `CLICKTRACK_CUE_SECRET` | `EVENTSONG_URL`, `EVENTSONG_CUE_SECRET` (the same value) |
   | Link to the hub at church (optional) | `HUB_LINK_URL` | |

3. **Image** of a release:

   ```bash
   docker pull ghcr.io/markusfriesen/event-song-downloader:<version>
   docker tag ghcr.io/markusfriesen/event-song-downloader:<version> event-song-downloader:latest
   ```

   The same for `ghcr.io/markusfriesen/clicktrack`, as `clicktrack:latest`. Without access to ghcr.io, copy the
   `…-linux-amd64.tar.gz` of the release to the server and `docker load -i` it.
4. **Start**: `docker-compose up -d`. Then `https://songs.example.org/api/health` answers `{"ok":true}`.

**Update**: step 3 with the new version, then `docker-compose rm -sf && docker-compose up -d`. EventSong first, then
ClickTrack. Back up ClickTrack's volume `data` before: it holds the click tracks.

More: [README.Production.md](../README.Production.md), [Configuration](../DOCUMENTATION.md#configuration),
[ClickTrack's guide](https://github.com/MarkusFriesen/ClickTrack/blob/main/docs/guide.md#deploy).

## 2. The church computer

Windows 10 or 11, or a Mac, in the church Wi-Fi and connected to the projector.

1. **Install Songs Hub** from the [releases](https://github.com/MarkusFriesen/EventSong/releases):
   `Songs-Hub-<version>-windows-x64.exe`, or the `.dmg` for a Mac. It is not signed, so the system warns:
   [what to click](../DOCUMENTATION.md#installing-the-hub-on-the-church-computer).
2. **Enter two addresses** in the settings that open: ChurchTools, and the ClickTrack on your server.
3. **Firewall**: when Windows asks, allow *Node.js JavaScript Runtime* in private networks.
4. **FreeShow**: switch on *Settings → Connections → API (WebSocket/REST)* and
   [close its ports to the network](../DOCUMENTATION.md#slides-in-freeshow) (step 4 there), as the API has no password.
5. **Wi-Fi**: any router, also without internet. No guest network, no "client isolation". Give the computer a fixed address in
   the router, or the devices have to join again when it changes.

The icon of Songs Hub starts everything in the background and opens <http://localhost:3000/hub> in the browser. That page
is for everything: QR codes, connections, events, downloads, and in its header the settings and the button that turns
Songs Hub off. Only this computer can open it.

**Update**: run the new installer over the old version; on a Mac, turn Songs Hub off first and replace the app. Settings and
downloaded services stay.

## 3. iPads and the phone of the Music Director

Connect the device to the church Wi-Fi and scan a QR code on the hub page with its camera. Nothing is installed. The device
stays joined for at least two weeks, also when the computer restarts; after that scan again.

| QR code | For | Then |
|---|---|---|
| **Song lyrics** (German: *Songtexte*) | the iPads of the band | open the service and switch on **Sync pages** (*Seite synchronisieren*) once |
| **ClickTrack** | the phone of the Music Director | open the service, press Play |

- Set the automatic lock of every device to *Never* for the service: in the hub the browser cannot keep the screen on.
- Do not use an app on the home screen at church: it belongs to the server. For home and rehearsals it is the right one:
  open `https://songs.example.org` or `https://click.example.org`, sign in, and add it to the home screen.

## Before each service, with internet

On the church computer, on the hub page:

1. **Sign in with ChurchTools** (*Mit ChurchTools anmelden*).
2. **Download for offline** (*Für offline herunterladen*) at the service. It should say "Click tracks included"
   (*Klick-Tracks dabei*) and name nothing that is missing; if it does, see
   [what the hub page says](../DOCUMENTATION.md#what-the-hub-page-says).
3. **Set up the service in FreeShow** (*Gottesdienst in FreeShow anlegen*), then save in FreeShow.

After changes in ChurchTools or ClickTrack, do it again.

## On the day, without internet

1. Turn on the router, the computer and the projector. Start FreeShow, and Songs Hub if it does not start by itself.
2. On the hub page, look at the connections: *ClickTrack: Ready* (*Bereit*) and *Slides in FreeShow: Connected*
   (*Verbunden*).
3. Open the service on the iPads and on the phone.
4. The Music Director presses Play. The pages on the iPads and the slides in FreeShow follow. A song whose click track has no
   sections is turned by hand; the hub page says so.

If the phone loses the Wi-Fi, its click plays on, but after about 12 seconds pages and slides have to be turned by hand
until it is back. If an iPad loses it, that iPad follows the plan of the song.

## Who talks to whom

| From | To | Port | What | Protected by |
|---|---|---|---|---|
| Devices at home | EventSong, ClickTrack on the server | https 443 | everything | ChurchTools account |
| EventSong, ClickTrack on the server | ChurchTools | https 443 | sign-in, services, songs | session of the person |
| ClickTrack on the server | EventSong on the server | `EVENTSONG_URL` | click | shared secret |
| Songs Hub (EventSong) | ChurchTools | https 443 | sign-in, lyrics, chords, PDFs | session of the person |
| Songs Hub (EventSong) | ClickTrack on the server | https 443 | click tracks of a download | the same session |
| Browser on the church computer | Songs Hub (EventSong) | 3000 | hub page | only this computer |
| iPads | Songs Hub (EventSong) | 3000, Wi-Fi | lyrics, chords, page turns | pairing code |
| Phone of the Music Director | Songs Hub (ClickTrack) | 3992, Wi-Fi | click tracks, Play | pairing code of its own |
| EventSong and ClickTrack in Songs Hub | each other | 3000, 3992 | click tracks, click | secret, made by Songs Hub |
| Songs Hub (EventSong) | FreeShow | 5506 | songs, slides | nothing: close the port to the network |

The ports can be changed in [`config.json`](../DOCUMENTATION.md#installing-the-hub-on-the-church-computer).

## Where the versions come from

![A tag starts the checks, then the installers and the Docker image are built; the installers go to the release page, the image to ghcr.io](release.svg)

How to publish one: [Releases](../DOCUMENTATION.md#releases).
