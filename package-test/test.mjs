import { OpenPixl } from "@akatan/openpixl/dev";

const apiKey = process.env.OPENPIXL_API_KEY;

if (!apiKey) {
  console.error("Set OPENPIXL_API_KEY before running this package test.");
  process.exit(1);
}

const openpixl = new OpenPixl({ apiKey });

for (const { model, config } of [
  {
    model: "openai/gpt-image-2.5-sunburst",
    config: { size: "1024x1024", quality: "low" },
  },
]) {
  const session = await openpixl.session.create({
    model,
    entities: [
      {
        id: "fox",
        type: "character",
        image_url: { url: "https://upload.wikimedia.org/wikipedia/commons/3/30/Vulpes_vulpes_ssp_fulvus.jpg?utm_source=en.wikipedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled" },
      },
      {
        id: "fox_1",
        type: "character",
        image_url: { url: "https://upload.wikimedia.org/wikipedia/commons/3/30/Vulpes_vulpes_ssp_fulvus.jpg?utm_source=en.wikipedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled" },
      },
    ],
    config,
  });

  const image1 = await session.generate(
    "entity<fox> arriving at school with a backpack",
  );
  console.log(model, image1.image.url);

  const image2 = await session.generate(
    "entity<fox> and entity<fox_1> raising a hand in class",
  );
  console.log(model, image2.image.url);
}
