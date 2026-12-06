### Footer links on every Inbox message

`scripts/inbox-send.sh` sends an Inbox message like the `send_message` tool, and appends a footer of named links, such as the latest tasks table. Use it for every message in a thread that has a footer file.

```sh
<json> | scripts/inbox-send.sh --footer <desk>/inbox-footer.json [--as "<name>"]
```

- Stdin is the `send_message` tool's arguments as one JSON object (`reply_to`, `body`, `idempotency_key`, ...). Pipe it in, for example from a heredoc. There is no file argument.
- The footer file is a JSON object of name → link, one file per thread, kept in your own desk. Edit it by hand freely. Delete it when you archive its thread.
- `--as "<name>"` marks this message as the new target for that link, for example a refreshed tasks table. The message's own footer leaves that name out, and the script then saves this message's link under it.
- It sends as the agent session this shell names, so the person's reply reaches you.
- `-h` prints the usage.
- After the links, the footer carries the output of each executable in `scripts/inject.d/`, run at every send, in name order. Today: `10-context.sh` prints the sending Pi session's context use, such as `Context 57%`. An injector that prints nothing is skipped. One that fails shows `⚠ <name> failed`. Agents don't call these; they run implicitly.
