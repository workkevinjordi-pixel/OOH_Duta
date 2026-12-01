import type { HeadSwapProvider } from "../types";
import { createMockProvider } from "./mock";
import { createOpenAiEditProvider } from "./openai-edit";
import { createSegmentPasteProvider } from "./segment-paste";

const factories: Record<string, () => HeadSwapProvider> = {
  mock: () => createMockProvider(),
  "segment-paste": () => createSegmentPasteProvider(),
  "openai-edit": () => createOpenAiEditProvider(),
  "openai-scene": () => createOpenAiEditProvider({ mode: "scene" }),
};

export const PROVIDER_NAMES = Object.keys(factories);

export function getProvider(name: string): HeadSwapProvider {
  const make = factories[name];
  if (!make)
    throw new Error(`provider tidak dikenal: ${name} (tersedia: ${PROVIDER_NAMES.join(", ")})`);
  return make();
}
