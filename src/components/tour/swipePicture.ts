/** The picture of the step about swiping: a finger that goes sideways between the previous and the next song. */
const SVG = `viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
  stroke-linejoin="round"`;
const SWIPE = `
<svg class="end" width="24" height="24" ${SVG}><path d="m15 6-6 6 6 6" /></svg>
<span class="way"><svg width="36" height="36" ${SVG}>
  <path class="hand" d="M10 10V4a2 2 0 0 0-4 0v11l-1.8-1.8a2 2 0 0 0-2.8 2.8l3.6 3.6C6.5 21.1 8.2 22 11 22h3a8 8 0 0 0
    8-8v-3a2 2 0 0 0-4 0v-1a2 2 0 0 0-4 0V9a2 2 0 0 0-4 0z" />
  <path d="M10 9v2M14 10v1M18 11v1" />
</svg></span>
<svg class="end" width="24" height="24" ${SVG}><path d="m9 6 6 6-6 6" /></svg>`;

/** Says nothing the text of the step does not say, so it is left out for screen readers. */
export function swipePicture(): HTMLElement {
  const el = document.createElement("div");
  el.className = "tour-swipe";
  el.setAttribute("aria-hidden", "true");
  el.innerHTML = SWIPE;
  return el;
}
