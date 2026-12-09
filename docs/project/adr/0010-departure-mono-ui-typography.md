# ADR 0010 — Departure Mono UI typography

Status: Accepted by Owner, 9 December 2026.

## Context

The UI merge at main 7bd65f3 uses Departure Mono while the previous typography test
expects the ADR 0007 Schibsted/Inter hierarchy. The Owner explicitly resolved this
conflict in the execution mandate dated 9 December 2026.

## Decision

Preserve the GangNiaga brand CSS from the merge and use Departure Mono with
ui-monospace/monospace fallbacks for heading, sans and mono brand tokens. Update
the typography regression to assert those tokens. The underlying theme's Inter
fallback remains valid outside the GangNiaga brand scope.

## Consequences

This supersedes only the conflicting typography expectation, not other ADR 0007
brand, accessibility, language or skin requirements. No locked contract files,
acceptance criteria, security boundaries or retired Creative Studio scope change.
Visual and accessibility acceptance still require separate verification.