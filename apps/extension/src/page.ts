// Reads from and writes to the page in the active tab. Uses activeTab + scripting, so it works on the tab
// where the person opened Snagproof (toolbar button or right-click menu).

async function activeTabId(): Promise<number> {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (tab?.id == null) throw new Error('No active tab');
  return tab.id;
}

/** The text the person has selected on the page, or '' when nothing is selected. */
export async function readSelection(): Promise<string> {
  const tabId = await activeTabId();
  const results = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: () => {
      const sel = window.getSelection()?.toString() ?? '';
      if (sel.trim()) return sel;
      const el = document.activeElement as HTMLTextAreaElement | HTMLInputElement | null;
      if (el && typeof el.selectionStart === 'number' && typeof el.value === 'string') {
        return el.value.slice(el.selectionStart, el.selectionEnd ?? el.selectionStart);
      }
      return '';
    },
  });
  return results.map((r) => (typeof r.result === 'string' ? r.result : '')).find((t) => t.trim()) ?? '';
}

/** Inserts text at the cursor in the focused text box or editable area. Resolves false if nothing is focused. */
export async function insertIntoPage(text: string): Promise<boolean> {
  const tabId = await activeTabId();
  const results = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    args: [text],
    func: (value: string) => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return false;
      if (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && /^(text|search|email|url|)$/.test(el.type))) {
        const start = el.selectionStart ?? el.value.length;
        const end = el.selectionEnd ?? start;
        el.setRangeText(value, start, end, 'end');
        el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: value }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }
      if (el.isContentEditable) {
        el.focus();
        const ok = document.execCommand('insertText', false, value);
        if (!ok) el.append(document.createTextNode(value));
        return true;
      }
      return false;
    },
  });
  return results.some((r) => r.result === true);
}
