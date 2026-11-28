import OpenAI from "openai";

// LiteLLM speaks the OpenAI API, so the official SDK works against it.
// Everything here runs server-side only; never import this from a client component.

let client: OpenAI | null = null;

export function llmConfigured(): boolean {
  return Boolean(process.env.LITELLM_API_KEY && process.env.LITELLM_BASE_URL);
}

export function llm(): OpenAI {
  if (!client) {
    if (!llmConfigured()) {
      throw new Error("Live runs need LITELLM_API_KEY and LITELLM_BASE_URL. Set them in .env.local or the Vercel project settings.");
    }
    client = new OpenAI({
      apiKey: process.env.LITELLM_API_KEY,
      baseURL: process.env.LITELLM_BASE_URL,
      maxRetries: 1, // one retry with backoff on 429/5xx
      timeout: 90_000,
    });
  }
  return client;
}

// Names as your LiteLLM proxy exposes them (list them with GET $LITELLM_BASE_URL/v1/models).
export const MODEL_FAST = () => process.env.MODEL_FAST || "claude-haiku-5-5";
export const MODEL_SMART = () => process.env.MODEL_SMART || "claude-sonnet-5-5";
// "auto" by default: Claude Sonnet 5.5 (and Opus 5.5 / Fable 5.1+) reject forced tool choice with a 400.
// The loop nudges a model that answers in text instead, so "auto" is safe on every model.
// Anthropic prompt caching through LiteLLM (cache_control markers). On by default; set PROMPT_CACHE=off
// for a proxy or a non-Claude model that rejects the field.
export const PROMPT_CACHE = () => process.env.PROMPT_CACHE !== "off";

export const TOOL_CHOICE = (): "required" | "auto" =>
  process.env.TOOL_CHOICE === "required" ? "required" : "auto";
