import { useEffect, useRef, useState } from "react";

import classNames from "../../utils/classNames";

/**
 * Fades its content in the first time it scrolls into view.
 * Content is never hidden for people who prefer reduced motion, for printing,
 * or in browsers without IntersectionObserver (see .reveal in polish.css).
 *
 * Props
 *  as         wrapper element (default "div")
 *  className  extra class
 */
export default function Reveal({ as: Component = "div", className, children }) {
  const ref = useRef(null);
  const supported = typeof IntersectionObserver !== "undefined";
  const [visible, setVisible] = useState(!supported);

  useEffect(() => {
    if (!supported || !ref.current) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -40px 0px" }
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [supported]);

  return (
    <Component ref={ref} className={classNames("reveal", visible && "is-visible", className)}>
      {children}
    </Component>
  );
}
