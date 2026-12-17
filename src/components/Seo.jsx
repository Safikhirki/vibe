import { useEffect } from "react";

function setMeta(selector, attribute, value) {
  let element = document.head.querySelector(selector);
  if (!element) {
    element = document.createElement("meta");
    const [kind, key] = selector.includes('property="')
      ? ["property", selector.match(/property="([^"]+)"/)?.[1]]
      : ["name", selector.match(/name="([^"]+)"/)?.[1]];
    if (kind && key) element.setAttribute(kind, key);
    document.head.appendChild(element);
  }
  element.setAttribute(attribute, value);
}

export function Seo({ title, description, keywords, canonical, image, type = "website", jsonLd }) {
  useEffect(() => {
    if (title) document.title = title;
    if (description) setMeta('meta[name="description"]', "content", description);
    if (keywords) setMeta('meta[name="keywords"]', "content", keywords);

    setMeta('meta[property="og:title"]', "content", title || "Vibe It");
    setMeta('meta[property="og:description"]', "content", description || "");
    setMeta('meta[property="og:type"]', "content", type);
    setMeta('meta[property="og:image"]', "content", image || "");
    setMeta('meta[name="twitter:card"]', "content", "summary_large_image");

    let link = document.head.querySelector('link[rel="canonical"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "canonical";
      document.head.appendChild(link);
    }
    if (canonical) link.href = canonical;

    let script = document.head.querySelector('script[data-vibe-jsonld]');
    if (jsonLd) {
      if (!script) {
        script = document.createElement("script");
        script.type = "application/ld+json";
        script.dataset.vibeJsonld = "true";
        document.head.appendChild(script);
      }
      script.textContent = JSON.stringify(jsonLd);
    } else if (script) {
      script.remove();
    }
  }, [title, description, keywords, canonical, image, type, jsonLd]);
  return null;
}
