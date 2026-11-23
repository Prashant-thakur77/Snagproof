// Background service worker. It has no AI in it: the Prompt API and Firebase AI Logic run in the
// side panel document. This worker only opens the panel and hands it selected text.
const MENU_ID = 'snagproof-find-items';

chrome.runtime.onInstalled.addListener(() => {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  chrome.contextMenus.create({
    id: MENU_ID,
    title: 'Find punch items with Snagproof',
    contexts: ['selection'],
  });
});

chrome.runtime.onStartup.addListener(() => {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID) return;
  // Open first, while the click still counts as a user gesture.
  if (tab?.windowId != null) {
    void chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
  }
  const text = (info.selectionText ?? '').trim();
  if (text) {
    void chrome.storage.session.set({ pendingSelection: { text, at: Date.now(), source: 'menu' } });
  }
});
