import { z } from "zod";
import { getFindGuideParamsPrompt } from "./utils";

export function createGetGuideParams() {
  return z.object({
    guideLink: z.string().describe(getFindGuideParamsPrompt()),
  });
}

export const getGuideParams = createGetGuideParams();

