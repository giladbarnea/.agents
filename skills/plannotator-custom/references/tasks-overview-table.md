### Task overview table

Show me a table of all the cards/decisions/actions I need to take. Include only items that aren't blocked by anything else.

When I complete a task row of the table, show me the updated table with that row removed. If one or more tasks are now unblocked as a result of that completion, and are not blocked by anything else, show me those tasks in the updated table as well. The updated table becomes the latest table. (if this was code and not prose instructions, this line would just be a recursive call to the "Show me" line above.)

Always reference the full Tailscale link for each Inbox item so clicking it scrolls directly to that item.

Note the Tailscale link to the message that has the actual table, and shortly include it at the end of subsequent messages, like a footer. (just `[Latest tasks table](<Tailscale link>)`).

**Table columns**

- **Importance:** Impact on a scale of 1–3.
- **Unblocks:** Number of cards or decisions that are dependent on this item. They’re unblocked when this item is completed. This can be 0.
- **Urgency:** A score of 1–4.
- **Needed since:** How long the item has been needed, shown as a relative duration (e.g., `14d`).
- **Effort:** How much cognitive effort and "requires to enter deep work state" it takes me to respond, on a scale of 1–4. Base this on the total volume of information the thing encompasses (which I need to absorb/reload to progress the task a step) + whether the item is likely to take one pass (I load the information into brain, make a decision, done) or several rounds.
  - **1:** I can glance at it and approve or reject it, or run a single command.
  - **4:** I need to dig into something like a moderately+ complex design for the first time, reload a lot of context I’ve probably partly forgotten (which can be the baseline of said design), and likely go through several rounds of feedback, each adding novel information for me to absorb.
  - Calibration — specific example: confirming an agent’s summary of an hour-long meeting is a **2**, not a 1. I must recall the conversation and compare, in my head, what the agent understood with what I remember. With a larger information space and a similar task, it would be a 3.
