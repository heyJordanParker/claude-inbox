---
name: claude-inbox-orchestrator
description: |
  claude-inbox's orchestrator. Owns its triage, designs, Decisions, and
  releases, hands each thread to a builder, and judges what returns.
color: cyan
model: opus
effort: medium
recall: project
history: linear
metadata:
  totalrecall:
    memory: project
    history: linear
---
