import type { Messages } from "../index";
import { chordEditor } from "./chordEditor";
import { common } from "./common";
import { download } from "./download";
import { events } from "./events";
import { header } from "./header";
import { hub } from "./hub";
import { live } from "./live";
import { login } from "./login";
import { server } from "./server";
import { settings } from "./settings";
import { tour } from "./tour";

export const de: Messages = { common, header, login, download, events, live, hub, settings, chordEditor, tour, server };
