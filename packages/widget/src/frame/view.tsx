import { type ReactNode, useLayoutEffect, useRef } from "react";
import type { PageConnection } from "./page-connection.js";

/** Tells the page how high its content is. New content fades in, content with the same `name` stays. */
export function View({ name, page, children }: { name: string; page: PageConnection; children: ReactNode }) {
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = content.current;
    if (!element) return;
    const measure = () => page.send({ type: "height", height: Math.ceil(element.getBoundingClientRect().height) });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
    // Browsers do not always report a new size while the iframe is hidden, so this also runs for a new name.
  }, [page, name]);
  return (
    <div ref={content}>
      <div key={name} className="view">
        {children}
      </div>
    </div>
  );
}
