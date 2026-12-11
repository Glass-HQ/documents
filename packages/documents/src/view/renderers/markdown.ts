import { micromark } from "micromark";
import { gfm, gfmHtml } from "micromark-extension-gfm";
import { decodeText } from "../../core/parse.js";
import { domSearch } from "../dom-search.js";
import { followLinks } from "../links.js";
import { domOutline } from "../outline.js";
import type { RenderFunction } from "../renderer.js";
import { cssZoom } from "../zoom.js";

const languageFromClass = (code: Element): string | undefined => {
  for (const name of code.classList) {
    if (name.startsWith("language-") && name.length > 9) return name.slice(9);
  }
  return undefined;
};

/**
 * Markdown as GitHub renders it. Raw HTML in the file is shown as text, not
 * run, and images only load from the file's own data: URLs, so nothing
 * reaches the network.
 */
export const render: RenderFunction = async ({
  element,
  bytes,
  format,
  signal,
  options,
  onPosition,
}) => {
  const html = micromark(decodeText(bytes, format), {
    extensions: [gfm()],
    htmlExtensions: [gfmHtml()],
  });
  const article = element.ownerDocument.createElement("article");
  article.className = "documents-flow";
  // micromark escapes raw HTML unless told otherwise, so this markup is its own.
  article.innerHTML = html;
  for (const image of article.querySelectorAll("img")) {
    if (!image.src.startsWith("data:image/")) image.removeAttribute("src");
  }

  const cleanups: (() => void)[] = [];
  if (options.highlight) {
    const blocks = [...article.querySelectorAll("pre > code")];
    for (const code of blocks) {
      if (signal.aborted) break;
      const pre = code.parentElement;
      if (!pre) continue;
      const language = languageFromClass(code);
      const source = code.textContent ?? "";
      const highlighted = await options.highlight(
        source,
        language ? `code.${language}` : undefined,
      );
      if (signal.aborted) {
        if ("destroy" in highlighted) highlighted.destroy();
        break;
      }
      if ("destroy" in highlighted) {
        cleanups.push(highlighted.destroy);
        pre.replaceWith(highlighted.element);
      } else {
        pre.replaceWith(highlighted);
      }
    }
  }

  const stopLinks = followLinks(article, options.onLink);
  element.replaceChildren(article);
  const outline = domOutline(article, element, (outlineId) => onPosition({ outlineId }));

  return {
    zoom: cssZoom(article),
    search: domSearch(() => article),
    outline,
    destroy: () => {
      outline?.destroy();
      stopLinks();
      for (const cleanup of cleanups) cleanup();
      element.replaceChildren();
    },
  };
};
