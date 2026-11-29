export type SearchKind = "message" | "file";

export interface SearchHitRef {
  kind: string;
  channelId?: string;
  messageId?: string;
  [key: string]: unknown;
}

export interface SearchHit {
  ref: SearchHitRef;
  title: string;
  snippet: string;
  sourceRevision: string;
}

export interface SearchPage {
  hits: SearchHit[];
  nextCursor: string | null;
  unavailableSources: string[];
  indexAsOf: null;
  truncated: boolean;
  paginationSupported: boolean;
}
