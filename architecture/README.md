# How everything is set up

![The server, the church computer, and the phones and tablets, with what they send each other](deployment.svg)

Two apps, each in two places:

- **EventSong** ("Songs"): the song sheets for the band. Its pages turn together on all devices.
- **ClickTrack**: the click for the drummer. While a song plays, it turns the pages in EventSong.
- On a **server** both work with ChurchTools, for everybody with an account, from everywhere.
- On the **church computer** both run as **Songs Hub**, without internet, and move the slides in FreeShow as well.

ChurchTools stays the source of all songs and services. With good internet at church, the server alone is enough for sheets
and click; the church computer is for churches without it, and for FreeShow.

> The release pipeline has not run on GitHub yet, and the macOS app has never been built or opened. The parts for Windows
> were tried on one computer, but without the installer itself.

## 1. Cloud: the server

Needs a Linux server with Docker and a reverse proxy with https; the examples use Traefik. One container for each app, no
database server.

1. **DNS**: one name for each app, such as `songs.example.org` and `click.example.org`.
2. **Files**: for each app a folder with its `deploy/docker-compose.yml` and a `.env`:

   | | EventSong | ClickTrack |
   |---|---|---|
   | Public name (for Traefik) | `APP_HOST` | `APP_DOMAIN` |
   | ChurchTools | `CHURCHTOOLS_URL` | `CHURCHTOOLS_URL` |
   | Secret of its own, at least 32 characters | `SESSION_SECRET` | `SESSION_SECRET` |
   | Turning pages with the click (optional) | `CLICKTRACK_CUE_SECRET` | `EVENTSONG_URL`, `EVENTSONG_CUE_SECRET` (the same value) |
   | Link to the hub at church (optional) | `HUB_LINK_URL` | |

3. **Images**: from a release, either way:
   - `docker pull ghcr.io/markusfriesen/event-song-downloader:1.0.0`, then `docker tag` it as `event-song-downloader:latest`, the
     name in the compose file. The same for `ghcr.io/markusfriesen/clicktrack`, as `clicktrack:latest`. A private package needs `docker login ghcr.io` first.
   - or download the `…-linux-amd64.tar.gz` of the release, copy it to the server, `docker load -i <file>`.
4. **Start**: `docker-compose up -d`, then open `https://songs.example.org/api/health`: `{"ok":true}`.
5. **Update**: get the new image in the same way, then `docker-compose rm -sf && docker-compose up -d`. EventSong first, then
   ClickTrack. Back up ClickTrack's volume `data`: it holds the tracks.

In detail: [README.Production.md](../README.Production.md) (server, `.env`, updates, rollback),
[Releases](../DOCUMENTATION.md#releases), [Configuration](../DOCUMENTATION.md#configuration), and [ClickTrack's README](https://github.com/MarkusFriesen/ClickTrack#readme).

![From a tag to the server and the church computer](release.svg)

## 2. Local: the church computer

A Windows 10/11 or Mac computer in the church Wi-Fi, connected to the projector if FreeShow is used.

**Once, with internet**

1. **Install Songs Hub** from the release page: `Songs-Hub-<version>-windows-x64.exe` or the `.dmg` for the Mac. The installers
   are not signed, so the system warns: [what to click](../DOCUMENTATION.md#installing-the-hub-on-the-church-computer).
2. **Set up**: the first start opens the settings and asks for the address of ChurchTools and of the online ClickTrack.
3. **Firewall**: allow *Node.js JavaScript Runtime* for private networks when Windows asks.
4. **FreeShow** on the same computer: switch on *Settings → Connections → API (WebSocket/REST)*, then
   [close its ports to the network](../DOCUMENTATION.md#slides-in-freeshow) (step 4 there), because the API has no password.
5. **Wi-Fi**: a router is enough, internet is not needed. No guest network and no "client isolation". Give the computer a fixed
   address in the router, or the devices have to join again when it changes.

**Before each service, with internet**

1. On the hub page: **Sign in with ChurchTools** (*Mit ChurchTools anmelden*), then **Download for offline** (*Für offline
   herunterladen*) at the service.
2. It says "Click tracks included" when they came along. If not, open the online ClickTrack in Chrome or Edge on this computer,
   enter `http://localhost:3000` under stage menu → *Local EventSong hub*, allow access to the local network, and open the
   service: the top bar says "Hub and click tracks ready" when the tracks are on the computer.
3. Also there: **Set up the service in FreeShow** (*Gottesdienst in FreeShow anlegen*). Save in FreeShow.
4. Nothing may be missing at the service. After changes in ChurchTools do it again.

**At church**: start Songs Hub, if it does not start with the computer, and FreeShow. The hub page opens with the two QR codes.

In detail: [Installing the hub](../DOCUMENTATION.md#installing-the-hub-on-the-church-computer),
[What the hub page says](../DOCUMENTATION.md#what-the-hub-page-says).

## 3. Phones and tablets

**At home and at rehearsals**: open `https://songs.example.org` or `https://click.example.org`, sign in with the ChurchTools
account, and add it to the home screen. Services that were opened stay on the device.

**At church, with the hub**: connect the device to the church Wi-Fi and scan a QR code of the hub page with the camera.

| QR code | For | Then |
|---|---|---|
| **Song lyrics** (German: *Songtexte*) | tablets and phones with song sheets | open the service, switch on **Sync pages** once |
| **ClickTrack** | the drummer's phone | open the service, press Play |

- Each code has its own pairing code, so a tablet cannot start the click. A device stays joined after a restart of the hub.
- The **drummer's phone** plays the click itself and has full control: play, stop, songs, sections, tempo. Tablets and
  slides follow it. If it loses the Wi-Fi, the click plays on and the pages have to be turned by hand after a while.
- **Plain http**: on the local network there is no https. The browser then neither keeps the screen on nor installs the app
  nor stores it. Set the automatic lock of every device to *Never* for the service, and do not reload pages without the hub.
- An app on the home screen belongs to the server, not to the hub: at church use the page that the QR code opens.

In detail: [Offline hub](../DOCUMENTATION.md#offline-hub), [Click on the drummer's phone](../DOCUMENTATION.md#click-on-the-drummers-phone),
and *The drummer's phone without internet* in [ClickTrack's guide](https://github.com/MarkusFriesen/ClickTrack/blob/main/docs/guide.md).

## What talks to what

| From | To | How | What | Who may |
|---|---|---|---|---|
| Phones, tablets, browsers | reverse proxy → EventSong, ClickTrack on the server | https 443, inside http 3000 | everything, while online | a ChurchTools account |
| EventSong, ClickTrack on the server | ChurchTools | https 443 | sign-in, services, songs | the person who is signed in |
| ClickTrack on the server | EventSong on the server | `EVENTSONG_URL` | cues | shared secret |
| Browser on the church computer | EventSong hub | http 3000, loopback | hub page, sign-in, downloads, settings, turning off | this computer |
| EventSong hub | ChurchTools | https 443 | sign-in, coming services, download for offline, PDFs | the person who is signed in on the church computer |
| EventSong hub | ClickTrack on the server | https 443 | click tracks of a downloaded service | the ChurchTools session of the same person |
| EventSong hub | ClickTrack hub | http 3992, loopback | hand-over of these click tracks | shared secret, made by Songs Hub |
| If that fails: browser on the church computer, page of the online ClickTrack | ClickTrack hub | http 3992 | hand-over of the click tracks | this computer, page of the address given at set-up |
| The same page | EventSong hub | http 3000 | which services are there; cues when the click plays in this browser | this computer, page of the address given at set-up |
| Tablets | EventSong hub | http 3000, Wi-Fi | sheets, page turns, cues | pairing code |
| Drummer's phone | ClickTrack hub | http 3992, Wi-Fi | click tracks, cues | pairing code of ClickTrack |
| ClickTrack hub | EventSong hub | http 3000, loopback | cues | shared secret, made by Songs Hub |
| EventSong hub | FreeShow | http 5506, loopback | slides, new shows | no password: close the port to the network |
| Second start of Songs Hub, installer | running Songs Hub | http 3110, loopback only | which page to open, stop; a page only if the hub cannot start | token in the data folder |

The hub pages with the QR codes open only on the church computer itself. The ports can be changed in `config.json` of Songs
Hub, except that FreeShow sets its own.
