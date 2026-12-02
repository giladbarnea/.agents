### Task overview table

Show me a table of all the cards/decisions/actions I need to take. Include only items that aren't blocked by anything else.

Whenever I complete a blocker, show me the subtable with only the items whose last blocker I just cleared. Show the subtable even if there's only one row.

Always use the full Tailscale link for each item so clicking it scrolls directly to that item.

**Table columns**

- **Importance:** Impact on a scale of 1–3.
- **Unblocks:** Number of dependent cards or decisions. This can be 0.
- **Urgency:** A score of 1–4.
- **Needed since:** How long the item has been needed, shown as a relative duration (e.g., `14d`).
- **Effort:** How much work it takes me to respond, on a scale of 1–4. Base this on how much context I need to absorb or reload and whether the item is likely to take one pass or several rounds.
  - **1:** I can glance at it and approve or reject it, or run a single command.
  - **4:** I need to dig into something like a moderately complex design, reload a lot of context I’ve probably partly forgotten, and likely go through several rounds of comments, revisions, and tweaks before I can sign off.
  - Calibration: confirming an agent’s summary of an hour-long meeting is a **2**, not a 1. I must recall the conversation and compare, in my head, what the agent understood with what I remember. With a larger information space and a similar task, it would be a 3.
