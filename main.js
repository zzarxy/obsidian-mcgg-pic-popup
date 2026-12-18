// MCGG imba notes: a tap/click on a hero or commander name shows its portrait in a popup over the note.
// Close: Esc, the cross, or a tap on the picture.
//  - PC vault: names are links [[mcgg-<kind>-<Name>.png|Name]] to files in Claude/MCGG/img -> openLinkText is
//    intercepted for those links.
//  - Phone copy (imba_obsidian.py note --inline): names are <span class="mcgg-pic" data-pic="<kind>-<Name>"> and the
//    pictures sit in an HTML comment at the end of the note (<img data-popup="<kind>-<Name>" src="data:...">);
//    the plugin reads the note text to find them, so no image files are needed on the phone.
const { Plugin, Modal } = require('obsidian');

const PIC = /^mcgg-[a-z]+-.+\.png$/;

class PicModal extends Modal {
  constructor(app, src, title) {
    super(app);
    this.src = src;
    this.title = title;
  }
  onOpen() {
    this.titleEl.setText(this.title);
    const img = this.contentEl.createEl('img', { attr: { src: this.src } });
    img.style.cssText = 'display:block;margin:0 auto;width:min(100%,320px);max-height:70vh;object-fit:contain;cursor:zoom-out';
    img.onclick = () => this.close();
  }
  onClose() {
    this.contentEl.empty();
  }
}

function esc(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function title(key) {
  return key.replace(/^[a-z]+-/, '').replace(/_/g, ':');
}

module.exports = class McggPicPopup extends Plugin {
  onload() {
    const ws = this.app.workspace;
    const orig = ws.openLinkText;
    ws.openLinkText = (linktext, sourcePath, ...rest) => {
      const path = String(linktext || '').split('|')[0];
      if (PIC.test(path)) {
        const file = this.app.metadataCache.getFirstLinkpathDest(path, sourcePath || '');
        if (file) {
          new PicModal(this.app, this.app.vault.getResourcePath(file), title(path.slice(5, -4))).open();
          return Promise.resolve();
        }
      }
      return orig.call(ws, linktext, sourcePath, ...rest);
    };
    this.register(() => { ws.openLinkText = orig; });

    this.registerDomEvent(document, 'click', (evt) => {
      const el = evt.target && evt.target.closest ? evt.target.closest('.mcgg-pic') : null;
      if (!el) return;
      evt.preventDefault();
      evt.stopPropagation();
      this.showInline(el.getAttribute('data-pic'), el.textContent.trim());
    }, { capture: true });
  }

  async showInline(key, label) {
    const file = this.app.workspace.getActiveFile();
    if (!file) return;
    const text = await this.app.vault.cachedRead(file);
    let m = null;
    if (key) {
      m = text.match(new RegExp('data-popup="' + esc(key) + '" src="([^"]+)"'));
    }
    if (!m && label) {   // the data-pic attribute was stripped: find the picture by the name
      m = text.match(new RegExp('data-popup="[a-z]+-' + esc(label.replace(/:/g, '_')) + '" src="([^"]+)"'));
    }
    if (m) new PicModal(this.app, m[1], label || title(key || '')).open();
  }
};
