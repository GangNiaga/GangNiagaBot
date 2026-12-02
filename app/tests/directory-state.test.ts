import { expect, test } from "bun:test";
import { directoryAppState } from "@/lib/plugins/directory-state";
import type { ComposioApp } from "@/lib/plugins/queries";
import type { PluginConnection, PluginServer } from "@/lib/plugins/queries";

function app(
  overrides: Partial<Pick<ComposioApp, "slug" | "enabled" | "connection">> = {},
): Pick<ComposioApp, "slug" | "enabled" | "connection"> {
  return {
    slug: "gmail",
    enabled: false,
    connection: { kind: "consent" },
    ...overrides,
  };
}

function server(overrides: Partial<PluginServer> = {}): PluginServer {
  return {
    id: "gmail",
    title: "Gmail",
    logo: null,
    vendor: "Composio",
    url: "composio://gmail",
    summary: "",
    docsUrl: "",
    provenance: "composio",
    hasCredential: false,
    toolsRefreshedAt: null,
    lastError: null,
    addedBy: null,
    dynamicClient: false,
    authScheme: null,
    tools: [],
    withdrawn: [],
    accountMode: null,
    sharedVendorConnected: false,
    ownerGrants: "admin",
    ownerGrantsChosen: null,
    ...overrides,
  };
}

function connection(
  overrides: Partial<PluginConnection> = {},
): PluginConnection {
  return {
    serverId: "gmail",
    scope: "",
    connectedAt: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

const baseInput: {
  provider: "composio";
  servers: PluginServer[];
  connections: PluginConnection[];
} = { provider: "composio", servers: [], connections: [] };

test("an app nobody has added yet is addable", () => {
  expect(directoryAppState(app(), baseInput)).toEqual({ kind: "addable" });
});

test("an app that needs no account reads as added once enabled", () => {
  const enabled = app({ enabled: true, connection: { kind: "no-auth" } });
  expect(directoryAppState(enabled, baseInput)).toEqual({ kind: "added" });
});

test("before the app list and connections arrive the row is loading", () => {
  const enabled = app({ enabled: true, connection: { kind: "consent" } });
  expect(
    directoryAppState(enabled, {
      provider: "composio",
      servers: undefined,
      connections: undefined,
    }),
  ).toEqual({ kind: "loading" });
  expect(
    directoryAppState(enabled, {
      provider: "composio",
      servers: [],
      connections: undefined,
    }),
  ).toEqual({ kind: "loading" });
  expect(
    directoryAppState(enabled, {
      provider: "composio",
      servers: undefined,
      connections: [],
    }),
  ).toEqual({ kind: "loading" });
});

test("an enabled app whose server row has not landed yet is loading", () => {
  const enabled = app({ enabled: true, connection: { kind: "consent" } });
  expect(directoryAppState(enabled, baseInput)).toEqual({ kind: "loading" });
});

test("a shared app reads as added once enabled", () => {
  const enabled = app({ enabled: true, connection: { kind: "consent" } });
  const state = directoryAppState(enabled, {
    ...baseInput,
    servers: [server({ accountMode: "shared" })],
  });
  expect(state).toEqual({ kind: "added" });
});

test("an added app whose account this person connected reads as connected", () => {
  const enabled = app({ enabled: true, connection: { kind: "consent" } });
  const state = directoryAppState(enabled, {
    ...baseInput,
    servers: [server()],
    connections: [connection({ revoked: false })],
  });
  expect(state).toEqual({ kind: "connected", serverId: "gmail" });
});

test("an added app whose account this person has not connected reads as not_connected", () => {
  const enabled = app({ enabled: true, connection: { kind: "consent" } });
  const state = directoryAppState(enabled, {
    ...baseInput,
    servers: [server()],
    connections: [],
  });
  expect(state).toEqual({ kind: "not_connected", serverId: "gmail" });
});

test("a revoked connection reads as not_connected", () => {
  const enabled = app({ enabled: true, connection: { kind: "consent" } });
  const state = directoryAppState(enabled, {
    ...baseInput,
    servers: [server()],
    connections: [connection({ revoked: true })],
  });
  expect(state).toEqual({ kind: "not_connected", serverId: "gmail" });
});

test("a key app whose server row is not yet recorded is loading", () => {
  const enabled = app({ enabled: true, connection: { kind: "fields" } });
  expect(directoryAppState(enabled, baseInput)).toEqual({ kind: "loading" });
});

test("another provider's server does not satisfy this app's slug", () => {
  const enabled = app({ enabled: true, connection: { kind: "consent" } });
  const state = directoryAppState(enabled, {
    provider: "arcade",
    servers: [server()],
    connections: [connection({ revoked: false })],
  });
  expect(state).toEqual({ kind: "loading" });
});
