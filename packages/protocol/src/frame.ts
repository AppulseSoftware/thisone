/**
 * The page inside the widget's iframe. Its script holds the session, which the site around it cannot
 * read. Only `ancestors` may show it.
 */
export function framePage(options: {
  /** Origins, as in a content security policy. */
  ancestors: string[];
  /** Signs in whoever sees the page. For a server that only this machine can reach. */
  session?: string;
}): { html: string; headers: Record<string, string> } {
  const { ancestors, session } = options;
  const policy = [
    "default-src 'none'",
    "script-src 'self'",
    "connect-src 'self'",
    // The preview of the screenshot.
    "img-src blob:",
    "base-uri 'none'",
    "form-action 'none'",
    `frame-ancestors ${ancestors.join(" ")}`,
  ].join("; ");
  return {
    html:
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Comments</title>' +
      // UI SDK reads this. Without a nonce it adds its styles in a way the policy allows.
      '<meta property="csp-nonce">' +
      (session ? `<meta name="thisone-session" content="${session}">` : "") +
      '</head><body><div id="root"></div><script type="module" src="/frame.js"></script></body></html>',
    headers: {
      "Content-Security-Policy": policy,
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-cache",
    },
  };
}
