import ExcelJS from "exceljs";
import OpenAI from "openai";
import mammoth from "mammoth";
import { fillPlanSchema } from "./schema.js";

const developerPrompt = [
  "You map user-provided document data onto a browser form.",
  "Return only fields that have a meaningful proposed value.",
  "Be conservative and review-first.",
  "If there is any uncertainty, lower confidence and set needsConfirmation to true.",
  "Do not invent missing personal data.",
  "Prefer exact source text for names, dates, IDs, phone numbers, and addresses.",
  "For select, radio, and checkbox fields, propose values that match the available options whenever possible."
].join(" ");

export async function generateFillPlan({ apiKey, model, source, form, instructions }) {
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is missing. Add it in server/.env before generating fill plans.");
  }

  const client = new OpenAI({ apiKey });
  const normalizedSource = await normalizeSource(source);

  const response = await client.responses.create({
    model,
    input: [
      {
        role: "developer",
        content: [
          {
            type: "input_text",
            text: developerPrompt
          }
        ]
      },
      {
        role: "user",
        content: [
          ...normalizedSource.content,
          {
            type: "input_text",
            text: buildUserPrompt({
              form,
              instructions,
              sourceDescriptor: normalizedSource.sourceDescriptor
            })
          }
        ]
      }
    ],
    text: {
      format: {
        type: "json_schema",
        name: "form_fill_plan",
        strict: true,
        schema: fillPlanSchema
      }
    }
  });

  if (!response.output_text) {
    throw new Error("The AI response did not include any structured output.");
  }

  return JSON.parse(response.output_text);
}

async function normalizeSource(source) {
  const mimeType = source.mimeType || "";
  const fileName = source.name || "source";
  const dataUrl = source.dataUrl || "";
  const lowerName = fileName.toLowerCase();

  if (mimeType.startsWith("image/")) {
    return {
      sourceDescriptor: `${fileName} image`,
      content: [
        {
          type: "input_image",
          image_url: dataUrl,
          detail: "auto"
        }
      ]
    };
  }

  if (mimeType === "application/pdf") {
    return {
      sourceDescriptor: `${fileName} PDF`,
      content: [
        {
          type: "input_file",
          filename: fileName,
          file_id: stripDataUrlPrefix(dataUrl)
        }
      ]
    };
  }

  if (
    mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    lowerName.endsWith(".docx")
  ) {
    const extractedText = await extractDocxText(dataUrl);
    return buildTextSource(fileName, "DOCX extracted text", extractedText);
  }

  if (
    mimeType === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    lowerName.endsWith(".xlsx")
  ) {
    const extractedText = await extractSpreadsheetText(dataUrl);
    return buildTextSource(fileName, "spreadsheet extracted text", extractedText);
  }

  if (mimeType === "text/csv" || mimeType === "text/plain" || lowerName.endsWith(".csv") || lowerName.endsWith(".txt")) {
    const extractedText = extractUtf8Text(dataUrl);
    return buildTextSource(fileName, "text document", extractedText);
  }

  throw new Error("Unsupported source file. This MVP currently accepts images, PDFs, DOCX, XLSX, CSV, and text files.");
}

function buildUserPrompt({ form, instructions, sourceDescriptor }) {
  const compactForm = {
    page: form.page,
    fieldCount: form.fieldCount,
    fields: form.fields.slice(0, 150).map((field) => ({
      fieldId: field.fieldId,
      label: field.label,
      type: field.type,
      name: field.name,
      placeholder: field.placeholder,
      required: field.required,
      currentValue: field.currentValue,
      options: field.options?.slice(0, 25) || []
    }))
  };

  return [
    "Use the provided source document and target form schema to create a safe fill plan.",
    "The user must review your suggestions before they are applied.",
    "For each proposed field, include a concise reason and a sourceReference such as 'page 1', 'image text', or 'document header'.",
    "If the user's instructions conflict with the source document, follow the source document unless the instruction clearly tells you to skip the field.",
    `Source descriptor: ${sourceDescriptor}`,
    `User instructions: ${instructions || "No additional instructions provided."}`,
    `Target form schema JSON:\n${JSON.stringify(compactForm, null, 2)}`
  ].join("\n\n");
}

function buildTextSource(fileName, descriptor, extractedText) {
  const normalizedText = compactText(extractedText);

  if (!normalizedText) {
    throw new Error(`No usable text could be extracted from ${fileName}.`);
  }

  return {
    sourceDescriptor: `${fileName} ${descriptor}`,
    content: [
      {
        type: "input_text",
        text: `Source file: ${fileName}\nSource type: ${descriptor}\n\n${normalizedText.slice(0, 120000)}`
      }
    ]
  };
}

async function extractDocxText(dataUrl) {
  const buffer = decodeBase64File(dataUrl);
  const result = await mammoth.extractRawText({ buffer });
  return result.value || "";
}

async function extractSpreadsheetText(dataUrl) {
  const buffer = decodeBase64File(dataUrl);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheetTexts = [];

  workbook.worksheets.forEach((worksheet) => {
    const lines = [];

    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber > 300) {
        return;
      }

      const cells = row.values
        .slice(1)
        .map((cell) => normalizeSpreadsheetCell(cell))
        .filter((value, index, values) => {
          if (value) {
            return true;
          }

          return values.slice(index + 1).some(Boolean);
        });

      const line = cells.join("\t").trim();
      if (line) {
        lines.push(line);
      }
    });

    if (lines.length > 0) {
      sheetTexts.push(`Sheet: ${worksheet.name}\n${lines.join("\n")}`);
    }
  });

  return sheetTexts.join("\n\n");
}

function extractUtf8Text(dataUrl) {
  return decodeBase64File(dataUrl).toString("utf8");
}

function decodeBase64File(dataUrl) {
  return Buffer.from(stripDataUrlPrefix(dataUrl), "base64");
}

function compactText(value) {
  return String(value || "")
    .replace(/\r/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function normalizeSpreadsheetCell(cell) {
  if (cell == null) {
    return "";
  }

  if (typeof cell === "object") {
    if ("text" in cell && cell.text) {
      return String(cell.text).trim();
    }

    if ("result" in cell && cell.result != null) {
      return String(cell.result).trim();
    }

    if ("formula" in cell && cell.formula) {
      return cell.result != null ? String(cell.result).trim() : String(cell.formula).trim();
    }

    if ("richText" in cell && Array.isArray(cell.richText)) {
      return cell.richText.map((part) => part.text || "").join("").trim();
    }
  }

  return String(cell).trim();
}

function stripDataUrlPrefix(dataUrl) {
  const commaIndex = dataUrl.indexOf(",");
  return commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl;
}
