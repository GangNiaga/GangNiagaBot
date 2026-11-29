import { afterAll, afterEach, beforeAll, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type Slide, SlideDeck } from "@/components/studio/studio-slides";

const originalFetch = globalThis.fetch;

const slides: Slide[] = [
  {
    id: "s1",
    title: "Opening",
    body: "Welcome to the presentation.",
    notes: "Speaker notes for opening.",
  },
  {
    id: "s2",
    title: "Body",
    body: "Key content goes here.",
    notes: "Speaker notes for body.",
  },
  {
    id: "s3",
    title: "Closing",
    body: "Thank you.",
    notes: "Speaker notes for closing.",
  },
];

beforeAll(() => GlobalRegistrator.register());
afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
});
afterAll(() => GlobalRegistrator.unregister());

function hasText(view: ReturnType<typeof render>, text: string): boolean {
  try {
    view.getByText(text);
    return true;
  } catch {
    return false;
  }
}

function hasNoText(view: ReturnType<typeof render>, text: string): boolean {
  try {
    view.getByText(text);
    return false;
  } catch {
    return true;
  }
}

test("renders the deck title, first slide, and slide counter", () => {
  const view = render(<SlideDeck title="Q3 Review" slides={slides} />);

  expect(hasText(view, "Q3 Review")).toBe(true);
  expect(hasText(view, "Opening")).toBe(true);
  expect(hasText(view, "Welcome to the presentation.")).toBe(true);
  expect(hasText(view, "1 / 3")).toBe(true);
});

test("navigates between slides with previous and next buttons", () => {
  const view = render(<SlideDeck title="Q3 Review" slides={slides} />);

  expect(hasText(view, "Opening")).toBe(true);
  expect(hasNoText(view, "Body")).toBe(true);

  fireEvent.click(view.getByRole("button", { name: "Next slide" }));
  expect(hasText(view, "Body")).toBe(true);
  expect(hasText(view, "2 / 3")).toBe(true);

  fireEvent.click(view.getByRole("button", { name: "Previous slide" }));
  expect(hasText(view, "Opening")).toBe(true);
  expect(hasText(view, "1 / 3")).toBe(true);
});

test("disables previous on first slide and next on last slide", () => {
  const view = render(<SlideDeck title="Q3 Review" slides={slides} />);

  const prev = view.getByRole("button", { name: "Previous slide" });
  const next = view.getByRole("button", { name: "Next slide" });
  expect(prev.hasAttribute("disabled")).toBe(true);
  expect(next.hasAttribute("disabled")).toBe(false);

  fireEvent.click(next);
  fireEvent.click(next);

  const nextAgain = view.getByRole("button", { name: "Next slide" });
  expect(nextAgain.hasAttribute("disabled")).toBe(true);
});

test("toggles presenter view showing speaker notes", () => {
  const view = render(<SlideDeck title="Q3 Review" slides={slides} />);

  expect(hasNoText(view, "Speaker notes for opening.")).toBe(true);

  fireEvent.click(view.getByRole("button", { name: "Enter presenter view" }));
  expect(hasText(view, "Speaker notes for opening.")).toBe(true);
  expect(hasText(view, "Q3 Review — Presenter View")).toBe(true);

  fireEvent.click(view.getByRole("button", { name: "Exit presenter view" }));
  expect(hasNoText(view, "Speaker notes for opening.")).toBe(true);
});

test("shows speaker notes for the current slide in presenter view", () => {
  const view = render(<SlideDeck title="Q3 Review" slides={slides} />);

  fireEvent.click(view.getByRole("button", { name: "Enter presenter view" }));
  expect(hasText(view, "Speaker notes for opening.")).toBe(true);

  fireEvent.click(view.getByRole("button", { name: "Next slide" }));
  expect(hasText(view, "Speaker notes for body.")).toBe(true);
  expect(hasNoText(view, "Speaker notes for opening.")).toBe(true);
});

test("handles an empty deck gracefully", () => {
  const view = render(<SlideDeck title="Empty" slides={[]} />);

  expect(hasText(view, "No slides in deck.")).toBe(true);
  const prev = view.getByRole("button", { name: "Previous slide" });
  const next = view.getByRole("button", { name: "Next slide" });
  expect(prev.hasAttribute("disabled")).toBe(true);
  expect(next.hasAttribute("disabled")).toBe(true);
});

test("clamps long slide body text for overflow", () => {
  const longBody = Array.from({ length: 500 }, () => "A").join(" ");
  const view = render(
    <SlideDeck
      title="Overflow"
      slides={[{ id: "s1", title: "Tight", body: longBody }]}
    />,
  );

  const body = view.getByText(longBody);
  expect(body).toBeTruthy();
  expect(body.classList.contains("line-clamp-4")).toBe(true);
  expect(body.classList.contains("overflow-hidden")).toBe(true);
});

test("exposes accessible reading order for slide, heading, body and notes", () => {
  const view = render(<SlideDeck title="Q3 Review" slides={slides} />);

  const slideRegion = view.getByRole("region", { name: /Slide 1: Opening/ });
  expect(slideRegion).toBeTruthy();
  expect(slideRegion.getAttribute("aria-roledescription")).toBe("slide");

  expect(view.getByRole("heading", { name: "Opening" })).toBeTruthy();
  expect(view.getByText("Welcome to the presentation.")).toBeTruthy();

  fireEvent.click(view.getByRole("button", { name: "Enter presenter view" }));
  expect(view.getByRole("region", { name: "Speaker notes" })).toBeTruthy();
  expect(view.getByText("Speaker notes for opening.")).toBeTruthy();
});

test("export sends slide data to the server and decodes PPTX bytes", async () => {
  const onExport = mock(async (_bytes: Uint8Array) => {});
  const deckBytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
  const base64 = btoa(String.fromCharCode(...deckBytes));
  let resolveFetch!: (res: Response) => void;
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  globalThis.fetch = Object.assign(
    (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), init });
      return new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      });
    },
    originalFetch,
  );

  const view = render(
    <SlideDeck title="Q3 Review" slides={slides} onExport={onExport} />,
  );

  fireEvent.click(view.getByRole("button", { name: "Export to PPTX" }));
  expect(view.getByRole("button", { name: "Exporting…" })).toBeTruthy();

  resolveFetch(
    Response.json({
      artifactId: "art-1",
      name: "Q3 Review.pptx",
      bytesBase64: base64,
    }),
  );

  await waitFor(() => expect(onExport).toHaveBeenCalledWith(deckBytes));
  expect(calls).toHaveLength(1);
  expect(calls[0]?.url).toBe("/api/library/slides/export");
  expect(calls[0]?.init?.method).toBe("POST");
  const body = JSON.parse(String(calls[0]?.init?.body)) as {
    title: string;
    slides: Slide[];
  };
  expect(body.title).toBe("Q3 Review");
  expect(body.slides).toHaveLength(3);
});

test("export surfaces error without crashing", async () => {
  const onExport = mock(async (_bytes: Uint8Array) => {});
  globalThis.fetch = Object.assign(
    async () =>
      new Response(JSON.stringify({ error: "boom" }), { status: 500 }),
    originalFetch,
  );

  const view = render(
    <SlideDeck title="Q3 Review" slides={slides} onExport={onExport} />,
  );

  fireEvent.click(view.getByRole("button", { name: "Export to PPTX" }));

  const alert = await view.findByRole("alert");
  expect(alert.textContent).toContain("Failed to export slide deck.");
  expect(onExport).not.toHaveBeenCalled();
});

test("attaches exported deck to a library folder", async () => {
  const onAttachToLibrary = mock(
    async (_input: {
      folderId: string;
      artifactId: string;
      name: string;
    }) => {},
  );
  const deckBytes = new Uint8Array([0x50, 0x4b]);
  const base64 = btoa(String.fromCharCode(...deckBytes));
  globalThis.fetch = Object.assign(
    async () =>
      Response.json({
        artifactId: "art-2",
        name: "deck.pptx",
        bytesBase64: base64,
      }),
    originalFetch,
  );

  const view = render(
    <SlideDeck
      title="Q3 Review"
      slides={slides}
      onExport={mock(async () => {})}
      onAttachToLibrary={onAttachToLibrary}
      folders={[
        { id: "f1", name: "Slides" },
        { id: "f2", name: "Work" },
      ]}
    />,
  );

  fireEvent.click(view.getByRole("button", { name: "Export to PPTX" }));
  await view.findByText("Attach to Library");

  fireEvent.click(view.getByRole("button", { name: "Slides" }));
  fireEvent.click(view.getByRole("button", { name: "Attach to library" }));

  await waitFor(() =>
    expect(onAttachToLibrary).toHaveBeenCalledWith({
      folderId: "f1",
      artifactId: "art-2",
      name: "deck.pptx",
    }),
  );
  expect(view.getByText("Attached to library.")).toBeTruthy();
});

test("arrange callbacks fire for add, delete, move up and move down", () => {
  const onAddSlide = mock(() => {});
  const onDeleteSlide = mock((_id: string) => {});
  const onMoveSlide = mock((_id: string, _dir: "up" | "down") => {});
  const view = render(
    <SlideDeck
      title="Arrange"
      slides={slides}
      onAddSlide={onAddSlide}
      onDeleteSlide={onDeleteSlide}
      onMoveSlide={onMoveSlide}
    />,
  );

  fireEvent.click(view.getByRole("button", { name: "Add slide" }));
  expect(onAddSlide).toHaveBeenCalledTimes(1);

  fireEvent.click(view.getByRole("button", { name: "Next slide" }));
  fireEvent.click(view.getByRole("button", { name: "Move slide down" }));
  expect(onMoveSlide).toHaveBeenCalledWith("s2", "down");

  fireEvent.click(view.getByRole("button", { name: "Move slide up" }));
  expect(onMoveSlide).toHaveBeenCalledWith("s2", "up");

  fireEvent.click(view.getByRole("button", { name: "Delete slide" }));
  expect(onDeleteSlide).toHaveBeenCalledWith("s2");
});

test("template init buttons call onInitTemplate", () => {
  const onInitTemplate = mock((_kind: "blank" | "title-content") => {});
  const view = render(
    <SlideDeck title="New" slides={[]} onInitTemplate={onInitTemplate} />,
  );

  fireEvent.click(view.getByRole("button", { name: "Init blank deck" }));
  expect(onInitTemplate).toHaveBeenCalledWith("blank");

  fireEvent.click(
    view.getByRole("button", { name: "Init title and content deck" }),
  );
  expect(onInitTemplate).toHaveBeenCalledWith("title-content");
});

test("renders the slide image with alt text", () => {
  const view = render(
    <SlideDeck
      title="With image"
      slides={[
        {
          id: "s1",
          title: "Product",
          body: "See the chart.",
          imageUrl: "https://example.com/chart.png",
        },
      ]}
    />,
  );

  const image = view.getByRole("img", { name: "Product" });
  expect(image).toBeTruthy();
  expect(image.getAttribute("src")).toBe("https://example.com/chart.png");
  expect(image.getAttribute("alt")).toBe("Product");
});

test("editing a slide calls onUpdateSlide for title, body, notes and image URL", async () => {
  const onUpdateSlide = mock(async (_id: string, _patch: Partial<Slide>) => {});
  const user = userEvent.setup({ document });
  const view = render(
    <SlideDeck
      title="Editable"
      slides={[
        {
          id: "s1",
          title: "Opening",
          body: "Body.",
          notes: "Notes.",
          imageUrl: "",
        },
      ]}
      onUpdateSlide={onUpdateSlide}
    />,
  );

  fireEvent.click(view.getByRole("button", { name: "Edit slide" }));

  await user.clear(view.getByLabelText("Slide title"));
  await user.type(view.getByLabelText("Slide title"), "Revised title");
  expect(onUpdateSlide).toHaveBeenCalledWith("s1", {
    title: "Revised title",
  });

  await user.clear(view.getByLabelText("Slide body"));
  await user.type(view.getByLabelText("Slide body"), "Revised body.");
  expect(onUpdateSlide).toHaveBeenCalledWith("s1", { body: "Revised body." });

  await user.clear(view.getByLabelText("Slide speaker notes"));
  await user.type(view.getByLabelText("Slide speaker notes"), "Revised notes.");
  expect(onUpdateSlide).toHaveBeenCalledWith("s1", { notes: "Revised notes." });

  await user.clear(view.getByLabelText("Slide image URL"));
  await user.type(
    view.getByLabelText("Slide image URL"),
    "https://example.com/img.png",
  );
  expect(onUpdateSlide).toHaveBeenCalledWith("s1", {
    imageUrl: "https://example.com/img.png",
  });
});

test("attach to library shows an error when the attach call fails", async () => {
  const onAttachToLibrary = mock(async () => {
    throw new Error("attach store degraded");
  });
  const deckBytes = new Uint8Array([0x50, 0x4b]);
  const base64 = btoa(String.fromCharCode(...deckBytes));
  globalThis.fetch = Object.assign(
    async () =>
      Response.json({
        artifactId: "art-3",
        name: "deck.pptx",
        bytesBase64: base64,
      }),
    originalFetch,
  );

  const view = render(
    <SlideDeck
      title="Q3 Review"
      slides={slides}
      onExport={mock(async () => {})}
      onAttachToLibrary={onAttachToLibrary}
      folders={[{ id: "f1", name: "Slides" }]}
    />,
  );

  fireEvent.click(view.getByRole("button", { name: "Export to PPTX" }));
  await view.findByText("Attach to Library");

  fireEvent.click(view.getByRole("button", { name: "Slides" }));
  fireEvent.click(view.getByRole("button", { name: "Attach to library" }));

  await waitFor(() =>
    expect(view.getByRole("alert").textContent).toContain(
      "Failed to attach to library. Try again.",
    ),
  );
});
