import type { AccessContext } from "../use-access-context";
import type { ResourceRef } from "@openbot/shared/resource-ref";
import type { MoveLibraryEntryInput } from "./queries";

export async function libraryMoveEntryMutation(
  ctx: AccessContext,
  input: MoveLibraryEntryInput
): Promise<{ revision: number; undoToken: string }> {
  const response = await fetch(
    "/api/library/entries/move",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(ctx.scope.kind === "company" ? { "x-openbot-company-id": ctx.scope.companyId } : {}),
      },
      credentials: "include",
      body: JSON.stringify(input),
    }
  );
  
  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error ?? "Failed to move library entry");
  }
  
  return response.json();
}

/**
 * Undo a library move operation.
 * 
 * - Returns a conflict error (409) if the revision has changed (stale undo)
 * - Restores organization metadata only if revision still matches
 * - Never restores expired secrets or deleted bytes
 */
export async function libraryUndoMoveMutation(
  ctx: AccessContext,
  undoToken: string
): Promise<{ revision: number }> {
  const response = await fetch(
    "/api/library/undo",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(ctx.scope.kind === "company" ? { "x-openbot-company-id": ctx.scope.companyId } : {}),
      },
      credentials: "include",
      body: JSON.stringify({ undoToken }),
    }
  );
  
  if (response.status === 409) {
    const errorData = await response.json();
    throw new Error(errorData.error ?? "Stale undo: another operation has modified this entry");
  }
  
  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error ?? "Failed to undo library move");
  }
  
  return response.json();
}

/**
 * Open a library resource.
 * 
 * - Library metadata does NOT grant file access
 * - Folders organise, they never grant access
 * - All access must come from the governed actions (computer gateway, channel attachments)
 * - Shows appropriate 403 error with guidance
 */
export async function libraryOpenResourceMutation(
  ctx: AccessContext,
  ref: ResourceRef,
  intent: "read" | "download"
): Promise<Response> {
  const response = await fetch(
    "/api/library/resources/open",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(ctx.scope.kind === "company" ? { "x-openbot-company-id": ctx.scope.companyId } : {}),
      },
      credentials: "include",
      body: JSON.stringify({ ref, intent }),
    }
  );
  
  const responseBody = await response.json();
  
  // Return the response with appropriate status and guidance
  return new Response(
    JSON.stringify({
      ...responseBody,
      guidance:
        "Library metadata does not grant file access. Use the computer gateway for file operations, " +
        "or the channel system for attachment/message operations.",
    }),
    {
      status: response.status,
      headers: { "Content-Type": "application/json" },
    }
  );
}