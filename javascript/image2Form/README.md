# Image2Form

Image2Form is an MVP scaffold for a browser extension that reads a web form, accepts a source document as the source of truth, asks an AI model to build a structured fill plan, and lets the user review values before applying them.

## What is implemented

- A Manifest V3 browser extension in `extension/`
- A side panel flow for:
  - scanning the active page for form fields
  - uploading an image, PDF, DOCX, XLSX, CSV, or text file
  - sending the page schema, file, and instructions to a backend
  - reviewing proposed values
  - applying approved values back into the page
- A Node backend in `server/` with an OpenAI-powered `/api/fill-plan` endpoint

## Current MVP limits

- Supported source files: images, PDFs, DOCX, XLSX, CSV, and text files
- Supported target fields: text inputs, textareas, selects, checkboxes, and radio groups
- No auto-submit
- No data persistence by default
- Legacy `.doc` and `.xls` files are still future work

## Project structure

```text
extension/
  background.js
  content-script.js
  manifest.json
  sidepanel.css
  sidepanel.html
  sidepanel.js
demo/
  sample-form.html
server/
  package.json
  .env.example
  src/
    fillPlanService.js
    index.js
    schema.js
```

## Run the backend

1. Install dependencies:

```bash
npm --prefix server install
```

2. Copy `server/.env.example` to `server/.env` and set your OpenAI API key.

3. Start the API:

```bash
npm run dev:server
```

The backend listens on `http://localhost:8787`.

## Local demo page

For a predictable test target, open [demo/sample-form.html](demo/sample-form.html) in your browser and use it as the active tab when testing the extension.

## Load the extension

1. Open `chrome://extensions` or `edge://extensions`.
2. Enable Developer mode.
3. Choose **Load unpacked**.
4. Select the `extension/` folder.
5. Open any normal webpage with a form and click the extension action to open the side panel.

## Notes

- The extension uses `activeTab` + `scripting` so it only inspects the current page when the user invokes it.
- The backend is where the OpenAI key lives; the extension never ships an API key.
- If the active page is a restricted browser page such as the Chrome Web Store or `chrome://`, form scanning will fail by design.
