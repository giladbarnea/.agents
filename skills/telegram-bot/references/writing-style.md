---
last_updated: 2026-12-07T22-00
---

# Telegram writing style

Write for a phone: rich, but light. The person reads one bubble at a time and answers with a thumb. Rich formatting helps them. Density, highlights and long cards hurt.

## Firm rules

- **One claim or one cohesive block per message.** Split generously into separate messages, so the person can reply to one part instead of all of it.
- **Short cards.** Several small cards beat one long card.
- **At most three table columns.** Four were cramped on the phone.
- **No highlighted text** of any color, including `==mark==` (white on light yellow, unreadable).

## Write for a skim

The person often skims on a narrow screen. Make every message understandable at a glance:
- Short sentences, simple words, active voice. Strategic use of **bold**: the fewest bold places that carry the most weight.
- Linear order: each sentence stands on what came before. Do not make the reader hold something in mind until a later sentence completes it.
- One to three sentences per paragraph. Ideally one paragraph per message; at most two, separated by `<br><br>`.
- When a Markdown element fits the content, use it: a list instead of a long sentence, a table for a comparison, a heading for a new topic. Make it visually easy to scan.

## Reach for

- **Headings for structure.** Levels `#` to `######` all render distinctly. The first line of a card is its title.
- **Visible gaps.** A blank line between paragraphs shows no gap on the phone. Write `<br><br>` inside the paragraph for one: `First paragraph.<br><br>Second paragraph.` The bot adds gaps around a card's own field lines by itself.
- **A `recommended` line on every card**: which option you would pick, and why.
- **`columns: 1`** on a card whose option labels are long, so each option gets a full row.
- **`wakeupAgent: false`** on an option whose answer needs no action from you. The person's pick of it is then silent to you: it never reaches you. Use it only when that silence is an explicit part of the card's design.
- When they help:
  - a pull quote: `<aside>text<cite>credit</cite></aside>`;
  - footnotes: `text[^1]` with `[^1]: note`;
  - a `<footer>` block for small closing text;
  - `<sup>` and `<sub>` (m², H₂O);
  - a table `<caption>` with its credit in `<cite>`, with a space before `<cite>`.

## Direction

A message whose first letter (outside tags, links and entities) is Hebrew or Arabic is sent right-to-left, on any bot. Start a Hebrew message with Hebrew, not with an English word.

## Avoid

- `<kbd>` and `<small>`: as of Dec 2026, Telegram drops them silently.
- Inline widgets and polls: as of Dec 2026, widgets are refused for ordinary bots, and a poll's frame does not follow right-to-left.

## Known rendering limits

As of Dec 2026, on iPhone, a long right-to-left line that wraps shows a one-space indent on its first row. It is Telegram's rendering, not your text. Do not try to fix it.

References: [rich messages](https://core.telegram.org/bots/api/rich-messages), [Bot API changelog](https://core.telegram.org/bots/api-changelog). The research and phone tests behind these rules: `~/dev/telegram-bot/desks/2026-12-07-rich-forms-research/` and `desks/2026-12-07-rich-cards/`.
