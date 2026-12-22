# Command line

`thisone` connects your agent to a [server for deployed apps](deployed-apps.md), and manages who has
access. The [Vite plugin](vite.md) does not need it.

## Set up

| Command | |
|---|---|
| `thisone login <server url>` | Logs in this machine. Asks for a setup code or login code. |
| `thisone login-code` | Makes a code for another machine. Works once, within 10 minutes. |
| `thisone project <id> <site url>...` | Creates a project, or replaces its sites. |
| `thisone invite <name> [--trusted \| --owner]` | Makes an invite link. Works once, within 7 days. |

## Agents

| Command | |
|---|---|
| `thisone mcp` | The MCP server for Claude Code. Your agent starts this, not you. |
| `thisone codex --thread <id>` | Queues comments in an existing Codex session. |

## Comments

| Command | |
|---|---|
| `thisone list` | Comments that are not finished. |
| `thisone show <id>` | What an agent gets for a comment. Also saves its screenshot. |
| `thisone approve <id>` | Lets a waiting comment through. |
| `thisone dismiss <id>` | Drops a waiting comment. |
| `thisone reply <id> <text>` | Answers as the agent. |
| `thisone resolve <id> [text]` | Marks a comment as done, with an optional answer. |
| `thisone release <id>` | Makes a comment available to other sessions again. |

## Access

| Command | |
|---|---|
| `thisone people` | Who was invited, with their ids. |
| `thisone role <person id> <reviewer \| trusted \| owner>` | Changes what someone may do. |
| `thisone remove <person id>` | Ends someone's access. |
| `thisone machines` | Machines that are logged in. |
| `thisone logout <machine id>` | Logs out a machine and closes its connections. |

## Variables

| Variable | |
|---|---|
| `THISONE_PROJECT` | The project to use when you have several. Same as `--project`. |
| `THISONE_SOURCE_MAPS` | Directory of a local build with [source maps](deployed-apps.md#source-maps). |
| `THISONE_URL`, `THISONE_TOKEN` | Set both to use them instead of the saved login, for example in CI. |

The login is saved in `~/.config/thisone/login.json`, where only you can read it.

## MCP tools

| Tool | |
|---|---|
| `list_comments` | Comments that are open or being worked on. |
| `pick_up` | Takes a comment, so that no other session works on it. |
| `reply` | Asks or tells the reviewer something. The comment then waits for their answer. |
| `resolve` | Marks a comment as done, with a note. |
| `release` | Gives a comment back. |
| `wait_for_comment` | Waits up to 50 seconds for an open comment. For agents that do not get them pushed. |

There is no tool to approve comments, because an agent should not decide that.
