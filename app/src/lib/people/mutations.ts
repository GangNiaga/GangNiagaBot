import { mutationOptions, type QueryClient } from "@tanstack/react-query";
import { client, tryClient } from "@/lib/client";
import { type Person, peopleKeys } from "./queries";

const FALLBACK = "Could not update that person";

/** Only the server's confirmed revoke outcome enables cleanup without restoring access. */
export class PersonAccessPartialError extends Error {}

function invalidatePeople(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: peopleKeys.all });
}

export function setPersonRoleMutationOptions(queryClient: QueryClient) {
  return mutationOptions({
    mutationFn: (variables: {
      userId: string;
      role: "admin" | "user";
    }): Promise<Person> =>
      client(`/api/admin/people/${variables.userId}/role`, "person", {
        method: "POST",
        body: { role: variables.role },
        fallback: FALLBACK,
      }),
    onSuccess: () => invalidatePeople(queryClient),
  });
}

/**
 * Remove somebody's access, or give it back.
 *
 * One mutation rather than two, because the row is a single decision with two directions and the
 * screen renders the same control either way.
 */
export function setPersonAccessMutationOptions(queryClient: QueryClient) {
  return mutationOptions({
    retry: false,
    mutationFn: async (variables: {
      userId: string;
      revoked: boolean;
    }): Promise<Person> => {
      const response = await tryClient(
        `/api/admin/people/${variables.userId}/access`,
        {
          method: "POST",
          body: { revoked: variables.revoked },
        },
      );
      const body: unknown = await response.json().catch(() => null);
      const record =
        body && typeof body === "object"
          ? (body as Record<string, unknown>)
          : undefined;
      if (!response.ok) {
        const message =
          typeof record?.error === "string" ? record.error : FALLBACK;
        if (
          variables.revoked &&
          record?.code === "PERSON_ACCESS_PARTIAL" &&
          record.accessRevoked === true
        ) {
          throw new PersonAccessPartialError(message);
        }
        throw new Error(message);
      }
      if (!record?.person || typeof record.person !== "object")
        throw new Error(FALLBACK);
      return record.person as Person;
    },
    onSettled: () => invalidatePeople(queryClient),
  });
}
