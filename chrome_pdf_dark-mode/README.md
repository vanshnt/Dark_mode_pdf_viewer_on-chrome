# Description

  Automatically opens PDF files in a dark PDF.js viewer with text selection, search, page navigation, zoom, rotation, download, and print controls.

# Installation
  make a clone on your system...

## open chrome://extensions
  Open the Extension Management page by navigating to [chrome://extensions](chrome://extensions).
  
  or
  
  Alternatively, open this page by clicking on the Extensions menu button and selecting Manage Extensions at the bottom of the menu.
  
  or
  
  Alternatively, open this page by clicking on the Chrome menu, hovering over More Tools then selecting Extensions
  
  <img src="./images/ext.png" width="500">

 ## toggle Developers mode
  Enable Developer Mode by clicking the toggle switch next to Developer mode.

 ## select the directory
  Click the Load unpacked button and select the directory for this extension.

 ## you are good to go👍

The extension detects URLs ending in `.pdf` and renders them in its own PDF.js-powered viewer. To use it with local PDF files, enable **Allow access to file URLs** on the extension's details page in Chrome.

The PDF.js runtime is bundled under `vendor/`; its license is included there.
