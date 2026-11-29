import { afterEach, expect, test } from "bun:test";
import { MutationObserver, QueryClient } from "@tanstack/react-query";
import {
  createCredentialMutationOptions,
  revokeCredentialMutationOptions,
} from "../src/lib/credentials/mutations";
import { credentialKeys } from "../src/lib/credentials/queries";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

for (const operation of ["create", "revoke"] as const) {
  test(`${operation} refreshes committed credential state after audit failure without automatic retry`, async () => {
    let sends = 0;
    globalThis.fetch = Object.assign(
      async () => {
        sends++;
        return new Response(
          JSON.stringify({
            error: "Credential changed, but Audit could not record it.",
            code: "CREDENTIAL_AUDIT_UNRECORDED",
            committed: true,
            credentialId: "changed",
          }),
          { status: 503 },
        );
      },
      { preconnect: realFetch.preconnect },
    );
    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: 2, retryDelay: 0 } },
    });
    queryClient.setQueryData(credentialKeys.all, [{ id: "old" }]);
    queryClient.setQueryData(["unrelated"], "keep");
    const options =
      operation === "create"
        ? createCredentialMutationOptions(queryClient)
        : revokeCredentialMutationOptions(queryClient);
    const observer = new MutationObserver(queryClient, options as never);
    await expect(
      observer.mutate(
        (operation === "create"
          ? {
              kind: "model",
              provider: "openai",
              keyId: "default",
              metadata: {},
              plaintext: "secret",
            }
          : "old") as never,
      ),
    ).rejects.toThrow("Audit");
    expect(sends).toBe(1);
    expect(queryClient.getQueryState(credentialKeys.all)?.isInvalidated).toBe(
      true,
    );
    expect(queryClient.getQueryState(["unrelated"])?.isInvalidated).toBe(false);
    queryClient.clear();
  });
}
