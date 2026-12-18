// MCGG imba notes: a tap/click on a hero or commander name opens a popup over the note with the portrait and, when the
// note carries data for it, the hero's cost, synergies, skill and the items recommended for it in the build (the ###
// section) where the name was clicked. Close: Esc, the cross, or a tap on the picture.
//  - PC vault: names are links [[mcgg-<kind>-<Name>.png|Name]] to files in Claude/MCGG/img -> openLinkText is
//    intercepted for those links; item icons are the vault files mcgg-item-<Name>.png.
//  - Phone copy (imba_obsidian.py note --inline): names are <span class="mcgg-pic" data-pic="<kind>-<Name>"> and the
//    pictures sit in an HTML comment at the end of the note (<img data-popup="<kind>-<Name>" src="data:...">);
//    the plugin reads the note text to find them, so no image files are needed on the phone.
//  - Data: <!-- mcgg-data {json} --> at the end of the note (imba_obsidian.py popup_data): {"hero-<Name>": {cost,
//    syn: [[name, breakpoints]], skill, text, scaling, items: {<build heading>: [item...]}}, "cmd-<Name>": {skills}}.
const { Plugin, Modal } = require('obsidian');

const PIC = /^mcgg-[a-z]+-.+\.png$/;

function safe(name) {   // same as imba_obsidian.py safe(): file-name-safe picture key
  return name.replace(/[^\p{L}\p{N} _-]/gu, '_').trim();
}

function esc(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function title(key) {
  return key.replace(/^[a-z]+-/, '').replace(/_/g, ':');
}

function norm(s) {
  return String(s || '').replace(/^#+\s*/, '').replace(/\s+/g, ' ').trim();
}

// The ### heading above the clicked element: reading view (blocks in .markdown-preview-section) or live preview
// (.cm-line rows, headings carry HyperMD-header-N). Stops at a higher-level heading.
function buildOf(el) {
  if (!el || !el.closest) return null;
  let block = null;   // live preview: the outermost row of the editor (table cells are nested editors)
  for (let n = el; n; n = n.parentElement) {
    if (n.parentElement && n.parentElement.classList.contains('cm-content')) block = n;
  }
  if (block) {
    for (let b = block; b; b = b.previousElementSibling) {
      if (b.classList.contains('HyperMD-header-3')) return norm(b.textContent);
      if (b.classList.contains('HyperMD-header-2') || b.classList.contains('HyperMD-header-1')) return null;
    }
    return null;
  }
  block = el.closest('.markdown-preview-section > div') || el.closest('.markdown-rendered > *');
  for (let b = block; b; b = b.previousElementSibling) {
    const h = b.matches('h1,h2,h3') ? b : b.querySelector('h1,h2,h3');
    if (h) return h.tagName === 'H3' ? norm(h.textContent) : null;
  }
  return null;
}

class InfoModal extends Modal {
  constructor(app, opts) {
    super(app);
    this.o = opts;   // {title, src, info, build, icon: name -> src|null}
  }
  onOpen() {
    const { title: t, src, info, build, icon } = this.o;
    const c = this.contentEl;
    this.titleEl.setText(t);
    const top = c.createDiv();
    top.style.cssText = 'display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start';
    if (src) {
      const img = top.createEl('img', { attr: { src } });
      img.style.cssText = 'display:block;width:min(100%,' + (info ? 160 : 320) + 'px);max-height:60vh;object-fit:contain;cursor:zoom-out';
      img.onclick = () => this.close();
    }
    if (!info) return;
    const side = top.createDiv();
    side.style.cssText = 'flex:1 1 180px;min-width:0';
    if (info.cost) side.createDiv({ text: info.cost + ' зол.' }).style.cssText = 'font-weight:600;margin-bottom:4px';
    for (const [name, bps] of info.syn || []) {
      const d = side.createDiv();
      d.style.cssText = 'display:flex;align-items:center;gap:6px;margin:2px 0';
      const s = icon('syn-' + safe(name));
      if (s) d.createEl('img', { attr: { src: s, width: 22, height: 22 } });
      d.createSpan({ text: name }).style.fontWeight = '600';
      if (bps && bps.length) d.createSpan({ text: '  ' + bps.join(' / ') }).style.cssText = 'color:var(--text-muted)';
    }
    if (info.skills) {   // commander
      for (const [name, text] of info.skills) this.para(c, name, text);
      return;
    }
    if (info.skill || info.text) {
      this.para(c, info.skill, info.text);
      for (const s of info.scaling || []) {
        c.createDiv({ text: s }).style.cssText = 'font-size:var(--font-ui-smaller);color:var(--text-muted)';
      }
    }
    const items = info.items || {};
    let keys = Object.keys(items);
    if (build) {
      const hit = keys.find((k) => norm(k) === build) || keys.find((k) => build.startsWith(norm(k).split(' ')[0] + ' '));
      if (hit) keys = [hit];
    }
    for (const k of keys) {
      const h = c.createDiv({ text: 'Предметы: ' + k.replace(/^\d+\.\s*/, '') });
      h.style.cssText = 'font-weight:600;margin-top:12px';
      const row = c.createDiv();
      row.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:4px';
      for (const it of items[k]) {
        const cell = row.createDiv();
        cell.style.cssText = 'display:flex;align-items:center;gap:6px';
        const s = icon('item-' + safe(it));
        if (s) cell.createEl('img', { attr: { src: s, width: 32, height: 32 } });
        cell.createSpan({ text: it });
      }
    }
  }
  para(c, name, text) {
    const p = c.createDiv();
    p.style.cssText = 'margin-top:10px';
    if (name) p.createDiv({ text: name }).style.fontWeight = '600';
    if (text) p.createDiv({ text });
  }
  onClose() {
    this.contentEl.empty();
  }
}

module.exports = class McggPicPopup extends Plugin {
  onload() {
    this.lastEl = null;
    this.dataCache = { path: null, mtime: 0, data: {} };
    this.registerDomEvent(document, 'mousedown', (evt) => { this.lastEl = evt.target; }, { capture: true });

    const ws = this.app.workspace;
    const orig = ws.openLinkText;
    ws.openLinkText = (linktext, sourcePath, ...rest) => {
      const path = String(linktext || '').split('|')[0];
      if (PIC.test(path)) {
        const file = this.app.metadataCache.getFirstLinkpathDest(path, sourcePath || '');
        if (file) {
          const key = path.slice(5, -4);
          const note = this.app.vault.getAbstractFileByPath(sourcePath || '') || ws.getActiveFile();
          const vaultIcon = (k) => {   // k = 'item-<Name>' | 'syn-<Name>'
            const f = this.app.metadataCache.getFirstLinkpathDest('mcgg-' + k + '.png', sourcePath || '');
            return f ? this.app.vault.getResourcePath(f) : null;
          };
          this.show(note, key, title(key), this.app.vault.getResourcePath(file), buildOf(this.lastEl), vaultIcon);
          return Promise.resolve();
        }
      }
      return orig.call(ws, linktext, sourcePath, ...rest);
    };
    this.register(() => { ws.openLinkText = orig; });

    // Live preview moves the cursor into the line on mousedown, which turns the span back into raw HTML before the
    // click lands: swallow the press on a name so the editor never sees it (the click still fires).
    const swallow = (evt) => {
      if (evt.target && evt.target.closest && evt.target.closest('.mcgg-pic')) {
        evt.preventDefault();
        evt.stopPropagation();
      }
    };
    this.registerDomEvent(document, 'pointerdown', swallow, { capture: true });
    this.registerDomEvent(document, 'mousedown', swallow, { capture: true });
    this.registerDomEvent(document, 'click', (evt) => {
      const el = evt.target && evt.target.closest ? evt.target.closest('.mcgg-pic') : null;
      if (!el) return;
      evt.preventDefault();
      evt.stopPropagation();
      this.showInline(el.getAttribute('data-pic'), el.textContent.trim(), buildOf(el));
    }, { capture: true });
  }

  async noteData(file) {
    if (!file || !file.stat) return { text: '', data: {} };
    const text = await this.app.vault.cachedRead(file);
    const dc = this.dataCache;
    if (dc.path !== file.path || dc.mtime !== file.stat.mtime) {
      let data = {};
      const m = text.match(/<!-- mcgg-data\s*(\{[\s\S]*?\})\s*-->/);   // tolerant of \r\n from the clipboard
      if (m) {
        try { data = JSON.parse(m[1]); } catch (e) { console.warn('mcgg-pic-popup: bad mcgg-data', e); }
      }
      const bySafe = {};
      for (const k of Object.keys(data)) bySafe[safe(k)] = data[k];
      this.dataCache = { path: file.path, mtime: file.stat.mtime, data: bySafe };
    }
    return { text, data: this.dataCache.data };
  }

  async show(file, key, label, src, build, icon) {
    const { data } = await this.noteData(file);
    const info = data[safe(key)] || null;
    new InfoModal(this.app, { title: label, src, info, build, icon }).open();
  }

  async showInline(key, label, build) {
    const file = this.app.workspace.getActiveFile();
    if (!file) return;
    const { text } = await this.noteData(file);
    const pic = (k) => {
      const m = text.match(new RegExp('data-popup="' + esc(k) + '" src="([^"]+)"'));
      return m ? m[1] : null;
    };
    let src = key ? pic(key) : null;
    if (!src && label) {   // the data-pic attribute was stripped: find the picture by the name
      const m = text.match(new RegExp('data-popup="([a-z]+)-' + esc(safe(label)) + '" src="([^"]+)"'));
      if (m) { src = m[2]; key = m[1] + '-' + safe(label); }
    }
    if (!src && !key) return;
    this.show(file, key, label || title(key || ''), src, build, pic);
  }
};
