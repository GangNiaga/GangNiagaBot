/**
 * Connector Data API read-only registry (F82).
 *
 * Registers the 14 named provider families with their scoped read-only
 * operations, official public APIs, authorization models, scopes, pagination
 * and readiness. Read-only is enforced at execution: a tool is accepted only
 * when it is a registered read-only operation of a registered provider, so a
 * vendor annotation can never turn a write into a read. Per-provider
 * acceptance receipts record whether a provider accepted a read, and
 * unavailable states are tracked so callers degrade gracefully instead of
 * silently failing open.
 *
 * Source: Manus Studio report v2.1.5.0 ?7.4, docs/project/reference/manus-studio-v2.1.5/TOOL-INVENTORY.md
 * (Data APIs, MWF-01.6). 47 listed read-only operations across 14 named provider
 * families. Discovery evidence only — names are reported reference operations,
 * not authorization to invoke vendor APIs.
 */

export type DataApiReadiness = "available" | "unavailable" | "pending";

export interface DataApiProvider {
  /** Stable provider key, e.g. `figma`, `github`, `gmail`. */
  readonly key: string;
  /** Human-readable provider name. */
  readonly name: string;
  /** Official public API base (documentation anchor, not a call target here). */
  readonly officialApi: string;
  /** Authorization model contract. */
  readonly auth: "oauth2" | "pat" | "none";
  /** Scopes required for read access. */
  readonly scopes: readonly string[];
  /** Whether the provider supports paginated listings. */
  readonly paginated: boolean;
  /** Cursor/continuation semantics note, when the provider documents any. */
  readonly cursorSemantics: string | undefined;
  /** Scoped read-only tool names this registry maps for the provider. */
  readonly readTools: readonly string[];
  /** Current readiness. Unavailable exposes a conditional/unavailable state. */
  readonly readiness: DataApiReadiness;
  /** Reason when unavailable, undefined when available or pending. */
  readonly unavailableReason: string | undefined;
}

type MutableProvider = Omit<
  DataApiProvider,
  "readiness" | "unavailableReason"
> & {
  readiness: DataApiReadiness;
  unavailableReason: string | undefined;
};

/**
 * The 14 named provider families and their 47 read-only operations.
 *
 * Frozen so no caller can add, remove or rename a provider or operation
 * outside this module. Readiness starts `available` for every family; a
 * provider that cannot be reached or whose credentials are not configured is
 * flipped to `unavailable` through {@link setReadiness}, never silently.
 */
const PROVIDERS: MutableProvider[] = [
  {
    key: "figma",
    name: "Figma",
    officialApi: "https://www.figma.com/developers/api",
    auth: "oauth2",
    scopes: ["file_read"],
    paginated: true,
    cursorSemantics:
      "List endpoints return a `next_cursor` page token; page until the token is absent.",
    readTools: [
      "figma_list_team_folders",
      "figma_list_folder_files",
      "figma_get_file",
      "figma_get_nodes",
    ],
    readiness: "available",
    unavailableReason: undefined,
  },
  {
    key: "github",
    name: "GitHub",
    officialApi: "https://docs.github.com/en/rest",
    auth: "oauth2",
    scopes: ["repo", "read:discussion"],
    paginated: true,
    cursorSemantics:
      "Link-header pagination (`rel=next`); follow until no `next` link is present.",
    readTools: [
      "github_list_issues",
      "github_get_issue",
      "github_list_pull_requests",
      "github_get_pull_request",
    ],
    readiness: "available",
    unavailableReason: undefined,
  },
  {
    key: "gmail",
    name: "Gmail",
    officialApi: "https://developers.google.com/gmail/api",
    auth: "oauth2",
    scopes: ["https://www.googleapis.com/auth/gmail.readonly"],
    paginated: true,
    cursorSemantics:
      "Page tokens (`nextPageToken`) on `users.messages.list`; page until absent.",
    readTools: ["gmail_list_messages", "gmail_get_message"],
    readiness: "available",
    unavailableReason: undefined,
  },
  {
    key: "google-ads",
    name: "Google Ads",
    officialApi: "https://developers.google.com/google-ads/api",
    auth: "oauth2",
    scopes: ["https://www.googleapis.com/auth/adwords"],
    paginated: true,
    cursorSemantics:
      "GAQL search results are paged with `next_page_token`; repeat until absent.",
    readTools: [
      "google_ads_list_customers",
      "google_ads_list_campaigns",
      "google_ads_get_campaign",
      "google_ads_run_gaql_search",
      "google_ads_get_field_metadata",
    ],
    readiness: "available",
    unavailableReason: undefined,
  },
  {
    key: "google-calendar",
    name: "Google Calendar",
    officialApi: "https://developers.google.com/calendar/api",
    auth: "oauth2",
    scopes: ["https://www.googleapis.com/auth/calendar.readonly"],
    paginated: true,
    cursorSemantics:
      "Page tokens (`nextPageToken`) on calendar and event lists; page until absent.",
    readTools: [
      "google_calendar_list_calendars",
      "google_calendar_list_events",
      "google_calendar_get_event",
    ],
    readiness: "available",
    unavailableReason: undefined,
  },
  {
    key: "google-drive",
    name: "Google Drive",
    officialApi: "https://developers.google.com/drive/api",
    auth: "oauth2",
    scopes: ["https://www.googleapis.com/auth/drive.readonly"],
    paginated: true,
    cursorSemantics:
      "Page tokens (`nextPageToken`) and `startCursor`/`nextCursor` change tokens; page until absent.",
    readTools: [
      "google_drive_list_files",
      "google_drive_get_file",
      "google_drive_get_start_cursor",
      "google_drive_list_changes",
    ],
    readiness: "available",
    unavailableReason: undefined,
  },
  {
    key: "instagram",
    name: "Instagram",
    officialApi: "https://developers.facebook.com/docs/instagram",
    auth: "oauth2",
    scopes: ["instagram_basic", "instagram_content_publish"],
    paginated: true,
    cursorSemantics:
      "Edge pagination (`next` URL in `paging.cursors.after`); follow until absent.",
    readTools: [
      "instagram_get_account",
      "instagram_list_media",
      "instagram_get_media",
      "instagram_get_media_insights",
    ],
    readiness: "available",
    unavailableReason: undefined,
  },
  {
    key: "meta-creators",
    name: "Meta Creators",
    officialApi: "https://developers.facebook.com/docs/graph-api",
    auth: "oauth2",
    scopes: ["pages_read_engagement", "pages_show_list"],
    paginated: true,
    cursorSemantics:
      "Cursor-based pagination (`after`/`before`); page until no `next` link.",
    readTools: ["meta_creators_list_pages", "meta_creators_search"],
    readiness: "available",
    unavailableReason: undefined,
  },
  {
    key: "meta-marketing",
    name: "Meta Marketing",
    officialApi: "https://developers.facebook.com/docs/marketing-api",
    auth: "oauth2",
    scopes: ["ads_read"],
    paginated: true,
    cursorSemantics:
      "Cursor pagination (`after`/`before`) on ad account and campaign lists.",
    readTools: [
      "meta_ads_list_accounts",
      "meta_ads_list_campaigns",
      "meta_ads_get_campaign",
      "meta_ads_get_insights",
    ],
    readiness: "available",
    unavailableReason: undefined,
  },
  {
    key: "microsoft-calendar",
    name: "Microsoft Calendar",
    officialApi:
      "https://learn.microsoft.com/en-us/graph/api/resources/calendar",
    auth: "oauth2",
    scopes: ["Calendars.Read"],
    paginated: true,
    cursorSemantics:
      "OData `@odata.nextLink`; follow until the link is absent.",
    readTools: [
      "outlook_calendar_list_calendars",
      "outlook_calendar_list_events",
      "outlook_calendar_get_event",
    ],
    readiness: "available",
    unavailableReason: undefined,
  },
  {
    key: "microsoft-outlook",
    name: "Microsoft Outlook",
    officialApi:
      "https://learn.microsoft.com/en-us/graph/api/resources/mailapi-overview",
    auth: "oauth2",
    scopes: ["Mail.Read"],
    paginated: true,
    cursorSemantics:
      "OData `@odata.nextLink`; follow until the link is absent.",
    readTools: [
      "outlook_mail_list_messages",
      "outlook_mail_search_messages",
      "outlook_mail_get_message",
    ],
    readiness: "available",
    unavailableReason: undefined,
  },
  {
    key: "onedrive-business",
    name: "OneDrive Business",
    officialApi: "https://learn.microsoft.com/en-us/graph/api/resources/drive",
    auth: "oauth2",
    scopes: ["Files.Read.All"],
    paginated: true,
    cursorSemantics:
      "OData `@odata.nextLink`; `delta` query supports change tokens.",
    readTools: [
      "onedrive_business_list_drives",
      "onedrive_business_list_children",
      "onedrive_business_search",
      "onedrive_business_get_item",
    ],
    readiness: "available",
    unavailableReason: undefined,
  },
  {
    key: "onedrive-personal",
    name: "OneDrive Personal",
    officialApi: "https://learn.microsoft.com/en-us/graph/api/resources/drive",
    auth: "oauth2",
    scopes: ["Files.Read"],
    paginated: true,
    cursorSemantics:
      "OData `@odata.nextLink`; `delta` query supports change tokens.",
    readTools: [
      "onedrive_personal_list_children",
      "onedrive_personal_search",
      "onedrive_personal_get_item",
    ],
    readiness: "available",
    unavailableReason: undefined,
  },
  {
    key: "shopify",
    name: "Shopify",
    officialApi: "https://shopify.dev/docs/admin-api",
    auth: "oauth2",
    scopes: ["read_products"],
    paginated: true,
    cursorSemantics:
      "GraphQL cursor pagination (`pageInfo.hasNextPage`, `endCursor`).",
    readTools: ["shopify_list_products", "shopify_get_product"],
    readiness: "available",
    unavailableReason: undefined,
  },
] as const;

/** Read-only view of every registered provider family. */
export function listProviders(): readonly DataApiProvider[] {
  return PROVIDERS;
}

/** Look up one provider by key, or null when it is not registered. */
export function getProvider(key: string): DataApiProvider | null {
  const provider = PROVIDERS.find((p) => p.key === key);
  return provider ?? null;
}

/** The scoped read-only tool names for one provider, or null when unknown. */
export function getReadTools(key: string): readonly string[] | null {
  const provider = getProvider(key);
  return provider ? provider.readTools : null;
}

/** Whether a provider is currently available for reads. */
export function isAvailable(key: string): boolean {
  const provider = getProvider(key);
  return provider !== null && provider.readiness === "available";
}

/** Whether a tool name is a registered read-only operation of any provider. */
export function isReadOnlyTool(toolName: string): boolean {
  return PROVIDERS.some((provider) => provider.readTools.includes(toolName));
}

/**
 * Assert that a tool is a registered read-only operation.
 *
 * This is the read-only enforcement boundary: a tool that is not a registered
 * read-only operation is treated as a mutation and denied, no matter what
 * annotation a vendor or a caller attaches to it. Throws rather than returning
 * a boolean so a caller cannot accidentally proceed past a failed assertion.
 */
export function assertReadOnly(toolName: string): void {
  if (!isReadOnlyTool(toolName)) {
    throw new DataApiMutationDeniedError(toolName);
  }
}

/** Thrown when a call attempts a mutation through a non-registered tool. */
export class DataApiMutationDeniedError extends Error {
  readonly toolName: string;
  constructor(toolName: string) {
    super(
      `${toolName} is not a registered read-only data API operation. Mutations are denied through this registry regardless of any vendor annotation.`,
    );
    this.name = "DataApiMutationDeniedError";
    this.toolName = toolName;
  }
}

/**
 * A per-provider acceptance receipt: whether a provider accepted a read, and
 * when it was recorded. One receipt per recording call.
 */
export interface AcceptanceReceipt {
  readonly providerKey: string;
  /** Whether the provider accepted the read (true) or refused it (false). */
  readonly accepted: boolean;
  readonly recordedAt: Date;
}

/** Acceptance receipts recorded so far, most recent first. */
const acceptanceReceipts: AcceptanceReceipt[] = [];

/**
 * Record that a provider accepted or refused a read. Returns the receipt.
 * Unknown providers are refused and still recorded, so a caller cannot infer
 * provider existence from acceptance behavior alone.
 */
export function recordAcceptance(
  providerKey: string,
  accepted: boolean,
): AcceptanceReceipt {
  const provider = getProvider(providerKey);
  const receipt: AcceptanceReceipt = {
    providerKey,
    accepted: provider !== null ? accepted : false,
    recordedAt: new Date(),
  };
  acceptanceReceipts.push(receipt);
  return receipt;
}

/** All recorded acceptance receipts, most recent first. */
export function listAcceptanceReceipts(): readonly AcceptanceReceipt[] {
  return [...acceptanceReceipts].reverse();
}

/** Mark a provider's readiness, with an optional reason when unavailable. */
export function setReadiness(
  key: string,
  readiness: DataApiReadiness,
  reason?: string,
): void {
  const provider = PROVIDERS.find((p) => p.key === key);
  if (provider === undefined) return;
  provider.readiness = readiness;
  provider.unavailableReason =
    readiness === "unavailable" ? (reason ?? undefined) : undefined;
}

/** Reset every provider to available and clear receipts (tests only). */
export function resetForTests(): void {
  for (const provider of PROVIDERS) {
    provider.readiness = "available";
    provider.unavailableReason = undefined;
  }
  acceptanceReceipts.length = 0;
}

/** Total number of registered read-only operations across all providers. */
export function totalReadOperations(): number {
  return PROVIDERS.reduce((sum, p) => sum + p.readTools.length, 0);
}
