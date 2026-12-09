import { createContext, type Dispatch, type SetStateAction } from "react";

/** The page's declarative title and optional back destination for alternate chrome. */
export type PageChromeFacts = {
  pathname: string;
  title: string;
  back: { href: string; label: string } | null;
};

export const PageChromePublisherContext = createContext<Dispatch<
  SetStateAction<PageChromeFacts | null>
> | null>(null);
