// The device's clock for what has to happen at a certain moment (page turns with the click). Not the time of day, which
// may be set while the app runs. Safari's performance.now() stands still while an iPad sleeps, though: the time slept
// is added when the page comes back.

/** A smaller difference between the two clocks is no sleep. */
const MIN_SLEEP_MS = 1000;

const difference = () => Date.now() - performance.now();
let slept = 0;
let before: number | null = null;

if (typeof document !== "undefined") {
  // registered when the module loads, i.e. before the listeners of those who read the clock when the page comes back
  document.addEventListener("visibilitychange", () => {
    if (before !== null) {
      const missed = difference() - before;
      if (missed > MIN_SLEEP_MS) slept += missed;
    }
    before = document.visibilityState === "hidden" ? difference() : null;
  });
}

export const steadyNow = (): number => performance.now() + slept;
