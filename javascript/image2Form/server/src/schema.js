export const fillPlanSchema = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "fields"],
  properties: {
    summary: {
      type: "string"
    },
    fields: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "fieldId",
          "fieldLabel",
          "fieldType",
          "proposedValue",
          "confidence",
          "reason",
          "sourceReference",
          "needsConfirmation"
        ],
        properties: {
          fieldId: {
            type: "string"
          },
          fieldLabel: {
            type: "string"
          },
          fieldType: {
            type: "string"
          },
          proposedValue: {
            type: ["string", "boolean", "number", "null"]
          },
          confidence: {
            type: "number",
            minimum: 0,
            maximum: 1
          },
          reason: {
            type: "string"
          },
          sourceReference: {
            type: "string"
          },
          needsConfirmation: {
            type: "boolean"
          }
        }
      }
    }
  }
};

