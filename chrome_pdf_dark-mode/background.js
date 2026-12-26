const sourceKeyPrefix = 'pdf-source-';
const routingTabs = new Set();

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete') {
    routePdfToCustomViewer(tabId, tab.url);
  }
});

chrome.tabs.onActivated.addListener(({ tabId }) => {
  chrome.tabs.get(tabId, (tab) => {
    if (chrome.runtime.lastError) {
      console.warn('Could not inspect the active tab:', chrome.runtime.lastError.message);
      return;
    }

    routePdfToCustomViewer(tabId, tab.url);
  });
});

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove(`${sourceKeyPrefix}${tabId}`);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const extensionUrl = chrome.runtime.getURL('');
  const tabId = message ? Number(message.tabId) : Number.NaN;

  if (
    !message ||
    !sender.url ||
    !sender.url.startsWith(extensionUrl) ||
    message.type !== 'getPdfSource' ||
    !Number.isInteger(tabId)
  ) {
    sendResponse({ error: 'Invalid PDF source request.' });
    return;
  }

  chrome.storage.session.get(`${sourceKeyPrefix}${tabId}`, (stored) => {
    if (chrome.runtime.lastError) {
      sendResponse({ error: chrome.runtime.lastError.message });
      return;
    }

    const source = stored[`${sourceKeyPrefix}${tabId}`];
    if (!source) {
      sendResponse({ error: 'The original PDF URL is unavailable.' });
      return;
    }

    sendResponse({ source });
  });

  return true;
});

function routePdfToCustomViewer(tabId, tabUrl) {
  if (!tabUrl || routingTabs.has(tabId)) {
    return;
  }

  let sourceUrl;
  try {
    sourceUrl = new URL(tabUrl);
  } catch (error) {
    return;
  }

  if (!sourceUrl.pathname.toLowerCase().endsWith('.pdf')) {
    return;
  }

  routingTabs.add(tabId);

  const saveAndNavigate = () => {
    chrome.storage.session.set(
      { [`${sourceKeyPrefix}${tabId}`]: tabUrl },
      () => {
        if (chrome.runtime.lastError) {
          routingTabs.delete(tabId);
          console.error('Could not save the PDF URL:', chrome.runtime.lastError.message);
          return;
        }

        chrome.tabs.update(
          tabId,
          { url: `${chrome.runtime.getURL('viewer.html')}?tabId=${tabId}` },
          () => {
            routingTabs.delete(tabId);
            if (chrome.runtime.lastError) {
              console.error('Could not open the custom PDF viewer:', chrome.runtime.lastError.message);
            }
          }
        );
      }
    );
  };

  if (sourceUrl.protocol === 'file:') {
    chrome.extension.isAllowedFileSchemeAccess((allowed) => {
      if (chrome.runtime.lastError) {
        routingTabs.delete(tabId);
        console.error('Could not check local PDF access:', chrome.runtime.lastError.message);
        return;
      }

      if (!allowed) {
        routingTabs.delete(tabId);
        console.warn('Enable "Allow access to file URLs" to open local PDFs in dark mode.');
        return;
      }

      saveAndNavigate();
    });
    return;
  }

  if (sourceUrl.protocol === 'http:' || sourceUrl.protocol === 'https:') {
    saveAndNavigate();
    return;
  }

  routingTabs.delete(tabId);
}
