import { expect, test } from "bun:test";
import { botDisplayName } from "@/lib/agents/bot-display-name";
import { gangCharacterCopy, THE_GANG } from "@/lib/gang-characters";
import { resolveLivingStatus } from "@/lib/living-agent-state";

test("six deployment identities get the same canonical name in both languages", () => {
  expect(THE_GANG.map((character) => character.name)).toEqual([
    "THE BOSS",
    "THE OPERATOR",
    "THE BROKER",
    "THE ENGINEER",
    "THE ARCHIVIST",
    "THE RUNNER",
  ]);
  for (const character of THE_GANG) {
    const stored = {
      id: character.seed,
      avatarSeed: character.seed,
      name: "Legacy profile name",
    };
    expect(botDisplayName(stored, "gangniaga")).toBe(character.name);
    expect(
      botDisplayName({ id: stored.id, name: stored.name }, "gangniaga"),
    ).toBe(character.name);
    expect(stored.name).toBe("Legacy profile name");
    const english = gangCharacterCopy(character, "en");
    const malay = gangCharacterCopy(character, "bm");
    expect(english.role).not.toBe(malay.role);
    expect(english.description).not.toBe(malay.description);
  }
});

test("a duplicated avatar, nonmatching seed, unmatched role or tenant keeps the stored name", () => {
  expect(
    botDisplayName(
      { id: "agent_new", avatarSeed: "general-assistant", name: "My Bot" },
      "gangniaga",
    ),
  ).toBe("My Bot");
  expect(
    botDisplayName(
      {
        id: "general-assistant",
        avatarSeed: "agent_new",
        name: "Changed profile",
      },
      "gangniaga",
    ),
  ).toBe("Changed profile");
  expect(
    botDisplayName(
      { id: "risk-analyst", avatarSeed: "risk-analyst", name: "Risk Analyst" },
      "gangniaga",
    ),
  ).toBe("Risk Analyst");
  expect(
    botDisplayName(
      { id: "general-assistant", name: "Personal Assistant" },
      "other",
    ),
  ).toBe("Personal Assistant");
});

test("localization changes activity words without changing the underlying phase or confidence", () => {
  expect(resolveLivingStatus({ fresh: false, language: "en" })).toMatchObject({
    phase: "unknown",
    label: "Status unavailable",
  });
  expect(resolveLivingStatus({ fresh: false, language: "bm" })).toMatchObject({
    phase: "unknown",
    label: "Status tidak tersedia",
  });
});
