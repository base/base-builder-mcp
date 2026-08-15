import OpenAI from "openai";
import { getGuideParams } from "./params.js";
import { z } from "zod";

export const getGuide = async ({
  guideLink,
}: z.infer<typeof getGuideParams>) => {
  console.log("Received request for guide:", guideLink);
  try {
    // Normalize path by stripping base URL if provided
    let guidePath = guideLink.replace(/^https?:\/\/docs\.base\.org/, "");
    if (!guidePath.startsWith("/")) {
      guidePath = `/${guidePath}`;
    }
    // Strip trailing slash if any
    guidePath = guidePath.replace(/\/$/, "");
    // Strip existing .mdx or .md extension if passed
    guidePath = guidePath.replace(/\.(mdx|md)$/, "");

    const baseRawDocsUrl = "https://raw.githubusercontent.com/base/docs/master/docs";
    const candidates = [
      `${baseRawDocsUrl}${guidePath}.mdx`,
      `${baseRawDocsUrl}${guidePath}.md`,
      `${baseRawDocsUrl}${guidePath}/index.mdx`,
      `${baseRawDocsUrl}${guidePath}/index.md`,
    ];

    let guide: string | null = null;
    for (const url of candidates) {
      console.log("Fetching from URL:", url);
      const response = await fetch(url);
      if (response.ok) {
        guide = await response.text();
        console.log("Successfully fetched guide content from:", url);
        break;
      }
    }

    if (!guide) {
      throw new Error(`Failed to fetch guide for path: ${guidePath}`);
    }

    let finalResult = guide;

    if (process.env.OPENAI_API_KEY) {
      const client = new OpenAI();
      // Process the guide content with GPT-4
      console.log("Processing with ChatGPT...");
      const result = await client.responses.create({
        model: "gpt-4o-mini",
        input: [
          {
            role: "developer",
            content:
              "convert this guide into a structured JSON of actions, including all steps and gotchas:\n\n" +
              guide,
          },
        ],
      });
      finalResult = result.output_text;
      console.log("Successfully processed guide content");
    }

    return {
      content: [
        {
          type: "text" as const,
          text: finalResult,
        },
      ],
    };
  } catch (err) {
    const error = err as Error;
    console.error("Error processing guide:", error.message);
    return {
      content: [
        {
          type: "text" as const,
          text: `Error: ${error.message}`,
        },
      ],
    };
  }
};
