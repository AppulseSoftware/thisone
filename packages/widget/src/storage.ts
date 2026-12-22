/** A value the browser remembers. Storage can be blocked, and it is then gone with the page. */
export function remembered(area: "localStorage" | "sessionStorage", key: string) {
  return {
    get(): string | null {
      try {
        return window[area].getItem(key);
      } catch {
        return null;
      }
    },
    set(value: string | null) {
      try {
        if (value === null) window[area].removeItem(key);
        else window[area].setItem(key, value);
      } catch {}
    },
  };
}
