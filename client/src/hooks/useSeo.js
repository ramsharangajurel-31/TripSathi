import { useEffect } from "react";

const DEFAULT_TITLE = "TripSathi – Your Intelligent Travel Companion";
const DEFAULT_DESCRIPTION =
  "TripSathi – Your Intelligent Travel Companion. Plan personalized, budget-optimized travel itineraries across Nepal.";
const SITE_NAME = "TripSathi";

// Sets (or creates) one <meta> tag. Returns a function that puts the old value back.
function setMeta(attribute, key, content) {
  let tag = document.head.querySelector(`meta[${attribute}="${key}"]`);
  const created = !tag;
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attribute, key);
    document.head.appendChild(tag);
  }
  const previous = tag.getAttribute("content");
  tag.setAttribute("content", content);

  return () => {
    if (created) tag.remove();
    else if (previous === null) tag.removeAttribute("content");
    else tag.setAttribute("content", previous);
  };
}

const shorten = (text, max = 158) => {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
};

/**
 * Page title, description and share previews for the current page, and
 * optional structured data (JSON-LD) for search engines. Everything is put back
 * when the page unmounts.
 *
 *   useSeo({ title: "Pokhara", description: "...", image: "https://...", jsonLd: {...} })
 *
 * title      "Pokhara" gives "Pokhara | TripSathi" (omit it for the home page)
 * description  one or two sentences; cut to about 155 characters
 * image      an absolute URL, used for link previews
 * jsonLd     a schema.org object, or null
 *
 * Search engines run the page's JavaScript, so these are read by them. Some
 * chat and social apps do not run it and show only what index.html holds.
 */
export default function useSeo({ title, description, image, jsonLd } = {}) {
  const jsonKey = jsonLd ? JSON.stringify(jsonLd) : "";

  useEffect(() => {
    const fullTitle = title ? `${title} | ${SITE_NAME}` : DEFAULT_TITLE;
    const text = shorten(description) || DEFAULT_DESCRIPTION;
    const previousTitle = document.title;
    document.title = fullTitle;

    const undo = [
      setMeta("name", "description", text),
      setMeta("property", "og:title", fullTitle),
      setMeta("property", "og:description", text),
      setMeta("property", "og:type", "website"),
      setMeta("property", "og:site_name", SITE_NAME),
      setMeta("name", "twitter:card", image ? "summary_large_image" : "summary"),
      setMeta("name", "twitter:title", fullTitle),
      setMeta("name", "twitter:description", text),
    ];
    if (image && /^https?:\/\//.test(image)) {
      undo.push(setMeta("property", "og:image", image), setMeta("name", "twitter:image", image));
    }

    let script = null;
    if (jsonKey) {
      script = document.createElement("script");
      script.type = "application/ld+json";
      script.textContent = jsonKey;
      document.head.appendChild(script);
    }

    return () => {
      document.title = previousTitle === fullTitle ? DEFAULT_TITLE : previousTitle;
      undo.forEach((restore) => restore());
      script?.remove();
    };
  }, [title, description, image, jsonKey]);
}
