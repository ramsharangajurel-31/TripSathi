import { useEffect } from "react";

/** Adds room at the bottom of the page for the phone tab bar while a layout that shows it is mounted. */
export default function useTabBarSpace(enabled = true) {
  useEffect(() => {
    if (!enabled) return undefined;
    document.body.classList.add("has-tabbar");
    return () => document.body.classList.remove("has-tabbar");
  }, [enabled]);
}
