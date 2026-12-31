import { APP_NAME } from "@/lib/appName";
import type { tour as en } from "../en/tour";
import { chordEditor } from "./chordEditor";
import { common } from "./common";
import { download } from "./download";
import { header } from "./header";
import { hub } from "./hub";
import { live } from "./live";
import { settings } from "./settings";

export const tour: typeof en = {
  name: "Rundgang",
  start: "Rundgang noch einmal zeigen",
  next: "Weiter",
  done: "Fertig",
  skip: "Überspringen",
  progress: (current, total) => `${current}/${total}`,
  steps: {
    download: {
      welcome: {
        title: `Willkommen bei ${APP_NAME}`,
        text: "Ein kurzer Rundgang. Jede Seite stellt sich vor, wenn du sie zum ersten Mal öffnest.",
      },
      open: { title: "Event wählen", text: "Seine Lieder öffnen sich direkt darunter, bereit zum Herunterladen." },
      filter: { title: "Tage und Wochen", text: "Wähle, welche Wochentage und wie viele Wochen die Liste zeigt." },
      live: { title: header.sections.live, text: "Dieselben Lieder als Akkordblätter für die Bühne, auch offline." },
      settings: {
        title: header.settings,
        text: "Sprache, Akkordblätter, der Liederordner für SongBeamer und dieser Rundgang.",
      },
    },
    songs: {
      pdf: { title: "PDF", text: "Ein PDF mit allen angehakten Liedern, in der Reihenfolge des Ablaufplans." },
      songbeamer: { title: download.songs.songBeamer, text: "Der Ablaufplan mit allen Liedern, zum Öffnen in SongBeamer." },
      select: { title: "Lieder wählen", text: "Alle sind angehakt. Entferne den Haken bei Liedern, die du nicht brauchst." },
    },
    events: {
      open: { title: "Event wählen", text: "Öffne es einmal, solange du online bist. Danach geht es auch ohne Netz." },
      filter: { title: "Tage und Wochen", text: "Wähle, welche Wochentage und wie viele Wochen die Liste zeigt." },
      prepare: { title: hub.prepare.download, text: "Speichert das Event auf diesem Computer, für die Gemeinde ohne Internet." },
      hubLink: {
        title: hub.link.button,
        text: "Bringt die Lieder dort ohne Internet auf dieses Gerät, im WLAN der Gemeinde. Den Kopplungscode zeigt der Computer an.",
      },
    },
    hubEvents: {
      open: {
        title: "Event wählen",
        text: `Schalte darin „${live.settings.syncPages}“ ein. Dann blättert dieses Gerät mit den anderen und dem Klick um.`,
      },
    },
    hub: {
      join: {
        title: "Songtexte verbinden",
        text: "Ins selbe WLAN wie dieser Computer, dann den QR-Code mit der Kamera scannen. Oder die Adresse öffnen und den Code eingeben.",
      },
      addresses: { title: hub.page.otherAddresses, text: "Falls ein Gerät die erste nicht öffnen kann." },
      phone: {
        title: hub.page.phone,
        text: "Das Gerät, das diesen Code scannt, spielt den Klick und blättert für alle um.",
      },
      connections: { title: hub.page.connections.label, text: "Ob Klick-Signale, ClickTrack und FreeShow da sind. „Aus“ heißt: nicht eingerichtet." },
      freeShow: {
        title: hub.page.connections.freeShow,
        text: `„${hub.page.importing.button}“ legt für jedes Event ein Projekt mit allen Liedern an. Speichere danach in FreeShow (Strg+S).`,
      },
      notifications: {
        title: hub.page.byHand.notifications,
        text: "Sagen dir, wenn ein Lied ohne Klick-Track startet und du von Hand blätterst. Lass diese Seite dafür offen.",
      },
      events: {
        title: hub.page.events,
        text: `„${hub.prepare.download}“ speichert ein Event auf diesem Computer, mit Akkordblättern und Klick-Tracks. Dann öffnet es sich ohne Internet, hier und auf allen Geräten.`,
      },
      signIn: { title: hub.page.signIn, text: "Dann stehen hier auch die kommenden Events, bereit zum Herunterladen." },
      download: { title: header.sections.download, text: "Die Lieder eines Events als ein PDF oder für SongBeamer." },
      settings: { title: header.settings, text: "Die Adressen von ChurchTools und ClickTrack und der Start mit dem Computer." },
      off: { title: hub.off.button, text: "Beendet Songs Hub für alle Geräte. Über sein Symbol startet es wieder." },
    },
    hubSettings: {
      churchTools: {
        title: hub.settings.churchTools,
        text: "Was im Browser steht, wenn du ChurchTools öffnest, etwa https://example.church.tools. Nicht die Adresse dieser App.",
      },
      clickTrack: {
        title: "ClickTrack",
        text: "Falls deine Gemeinde ein eigenes ClickTrack hat: Jeder Download bringt dann die Klick-Tracks mit.",
      },
      programs: { title: hub.settings.programs, text: "Was auf diesem Computer läuft. Mit ClickTrack steuert der Music Director am Handy Klick, Seiten und Folien." },
      autostart: { title: hub.settings.autostart, text: "Startet Songs Hub, wenn du dich an diesem Computer anmeldest." },
    },
    setlist: {
      swipe: {
        title: "Zum nächsten Lied wischen",
        text: "Ein Fußschalter geht auch: Er blättert Bildschirm für Bildschirm und dann zum nächsten Lied.",
      },
      fullScreen: { title: "Tippen für Vollbild", text: "Ein Tipp auf das Akkordblatt blendet die Leisten aus, ein weiterer wieder ein." },
      songs: { title: "Zu jedem Lied springen", text: "Tippe auf den Titel, um alle Lieder des Events zu sehen." },
      key: { title: live.keyPicker.title, text: "Wähle eine andere Tonart: Akkorde und Capo ziehen mit. Nur auf diesem Gerät." },
      edit: {
        title: "Falscher Akkord?",
        text: `Tippe hier und wähle „${live.settings.editChords}“, um das Lied auf dem Bildschirm zu korrigieren.`,
      },
      settings: {
        title: live.setlist.settings,
        text: `Mit „${live.settings.syncPages}“ blättert einer für alle, die es eingeschaltet haben. Auch hier: Schriftgröße und Fußschalter-Test.`,
      },
    },
    settings: {
      chords: { title: chordEditor.title, text: "Korrigiere die Akkorde und Texte, die Live anzeigt." },
      sync: {
        title: settings.page.title,
        text: "Zeigt, ob die Liederdateien auf dem Server zu ChurchTools passen, und holt, was neu ist.",
      },
      options: { title: settings.page.options, text: "Welche Dateitypen synchronisiert werden und wo sie liegen." },
      files: { title: "Liederdateien", text: "Abweichende Dateien stehen oben, jede mit ihrem nächsten Schritt." },
    },
    chords: {
      open: { title: "Lied wählen", text: "Öffnet seine ChordPro-Datei aus ChurchTools zum Bearbeiten." },
      reload: { title: chordEditor.reloadList, text: "Zeigt Dateien, die seitdem in ChurchTools dazugekommen sind." },
    },
    editor: {
      source: {
        title: "Akkordblatt bearbeiten",
        text: "Ein Akkord steht in eckigen Klammern direkt vor seiner Silbe: Stille [G]Nacht, heilige [D]Nacht.",
      },
      save: { title: common.save, text: "Ersetzt die Datei in ChurchTools für alle. Du wirst vorher gefragt." },
    },
  },
};
