import * as pdfjsLib from './vendor/pdf.min.mjs';
import * as pdfjsViewer from './vendor/pdf_viewer.mjs';

const eventBus = new pdfjsViewer.EventBus();
const linkService = new pdfjsViewer.PDFLinkService({ eventBus });
const findController = new pdfjsViewer.PDFFindController({ linkService, eventBus });
const pdfViewer = new pdfjsViewer.PDFViewer({
  container: document.getElementById('viewerContainer'),
  viewer: document.getElementById('viewer'),
  eventBus,
  linkService,
  findController,
  textLayerMode: 1,
});

const error = document.getElementById('error');
const pageNumber = document.getElementById('page-number');
const pageTotal = document.getElementById('page-total');
const zoomLevel = document.getElementById('zoom-level');
const searchInput = document.getElementById('search-input');
const searchCount = document.getElementById('search-count');
const tabId = new URLSearchParams(window.location.search).get('tabId');

let pdfDocument;
let pdfFilename = 'document.pdf';
let searchTimer;
let loadingTask;

pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('vendor/pdf.worker.min.mjs');
linkService.setViewer(pdfViewer);

eventBus.on('pagesinit', () => {
  pdfViewer.currentScaleValue = 'page-width';
  pageTotal.textContent = `/ ${pdfViewer.pagesCount}`;
});

eventBus.on('pagechanging', ({ pageNumber: currentPage, pagesCount }) => {
  pageNumber.value = String(currentPage);
  pageTotal.textContent = `/ ${pagesCount}`;
});

eventBus.on('scalechanging', ({ scale }) => {
  zoomLevel.textContent = `${Math.round(scale * 100)}%`;
});

eventBus.on('updatefindmatchescount', ({ matchesCount }) => {
  searchCount.textContent = matchesCount.total
    ? `${matchesCount.current} / ${matchesCount.total}`
    : '0 / 0';
});

eventBus.on('updatefindcontrolstate', ({ state }) => {
  searchInput.setAttribute(
    'aria-invalid',
    state === pdfjsViewer.FindState.NOT_FOUND ? 'true' : 'false'
  );
});

document.getElementById('previous-page').addEventListener('click', () => {
  pdfViewer.currentPageNumber = Math.max(1, pdfViewer.currentPageNumber - 1);
});

document.getElementById('next-page').addEventListener('click', () => {
  pdfViewer.currentPageNumber = Math.min(pdfViewer.pagesCount, pdfViewer.currentPageNumber + 1);
});

pageNumber.addEventListener('change', () => {
  const requestedPage = Number.parseInt(pageNumber.value, 10);
  if (Number.isInteger(requestedPage) && requestedPage >= 1 && requestedPage <= pdfViewer.pagesCount) {
    pdfViewer.currentPageNumber = requestedPage;
  } else {
    pageNumber.value = String(pdfViewer.currentPageNumber);
  }
});

document.getElementById('zoom-out').addEventListener('click', () => {
  pdfViewer.currentScale = Math.max(0.25, pdfViewer.currentScale / 1.1);
});

document.getElementById('zoom-in').addEventListener('click', () => {
  pdfViewer.currentScale = Math.min(5, pdfViewer.currentScale * 1.1);
});

document.getElementById('fit-width').addEventListener('click', () => {
  pdfViewer.currentScaleValue = 'page-width';
});

document.getElementById('rotate').addEventListener('click', () => {
  pdfViewer.pagesRotation = (pdfViewer.pagesRotation + 90) % 360;
});

searchInput.addEventListener('input', () => {
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => {
    if (searchInput.value.trim()) {
      dispatchFind('');
    } else {
      eventBus.dispatch('findbarclose', { source: searchInput });
      searchCount.textContent = '';
      searchInput.setAttribute('aria-invalid', 'false');
    }
  }, 200);
});

searchInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    dispatchFind('again', event.shiftKey);
  } else if (event.key === 'Escape') {
    searchInput.value = '';
    eventBus.dispatch('findbarclose', { source: searchInput });
    searchCount.textContent = '';
    searchInput.setAttribute('aria-invalid', 'false');
  }
});

document.getElementById('search-previous').addEventListener('click', () => {
  dispatchFind('again', true);
});

document.getElementById('search-next').addEventListener('click', () => {
  dispatchFind('again', false);
});

document.getElementById('download').addEventListener('click', downloadPdf);
document.getElementById('print').addEventListener('click', () => window.print());

window.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
    event.preventDefault();
    searchInput.focus();
    searchInput.select();
  }
});

chrome.runtime.sendMessage({ type: 'getPdfSource', tabId }, async (response) => {
  if (chrome.runtime.lastError) {
    showError(chrome.runtime.lastError.message);
    return;
  }

  if (!response || response.error) {
    showError(response ? response.error : 'Could not load the PDF URL.');
    return;
  }

  let sourceUrl;
  try {
    sourceUrl = new URL(response.source);
  } catch (exception) {
    showError('The PDF URL is invalid.');
    return;
  }

  if (!['http:', 'https:', 'file:'].includes(sourceUrl.protocol)) {
    showError('This PDF URL type is not supported.');
    return;
  }

  pdfFilename = sourceUrl.pathname.split('/').pop() || 'document.pdf';
  try {
    pdfFilename = decodeURIComponent(pdfFilename);
  } catch (exception) {
    // Keep the encoded filename if it contains invalid escape sequences.
  }
  document.getElementById('title').textContent = pdfFilename;
  document.title = `${pdfFilename} - PDF Dark Mode`;
  pageTotal.textContent = 'Loading PDF…';

  try {
    loadingTask = pdfjsLib.getDocument({
      url: sourceUrl.href,
      withCredentials: sourceUrl.protocol !== 'file:',
      disableRange: sourceUrl.protocol === 'file:',
      disableStream: sourceUrl.protocol === 'file:',
      cMapUrl: chrome.runtime.getURL('vendor/cmaps/'),
      cMapPacked: true,
      standardFontDataUrl: chrome.runtime.getURL('vendor/standard_fonts/'),
    });

    loadingTask.onProgress = ({ loaded, total }) => {
      if (total > 0) {
        pageTotal.textContent = `Loading ${Math.round((loaded / total) * 100)}%`;
      }
    };

    pdfDocument = await loadingTask.promise;
    pdfViewer.setDocument(pdfDocument);
    linkService.setDocument(pdfDocument, sourceUrl.href);
    findController.setDocument(pdfDocument);
    pageTotal.textContent = `/ ${pdfDocument.numPages}`;
  } catch (loadError) {
    console.error('PDF.js failed to load the PDF:', loadError);
    showError(`Could not open this PDF (${loadError.name}). Check file access and the PDF URL.`);
  }
});

function dispatchFind(type, findPrevious = false) {
  if (!searchInput.value.trim()) {
    return;
  }

  eventBus.dispatch('find', {
    source: searchInput,
    type,
    query: searchInput.value,
    phraseSearch: true,
    caseSensitive: false,
    entireWord: false,
    highlightAll: true,
    findPrevious,
    matchDiacritics: false,
  });
}

async function downloadPdf() {
  if (!pdfDocument) {
    return;
  }

  try {
    const data = await pdfDocument.getData();
    const objectUrl = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = pdfFilename;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  } catch (downloadError) {
    showError(`Could not prepare the PDF download (${downloadError.name}).`);
  }
}

function showError(message) {
  error.textContent = message;
  error.hidden = false;
}
