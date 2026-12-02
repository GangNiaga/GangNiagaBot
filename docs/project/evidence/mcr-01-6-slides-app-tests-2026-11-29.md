# Evidence receipt — MCR-01.6 / F99 — studio slide app tests — 2026-11-29 UTC

Status: NOT_RUN (execution deferred to coordinator's deterministic test run)
Evidence type: OBSERVED_SOURCE
Repo/worktree: D:/ChatGPT/GN-worktrees/GN-MCR-01-6, branch feat/GN-MCR-01-6
Scope: app/tests/studio-slides.test.tsx only (allowed path app/tests/**)

## Change

Extended app/tests/studio-slides.test.tsx with three focused tests:

1. "renders the slide image with alt text" — renders a slide whose Slide.imageUrl is set and asserts the  has src and alt equal to the slide title. Covers the F99 "images" feature, previously untested at the app layer.
2. "editing a slide calls onUpdateSlide for title, body, notes and image URL" — enters Edit slide mode and fires input on each Slide Editor field (title, body, speaker notes, image URL), asserting onUpdateSlide is called with the slide id and the corresponding Partial<Slide> patch. Covers the F99 "editable" slide-authoring behavior preceding PPTX export, previously untested.
3. "attach to library shows an error when the attach call fails" — exports a deck (mocked 200), selects a library folder, triggers Attach to library with onAttachToLibrary rejecting, and asserts the attach error alert renders "Failed to attach to library. Try again.". Covers the denied/failure path of Library attachment, complementing the existing success-case test.

## Command and cwd

(To be executed by coordinator) bun test app/tests/studio-slides.test.tsx from D:/ChatGPT/GN-worktrees/GN-MCR-01-6

## Expected vs observed

Expected: all 14 tests in app/tests/studio-slides.test.tsx pass (11 pre-existing + 3 added), 0 skips, covering positive and denied/failure cases for templates/init, arrange, images, speaker notes, presenter view, PPTX export, Library attach success+failure, text overflow, accessible reading order. Observed: not yet executed in this session; source review confirms no type-unsafe casts and no `any`.

## What this proves

- The app-layer SlideDeck exercises images, editable slide updates, and the attach-failure error boundary, in addition to the pre-existing coverage.
- No production code was changed; only app tests were added.

## What this does not prove

- Test execution results (deferred to coordinator).
- Server/library/open/export and worker PPTX behavior (covered by prior evidence mcr-01-6-slides-2026-11-27.md and mcr-01-6-slide-package-2026-11-27.md; unchanged in this session).
- External PowerPoint/LibreOffice open-and-save (NOT_RUN, no engine installed).

## Reviewer / date / linked acceptance / next step

Reviewer: pending coordinator disposition. Date: 2026-11-29 UTC. Linked acceptance: F99 images, editable PPTX export, attach Library, denied/failure cases. Next step: coordinator runs bun test app/tests/studio-slides.test.tsx and, if green, considers the F99 app-layer test gap closed.
