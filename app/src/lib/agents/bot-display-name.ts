import { gangCharacterCopy, gangCharacterFor } from "@/lib/gang-characters";
import { appConfig } from "@/lib/generated/application-config";

type NamedBot = { id: string; name: string; avatarSeed?: string | null };

/** Display-only branding. Identity, persisted names and access are unchanged.
 * A copied avatar seed cannot give a different Bot the canonical name.
 * Group transcripts may carry only the server-verified Bot ID, not its avatar seed.
 */
export function botDisplayCharacter(
  bot: NamedBot,
  tenant: string = appConfig.brand.tenantId,
) {
  if (
    tenant !== "gangniaga" ||
    (bot.avatarSeed != null && bot.id !== bot.avatarSeed)
  ) {
    return undefined;
  }
  return gangCharacterFor(bot.id);
}

export function botDisplayName(
  bot: NamedBot,
  tenant: string = appConfig.brand.tenantId,
) {
  return botDisplayCharacter(bot, tenant)?.name ?? bot.name;
}

export function botDisplayRole(
  bot: NamedBot & { title?: string },
  language: "bm" | "en",
) {
  const character = botDisplayCharacter(bot);
  return character ? gangCharacterCopy(character, language).role : bot.title;
}
