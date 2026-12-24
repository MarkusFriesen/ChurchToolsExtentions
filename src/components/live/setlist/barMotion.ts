// How the top bar of the song view moves into and out of full screen.

export const BAR_MOTION = "320ms cubic-bezier(0.2, 0, 0, 1)";
export const BAR_FADE = "200ms ease";

/** A button of the top bar: fades out and gives up its width in full screen. */
export function barItem(hidden: boolean) {
  return {
    display: "flex",
    flexShrink: 0,
    overflow: "hidden",
    maxWidth: hidden ? 0 : 320,
    opacity: hidden ? 0 : 1,
    transition: `max-width ${BAR_MOTION}, opacity ${BAR_FADE}`,
  };
}
