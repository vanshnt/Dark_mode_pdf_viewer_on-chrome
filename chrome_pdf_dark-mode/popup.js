const status = document.getElementById('status');

chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
  if (!tab || !tab.url) {
    status.textContent = 'Could not identify the active tab.';
    return;
  }

  let url;
  try {
    url = new URL(tab.url);
  } catch (error) {
    status.textContent = 'Open a PDF to use automatic dark mode.';
    return;
  }

  if (url.pathname.endsWith('/viewer.html')) {
    showSourceStatus(tab.id);
    return;
  }

  if (url.pathname.toLowerCase().endsWith('.pdf')) {
    showPdfStatus(tab.url);
    return;
  }

  status.textContent = 'Open a PDF to use automatic dark mode.';
});

function showSourceStatus(tabId) {
  chrome.runtime.sendMessage({ type: 'getPdfSource', tabId }, (response) => {
    if (chrome.runtime.lastError || !response || response.error) {
      status.textContent = 'Could not identify the PDF in the custom viewer.';
      return;
    }

    showPdfStatus(response.source);
  });
}

function showPdfStatus(source) {
  let url;
  try {
    url = new URL(source);
  } catch (error) {
    status.textContent = 'The PDF URL is invalid.';
    return;
  }

  if (url.protocol === 'file:') {
    chrome.extension.isAllowedFileSchemeAccess((allowed) => {
      status.textContent = allowed
        ? 'Local PDF is open in the dark viewer.'
        : 'Enable “Allow access to file URLs” in this extension’s details.';
    });
    return;
  }

  status.textContent = 'PDF is open in the dark viewer.';
}
