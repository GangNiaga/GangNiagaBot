import { expect, test } from "bun:test";
import {
  GENERATIVE_UI_DESIGN_SKILL,
  generativeUiDesignSkillFor,
} from "@/lib/copilot/generative-ui";

test("Departure Mono is only suggested for the GANGNIAGA tenant", () => {
  expect(generativeUiDesignSkillFor("gangniaga")).toContain(
    'font-family: "Departure Mono", ui-monospace, monospace. Body 14px/1.6.',
  );
  expect(generativeUiDesignSkillFor("openbot")).toBe(
    GENERATIVE_UI_DESIGN_SKILL,
  );
  expect(generativeUiDesignSkillFor("fintech")).not.toContain("Departure Mono");
});
