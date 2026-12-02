import { createFileRoute } from "@tanstack/react-router";
import { GangniagaLanding } from "@/components/edition/gangniaga-landing";

// Public presentation only. All application data remains inside the existing authenticated boundary.
export const Route = createFileRoute("/welcome")({
  component: GangniagaLanding,
});
