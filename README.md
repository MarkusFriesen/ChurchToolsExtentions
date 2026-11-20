# SongExtention
This repository contains a few projects that simplify the handeling of churchtools songs.
It solves the following Problems: 

## Prerequisites
The project is build with dotnet and react.

### 1. DownloadAllSongBeamerFiles: 
  A dotnet cli tool that downloads all songs from your churchtools instance, and saves the last modified date of each file. If the Program is run again, it will only download the files that are new or have been modified since the last run.
  
  To start the application
```bash
cd ./DownloadAllSongBeamerFiles

dotnet run . --outDir /temp/test --instance my-instance --username username --password password
```

### 2.  EventSongDownloader
  An asp.net webserver, with a react frontend, that allows the user to get a single merged pdf of all songs that are selected for an event. This pdf can then be imported into your favorite song app, or a simple pdf viewer for seamless naviagation during your worship session.

  To start application: 
  1. Build and deploy the ui at `EventSongDownloader/ui`. See the [Readme](./EventSongDownloader/ui/README.md).
  2. Edit the `ChurchToolsConnection` properties at [appsettings.Development.json](./EventSongDownloader/appsettings.Development.json)
  4. Set the env variable to `ASPNETCORE_ENVIRONMENT=Development`
  3. Start the application `dotnet run .`

### 3. EventSongDownloaderJs
  A standalone Next.js app (React UI + Node API) and the successor of the .NET `EventSongDownloader`. It does the same job: pick an event and download the PDFs of its agenda songs as one merged PDF. Every user logs in with their own ChurchTools account (2FA supported), so it **no longer requires stored credentials** in a config file.
  It runs as a single Docker container, so it can easily be hosted on the internet, and ships with a mock ChurchTools server for trying it out without a real instance.

  See the [Readme](./EventSongDownloaderJs/README.md) for setup, configuration and deployment.  
