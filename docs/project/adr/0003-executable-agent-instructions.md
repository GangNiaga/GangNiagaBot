# ADR 0003 — Executable agent instruction alignment

Date: 2026-11-23
Status: Owner-directed documentation correction; independent review still pending.
Authority: User request in this conversation to align all GANGNIAGA Markdown with the actual development purpose. This approves documentation corrections, not new functionality, requirements removal, CI bypass, production operations, or Git push.

## Context

The previous agent prompts contained conflicting startup instructions. The live Kanban on 23 November 2026 contained 154 cards: BASE-01 done, BASE-02 verified, REA-01 blocked and 151 backlog. No card was READY, although FIX-04 and FIX-07 were P0 backlog cards with dependencies done. A rule saying "select only READY" caused agents to stop instead of making bounded product progress. Historic Markdown snapshots amplified the confusion.

## Decision

Preserve the approved mission, vision, brand, architecture, all 109 feature records, 24 legacy workstreams, 154 task contracts and all security and release gates. Coding agents must read live status and source; execute a safely scoped READY card or coordinate promotion of a dependency-satisfied P0 backlog card before implementation. Never self-promote, bypass reviewed dependencies, claim that a blocked task is ready, or re-run identical failed REA calls. Deliver focused source/test changes and evidence, not another roadmap. Historic references stay historic.

Update repository AGENTS.md and its exact contract-lock document digest as one owner-directed documentation correction. Preserve original source snapshots outside Git and do not alter other locked identity or feature requirements.

## Alternatives

Reject stopping at zero READY tasks; reject auto-promotion without approval; reject rebuilding the roadmap, changing acceptance criteria, silently assigning owner authorization or changing production systems.

## Verification and limits

Validate all Markdown references, unchanged feature/task/legacy contracts and the project guard. Independent reviewer, remote protected CI and product runtime tests remain separate requirements. No change here marks a feature complete or authorizes a deployment.
