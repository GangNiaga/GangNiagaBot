/**
 * A Playwright locator described in words, on the page that is actually showing.
 *
 * Layer 1 turns an accessibility snapshot into elements (`aria-snapshot.ts`). This layer turns a
 * description -- "the button labelled Submit", "the field labelled Email", a match inside a frame --
 * back into a Playwright `Locator`. A locator is lazy: nothing is clicked or typed until something
 * acts on it, and acting waits for the control to be ready. What this returns is a handle the caller
 * can count, wait on or snapshot.
 *
 * No Playwright value is imported as a value: type imports are erased, so this module loads and its
 * descriptors and descriptions are testable without a browser. Only `buildLocator`, `locate`,
 * `snapshotElements` and `observePage` need one.
 */
import type {
  FileChooser,
  Frame,
  FrameLocator,
  Locator,
  Page,
} from "playwright";
import { parseAriaSnapshot, type SnapshotElement } from "./aria-snapshot";

export type RoleTarget = {
  readonly kind: "role";
  /** An ARIA role: `button`, `textbox`, `checkbox`, `link`, … */
  readonly role: string;
  /** The accessible name a screen reader reads out. Absent matches any name of that role. */
  readonly name?: string;
  readonly exact?: boolean;
};

export type TextTarget = {
  readonly kind: "text";
  readonly text: string;
  readonly exact?: boolean;
};

export type LabelTarget = {
  readonly kind: "label";
  readonly label: string;
  readonly exact?: boolean;
};

export type FilterTarget = {
  readonly kind: "filter";
  /** What to narrow. */
  readonly target: SemanticTarget;
  readonly hasText?: string;
  readonly hasNotText?: string;
};

export type FrameTarget = {
  readonly kind: "frame";
  /** A CSS selector for the iframe to look inside. */
  readonly selector: string;
  /** What to find inside it. */
  readonly target: SemanticTarget;
};

export type SemanticTarget =
  | RoleTarget
  | TextTarget
  | LabelTarget
  | FilterTarget
  | FrameTarget;

/** A locator that matched nothing on the page. */
export class LocatorNotFoundError extends Error {
  constructor(readonly target: SemanticTarget) {
    super(`Nothing matches ${describeTarget(target)}.`);
    this.name = "LocatorNotFoundError";
  }
}

/** A human sentence naming what a target looks for, for errors and the audit trail. */
export function describeTarget(target: SemanticTarget): string {
  switch (target.kind) {
    case "role":
      return target.name
        ? `the ${target.role} labelled "${target.name}"`
        : `a ${target.role}`;
    case "text":
      return target.exact
        ? `the text "${target.text}"`
        : `text containing "${target.text}"`;
    case "label":
      return target.exact
        ? `the field labelled "${target.label}"`
        : `a field labelled "${target.label}"`;
    case "filter":
      return `that ${describeTarget(target.target)}`;
    case "frame":
      return `inside the frame ${target.selector}`;
  }
}

/** Anything Playwright can search inside: the page, or a frame within it. */
type SearchContainer = Page | FrameLocator;

/** Exactness, only when the caller asked for it. */
function exactOf(exact: boolean | undefined): { exact: boolean } | {} {
  return exact === undefined ? {} : { exact };
}

/** A role Playwright's `getByRole` accepts, widened from a descriptor's string. */
type LocatorRole = Parameters<Page["getByRole"]>[0];

/** Turn one description into a Playwright locator on one container. */
export function buildLocator(
  container: SearchContainer,
  target: SemanticTarget,
): Locator {
  switch (target.kind) {
    case "role":
      return container.getByRole(target.role as LocatorRole, {
        name: target.name,
        ...exactOf(target.exact),
      });
    case "text":
      return container.getByText(target.text, exactOf(target.exact));
    case "label":
      return container.getByLabel(target.label, exactOf(target.exact));
    case "filter": {
      const base = buildLocator(container, target.target);
      const options: { hasText?: string; hasNotText?: string } = {};
      if (target.hasText !== undefined) options.hasText = target.hasText;
      if (target.hasNotText !== undefined)
        options.hasNotText = target.hasNotText;
      return base.filter(options);
    }
    case "frame":
      return buildInFrame(
        container.frameLocator(target.selector),
        target.target,
      );
  }
}

/** Build inside a frame; frames nest, so a frame target can name another frame. */
function buildInFrame(frame: FrameLocator, target: SemanticTarget): Locator {
  switch (target.kind) {
    case "role":
      return frame.getByRole(target.role as LocatorRole, {
        name: target.name,
        ...exactOf(target.exact),
      });
    case "text":
      return frame.getByText(target.text, exactOf(target.exact));
    case "label":
      return frame.getByLabel(target.label, exactOf(target.exact));
    case "filter": {
      const base = buildInFrame(frame, target.target);
      const options: { hasText?: string; hasNotText?: string } = {};
      if (target.hasText !== undefined) options.hasText = target.hasText;
      if (target.hasNotText !== undefined)
        options.hasNotText = target.hasNotText;
      return base.filter(options);
    }
    case "frame":
      return buildInFrame(frame.frameLocator(target.selector), target.target);
  }
}

/** Build the locator and refuse at once when it matches nothing. */
export async function locate(
  page: Page,
  target: SemanticTarget,
): Promise<Locator> {
  const locator = buildLocator(page, target);
  if ((await locator.count()) === 0) {
    throw new LocatorNotFoundError(target);
  }
  return locator;
}

/** Every interactive element on the page, as the accessibility tree describes it. */
export async function snapshotElements(
  page: Page,
): Promise<{ elements: SnapshotElement[]; truncated: boolean }> {
  const yaml = await page.ariaSnapshot({ mode: "ai" });
  return parseAriaSnapshot(yaml, await baseUrlOf(page));
}

async function baseUrlOf(page: Page): Promise<string | undefined> {
  return page.evaluate(() => document.baseURI).catch(() => undefined);
}

/** Page events a Bot needs to be told about, unwired with the returned cancel. */
export function observePage(
  page: Page,
  handlers: {
    readonly onNavigation?: (url: string) => void;
    readonly onDownload?: (download: unknown) => void;
    readonly onFileChooser?: (filechooser: FileChooser) => void;
  },
): { readonly cancel: () => void } {
  const removals: (() => void)[] = [];
  if (handlers.onNavigation) {
    const listener = (frame: Frame) => {
      if (frame === page.mainFrame()) handlers.onNavigation!(frame.url());
    };
    page.on("framenavigated", listener);
    removals.push(() => page.off("framenavigated", listener));
  }
  if (handlers.onDownload) {
    const listener = (download: unknown) => handlers.onDownload!(download);
    page.on("download", listener);
    removals.push(() => page.off("download", listener));
  }
  if (handlers.onFileChooser) {
    const listener = (filechooser: FileChooser) =>
      handlers.onFileChooser!(filechooser);
    page.on("filechooser", listener);
    removals.push(() => page.off("filechooser", listener));
  }
  return {
    cancel: () => {
      for (const remove of removals) remove();
    },
  };
}
