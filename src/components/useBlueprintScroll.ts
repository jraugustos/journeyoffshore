import { useEffect, useRef, useState, type UIEvent } from 'react';

/**
 * The blueprint scrolls vertically with the page, so its fixed header, its body and the scroll bar
 * at the bottom of the window are three elements that share one horizontal position.
 */
export function useBlueprintScroll() {
  const root = useRef<HTMLDivElement>(null),
    head = useRef<HTMLDivElement>(null),
    body = useRef<HTMLDivElement>(null),
    bar = useRef<HTMLDivElement>(null),
    track = useRef<HTMLDivElement>(null);
  const synced = useRef(new WeakMap<Element, number>());
  const [overflows, setOverflows] = useState(false);

  // Runs on every render: the elements only exist while the filters match some step.
  useEffect(() => {
    const frame = root.current,
      scroller = body.current;
    if (!frame || !scroller) return;
    const topbar = document.querySelector<HTMLElement>('.topbar');
    const measure = () => {
      frame.style.setProperty('--oj-topbar', (topbar?.offsetHeight || 0) + 'px');
      const hidden = scroller.scrollWidth - scroller.clientWidth;
      setOverflows(hidden > 1);
      // The bar is narrower than the body; the same hidden width keeps both ranges equal.
      track.current!.style.width = bar.current!.clientWidth + hidden + 'px';
      bar.current!.scrollLeft = scroller.scrollLeft;
    };
    const observer = new ResizeObserver(measure);
    for (const element of [topbar, scroller, scroller.firstElementChild, bar.current])
      if (element) observer.observe(element);
    return () => observer.disconnect();
  });

  function sync(event: UIEvent<HTMLElement>) {
    const source = event.currentTarget;
    // Ignore the echo of a position set here, which would interrupt a smooth scroll.
    if (synced.current.get(source) === source.scrollLeft) return;
    synced.current.set(source, source.scrollLeft);
    for (const { current: target } of [head, body, bar]) {
      if (!target || target === source) continue;
      target.scrollLeft = source.scrollLeft;
      synced.current.set(target, target.scrollLeft);
    }
  }
  const page = (direction: number) =>
    body.current?.scrollBy({
      left: direction * body.current.clientWidth * 0.6,
      behavior: 'smooth',
    });
  return { root, head, body, bar, track, overflows, sync, page };
}
