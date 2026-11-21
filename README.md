# SongExtention

Tools that simplify working with the songs of a [ChurchTools](https://church.tools) instance.

## EventSongDownloaderJs

A standalone Next.js app (React UI + Node API) that runs as a single Docker container. Every user logs in with their own ChurchTools account (2FA supported), so no credentials are stored in config files.

- **Merged PDF:** pick an event and download the PDFs of its agenda songs as one merged PDF for your song app or PDF viewer.
- **SongBeamer export:** download the agenda of an event, or of all events of a day, as a ZIP with the SongBeamer schedule (`Schedule.col`) and the `.sng` files of the planned songs.
- **Song synchronization:** a settings page that keeps all song files (default `.sng`) from ChurchTools in a folder on the server, shows which files differ between the server and ChurchTools, and lets users download or upload single files, depending on their ChurchTools song permissions.

It ships with a mock ChurchTools server, so it can be tried without a real instance.

See the [Readme](./EventSongDownloaderJs/README.md) for setup, configuration and deployment.

## Former .NET tools

This repository used to contain the .NET projects `ChurchToolsExtentions`, `DownloadAllSongBeamerFiles` (CLI) and `EventSongDownloader` (ASP.NET + React). Their functionality has been ported to EventSongDownloaderJs and they were removed. The last version is available in the git history (commit `9586041` and earlier), e.g.:

```bash
git show 9586041:ChurchToolsExtentions/FileFormatter.cs
```

Not ported yet: the `.sng` formatter (`--maxNumberOfLinesPerSngSlide`), unattended scheduled runs of the download, and writing the day's `Schedule.col` files into a local folder (`--agendaPath`).
