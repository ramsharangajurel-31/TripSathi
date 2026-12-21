import { useEffect, useState } from "react";

/**
 * Which on-page section the reader is looking at: the id of the section that
 * crosses a "reading line" a third of the way down the window, or "" when none does.
 * Used by the navigation bar to mark "How it works" or "Features" while you are
 * on that part of the home page.
 *
 *   const active = useActiveSection(["how-it-works", "features"], isHomePage);
 */
export default function useActiveSection(ids, enabled = true) {
  const [active, setActive] = useState("");
  const key = ids.join("|");

  useEffect(() => {
    if (!enabled) return undefined;

    const list = key ? key.split("|") : [];
    let frame = 0;

    const measure = () => {
      frame = 0;
      const line = window.innerHeight * 0.35;
      let current = "";
      for (const id of list) {
        const element = document.getElementById(id);
        if (!element) continue;
        const { top, bottom } = element.getBoundingClientRect();
        if (top <= line && bottom > line) current = id;
      }
      setActive(current);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [key, enabled]);

  // When disabled, nothing is active (no state change needed).
  return enabled ? active : "";
}
