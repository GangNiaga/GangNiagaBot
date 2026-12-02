import Avatar from "boring-avatars";
import { useBotLook } from "@/components/agents/bot-look";
import { BotOrb } from "@/components/agents/bot-orb";
import { appConfig } from "@/lib/generated/application-config";
import { gangCharacterFor } from "@/lib/gang-characters";

/** A Bot's avatar: its orb, or its face in a skin that has not opted in to orbs. */
export function AbstractAvatar({
  name,
  seed,
  size = 40,
}: {
  name: string;
  seed: string;
  size?: number;
}) {
  if (useBotLook() === "orb") {
    return <BotOrb name={name} seed={seed} size={size} />;
  }

  const character =
    appConfig.brand.tenantId === "gangniaga"
      ? gangCharacterFor(seed)
      : undefined;
  if (character) {
    return (
      <span
        role="img"
        aria-label={name}
        className="inline-flex shrink-0 overflow-hidden border border-border"
        data-niaga-character={character.id}
        style={{ width: size, height: size }}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 36 36"
          width={size}
          height={size}
          style={{ imageRendering: "pixelated" }}
        >
          <image href={character.portrait} width="36" height="36" />
        </svg>
      </span>
    );
  }
  return (
    <span
      role="img"
      aria-label={name}
      className="inline-flex shrink-0 overflow-hidden rounded-full"
      style={{ height: size, width: size }}
    >
      {/* The drawing carries its own role; hidden so the coworker is announced once, by name. */}
      <span aria-hidden="true" className="contents">
        <Avatar name={seed} size={size} />
      </span>
    </span>
  );
}
