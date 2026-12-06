import type { AdminCopy } from "@/lib/admin-copy";
import { RULE_TEMPLATES, ruleLabel } from "@/lib/boundaries/rules";
import type { ActionPolicy, RuleLabel } from "@/lib/computers/queries";

const templatesBm: Readonly<
  Record<string, { name: string; description: string; cost: string }>
> = {
  "Never submit a form": {
    name: "Jangan hantar borang",
    description:
      "Sekat Bot daripada menekan butang hantar atau Enter ketika menaip.",
    cost: "Ini juga menyekat Enter atau Space di tempat lain. Enter dalam mana-mana medan boleh menghantar borang.",
  },
  "Never type into a password field": {
    name: "Jangan taip dalam medan kata laluan",
    description: "Sekat Bot daripada menaip dalam medan berlabel kata laluan.",
    cost: "Medan kata laluan dengan label lain tidak diliputi. Peraturan ini memadankan label.",
  },
  "Stay off social media": {
    name: "Jangan buka media sosial",
    description: "Sekat Bot daripada membuka Facebook atau X.",
    cost: "Hanya dua laman ini. Pautan dari laman lain yang mengalihkan Bot ke sana masih dibenarkan.",
  },
};

export function ruleTemplateName(label: RuleLabel, t: AdminCopy): string {
  return t(label.name, templatesBm[label.name]?.name ?? label.name);
}
export function ruleTemplateDescription(
  label: RuleLabel,
  t: AdminCopy,
): string {
  return t(
    label.description,
    templatesBm[label.name]?.description ?? label.description,
  );
}
export function ruleTemplateCost(
  label: RuleLabel & { cost: string },
  t: AdminCopy,
): string {
  return t(label.cost, templatesBm[label.name]?.cost ?? label.cost);
}

/** User-provided names and descriptions are data, not translatable UI copy. */
export function ruleDisplayLabel(
  policy: ActionPolicy,
  rule: string,
  t: AdminCopy,
): RuleLabel {
  const saved = policy.labels?.[rule];
  // An exact builtin label for its matching CEL is still product copy. Different metadata is
  // owner-supplied data and is shown verbatim, even if the expression matches a template.
  if (saved) {
    const builtin = RULE_TEMPLATES.find(
      (template) =>
        (template.rule === rule || template.formerRules?.includes(rule)) &&
        template.name === saved.name &&
        template.description === saved.description,
    );
    if (!builtin) return saved;
  }
  const label = ruleLabel(policy, rule);
  return {
    name:
      label.name === "Custom rule"
        ? t("Custom rule", "Peraturan tersuai")
        : ruleTemplateName(label, t),
    description: ruleTemplateDescription(label, t),
  };
}

const attributeMeaningsBm: Readonly<Record<string, string>> = {
  "tool.name":
    "Tindakan, seperti computer_click, computer_type atau computer_key.",
  intent: "Tujuan tindakan: activate, type atau navigate.",
  "bot.id": "Bot yang mengambil tindakan.",
  "actor.id": "Orang yang diwakili oleh Bot.",
  "initiator.kind":
    "Punca pelaksanaan: person, routine atau handoff. Rutin berjadual bertindak bagi pihak pemiliknya, jadi actor.id sahaja tidak memadai.",
  "page.url, page.host": "Halaman yang sedang dibuka oleh Bot.",
  "element.name, element.role":
    "Butang, pautan atau medan yang diklik atau ditaip.",
  key: "Kekunci yang ditekan, seperti Enter.",
  file: "Fail yang sedang dibaca atau ditulis.",
  command: "Arahan yang sedang dijalankan.",
  "mcp.server, mcp.tool, mcp.effect":
    "Untuk alat aplikasi disambungkan: aplikasi, alat dan operasi baca atau tulis.",
};

export function ruleAttributeMeaning(
  attribute: { name: string; meaning: string },
  t: AdminCopy,
): string {
  return t(
    attribute.meaning,
    attributeMeaningsBm[attribute.name] ?? attribute.meaning,
  );
}
