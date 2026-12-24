import type { CSSProperties, Ref } from "react";

const HIDDEN: CSSProperties = {
  position: "fixed",
  top: 0,
  left: 0,
  width: 1,
  height: 1,
  opacity: 0,
  border: 0,
  padding: 0,
  fontSize: 16,
  pointerEvents: "none",
};

/** The hidden text field for the page turner's keys (usePageTurner); inputMode none: no on-screen keyboard. */
export default function KeySink({ ref }: { ref: Ref<HTMLInputElement> }) {
  return (
    <input
      ref={ref}
      aria-hidden
      tabIndex={-1}
      inputMode="none"
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="off"
      spellCheck={false}
      onInput={(e) => { e.currentTarget.value = ""; }}
      style={HIDDEN}
    />
  );
}
