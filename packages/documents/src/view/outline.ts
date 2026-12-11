import type { OutlineItem } from "./state.js";

export interface DomOutline {
  readonly items: readonly OutlineItem[];
  goTo(id: string): void;
  destroy(): void;
}

/**
 * Builds a heading outline from h1-h6 elements inside `container`, tracks the
 * heading nearest the top of `scrollRoot` as it scrolls, and scrolls smoothly
 * when asked to jump to an item.
 */
export function domOutline(
  container: HTMLElement,
  scrollRoot: HTMLElement,
  onActive: (id: string | null) => void,
): DomOutline | undefined {
  const headings = [...container.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6")];
  if (headings.length === 0) return undefined;

  const byId = new Map<string, HTMLElement>();
  const items: OutlineItem[] = [];
  for (let index = 0; index < headings.length; index++) {
    const heading = headings[index]!;
    const title = heading.textContent?.trim() ?? "";
    if (!title) continue;
    const id = heading.id || `documents-heading-${index + 1}`;
    if (!heading.id) heading.id = id;
    byId.set(id, heading);
    items.push({ id, title, level: Number(heading.tagName.slice(1)) });
  }
  if (items.length === 0) return undefined;

  let activeId: string | null = items[0]?.id ?? null;
  let frame = 0;

  const updateActive = () => {
    frame = 0;
    const rootTop = scrollRoot.getBoundingClientRect().top;
    const threshold = rootTop + 96;
    let next: string | null = items[0]?.id ?? null;
    for (const item of items) {
      const node = byId.get(item.id);
      if (node && node.getBoundingClientRect().top <= threshold) next = item.id;
    }
    if (next !== activeId) {
      activeId = next;
      onActive(next);
    }
  };

  const onScroll = () => {
    if (frame === 0 && typeof requestAnimationFrame === "function")
      frame = requestAnimationFrame(updateActive);
  };

  scrollRoot.addEventListener("scroll", onScroll, { passive: true });

  return {
    items,
    goTo(id: string) {
      const target = byId.get(id);
      if (!target) return;
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      if (id !== activeId) {
        activeId = id;
        onActive(id);
      }
    },
    destroy() {
      scrollRoot.removeEventListener("scroll", onScroll);
      if (frame !== 0 && typeof cancelAnimationFrame === "function") cancelAnimationFrame(frame);
    },
  };
}
