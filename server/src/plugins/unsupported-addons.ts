/**
 * Unsupported Windows add-ons assessed under F109 (MBS-01.4).
 *
 * The twelve add-ons named in the Manus Studio v2.1.5.0 report
 * (docs/project/reference/manus-studio-v2.1.5/RESEARCH.md ?7.6, "12 unsupported
 * Windows add-ons") are assessed here as outside this deployment's installed
 * Windows capability. The report is reference only: it is not proof of installed
 * functionality, and nothing in this module installs, calls, or collects data
 * from any of them.
 *
 * Each entry records the owner disposition required by F109 acceptance:
 * consent, geography, provider/license, privacy, risk and owner disposition.
 * Every entry is installed: false, automaticInstall: false,
 * sensitiveDataCollection: false and readinessClaim: null — no automatic
 * install, no sensitive data collection and no readiness claim.
 */

export type AddOnCategory = "health-fitness" | "finance-marketplace";

export type AddOnId =
  | "manus-google-health"
  | "manus-oura"
  | "manus-peloton"
  | "manus-polar"
  | "manus-trainingpeaks"
  | "manus-withings"
  | "manus-myfitnesspal"
  | "manus-cronometer"
  | "manus-clue"
  | "manus-plaid"
  | "manus-agents-payment"
  | "manus-carousell";

export type AddOnDisposition = {
  readonly id: AddOnId;
  readonly category: AddOnCategory;
  /** Always false: outside installed Windows capability. */
  readonly installed: false;
  /** Always false: no automatic install. */
  readonly automaticInstall: false;
  /** Always false: no sensitive data collection through this add-on. */
  readonly sensitiveDataCollection: false;
  /** Always null: no readiness claim is made. */
  readonly readinessClaim: null;
  /** Who consents and how consent is obtained. */
  readonly consent: string;
  /** Where data is processed or resides. */
  readonly geography: string;
  /** Provider and license terms governing the add-on. */
  readonly providerLicense: string;
  /** Privacy handling and data minimization. */
  readonly privacy: string;
  /** Risk assessment. */
  readonly risk: string;
  /** Owner decision and disposition. */
  readonly ownerDisposition: string;
};

function disposition(
  id: AddOnId,
  category: AddOnCategory,
  provider: string,
): AddOnDisposition {
  return {
    id,
    category,
    installed: false,
    automaticInstall: false,
    sensitiveDataCollection: false,
    readinessClaim: null,
    consent:
      "No consent flow exists in this deployment. Linking this provider account would require explicit, revocable user consent before any provider data is accessed.",
    geography:
      "Not deployed; no data residency or processing location is established by this add-on. Report reference only — not independently verified.",
    providerLicense: `Provider: ${provider} (inferred from add-on id). License and commercial terms not reviewed; per LICENSE-REVIEW.md a provider/license review is required before any implementation or exclusion decision is finalized.`,
    privacy:
      "No personal data is collected by this deployment for this add-on. Sensitive data collection is explicitly out of scope.",
    risk:
      category === "health-fitness"
        ? "Health connector handling potentially sensitive personal health data; additional privacy/security review and owner approval required before anything is collected (LICENSE-REVIEW.md). Classified unsupported pending review."
        : "Finance/marketplace connector handling potentially sensitive payment or transaction data; additional privacy/security review and owner approval required before anything is collected (LICENSE-REVIEW.md). Classified unsupported pending review.",
    ownerDisposition:
      "Excluded from installed Windows capability. Not auto-installed. No readiness claim is made. Revisit only after owner disposition, provider/license review and an acceptance receipt.",
  };
}

/** The twelve assessed add-ons, in registry order. */
export const UNSUPPORTED_WINDOWS_ADD_ONS: readonly AddOnDisposition[] = [
  disposition("manus-google-health", "health-fitness", "Google Health"),
  disposition("manus-oura", "health-fitness", "Oura"),
  disposition("manus-peloton", "health-fitness", "Peloton"),
  disposition("manus-polar", "health-fitness", "Polar"),
  disposition("manus-trainingpeaks", "health-fitness", "TrainingPeaks"),
  disposition("manus-withings", "health-fitness", "Withings"),
  disposition("manus-myfitnesspal", "health-fitness", "MyFitnessPal"),
  disposition("manus-cronometer", "health-fitness", "Cronometer"),
  disposition("manus-clue", "health-fitness", "Clue"),
  disposition("manus-plaid", "finance-marketplace", "Plaid"),
  disposition("manus-agents-payment", "finance-marketplace", "payment agent"),
  disposition("manus-carousell", "finance-marketplace", "Carousell"),
];

/** Every assessed add-on id, in registry order. */
export const UNSUPPORTED_WINDOWS_ADD_ON_IDS: readonly AddOnId[] =
  UNSUPPORTED_WINDOWS_ADD_ONS.map((entry) => entry.id);

/** Every assessed add-on id, in registry order. */
export function unsupportedAddOnIds(): readonly AddOnId[] {
  return UNSUPPORTED_WINDOWS_ADD_ON_IDS;
}

/** Add-ons grouped by category. */
export function addOnsByCategory(
  category: AddOnCategory,
): readonly AddOnDisposition[] {
  return UNSUPPORTED_WINDOWS_ADD_ONS.filter(
    (entry) => entry.category === category,
  );
}

/** Whether the id is one of the twelve assessed-unsupported add-ons. */
export function isUnsupportedWindowsAddOn(id: string): id is AddOnId {
  return UNSUPPORTED_WINDOWS_ADD_ON_IDS.includes(id as AddOnId);
}

/** The disposition for an id, or null where it is not an assessed add-on. */
export function addOnDisposition(id: string): AddOnDisposition | null {
  return UNSUPPORTED_WINDOWS_ADD_ONS.find((entry) => entry.id === id) ?? null;
}

/** Raised when a caller attempts to auto-install an assessed-unsupported add-on. */
export class UnsupportedAddOnError extends Error {
  constructor(readonly disposition: AddOnDisposition) {
    super(
      `${disposition.id} is assessed as outside installed Windows capability: ${disposition.ownerDisposition}`,
    );
    this.name = "UnsupportedAddOnError";
  }
}

/** Throws when a caller attempts to auto-install an assessed-unsupported add-on. */
export function assertNoAutomaticInstall(id: string): void {
  const disposition = addOnDisposition(id);
  if (disposition !== null) {
    throw new UnsupportedAddOnError(disposition);
  }
}
