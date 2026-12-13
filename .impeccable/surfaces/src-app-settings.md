---
version: 1
slug: "src-app-settings"
primary_target: "src/app/settings"
related_targets: ["src/components/settings"]
---

Scope: /settings (song synchronization), Operate mode. /settings/files folds into this page.
Audience: one or two tech people, rarely (about weekly). Job: see whether the server's song folder matches ChurchTools, run the sync, fix the few exceptions.
Constraints: keep the app's palette and MUI components; uploads stay but only for users with ChurchTools "edit songcategory" on the song's category; downloads for "view songcategory". Thousands of files: list stays server-paged and virtualized.

## Direction contract

THESIS: The page answers one question, "is the song folder in sync with ChurchTools?", in one sentence, and lists only what differs, grouped by status. It refuses the admin dashboard: no card grid, no counter tiles, no tabs, no per-row status chips.

OWN-WORLD: The app's existing world: #f3f3f3 ground, white panes with 12px radius, teal #006780 only on the single primary action and links, system sans with weight steps. State colour appears only as small dots: red conflict, amber local change, cyan #1eb1c6 newer in ChurchTools, grey one-sided, green in sync.

STORY: The tech person reads "Alles synchron" or "27 von 1.778 Dateien weichen ab", presses "Jetzt synchronisieren", and resolves each listed exception with one labelled action per row. Options and run details stay one click away.

FIRST VIEWPORT: Back link, title "Liedersynchronisierung", "Optionen" text button at the right. Full-width white status pane: dot, sentence headline, one muted meta line with a "Details" toggle, "Jetzt synchronisieren" at the right. Below: search field, "Datei hochladen" for editors. Then one white list pane: group headers (problem groups open, Synchron folded), rows with file + song, a two-line status-dependent date, one labelled action and a ⋯ menu.

FORM: grouped-by-status single page; position 4 of 7 on the ranked list (dealt lead). seed:bae647174daf6823. Signature move: the status as one sentence, the in-sync majority folded under exceptions that are already open.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
