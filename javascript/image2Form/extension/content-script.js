(function () {
  if (window.__image2formInjected) {
    return;
  }

  window.__image2formInjected = true;

  const FIELD_ID_ATTR = "data-image2form-field-id";
  const RADIO_GROUP_ATTR = "data-image2form-radio-group";
  let generatedFieldCount = 0;

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    try {
      if (message?.type === "IMAGE2FORM_PING") {
        sendResponse({ ok: true });
        return;
      }

      if (message?.type === "IMAGE2FORM_PARSE_FORM") {
        sendResponse({
          ok: true,
          form: collectFormSchema()
        });
        return;
      }

      if (message?.type === "IMAGE2FORM_APPLY_FILL") {
        sendResponse({
          ok: true,
          result: applyFillPlan(message.mappings || [])
        });
      }
    } catch (error) {
      sendResponse({
        ok: false,
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });

  function collectFormSchema() {
    const fields = [];
    const radioGroups = new Set();
    const elements = Array.from(document.querySelectorAll("input, textarea, select"));

    for (const element of elements) {
      if (!shouldIncludeElement(element)) {
        continue;
      }

      if (isRadio(element)) {
        const groupKey = getRadioGroupKey(element);
        if (radioGroups.has(groupKey)) {
          continue;
        }

        radioGroups.add(groupKey);
        fields.push(describeRadioGroup(groupKey));
        continue;
      }

      fields.push(describeField(element));
    }

    return {
      page: {
        title: document.title,
        url: window.location.href
      },
      fieldCount: fields.length,
      fields
    };
  }

  function describeField(element) {
    const fieldId = ensureFieldId(element);
    const type = getFieldType(element);
    const label = getFieldLabel(element);
    const options = getOptions(element);

    return {
      fieldId,
      label,
      type,
      name: element.name || "",
      placeholder: element.placeholder || "",
      required: Boolean(element.required || element.getAttribute("aria-required") === "true"),
      currentValue: getCurrentValue(element),
      options
    };
  }

  function describeRadioGroup(groupKey) {
    const radios = Array.from(document.querySelectorAll(`input[type="radio"][${RADIO_GROUP_ATTR}="${cssEscape(groupKey)}"]`));
    const firstRadio = radios[0];
    const selected = radios.find((radio) => radio.checked);
    const options = radios.map((radio) => ({
      value: radio.value || "",
      label: getFieldLabel(radio)
    }));

    return {
      fieldId: groupKey,
      label: getFieldLabel(firstRadio),
      type: "radio",
      name: firstRadio?.name || "",
      placeholder: "",
      required: Boolean(firstRadio?.required),
      currentValue: selected?.value || "",
      options
    };
  }

  function applyFillPlan(mappings) {
    let appliedCount = 0;
    const skipped = [];

    for (const mapping of mappings) {
      const fieldId = mapping?.fieldId;

      if (!fieldId) {
        skipped.push({ fieldId: "", reason: "Missing fieldId" });
        continue;
      }

      const success = applyToField(fieldId, mapping.proposedValue);

      if (success) {
        appliedCount += 1;
      } else {
        skipped.push({ fieldId, reason: "Field not found or value incompatible" });
      }
    }

    return {
      appliedCount,
      skipped
    };
  }

  function applyToField(fieldId, proposedValue) {
    const radioNodes = Array.from(
      document.querySelectorAll(`input[type="radio"][${RADIO_GROUP_ATTR}="${cssEscape(fieldId)}"]`)
    );

    if (radioNodes.length > 0) {
      return applyToRadioGroup(radioNodes, proposedValue);
    }

    const element = document.querySelector(`[${FIELD_ID_ATTR}="${cssEscape(fieldId)}"]`);
    if (!element) {
      return false;
    }

    if (element.tagName === "SELECT") {
      return applyToSelect(element, proposedValue);
    }

    if (element.tagName === "TEXTAREA") {
      setElementValue(element, String(proposedValue ?? ""));
      return true;
    }

    if (element.tagName === "INPUT") {
      const inputType = (element.type || "text").toLowerCase();

      if (inputType === "checkbox") {
        element.checked = toBoolean(proposedValue);
        dispatchFieldEvents(element);
        flashElement(element);
        return true;
      }

      setElementValue(element, String(proposedValue ?? ""));
      return true;
    }

    return false;
  }

  function applyToSelect(element, proposedValue) {
    const normalizedTarget = normalize(String(proposedValue ?? ""));
    const matchingOption = Array.from(element.options).find((option) => {
      return (
        normalize(option.value) === normalizedTarget ||
        normalize(option.textContent || "") === normalizedTarget
      );
    });

    if (!matchingOption) {
      return false;
    }

    element.value = matchingOption.value;
    dispatchFieldEvents(element);
    flashElement(element);
    return true;
  }

  function applyToRadioGroup(radios, proposedValue) {
    const normalizedTarget = normalize(String(proposedValue ?? ""));
    const matchingRadio = radios.find((radio) => {
      return (
        normalize(radio.value) === normalizedTarget ||
        normalize(getFieldLabel(radio)) === normalizedTarget
      );
    });

    if (!matchingRadio) {
      return false;
    }

    matchingRadio.checked = true;
    dispatchFieldEvents(matchingRadio);
    flashElement(matchingRadio);
    return true;
  }

  function setElementValue(element, value) {
    element.focus();
    element.value = value;
    dispatchFieldEvents(element);
    flashElement(element);
  }

  function dispatchFieldEvents(element) {
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
    element.blur();
  }

  function flashElement(element) {
    const previousOutline = element.style.outline;
    const previousTransition = element.style.transition;

    element.style.transition = "outline-color 120ms ease";
    element.style.outline = "2px solid #17b26a";

    window.setTimeout(() => {
      element.style.outline = previousOutline;
      element.style.transition = previousTransition;
    }, 1000);
  }

  function shouldIncludeElement(element) {
    if (!element || !(element instanceof HTMLElement)) {
      return false;
    }

    if (element.disabled) {
      return false;
    }

    if (element instanceof HTMLInputElement) {
      const type = (element.type || "text").toLowerCase();
      if (["hidden", "submit", "button", "reset", "file", "image"].includes(type)) {
        return false;
      }
    }

    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);

    if (style.display === "none" || style.visibility === "hidden") {
      return false;
    }

    if (rect.width === 0 && rect.height === 0) {
      return false;
    }

    return true;
  }

  function ensureFieldId(element) {
    const existing = element.getAttribute(FIELD_ID_ATTR);
    if (existing) {
      return existing;
    }

    if (isRadio(element)) {
      const groupKey = getRadioGroupKey(element);
      element.setAttribute(RADIO_GROUP_ATTR, groupKey);
      element.setAttribute(FIELD_ID_ATTR, groupKey);
      return groupKey;
    }

    const preferredBits = [element.name, element.id, getFieldLabel(element)]
      .map((part) => normalizeForId(part))
      .filter(Boolean);
    const generatedId = preferredBits.length > 0
      ? `field-${preferredBits.join("-")}-${generatedFieldCount++}`
      : `field-${generatedFieldCount++}`;

    element.setAttribute(FIELD_ID_ATTR, generatedId);
    return generatedId;
  }

  function getRadioGroupKey(element) {
    const groupName = element.name || element.id || `radio-${generatedFieldCount++}`;
    const groupKey = `radio-${normalizeForId(groupName)}`;
    const groupElements = element.name
      ? document.querySelectorAll(`input[type="radio"][name="${cssEscape(element.name)}"]`)
      : [element];

    if (groupElements.length > 0) {
      Array.from(groupElements).forEach((radio) => {
        radio.setAttribute(RADIO_GROUP_ATTR, groupKey);
        radio.setAttribute(FIELD_ID_ATTR, groupKey);
      });
    } else {
      element.setAttribute(RADIO_GROUP_ATTR, groupKey);
      element.setAttribute(FIELD_ID_ATTR, groupKey);
    }

    return groupKey;
  }

  function getFieldLabel(element) {
    if (!element) {
      return "";
    }

    const ariaLabel = element.getAttribute("aria-label");
    if (ariaLabel) {
      return ariaLabel.trim();
    }

    const id = element.id;
    if (id) {
      const explicitLabel = document.querySelector(`label[for="${cssEscape(id)}"]`);
      if (explicitLabel?.textContent?.trim()) {
        return collapseWhitespace(explicitLabel.textContent);
      }
    }

    const wrappingLabel = element.closest("label");
    if (wrappingLabel?.textContent?.trim()) {
      return collapseWhitespace(wrappingLabel.textContent);
    }

    const labelledBy = element.getAttribute("aria-labelledby");
    if (labelledBy) {
      const text = labelledBy
        .split(/\s+/)
        .map((labelId) => document.getElementById(labelId)?.textContent?.trim() || "")
        .filter(Boolean)
        .join(" ");

      if (text) {
        return collapseWhitespace(text);
      }
    }

    const nearby = element
      .closest("div, section, td, th, li, p, form")
      ?.querySelector("label, legend, strong, span");
    if (nearby?.textContent?.trim()) {
      return collapseWhitespace(nearby.textContent);
    }

    return element.placeholder || element.name || element.id || "Unnamed field";
  }

  function getFieldType(element) {
    if (element instanceof HTMLTextAreaElement) {
      return "textarea";
    }

    if (element instanceof HTMLSelectElement) {
      return "select";
    }

    if (!(element instanceof HTMLInputElement)) {
      return "text";
    }

    const type = (element.type || "text").toLowerCase();
    if (type === "checkbox" || type === "radio" || type === "date" || type === "email" || type === "tel" || type === "number") {
      return type;
    }

    return "text";
  }

  function getCurrentValue(element) {
    if (element instanceof HTMLInputElement && element.type === "checkbox") {
      return element.checked;
    }

    return element.value || "";
  }

  function getOptions(element) {
    if (element instanceof HTMLSelectElement) {
      return Array.from(element.options)
        .map((option) => ({
          value: option.value,
          label: collapseWhitespace(option.textContent || "")
        }))
        .filter((option) => option.label || option.value);
    }

    return [];
  }

  function isRadio(element) {
    return element instanceof HTMLInputElement && element.type === "radio";
  }

  function toBoolean(value) {
    if (typeof value === "boolean") {
      return value;
    }

    const normalized = normalize(String(value ?? ""));
    return ["true", "yes", "1", "checked", "on"].includes(normalized);
  }

  function collapseWhitespace(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function normalize(value) {
    return collapseWhitespace(value).toLowerCase();
  }

  function normalizeForId(value) {
    return normalize(value).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }

  function cssEscape(value) {
    if (window.CSS?.escape) {
      return window.CSS.escape(value);
    }

    return String(value).replace(/"/g, '\\"');
  }
})();
