import type { Driver } from "driver.js";
import { isTourDue, markTourSeen, skipTour } from "@/lib/client/tour";
import { TOURS, type TourName, type TourStep } from "@/lib/client/tourSteps";
import type { Messages } from "@/i18n/messages";
import { swipePicture } from "./swipePicture";

const LOOK_EVERY_MS = 300;

/** One tour at a time: the download page has two. */
let showing = false;

const visible = (selector: string) =>
  [...document.querySelectorAll(selector)].find((el) => el.getClientRects().length > 0) ?? null;

interface TourOptions {
  userId: number;
  name: TourName;
  texts: Messages["tour"];
  back: string;
  onEnd: () => void;
}

/**
 * Shows the tour of a page if it is due, once the page has settled: what it starts at has stayed in place for two looks
 * and no menu or dialog is open. Returns what ends it, whether it has begun or not.
 */
export function runTour({ userId, name, texts, back, onEnd }: TourOptions): () => void {
  const { ready } = TOURS[name];
  const steps: TourStep[] = TOURS[name].steps;
  const stepTexts: Record<string, { title: string; text: string }> = texts.steps[name];
  let ended = false;
  let tour: Driver | undefined;
  let lastPlace = "";
  let timer: ReturnType<typeof setInterval> | undefined;

  const begin = async () => {
    const lib = await import("driver.js").catch(() => null);
    if (ended || !lib) {
      showing = false;
      return;
    }
    const shown = steps.flatMap(({ key, at, picture }) => {
      const element = at ? visible(at) : undefined;
      if (element === null) return [];
      const { title, text } = stepTexts[key];
      return [{ element, data: { picture }, popover: { title, description: text } }];
    });
    const last = shown.length - 1;
    const scrolledTo = window.scrollY;
    tour = lib.driver({
      steps: shown,
      animate: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      duration: 220,
      overlayColor: "#1c1c19",
      overlayOpacity: 0.6,
      overlayClickBehavior: "none",
      disableActiveInteraction: true,
      stagePadding: 6,
      stageRadius: 12,
      popoverClass: "tour",
      showProgress: shown.length > 1,
      progressText: texts.progress("{{current}}", "{{total}}"),
      nextBtnText: texts.next,
      prevBtnText: back,
      doneBtnText: texts.done,
      closeBtnLabel: texts.skip,
      onPopoverRender: (popover, { index }) => {
        popover.closeButton.textContent = texts.skip;
        popover.closeButton.hidden = index === last;
        popover.previousButton.hidden = index === 0;
        popover.footer.prepend(popover.closeButton);
        if (index !== undefined && shown[index].data.picture) popover.description.before(swipePicture());
      },
      onDestroyed: (_element, _step, { reason }) => {
        showing = false;
        if (reason === "close" || reason === "escape") void skipTour(userId);
        if (reason === "api") return; // the page is left
        window.scrollTo({ top: scrolledTo }); // the steps may have scrolled the page
        onEnd();
      },
    });
    void markTourSeen(userId, name);
    tour.drive();
  };

  const look = () => {
    const found = showing || visible(".MuiModal-root") ? null : visible(ready);
    const { left, top } = found?.getBoundingClientRect() ?? {};
    const place = found ? `${left}:${top}` : "";
    const settled = place !== "" && place === lastPlace;
    lastPlace = place;
    if (!settled) return;
    clearInterval(timer);
    showing = true;
    void begin();
  };
  void isTourDue(userId, name).then((due) => {
    if (due && !ended) timer = setInterval(look, LOOK_EVERY_MS);
  });
  return () => {
    ended = true;
    clearInterval(timer);
    tour?.destroy();
  };
}
