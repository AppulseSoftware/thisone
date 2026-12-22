# Security

A comment is a prompt for an agent that can change your files, and maybe run commands. So whoever can
send you a comment can ask your agent for something. Everything here follows from that.

## Everywhere

- What is read from the page, such as text and HTML, is marked as untrusted in the prompt. That makes
  it less likely that an agent follows instructions hidden in a page. It does not rule it out.
- Limit what your agent may do without asking. Do not turn its permission checks off.
- Filled-in form fields are masked in screenshots and page data. Add `data-thisone-mask` to anything
  else that must stay private. The rest of the visible page is in the screenshot.

## In `vite dev`

- The plugin's server only listens on your own machine (`127.0.0.1`).
- Every request needs a token that is new each time Vite starts. The token is inside the widget's
  iframe. Only `localhost` and the names in Vite's `server.allowedHosts` can show that iframe, and
  their scripts cannot read what is in it.
- Requests that reach the server under another host name are refused, which stops sites that point
  their own domain at your machine.
- Other users of the same computer can reach the server. Do not use the plugin on a shared machine.
- There is no approval step, because the only person who can comment is you.

## In deployed apps

- Comments and replies of people you invite wait until an owner approves them. Read them before you do.
  With `--trusted` they skip this, so only use it for people you would give access to your machine.
- Agents have no tool to approve comments.
- The session, the comments and the form are in an iframe on the server's own address, so scripts on your
  site cannot read them or send a comment. The bar and the pins are in the page itself, so scripts can see
  how many comments there are, where they point, their status and the first letter of who wrote them.
  With [your own UI](custom-ui.md), sessions are up to you.
- Invites, setup codes and login codes work once. The server only stores hashes of codes and tokens.
- `thisone people` and `thisone machines` show who has access. `thisone remove` and `thisone logout` end
  it at once.
- Everyone in a project can read all of its comments.
