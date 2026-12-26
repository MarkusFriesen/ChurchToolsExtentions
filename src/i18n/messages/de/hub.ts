import type { hub as en } from "../en/hub";

export const hub: typeof en = {
  join: {
    title: "Beitreten",
    intro: "Gib den Kopplungscode ein, der am Computer angezeigt wird, oder scanne dort den QR-Code.",
    code: "Kopplungscode",
    submit: "Beitreten",
    wrongCode: "Dieser Kopplungscode ist falsch. Seit einem Neustart kann der Computer einen neuen haben.",
    tooManyAttempts: "Zu viele falsche Codes. Bitte versuche es in zehn Minuten noch einmal.",
  },
  page: {
    title: "Offline-Hub",
    intro: "Verbinde die iPads mit demselben WLAN wie diesen Computer und scanne dann den QR-Code mit der Kamera.",
    code: "Kopplungscode",
    qrLabel: (url) => `QR-Code für ${url}`,
    otherAddresses: "Wenn ein Gerät die Seite nicht öffnen kann, versuche eine andere Adresse dieses Computers:",
    noAddress: "Dieser Computer ist mit keinem Netzwerk verbunden. Verbinde ihn mit dem WLAN oder Router; diese Seite merkt es von selbst.",
    events: "Vorbereitete Events",
    noEvents: "Es ist kein kommendes Event vorbereitet. Starte die App mit Internet ohne Hub-Modus, melde dich an und wähle in Live beim Event „Für offline herunterladen“.",
    savedAt: (when) => `Gespeichert ${when}`,
    devices: (n) => `${n} ${n === 1 ? "Gerät folgt" : "Geräte folgen"}`,
    cues: {
      title: "Klick-Signale",
      on: (senders) => `ClickTrack darf die Seiten umblättern: ${senders}`,
      server: "Server von ClickTrack (mit dem Secret)",
      off: "Aus. Damit ClickTrack auf diesem Computer die Seiten umblättern kann, trage seine Adresse in HUB_CUE_ORIGINS ein.",
      last: (time) => `Letztes Signal um ${time}`,
      none: "Seit dem Start ist kein Signal angekommen.",
    },
    freeShow: {
      title: "Folien in FreeShow",
      off: "Aus. Damit der Klick die Folien der Lieder zeigt, setze HUB_FREESHOW_URL.",
      ok: "FreeShow ist verbunden und zeigt die Folien der Lieder zum Klick.",
      unreachable: "FreeShow antwortet nicht. Läuft es, und ist die API unter Einstellungen → Verbindungen eingeschaltet?",
      failed: (n) => `${n} ${n === 1 ? "Folie" : "Folien"} seit dem Start nicht gezeigt, weil FreeShow nicht geantwortet hat.`,
      unmatched: (songs) => `Nicht in FreeShow gefunden: ${songs}`,
    },
  },
  prepare: {
    download: "Für offline herunterladen",
    working: "Wird heruntergeladen …",
    ready: (when) => `Offline bereit seit ${when}`,
    refresh: "Neu herunterladen",
    failed: (n) => `${n} ${n === 1 ? "Akkordblatt fehlt" : "Akkordblätter fehlen"}. Bitte noch einmal herunterladen.`,
  },
};
