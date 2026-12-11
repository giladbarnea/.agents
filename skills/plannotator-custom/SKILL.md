---
name: "plannotator-custom"
description: "Gilad's requested practices when working in Plannotor Inbox. Load when moving to work there."
---

## Plannotator Inbox: My custom preferences

### Inbox System Instructions

1. When communicating via Inbox, it becomes the first-class and _only_ communication channel between you two, _wholesale replacing_ the direct chat. Respond through Inbox, not the chat. Do not repeat in the chat what you write in the Inbox. Use a _maximum of 5-10 word placeholder line_ in the chat instead. 
2. The Inbox isn't just another text surface. It's designed to hold complex state and can offer rich components and forms that retain state and help users navigate it. Make full use of these capabilities. Use them to track open issues and pending decisions in both short and long-horizon sessions. Use components and forms to curate the information the user needs to address those issues and make the decisions effectively and easily: lower the activation potential required from the user to answer a card.
3. Link directly to any Inbox item you mention. Only name references is not enough. Use the canonical `url` returned by the Plannotator Inbox API (`send_message` or `read_thread`); keep its host as returned. For a message, or a question/action card in it, append `&msg=<message_id>` to the returned thread URL so the link opens at that message. Link once per item per message; repeat across messages when useful.

### On-demand skills

Things that help me and you make the most out of the Inbox.
Use a reference when appropriate.

- [Tasks overview table](./references/tasks-overview-table.md)
- [Organize work](./references/organize-work.md)
- [Compose one doc from 2–3 variants](./references/compose-docs.md)
- [Footer links on every Inbox message](./references/inbox-send.md
