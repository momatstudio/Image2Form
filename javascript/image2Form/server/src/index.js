import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import { generateFillPlan } from "./fillPlanService.js";

dotenv.config();

const app = express();
const port = Number(process.env.PORT || 8787);

app.use(cors());
app.use(express.json({ limit: "25mb" }));

app.get("/health", (_request, response) => {
  response.json({
    ok: true,
    service: "image2form-server"
  });
});

app.post("/api/fill-plan", async (request, response) => {
  try {
    const { source, form, instructions = "" } = request.body ?? {};

    if (!source?.dataUrl || !source?.mimeType || !source?.name) {
      return response.status(400).json({
        error: "Request must include source.name, source.mimeType, and source.dataUrl."
      });
    }

    if (!form?.fields?.length) {
      return response.status(400).json({
        error: "Request must include a parsed form with at least one field."
      });
    }

    const plan = await generateFillPlan({
      apiKey: process.env.OPENAI_API_KEY,
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      source,
      form,
      instructions
    });

    response.json({ plan });
  } catch (error) {
    response.status(500).json({
      error: error instanceof Error ? error.message : "Unexpected server error."
    });
  }
});

app.listen(port, () => {
  console.log(`Image2Form server listening on http://localhost:${port}`);
});
