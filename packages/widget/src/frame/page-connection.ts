import type { PageSelection, SelectionContext, SelectionSource } from "@appulse/thisone";
import { type Hello, READY, type ToFrame, type ToPage } from "../messages.js";

export interface PageConnection {
  invite: string | null;
  getUrl: () => string;
  send: (message: ToPage) => void;
  /** Calls `listener` for every message of the page. Returns a function that stops it. */
  listen: (listener: (message: ToFrame) => void) => () => void;
  /** Selects in the page around this iframe. */
  source: SelectionSource;
}

/** Waits for the page around this iframe. The server decides which sites that can be. */
export function connectToPage(): Promise<PageConnection> {
  return new Promise((resolve) => {
    const onMessage = (event: MessageEvent<Hello>) => {
      const [port] = event.ports;
      if (event.source !== parent || event.data?.type !== "thisone:hello" || !port) return;
      removeEventListener("message", onMessage);
      resolve(createConnection(event.data, port));
    };
    addEventListener("message", onMessage);
    parent.postMessage(READY, "*");
  });
}

function createConnection({ url, invite }: Hello, port: MessagePort): PageConnection {
  let currentUrl = url;
  const listeners = new Set<(message: ToFrame) => void>();
  port.onmessage = ({ data }: MessageEvent<ToFrame>) => {
    if (data.type === "url") currentUrl = data.url;
    for (const listener of listeners) listener(data);
  };
  const send = (message: ToPage) => port.postMessage(message);
  const listen = (listener: (message: ToFrame) => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  let stopPrevious = () => {};

  const source: SelectionSource = (signal) =>
    new Promise((resolve) => {
      const context = Promise.withResolvers<SelectionContext>();
      const screenshot = Promise.withResolvers<Blob>();
      context.promise.catch(() => {});
      screenshot.promise.catch(() => {});

      // Only the last selection counts.
      stopPrevious();
      const stop = listen((message) => {
        if (message.type === "selected") {
          const selection: PageSelection = {
            rect: message.rect,
            context: context.promise,
            screenshot: screenshot.promise,
          };
          resolve(selection);
        } else if (message.type === "cancelled") {
          stop();
          resolve(null);
        } else if (message.type === "context") context.resolve(message.context);
        else if (message.type === "screenshot") screenshot.resolve(message.image);
        else if (message.type === "failed") {
          const target = message.what === "context" ? context : screenshot;
          target.reject(new Error("This part of the page could not be read"));
        }
      });
      stopPrevious = stop;
      signal.addEventListener("abort", () => {
        stop();
        send({ type: "cancel" });
        resolve(null);
      });
      send({ type: "select" });
    });

  return { invite, getUrl: () => currentUrl, send, listen, source };
}
