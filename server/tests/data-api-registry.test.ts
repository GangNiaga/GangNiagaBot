import { afterEach, describe, expect, test } from "bun:test";
import {
  assertReadOnly,
  DataApiMutationDeniedError,
  getProvider,
  getReadTools,
  isAvailable,
  isReadOnlyTool,
  listAcceptanceReceipts,
  listProviders,
  recordAcceptance,
  resetForTests,
  setReadiness,
  totalReadOperations,
} from "../src/automation/data-api-registry";

const EXPECTED_PROVIDERS: Array<{
  key: string;
  name: string;
  toolCount: number;
}> = [
  { key: "figma", name: "Figma", toolCount: 4 },
  { key: "github", name: "GitHub", toolCount: 4 },
  { key: "gmail", name: "Gmail", toolCount: 2 },
  { key: "google-ads", name: "Google Ads", toolCount: 5 },
  { key: "google-calendar", name: "Google Calendar", toolCount: 3 },
  { key: "google-drive", name: "Google Drive", toolCount: 4 },
  { key: "instagram", name: "Instagram", toolCount: 4 },
  { key: "meta-creators", name: "Meta Creators", toolCount: 2 },
  { key: "meta-marketing", name: "Meta Marketing", toolCount: 4 },
  { key: "microsoft-calendar", name: "Microsoft Calendar", toolCount: 3 },
  { key: "microsoft-outlook", name: "Microsoft Outlook", toolCount: 3 },
  { key: "onedrive-business", name: "OneDrive Business", toolCount: 4 },
  { key: "onedrive-personal", name: "OneDrive Personal", toolCount: 3 },
  { key: "shopify", name: "Shopify", toolCount: 2 },
];

const EXPECTED_READ_TOOLS: Record<string, readonly string[]> = {
  figma: [
    "figma_list_team_folders",
    "figma_list_folder_files",
    "figma_get_file",
    "figma_get_nodes",
  ],
  github: [
    "github_list_issues",
    "github_get_issue",
    "github_list_pull_requests",
    "github_get_pull_request",
  ],
  gmail: ["gmail_list_messages", "gmail_get_message"],
  "google-ads": [
    "google_ads_list_customers",
    "google_ads_list_campaigns",
    "google_ads_get_campaign",
    "google_ads_run_gaql_search",
    "google_ads_get_field_metadata",
  ],
  "google-calendar": [
    "google_calendar_list_calendars",
    "google_calendar_list_events",
    "google_calendar_get_event",
  ],
  "google-drive": [
    "google_drive_list_files",
    "google_drive_get_file",
    "google_drive_get_start_cursor",
    "google_drive_list_changes",
  ],
  instagram: [
    "instagram_get_account",
    "instagram_list_media",
    "instagram_get_media",
    "instagram_get_media_insights",
  ],
  "meta-creators": ["meta_creators_list_pages", "meta_creators_search"],
  "meta-marketing": [
    "meta_ads_list_accounts",
    "meta_ads_list_campaigns",
    "meta_ads_get_campaign",
    "meta_ads_get_insights",
  ],
  "microsoft-calendar": [
    "outlook_calendar_list_calendars",
    "outlook_calendar_list_events",
    "outlook_calendar_get_event",
  ],
  "microsoft-outlook": [
    "outlook_mail_list_messages",
    "outlook_mail_search_messages",
    "outlook_mail_get_message",
  ],
  "onedrive-business": [
    "onedrive_business_list_drives",
    "onedrive_business_list_children",
    "onedrive_business_search",
    "onedrive_business_get_item",
  ],
  "onedrive-personal": [
    "onedrive_personal_list_children",
    "onedrive_personal_search",
    "onedrive_personal_get_item",
  ],
  shopify: ["shopify_list_products", "shopify_get_product"],
};

const ALL_READ_TOOLS = Object.values(EXPECTED_READ_TOOLS).flat();

afterEach(() => {
  resetForTests();
});

describe("F82 Connector Data API read-only registry", () => {
  test("registers all 14 provider families", () => {
    const providers = listProviders();
    expect(providers).toHaveLength(EXPECTED_PROVIDERS.length);
    for (const expected of EXPECTED_PROVIDERS) {
      const provider = getProvider(expected.key);
      expect(provider).not.toBeNull();
      if (provider === null)
        throw new Error(`missing provider ${expected.key}`);
      expect(provider.name).toBe(expected.name);
      expect(provider.readTools).toHaveLength(expected.toolCount);
      expect(provider.readiness).toBe("available");
      expect(provider.unavailableReason).toBeUndefined();
    }
  });

  test("lists exactly 47 read-only operations across the 14 families", () => {
    expect(totalReadOperations()).toBe(47);
    const tools = new Set<string>();
    for (const provider of listProviders()) {
      for (const tool of provider.readTools) {
        tools.add(tool);
      }
    }
    expect(tools.size).toBe(47);
  });

  test("every registered tool is read-only and scoped to one provider", () => {
    for (const [key, tools] of Object.entries(EXPECTED_READ_TOOLS)) {
      const provider = getProvider(key);
      expect(provider).not.toBeNull();
      if (provider === null) throw new Error(`missing provider ${key}`);
      expect(provider.readTools).toEqual(tools);
      for (const tool of tools) {
        expect(isReadOnlyTool(tool)).toBe(true);
        expect(getReadTools(key)).toContain(tool);
      }
    }
  });

  test("getReadTools returns null for an unknown provider", () => {
    expect(getReadTools("no-such-provider")).toBeNull();
    expect(getProvider("no-such-provider")).toBeNull();
  });

  test("isAvailable is true for every provider by default", () => {
    for (const provider of listProviders()) {
      expect(isAvailable(provider.key)).toBe(true);
    }
  });

  test("isReadOnlyTool is false for mutations and unknown names", () => {
    expect(isReadOnlyTool("github_delete_repository")).toBe(false);
    expect(isReadOnlyTool("gmail_send_message")).toBe(false);
    expect(isReadOnlyTool("shopify_create_order")).toBe(false);
    expect(isReadOnlyTool("figma_update_file")).toBe(false);
    expect(isReadOnlyTool("")).toBe(false);
    expect(isReadOnlyTool("not_a_tool")).toBe(false);
  });

  test("assertReadOnly accepts registered read-only tools", () => {
    for (const tool of ALL_READ_TOOLS) {
      expect(() => assertReadOnly(tool)).not.toThrow();
    }
  });

  test("assertReadOnly denies mutation despite any annotation", () => {
    const mutations = [
      "github_delete_repository",
      "github_create_issue",
      "gmail_send_message",
      "gmail_delete_message",
      "shopify_create_order",
      "shopify_update_product",
      "figma_update_file",
      "onedrive_business_upload_file",
      "google_calendar_create_event",
      "meta_ads_create_campaign",
    ];
    for (const tool of mutations) {
      try {
        assertReadOnly(tool);
        throw new Error(`expected denial for ${tool}`);
      } catch (error) {
        expect(error).toBeInstanceOf(DataApiMutationDeniedError);
        if (error instanceof DataApiMutationDeniedError) {
          expect(error.toolName).toBe(tool);
          expect(error.message).toContain("not a registered read-only");
        }
      }
    }
  });

  test("recordAcceptance records a receipt per call, most recent first", () => {
    const first = recordAcceptance("github", true);
    const second = recordAcceptance("gmail", false);

    expect(first.providerKey).toBe("github");
    expect(first.accepted).toBe(true);
    expect(first.recordedAt).toBeInstanceOf(Date);
    expect(second.providerKey).toBe("gmail");
    expect(second.accepted).toBe(false);

    const receipts = listAcceptanceReceipts();
    expect(receipts).toHaveLength(2);
    expect(receipts[0]).toBe(second);
    expect(receipts[1]).toBe(first);
  });

  test("recordAcceptance refuses unknown providers and still records", () => {
    const receipt = recordAcceptance("no-such-provider", true);
    expect(receipt.providerKey).toBe("no-such-provider");
    expect(receipt.accepted).toBe(false);

    const receipts = listAcceptanceReceipts();
    expect(receipts).toHaveLength(1);
    expect(receipts[0].accepted).toBe(false);
  });

  test("setReadiness marks a provider unavailable and hides it from reads", () => {
    expect(isAvailable("shopify")).toBe(true);
    setReadiness("shopify", "unavailable", "OAuth client not configured");
    expect(isAvailable("shopify")).toBe(false);

    const provider = getProvider("shopify");
    expect(provider).not.toBeNull();
    if (provider === null) throw new Error("missing shopify");
    expect(provider.readiness).toBe("unavailable");
    expect(provider.unavailableReason).toBe("OAuth client not configured");

    // Other providers are unaffected.
    expect(isAvailable("github")).toBe(true);
  });

  test("setReadiness restores availability and clears the reason", () => {
    setReadiness("shopify", "unavailable", "rate limited");
    expect(isAvailable("shopify")).toBe(false);
    setReadiness("shopify", "available");
    expect(isAvailable("shopify")).toBe(true);
    const provider = getProvider("shopify");
    expect(provider).not.toBeNull();
    if (provider === null) throw new Error("missing shopify");
    expect(provider.unavailableReason).toBeUndefined();
  });

  test("setReadiness on an unknown provider is a no-op", () => {
    expect(() => setReadiness("no-such-provider", "unavailable")).not.toThrow();
    for (const provider of listProviders()) {
      expect(provider.readiness).toBe("available");
    }
  });

  test("resetForTests clears receipts and restores availability", () => {
    setReadiness("shopify", "unavailable", "gone");
    recordAcceptance("github", true);
    resetForTests();
    expect(isAvailable("shopify")).toBe(true);
    expect(listAcceptanceReceipts()).toHaveLength(0);
  });

  test("every provider carries a documented official API, auth and scopes", () => {
    for (const provider of listProviders()) {
      expect(typeof provider.officialApi).toBe("string");
      expect(provider.officialApi.length).toBeGreaterThan(0);
      expect(["oauth2", "pat", "none"]).toContain(provider.auth);
      expect(Array.isArray(provider.scopes)).toBe(true);
      expect(typeof provider.paginated).toBe("boolean");
    }
  });
});
