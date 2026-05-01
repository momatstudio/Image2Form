const state = {
  activeTabId: null,
  form: null,
  plan: null
};

const elements = {
  apiBaseInput: document.getElementById("api-base-input"),
  sourceFileInput: document.getElementById("source-file-input"),
  instructionsInput: document.getElementById("instructions-input"),
  scanFormButton: document.getElementById("scan-form-button"),
  analyzeButton: document.getElementById("analyze-button"),
  applyButton: document.getElementById("apply-button"),
  formSummary: document.getElementById("form-summary"),
  statusText: document.getElementById("status-text"),
  resultsEmpty: document.getElementById("results-empty"),
  resultsList: document.getElementById("results-list")
};

initialize();

async function initialize() {
  const savedSettings = await chrome.storage.local.get(["apiBase"]);
  if (savedSettings.apiBase) {
    elements.apiBaseInput.value = savedSettings.apiBase;
  }

  elements.apiBaseInput.addEventListener("change", persistSettings);
  elements.scanFormButton.addEventListener("click", scanCurrentPage);
  elements.analyzeButton.addEventListener("click", generateFillPlan);
  elements.applyButton.addEventListener("click", applySelectedFields);

  setStatus("Open a page with a form, scan it, then attach an image, PDF, DOCX, XLSX, CSV, or text file.");
}

async function persistSettings() {
  await chrome.storage.local.set({
    apiBase: sanitizeApiBase(elements.apiBaseInput.value)
  });
}

async function scanCurrentPage() {
  try {
    setBusy(elements.scanFormButton, true);
    setStatus("Inspecting the active page for fillable fields.");

    const tab = await getActiveTab();
    state.activeTabId = tab.id;

    await ensurePageAccess(tab);

    const response = await chrome.tabs.sendMessage(tab.id, {
      type: "IMAGE2FORM_PARSE_FORM"
    });

    if (!response?.ok) {
      throw new Error(response?.error || "Unable to parse the page form.");
    }

    state.form = response.form;
    state.plan = null;
    renderResults([]);
    elements.formSummary.textContent = `${state.form.fieldCount} field${state.form.fieldCount === 1 ? "" : "s"} detected on ${new URL(state.form.page.url).hostname}.`;
    setStatus("Form scanned. Attach a source file and generate a fill plan.");
  } catch (error) {
    setStatus(getErrorMessage(error), true);
  } finally {
    setBusy(elements.scanFormButton, false);
    syncApplyButton();
  }
}

async function generateFillPlan() {
  try {
    if (!state.form) {
      throw new Error("Scan the current form before generating a fill plan.");
    }

    const file = elements.sourceFileInput.files?.[0];
    if (!file) {
      throw new Error("Choose a source file to use as the source document.");
    }

    setBusy(elements.analyzeButton, true);
    setStatus("Sending the page schema and source file to the backend.");

    const payload = {
      instructions: elements.instructionsInput.value.trim(),
      form: state.form,
      source: await fileToSourcePayload(file)
    };

    const response = await fetch(`${sanitizeApiBase(elements.apiBaseInput.value)}/api/fill-plan`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    const responseBody = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(responseBody?.error || `Backend request failed with status ${response.status}.`);
    }

    state.plan = responseBody.plan;
    renderResults(state.plan.fields || []);
    setStatus(state.plan.summary || "Review the proposed values before applying them.");
  } catch (error) {
    setStatus(getErrorMessage(error), true);
  } finally {
    setBusy(elements.analyzeButton, false);
    syncApplyButton();
  }
}

async function applySelectedFields() {
  try {
    if (!state.activeTabId || !state.plan?.fields?.length) {
      throw new Error("There is no reviewed fill plan to apply.");
    }

    const selectedFieldIds = Array.from(
      elements.resultsList.querySelectorAll('input[type="checkbox"][data-field-id]:checked')
    ).map((checkbox) => checkbox.getAttribute("data-field-id"));

    const mappings = state.plan.fields
      .filter((field) => selectedFieldIds.includes(field.fieldId))
      .map((field) => ({
        fieldId: field.fieldId,
        proposedValue: field.proposedValue
      }));

    if (mappings.length === 0) {
      throw new Error("Select at least one proposed field before applying.");
    }

    setBusy(elements.applyButton, true);
    setStatus("Applying selected values to the page.");

    const activeTab = await chrome.tabs.get(state.activeTabId);
    await ensurePageAccess(activeTab);

    const response = await chrome.tabs.sendMessage(state.activeTabId, {
      type: "IMAGE2FORM_APPLY_FILL",
      mappings
    });

    if (!response?.ok) {
      throw new Error(response?.error || "The extension could not apply the fill plan.");
    }

    const skippedCount = response.result?.skipped?.length || 0;
    setStatus(`Applied ${response.result?.appliedCount || 0} field${response.result?.appliedCount === 1 ? "" : "s"}${skippedCount ? `, skipped ${skippedCount}` : ""}.`);
  } catch (error) {
    setStatus(getErrorMessage(error), true);
  } finally {
    setBusy(elements.applyButton, false);
    syncApplyButton();
  }
}

async function ensurePageAccess(tab) {
  if (!tab?.id) {
    throw new Error("Could not find an active browser tab.");
  }

  if (await tryEnsureContentScript(tab.id)) {
    return;
  }

  await ensureHostPermission();

  if (await tryEnsureContentScript(tab.id)) {
    return;
  }

  const refreshedTab = await chrome.tabs.get(tab.id);
  const parsedUrl = parseUrl(refreshedTab?.url || "");

  if (!parsedUrl) {
    throw new Error("The extension still cannot read this page. If this is a local file, enable 'Allow access to file URLs'.");
  }

  if (parsedUrl.protocol === "file:") {
    throw new Error("File pages need the extension's 'Allow access to file URLs' setting enabled before Image2Form can read them.");
  }

  if (!["http:", "https:"].includes(parsedUrl.protocol)) {
    throw new Error("Image2Form can only inspect normal http or https pages, not browser-internal pages like chrome:// or extension pages.");
  }

  await ensureContentScript(tab.id);
}

async function ensureHostPermission() {
  const supportedOrigins = ["http://*/*", "https://*/*"];
  const alreadyGranted = await chrome.permissions.contains({
    origins: supportedOrigins
  });

  if (alreadyGranted) {
    return;
  }

  const granted = await chrome.permissions.request({
    origins: supportedOrigins
  });

  if (!granted) {
    throw new Error("Image2Form needs site access permission to read and fill forms on web pages.");
  }
}

async function ensureContentScript(tabId) {
  const injected = await tryEnsureContentScript(tabId);
  if (injected) {
    return;
  }

  throw new Error("The extension could not access this page.");
}

async function tryEnsureContentScript(tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, { type: "IMAGE2FORM_PING" });
    return true;
  } catch (_error) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ["content-script.js"]
      });
      return true;
    } catch (_innerError) {
      return false;
    }
  }
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true
  });

  if (!tab?.id) {
    throw new Error("Could not find an active browser tab.");
  }

  return tab;
}

function renderResults(fields) {
  elements.resultsList.innerHTML = "";

  if (!fields.length) {
    elements.resultsEmpty.hidden = false;
    elements.resultsList.hidden = true;
    syncApplyButton();
    return;
  }

  elements.resultsEmpty.hidden = true;
  elements.resultsList.hidden = false;

  for (const field of fields) {
    elements.resultsList.appendChild(createResultCard(field));
  }

  syncApplyButton();
}

function createResultCard(field) {
  const card = document.createElement("article");
  card.className = "result-item";

  const confidenceClass = getConfidenceClass(field.confidence);
  const checked = field.needsConfirmation ? "" : "checked";

  card.innerHTML = `
    <div class="result-topline">
      <label class="result-choice">
        <input type="checkbox" data-field-id="${escapeHtml(field.fieldId)}" ${checked}>
        <span class="result-label">
          <strong>${escapeHtml(field.fieldLabel || "Untitled field")}</strong>
          <span class="result-meta">${escapeHtml(field.fieldType || "text")} • ${escapeHtml(field.sourceReference || "source not specified")}</span>
        </span>
      </label>
      <span class="badge ${confidenceClass}">${renderConfidence(field.confidence)}</span>
    </div>
    <div class="result-value">${escapeHtml(renderValue(field.proposedValue))}</div>
    <p class="result-reason">${escapeHtml(field.reason || "No reason provided.")}</p>
  `;

  return card;
}

function syncApplyButton() {
  elements.applyButton.disabled = !Boolean(state.plan?.fields?.length);
}

function setStatus(message, isError = false) {
  elements.statusText.textContent = message;
  elements.statusText.style.color = isError ? "var(--danger)" : "var(--muted)";
}

function setBusy(button, isBusy) {
  button.disabled = isBusy;
  button.dataset.originalLabel ||= button.textContent;
  button.textContent = isBusy ? "Working..." : button.dataset.originalLabel;
}

function fileToSourcePayload(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      resolve({
        name: file.name,
        mimeType: file.type || guessMimeType(file.name),
        dataUrl: String(reader.result)
      });
    };

    reader.onerror = () => {
      reject(new Error("The selected file could not be read."));
    };

    reader.readAsDataURL(file);
  });
}

function sanitizeApiBase(value) {
  return value.replace(/\/+$/, "") || "http://localhost:8787";
}

function parseUrl(value) {
  try {
    return new URL(value);
  } catch (_error) {
    return null;
  }
}

function guessMimeType(fileName) {
  const lower = fileName.toLowerCase();

  if (lower.endsWith(".pdf")) {
    return "application/pdf";
  }

  if (lower.endsWith(".docx")) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }

  if (lower.endsWith(".xlsx")) {
    return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  }

  if (lower.endsWith(".csv")) {
    return "text/csv";
  }

  if (lower.endsWith(".txt")) {
    return "text/plain";
  }

  return "application/octet-stream";
}

function getConfidenceClass(confidence) {
  if (confidence >= 0.8) {
    return "badge-high";
  }

  if (confidence >= 0.55) {
    return "badge-medium";
  }

  return "badge-low";
}

function renderConfidence(confidence) {
  return `${Math.round(Number(confidence || 0) * 100)}% confidence`;
}

function renderValue(value) {
  if (typeof value === "boolean") {
    return value ? "Checked" : "Unchecked";
  }

  if (value == null || value === "") {
    return "Empty suggestion";
  }

  return String(value);
}

function getErrorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
