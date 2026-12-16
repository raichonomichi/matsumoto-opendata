import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FEEDBACK_FORM_URL, FEEDBACK_SECTION_COPY } from "./feedback";

describe("feedback", () => {
  it("defines a valid https Google Forms URL and non-empty copy", () => {
    expect(FEEDBACK_FORM_URL).toBe("https://forms.gle/e2d9C6JEtaAmhD3F7");
    const parsedUrl = new URL(FEEDBACK_FORM_URL);
    expect(parsedUrl.protocol).toBe("https:");

    for (const value of Object.values(FEEDBACK_SECTION_COPY)) {
      expect(value.trim().length).toBeGreaterThan(0);
    }
  });

  it("wires FeedbackSection with safe external link attributes", async () => {
    const source = await readFile(
      path.resolve("src/components/FeedbackSection.astro"),
      "utf-8",
    );
    expect(source).toContain("FEEDBACK_FORM_URL");
    expect(source).toContain('target="_blank"');
    expect(source).toContain('rel="noopener noreferrer"');
    expect(source).toContain('id="feedback"');
  });

  it("includes FeedbackSection and footer link in BaseLayout and hides section on 404", async () => {
    const layoutSource = await readFile(
      path.resolve("src/layouts/BaseLayout.astro"),
      "utf-8",
    );
    expect(layoutSource).toContain("FeedbackSection");
    expect(layoutSource).toContain("showFeedback = true");
    expect(layoutSource).toContain("FEEDBACK_FORM_URL");

    const notFoundSource = await readFile(
      path.resolve("src/pages/404.astro"),
      "utf-8",
    );
    expect(notFoundSource).toContain("showFeedback={false}");
  });

  it("documents the anonymous feedback form in privacy policy", async () => {
    const privacySource = await readFile(
      path.resolve("src/pages/privacy/index.astro"),
      "utf-8",
    );
    expect(privacySource).toContain("FEEDBACK_FORM_URL");
    expect(privacySource).toContain("policies.google.com/privacy");
  });
});
