---
name: context-engineering
description: "Load when debugging, editing or writing instructions for agents. Scenarios: documents other agents will read; context layers; knowledge management; briefs; etc."
updated: "2026-12-02 10:30 IST"
source: Gilad, Plannotator Inbox msg_01M8TXD7H8CE92QNZCYT6YC8QJ (thread "❖ Avidor coordination"), 2026-12-02
---

# Context engineering

## The order of edits

When you work on any context engineering, whether it is a production agent, skills on this Mac, or project docs, follow this order:

1. Remove contradictions first.
2. Modify superseded instructions second.
3. Add new text as a last resort.

## Debug the principle, not the symptom

When an agent does not show the desired behavior, first identify the _general_ principle that the existing instructions try to communicate. Debug _that principle_, in the order above.

Success looks like: "Aha, I see the problem: the attitude this principle encourages is not aimed at quite the right angle. The vector points somewhere else. The problem is this line: '...'. Let's remove or modify it."

The antipattern is: "The agent did <undesired behavior X>, so let's add a line: 'Don't do X.'"

That is like bending one corner of a paper airplane to make up for a crooked base. It still nosedives before it reaches the target.

## No padding

Do not add a redundant paragraph to an agent's instructions. If you doubt that the existing text is enough, say so instead of padding.
