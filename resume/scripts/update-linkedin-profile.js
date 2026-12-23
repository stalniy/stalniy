// This script is aimed to be run in the browser Dev Console
// on Experience page.
// Used on 23.12.2026

// Prompt:
// Put emphasis on product, security, distributed systems and platform engineering, in this particular order.
// Ensure to include more broad experience instead of re-enforcing the same skill.
// Linkedin highlights is restricted by 2000 chars.

// write a JS array of updates per role: Every item in updates array is an object
// of 3 props: id (linkedin position id), company (name of the company), description (linkedin highlights textarea)
// linkedin position id can be extracted from Experience HTML page.

const updates = [

];

// Update one role.
// await updateExperience(updates[0]);

// Update all roles.
// for (const update of updates) {
//   await updateExperience(update);
// }

async function updateExperience({ id, company, description }) {
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  async function waitFor(find, message, timeout = 20000) {
    const deadline = Date.now() + timeout;

    while (Date.now() < deadline) {
      const result = find();
      if (result) return result;
      await sleep(200);
    }

    throw new Error(`${company}: ${message}`);
  }

  const visible = el =>
    el.isConnected && el.getClientRects().length > 0;

  const getEditor = () => document.querySelector(
    '[contenteditable="true"][aria-label="Highlights, maximum 2,000 characters"]'
  );

  const getEditLink = () => document.querySelector(
    `a[componentkey="sstotskyi_position_${id}_edit"]`
  );

  const normalize = text => text.replace(/\s+/g, "");

  const isUpdated = () => {
    const row = getEditLink()?.closest(
      '[componentkey^="entity-collection-item-"]'
    );

    const rendered = row?.querySelector(
      '[data-testid="expandable-text-box"]'
    );

    return rendered &&
      normalize(rendered.textContent).includes(normalize(description));
  };

  if (!description || description.length > 2000) {
    throw new Error(`${company}: invalid description length`);
  }

  if (getEditor()) {
    throw new Error("Close the currently open editor first.");
  }

  if (isUpdated()) {
    console.log(`${company}: already updated`);
    return;
  }

  // Open the role editor.
  const edit = await waitFor(getEditLink, "Edit link missing");
  edit.scrollIntoView({ block: "center" });
  edit.click();

  const editor = await waitFor(getEditor, "Highlights editor missing");

  // Select existing content.
  editor.focus();

  const range = document.createRange();
  range.selectNodeContents(editor);

  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);

  await sleep(150);

  // Construct clipboard content with preserved paragraphs.
  const html = document.createElement("div");

  for (const line of description.split("\n")) {
    const paragraph = document.createElement("p");
    paragraph.textContent = line;
    html.appendChild(paragraph);
  }

  const clipboard = new DataTransfer();
  clipboard.setData("text/plain", description);
  clipboard.setData("text/html", html.innerHTML);

  editor.dispatchEvent(new ClipboardEvent("paste", {
    clipboardData: clipboard,
    bubbles: true,
    cancelable: true
  }));

  // Verify content and LinkedIn's character counter.
  await waitFor(() => {
    const content = [...editor.children]
      .map(paragraph => paragraph.textContent)
      .join("\n");

    const counter = document.getElementById(
      "descriptionCounterRefProfilePositionForm"
    );

    const count = Number(
      counter?.textContent.split("/")[0].replace(/,/g, "")
    );

    return content === description && count === description.length;
  }, "Highlights content or character count did not match");

  // Locate the Save button in the modal.
  const scope = editor.closest(
    '[role="dialog"], [aria-modal="true"], dialog'
  ) || document;

  const save = await waitFor(() => {
    const buttons = [...scope.querySelectorAll("button")]
      .filter(button =>
        visible(button) &&
        !button.disabled &&
        button.getAttribute("aria-disabled") !== "true" &&
        (
          button.textContent.trim() === "Save" ||
          button.getAttribute("aria-label") === "Save"
        )
      );

    return buttons.length === 1 ? buttons[0] : null;
  }, "Save button missing");

  save.click();

  // Verify that the modal closed and the description was saved.
  await waitFor(
    () => !getEditor() && isUpdated(),
    "Saved description could not be verified"
  );

  console.log(`Updated ${company} (${description.length}/2000)`);
}
