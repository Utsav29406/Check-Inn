"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The opening animation, once per visit ("the table is set"): a plate sits on the dark table (from the first frame, as
 * on the iPhone launch image) and lifts slightly as if presented, the fork and knife
 * slide in either side and a green tick appears on the plate, the name rises in letter by letter, then the plate
 * floods out to fill the screen in the page's cream and the cover fades onto the page (which has loaded underneath).
 * A tap skips it.
 *
 * Every piece is its own element and only moves by transform and opacity, which the browser runs off the main thread,
 * so the animation stays smooth while the page's scripts load. The tick is "drawn" by a plate-coloured strip sliding
 * off it, not by animating the stroke, for the same reason.
 */
export function OpeningAnimation() {
  const [done, setDone] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (document.documentElement.dataset.opening === "off") return setDone(true);
    // Fallback in case animationend never fires (a background tab, say).
    const t = setTimeout(finish, 4000);
    return () => clearTimeout(t);
  }, []);

  // Scrolling is locked while the cover shows (globals.css): unlock it as the cover goes.
  function finish() {
    document.documentElement.dataset.opening = "done";
    setDone(true);
  }

  if (done) return null;
  return (
    <div
      ref={ref}
      className={`opening ${skipping ? "opening-skip" : ""}`}
      aria-hidden="true"
      onClick={() => {
        // Unlock scrolling straight away; the cover fades out quickly.
        document.documentElement.dataset.opening = "done";
        setSkipping(true);
      }}
      onAnimationEnd={(e) => {
        if (e.target === ref.current) finish();
      }}
    >
      <div className="opening-glow" />
      <div className="opening-flood" />
      <div className="opening-mark">
        <div className="opening-setting">
          <div className="opening-plate">
            <svg viewBox="0 0 100 100" className="opening-tick">
              <path d="M33 52l11 11 23-25" />
            </svg>
            <span className="opening-wipe" />
          </div>
          <svg viewBox="0 0 22 110" className="opening-cut opening-fork">
            <path d="M5 4v30M11 4v30M17 4v30M5 34q6 10 12 0M11 40v66" />
          </svg>
          <svg viewBox="0 0 22 110" className="opening-cut opening-knife">
            <path d="M11 106V50M11 50C4 40 5 14 15 4v46z" />
          </svg>
        </div>
        <div className="opening-text">
          <p className="opening-word font-display">
            {[..."Check"].map((c, i) => (
              <span key={i} style={{ "--i": i } as React.CSSProperties}>
                {c}
              </span>
            ))}
            {[..."Inn"].map((c, i) => (
              <span key={i + 5} className="opening-inn" style={{ "--i": i + 5 } as React.CSSProperties}>
                {c}
              </span>
            ))}
          </p>
          <p className="opening-tag">Book the finest tables</p>
        </div>
      </div>
    </div>
  );
}
