import { OpenPixl } from "@akatan/openpixl";

const apiKey = process.env.OPENPIXL_API_KEY;

if (!apiKey) {
  console.error("Set OPENPIXL_API_KEY before running this package test.");
  process.exit(1);
}

const openpixl = new OpenPixl({ apiKey });

let session;

try {
  session = await openpixl.session.create({
    model: "openai/gpt-image-2.5-sunburst",
    config: { aspect_ratio: "1:1", quality: "low" },
  });

  const result = await session.generate(
    "A single red bicycle leaning against a pale blue wall",
  );
  if (!result.image.url) {
    throw new Error("The production API returned no image URL.");
  }

  console.log("Production API smoke test passed.");
  console.log("Image:", result.image.url);
  console.log("Amount charged:", result.usage.credits);
} finally {
  if (session) {
    await session.destroy();
  }
}
