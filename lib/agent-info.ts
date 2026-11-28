import type { Role } from "./types";

/*
 * One description per agent, shared by the assess page's side panel and click-cards and the home
 * page cards. `anchor` is the section on /how-it-works that explains the agent in full.
 */
export type AgentInfo = { name: string; letter: string; color: string; code?: boolean; does: string; anchor: string };

export const AGENT_INFO: Record<Role, AgentInfo> = {
  prepass: {
    name: "Prepass",
    letter: "P",
    color: "var(--agent-code)",
    code: true,
    does: "Plain code, no model. Loads the repo once and reads the facts: stack, entry points, tests, CI and dependency versions.",
    anchor: "prepass",
  },
  lead: {
    name: "Lead",
    letter: "L",
    color: "var(--agent-lead)",
    does: "Plans 5–8 takeover questions for this repo, then reads the Critic's gaps and decides what to chase next.",
    anchor: "lead",
  },
  investigator: {
    name: "Investigators",
    letter: "I",
    color: "var(--agent-investigators)",
    does: "Answer one question each, three at a time, by searching and reading the code. They cite line ranges; the system pulls the lines itself.",
    anchor: "investigators",
  },
  auditor: {
    name: "Auditor",
    letter: "A",
    color: "var(--agent-auditor)",
    does: "Checks dependencies against public advisories and sends serious ones to the investigators, to find out whether the code uses them.",
    anchor: "auditor",
  },
  critic: {
    name: "Critic",
    letter: "C",
    color: "var(--agent-critic)",
    does: "Checks every answer against the lines it cites, using a different model. Weak answers go back once; gaps go to the Lead; the plan gets one review.",
    anchor: "critic",
  },
  planner: {
    name: "Planner",
    letter: "P",
    color: "var(--agent-planner)",
    does: "Turns the verified findings into a risk rating, an effort range and a three-phase plan, then revises it once after the Critic's review.",
    anchor: "planner",
  },
  report: {
    name: "Report",
    letter: "R",
    color: "var(--agent-code)",
    code: true,
    does: "Plain code, no model. Assembles the report with every citation pinned to the commit, and labels anything unverified.",
    anchor: "run",
  },
};

/** The model agents, in the order a run meets them. */
export const MODEL_AGENTS: Role[] = ["lead", "investigator", "auditor", "critic", "planner"];
