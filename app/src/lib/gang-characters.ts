import boss from "@/assets/brand/pixel/boss.png";
import bossPortrait from "@/assets/brand/pixel/boss-portrait.png";
import operator from "@/assets/brand/pixel/operator.png";
import operatorPortrait from "@/assets/brand/pixel/operator-portrait.png";
import broker from "@/assets/brand/pixel/broker.png";
import brokerPortrait from "@/assets/brand/pixel/broker-portrait.png";
import engineer from "@/assets/brand/pixel/engineer.png";
import engineerPortrait from "@/assets/brand/pixel/engineer-portrait.png";
import archivist from "@/assets/brand/pixel/archivist.png";
import archivistPortrait from "@/assets/brand/pixel/archivist-portrait.png";
import runner from "@/assets/brand/pixel/runner.png";
import runnerPortrait from "@/assets/brand/pixel/runner-portrait.png";

/** Owner-approved visual collection. Presentation only: never authorizes or activates a Bot. */
export const THE_GANG = [
  {
    id: "boss",
    name: "The Boss",
    role: "CEO / General Assistant",
    description: "Direction, planning and coordination.",
    image: boss,
    portrait: bossPortrait,
    seed: "general-assistant",
  },
  {
    id: "operator",
    name: "The Operator",
    role: "Computer Use",
    description: "Browser and authorized computer operations.",
    image: operator,
    portrait: operatorPortrait,
    seed: "agent_262376d8-7f49-4c09-986a-a0b3fe10450b",
  },
  {
    id: "broker",
    name: "The Broker",
    role: "Finance",
    description: "Budgets, invoicing and financial analysis.",
    image: broker,
    portrait: brokerPortrait,
    seed: "finance-specialist",
  },
  {
    id: "engineer",
    name: "The Engineer",
    role: "Engineering",
    description: "Code, testing and automation.",
    image: engineer,
    portrait: engineerPortrait,
    seed: "agent_10ab28d1-ac85-4603-8cc9-ef93ab9b4d3d",
  },
  {
    id: "archivist",
    name: "The Archivist",
    role: "Knowledge",
    description: "Evidence, research and SOPs.",
    image: archivist,
    portrait: archivistPortrait,
    seed: "knowledge",
  },
  {
    id: "runner",
    name: "The Runner",
    role: "Agent execution",
    description: "Scoped execution across available tools.",
    image: runner,
    portrait: runnerPortrait,
    seed: "agent_38f681d5-2a4a-4029-bd0f-35b09329a275",
  },
] as const;

/** Stable, verified local profile seeds; no name matching, privilege inference or fake roster. */
export function gangCharacterFor(seed: string) {
  return THE_GANG.find((character) => character.seed === seed);
}
