import type { ComponentProps, ReactNode } from "react";
import { RowMark } from "@/components/layout/row-mark";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/components/ui/item";

/** Shared Google Drive row anatomy for installed and discoverable connectors. */
export function ConnectionTile({
  title,
  summary,
  mark,
  action,
  render,
  testId,
}: {
  title: string;
  summary?: string;
  mark: ReactNode;
  action: ReactNode;
  render: ComponentProps<typeof Item>["render"];
  testId: string;
}) {
  return (
    <Item
      className="min-h-14 min-w-0 flex-nowrap gap-3 bg-card px-3 py-1.5 text-left"
      data-testid={testId}
      render={render}
      size="sm"
      variant="outline"
    >
      <RowMark className="size-9">{mark}</RowMark>
      <ItemContent className="min-w-0 gap-0.5">
        <ItemTitle className="block w-auto truncate" title={title}>
          {title}
        </ItemTitle>
        {summary && (
          <ItemDescription
            className="line-clamp-1 break-all text-xs"
            title={summary}
          >
            {summary}
          </ItemDescription>
        )}
      </ItemContent>
      <ItemActions className="shrink-0">{action}</ItemActions>
    </Item>
  );
}
