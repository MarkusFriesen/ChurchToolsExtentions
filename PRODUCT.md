# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary: musicians of the worship team** of a church that plans its services in ChurchTools, who, shortly before a service or rehearsal, pick the event and download the songs of its agenda as one PDF, often on a phone or tablet. They want the songs, not the tool.
- **Secondary: one or two tech people** who rarely (e.g. weekly) open the settings page to synchronize the SongBeamer song files from ChurchTools and check that it worked. The file list is for occasional troubleshooting.

## Product Purpose

A self-hosted web app in front of the church's ChurchTools instance. It turns an event's agenda into one merged PDF of the planned song arrangements, and it mirrors all song files (default `.sng` for SongBeamer) from ChurchTools into a folder on the server. It is the successor of the old .NET tools in this repository (EventSongDownloader, DownloadAllSongBeamerFiles), which are to be retired once everything is ported.

Success: a musician gets the right songs in agenda order in seconds; a tech person sees at a glance whether the song folder is in sync and fixes the rare exception.

## Positioning

Each user logs in with their own ChurchTools account; the app stores no credentials. It runs as one Docker container that can be hosted on the internet without opening ChurchTools to CORS or third-party cookies.

## Operating Context

- ChurchTools is the source of truth for songs, arrangements, files and event agendas.
- SongBeamer (presentation software) consumes the `.sng` files and agenda exports.
- The settings/sync page answers one question first: "Is everything in sync?" (and when it last ran), with one sync action; details, warnings and the file list come on demand.

## Capabilities and Constraints

- UI languages: English and German (follows the browser, switchable in the settings; English is the fallback). Code, docs and commit messages: English.
- Stack: Next.js (App Router, recent version with breaking changes), MUI, Node API routes; iron-session cookie, no database. Song store: `SONGS_DIR` volume.
- Sync runs in the background on the server with the starting user's ChurchTools session; uploads to ChurchTools need that user's edit permission.
- Uploads stay: storing a file from the browser into the song folder and uploading a stored file to ChurchTools are both wanted.

## Brand Commitments

- Neutral app branding: the app icon in the header; the church's own name and logo come from its ChurchTools instance (login screen, footer). Teal/cyan palette (Material 3 tokens in `src/theme.ts`).

## Product Principles

1. Musicians first: the event-to-PDF path stays the fastest thing in the app.
2. Admin surfaces answer their main question at a glance and keep details one step away.
3. Never surprise ChurchTools: nothing is written there without an explicit, confirmed action.
4. No stored credentials, ever.
5. The screen does not explain itself in subtitles: a clear label is enough, and the tour (`src/components/tour/`) introduces each page once. An empty state offers the next step as a button.
