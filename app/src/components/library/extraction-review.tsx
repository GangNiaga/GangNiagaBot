import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AccessContext } from "@/lib/use-access-context";
import type { ExtractedField } from "../../lib/library/document-extraction";
import { documentExtractionService } from "../../lib/library/document-extraction";

function getStatusClassName(status: ExtractedField["status"]): string {
  if (status === "confirmed") return "text-green-600";
  if (status === "unreadable") return "text-red-600";
  return "text-orange-500";
}

export function ExtractionReviewPage({
  extractionId,
  accessContext,
}: {
  extractionId: string;
  accessContext: AccessContext;
}) {
  const [fields, setFields] = useState<ExtractedField[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [confirmingField, setConfirmingField] = useState<{
    field: ExtractedField;
    newValue: string;
  } | null>(null);
  const [message, setMessage] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const result = await documentExtractionService.readExtractedFields(
        accessContext,
        extractionId,
      );
      setFields(result.fields);
      setWarnings(result.warnings);
      setMessage("");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Couldn't load the extracted fields.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [accessContext, extractionId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleConfirm = async (field: ExtractedField, newValue: string) => {
    setIsLoading(true);
    try {
      const result = await documentExtractionService.confirmDocumentFields(
        accessContext,
        {
          extractionId,
          expectedSourceRevision: field.sourceRevision,
          fields: { [field.name]: newValue },
        },
      );
      setFields((previous) =>
        previous.map((item) => ({
          ...item,
          ...(result.sourceRevision
            ? { sourceRevision: result.sourceRevision }
            : {}),
          ...(item.name === field.name
            ? { value: newValue, status: "confirmed" as const }
            : {}),
        })),
      );
      setMessage(
        `Field "${field.name}" confirmed with review ${result.reviewId}`,
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? `Failed to confirm: ${error.message}`
          : "Failed to confirm that field.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl p-4">
      <h1 className="mb-6 text-2xl font-bold">Document Extraction Review</h1>

      {message ? (
        <div className="bg-muted text-foreground mb-4 rounded p-3">
          <span className="text-sm">{message}</span>
        </div>
      ) : null}

      {warnings.map((warning) => (
        <p key={warning} className="mb-2 text-sm text-orange-500">
          {warning}
        </p>
      ))}

      {!fields.length ? (
        <p className="text-muted-foreground">
          {isLoading
            ? "Loading extracted fields..."
            : "No extracted fields found for this document."}
        </p>
      ) : (
        <div className="space-y-4">
          {fields.map((field) => (
            <div key={field.name} className="rounded border p-3">
              <div className="mb-2 flex items-start justify-between">
                <span className="font-medium">{field.name}</span>
                <span className="text-muted-foreground text-sm">
                  {field.page !== null ? `Page ${field.page}` : "No page"}
                </span>
              </div>

              <p
                className={`text-lg font-medium ${getStatusClassName(field.status)}`}
              >
                {field.value ?? "—"}
              </p>

              {field.bounds ? (
                <p className="text-muted-foreground text-xs">
                  Bounds: [{field.bounds[0].toFixed(2)},{" "}
                  {field.bounds[1].toFixed(2)}] — [{field.bounds[2].toFixed(2)},{" "}
                  {field.bounds[3].toFixed(2)}]
                </p>
              ) : null}

              <div className="mt-2 flex gap-2">
                {field.status === "confirmed" ? (
                  <Button size="sm" disabled>
                    Confirmed
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isLoading}
                    onClick={() =>
                      setConfirmingField({
                        field,
                        newValue: field.value ?? "",
                      })
                    }
                  >
                    Correct & Confirm
                  </Button>
                )}
              </div>

              {field.status === "suggested" ? (
                <p className="text-muted-foreground mt-1 text-xs">
                  Source revision: {field.sourceRevision}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {confirmingField ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setConfirmingField(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Confirm Field Correction</DialogTitle>
              <DialogDescription>
                Update the value for "{confirmingField.field.name}" and confirm
                the correction.
              </DialogDescription>
            </DialogHeader>
            <Input
              value={confirmingField.newValue}
              onChange={(event) =>
                setConfirmingField({
                  ...confirmingField,
                  newValue: event.target.value,
                })
              }
              aria-label={`Corrected value for ${confirmingField.field.name}`}
            />
            <DialogFooter>
              <DialogClose
                render={<Button variant="secondary">Cancel</Button>}
              />
              <Button
                disabled={isLoading}
                onClick={() => {
                  const pending = confirmingField;
                  setConfirmingField(null);
                  if (!pending) return;
                  void handleConfirm(pending.field, pending.newValue);
                }}
              >
                Confirm
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
