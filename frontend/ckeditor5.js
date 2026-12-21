import {
  AccessibilityHelp,
  Alignment,
  Autoformat,
  AutoImage,
  AutoLink,
  BlockQuote,
  Bold,
  ButtonView,
  Code,
  CodeBlock,
  Essentials,
  FindAndReplace,
  FontBackgroundColor,
  FontColor,
  FontFamily,
  FontSize,
  GeneralHtmlSupport,
  Heading,
  Highlight,
  HorizontalLine,
  IconImageAssetManager,
  Image,
  ImageCaption,
  ImageInsert,
  ImageResize,
  ImageStyle,
  ImageToolbar,
  ImageUpload,
  Indent,
  IndentBlock,
  Italic,
  Link,
  LinkImage,
  List,
  ListProperties,
  MediaEmbed,
  Paragraph,
  PasteFromOffice,
  RemoveFormat,
  ShowBlocks,
  SourceEditing,
  SpecialCharacters,
  SpecialCharactersEssentials,
  Style,
  Strikethrough,
  Subscript,
  Superscript,
  Table,
  TableCaption,
  TableCellProperties,
  TableColumnResize,
  TableProperties,
  TableToolbar,
  TodoList,
  Underline
} from 'ckeditor5';
import { ClassicEditor } from 'ckeditor5';
import 'ckeditor5/ckeditor5.css';
import editorStyles from 'ckeditor5/ckeditor5.css?inline';
import redmineStyles from '../assets/stylesheets/editor.css?inline';

let shadowStyles;

function createShadowRoot(host) {
  if (!shadowStyles) {
    shadowStyles = [editorStyles, redmineStyles].map(css => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      return sheet;
    });
  }
  const root = host.attachShadow({ mode: 'open' });
  root.adoptedStyleSheets = shadowStyles;
  return root;
}

class RedmineUploadAdapter {
  constructor(loader, editor) {
    this.loader = loader;
    this.editor = editor;
    this.controller = new AbortController();
  }

  async upload() {
    const file = await this.loader.file;
    const uploadUrl = this.editor.config.get('redmineUpload.uploadUrl');
    const form = this.editor.config.get('redmineUpload.sourceElement')?.closest('form');
    const attachmentInput = form?.querySelector('.attachments_form input[type="file"][name^="attachments["]');

    if (!uploadUrl || !form || !attachmentInput) {
      throw new Error('Uploads are not available in this form.');
    }

    const body = new FormData();
    body.append('upload', file, file.name);

    const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content;
    const response = await fetch(uploadUrl, {
      method: 'POST',
      body,
      credentials: 'same-origin',
      headers: csrfToken ? { 'X-CSRF-Token': csrfToken, Accept: 'text/plain' } : { Accept: 'text/plain' },
      signal: this.controller.signal
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.url || !payload.token) {
      throw new Error(payload.error || `Upload failed (${response.status}).`);
    }

    this.addAttachmentFields(form, payload);
    return { default: payload.url };
  }

  abort() {
    this.controller.abort();
  }

  addAttachmentFields(form, payload) {
    if (form.querySelector(`[data-ckeditor-attachment-id="${payload.id}"]`)) return;

    const key = `ckeditor_${payload.id}`;
    const fields = document.createElement('span');
    fields.hidden = true;
    fields.dataset.ckeditorAttachmentId = payload.id;
    fields.innerHTML =
      `<input type="hidden" name="attachments[${key}][token]">` +
      `<input type="hidden" name="attachments[${key}][filename]">`;
    fields.children[0].value = payload.token;
    fields.children[1].value = payload.filename;
    form.append(fields);
  }
}

function RedmineUpload(editor) {
  editor.plugins.get('FileRepository').createUploadAdapter = loader => new RedmineUploadAdapter(loader, editor);
}

const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|svg|bmp)(?:[?#].*)?$/i;

function normalizeAttachmentUrl(href, name) {
  if (!href) return null;
  if (href.includes('/attachments/download/')) return href;
  const match = href.match(/^(.*\/attachments\/)(\d+)(?:\/([^/?#]+))?/);
  if (!match) return null;
  const prefix = match[1];
  const id = match[2];
  const fileName = match[3] || encodeURIComponent(name);
  return `${prefix}download/${id}/${fileName}`;
}

function extractImagesFromRoot(rootElement, sourceLabel) {
  const anchors = Array.from(rootElement.querySelectorAll('a[href*="/attachments/"]'));
  const result = [];

  for (const a of anchors) {
    const href = a.getAttribute('href') || '';
    const name = (a.textContent || '').trim() || decodeURIComponent(href.split('/').pop() || '');
    if (!name || (!IMAGE_EXT_RE.test(name) && !IMAGE_EXT_RE.test(href))) continue;

    const url = normalizeAttachmentUrl(href, name);
    if (url) {
      result.push({ name, url, source: sourceLabel });
    }
  }
  return result;
}
function detectProjectFilesUrl() {
  const filesTab = document.querySelector('#main-menu a.files[href*="/projects/"]');
  if (filesTab) return filesTab.getAttribute('href');

  const projectLink = document.querySelector('h1 a[href*="/projects/"], #header a[href*="/projects/"]');
  if (projectLink) {
    const base = projectLink.getAttribute('href').replace(/\/$/, '');
    return `${base}/files`;
  }

  const match = window.location.pathname.match(/^(.*\/projects\/[^/]+)/);
  return match ? `${match[1]}/files` : null;
}

async function collectAllProjectImages() {
  const map = new Map();

  const localContainer = document.createElement('div');
  document.querySelectorAll('.attachments, .attachments_fields').forEach(el => {
    localContainer.appendChild(el.cloneNode(true));
  });
  for (const item of extractImagesFromRoot(localContainer, 'Текущая страница')) {
    map.set(item.url, item);
  }

  const filesUrl = detectProjectFilesUrl();
  if (filesUrl) {
    try {
      const resp = await fetch(filesUrl, { credentials: 'same-origin' });
      if (resp.ok) {
        const html = await resp.text();
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const filesTable = doc.querySelector('table.files, #content');
        if (filesTable) {
          for (const item of extractImagesFromRoot(filesTable, 'Файлы проекта')) {
            if (!map.has(item.url)) {
              map.set(item.url, item);
            }
          }
        }
      }
    } catch (_) {
      // Модуль «Файлы» отключён или недоступен
    }
  }

  return Array.from(map.values());
}

function openImageGalleryModal(editor) {
  const existing = document.getElementById('rm-ck-gallery-overlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'rm-ck-gallery-overlay';
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px;font-family:sans-serif;';

  const modal = document.createElement('div');
  modal.style.cssText =
    'background:#fff;border-radius:6px;width:min(860px,96vw);max-height:85vh;display:flex;flex-direction:column;box-shadow:0 12px 32px rgba(0,0,0,.28);overflow:hidden;';

  modal.innerHTML =
    '<div style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid #ddd;background:#f7f9fb;">' +
    '<strong style="font-size:15px;color:#222;">Выбор изображения из проекта</strong>' +
    '<button type="button" data-close style="border:none;background:none;font-size:20px;line-height:1;cursor:pointer;color:#666;">&times;</button>' +
    '</div>' +
    '<div style="padding:10px 16px;border-bottom:1px solid #eee;display:flex;gap:8px;">' +
    '<input type="search" data-search placeholder="Поиск по имени файла..." style="flex:1;padding:6px 10px;border:1px solid #ccc;border-radius:4px;font-size:13px;">' +
    '</div>' +
    '<div data-body style="padding:16px;overflow-y:auto;flex:1;min-height:200px;">' +
    '<div style="text-align:center;color:#666;padding:40px 0;">Загрузка списка изображений...</div>' +
    '</div>';

  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  const close = () => {
    document.removeEventListener('keydown', onKeyDown);
    overlay.remove();
  };
  const onKeyDown = e => {
    if (e.key === 'Escape') close();
  };

  document.addEventListener('keydown', onKeyDown);
  overlay.addEventListener('click', e => {
    if (e.target === overlay || e.target.closest('[data-close]')) close();
  });

  const bodyEl = modal.querySelector('[data-body]');
  const searchEl = modal.querySelector('[data-search]');

  collectAllProjectImages().then(allImages => {
    const render = (filter = '') => {
      const q = filter.trim().toLowerCase();
      const filtered = q ? allImages.filter(img => img.name.toLowerCase().includes(q)) : allImages;

      if (!filtered.length) {
        bodyEl.innerHTML = '<div style="text-align:center;color:#777;padding:40px 0;">Изображения не найдены</div>';
        return;
      }

      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:12px;';

      for (const item of filtered) {
        const card = document.createElement('button');
        card.type = 'button';
        card.title = `${item.name} (${item.source})`;
        card.style.cssText =
          'display:flex;flex-direction:column;border:1px solid #d8dee4;border-radius:4px;padding:6px;background:#fff;cursor:pointer;text-align:left;transition:border-color .15s,box-shadow .15s;';
        card.onmouseenter = () => {
          card.style.borderColor = '#1f6feb';
          card.style.boxShadow = '0 2px 8px rgba(31,111,235,.2)';
        };
        card.onmouseleave = () => {
          card.style.borderColor = '#d8dee4';
          card.style.boxShadow = 'none';
        };

        const thumbBox = document.createElement('div');
        thumbBox.style.cssText =
          'width:100%;height:96px;display:flex;align-items:center;justify-content:center;background:#f6f8fa;border-radius:3px;overflow:hidden;margin-bottom:6px;';

        const img = document.createElement('img');
        img.src = item.url;
        img.alt = item.name;
        img.loading = 'lazy';
        img.style.cssText = 'max-width:100%;max-height:100%;object-fit:contain;';
        thumbBox.appendChild(img);

        const titleEl = document.createElement('div');
        titleEl.textContent = item.name;
        titleEl.style.cssText =
          'font-size:12px;color:#24292f;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;width:100%;';

        const sourceEl = document.createElement('div');
        sourceEl.textContent = item.source;
        sourceEl.style.cssText = 'font-size:11px;color:#57606a;margin-top:2px;';

        card.append(thumbBox, titleEl, sourceEl);
        card.onclick = () => {
          editor.execute('insertImage', { source: item.url });
          close();
        };

        grid.appendChild(card);
      }

      bodyEl.innerHTML = '';
      bodyEl.appendChild(grid);
    };

    render();
    searchEl.focus();
    searchEl.oninput = () => render(searchEl.value);
  });
}

function RedmineAttachmentPicker(editor) {
  editor.ui.componentFactory.add('selectAttachmentImage', locale => {
    const button = new ButtonView(locale);
    button.set({
      label: 'Файлы проекта',
      icon: IconImageAssetManager,
      withText: false, // поставить true, если нужна и иконка, и подпись рядом
      tooltip: 'Выбрать картинку из вложений или раздела «Файлы» проекта'
    });

    button.on('execute', () => openImageGalleryModal(editor));
    return button;
  });
}

window.RedmineCKEditor5 = {
  ClassicEditor,
  createShadowRoot,
  RedmineUpload,
  plugins: [
    AccessibilityHelp,
    Alignment,
    Autoformat,
    AutoImage,
    AutoLink,
    BlockQuote,
    Bold,
    Code,
    CodeBlock,
    Essentials,
    FindAndReplace,
    FontBackgroundColor,
    FontColor,
    FontFamily,
    FontSize,
    GeneralHtmlSupport,
    Heading,
    Highlight,
    HorizontalLine,
    Image,
    ImageCaption,
    ImageInsert,
    ImageResize,
    ImageStyle,
    ImageToolbar,
    ImageUpload,
    Indent,
    IndentBlock,
    Italic,
    Link,
    LinkImage,
    List,
    ListProperties,
    MediaEmbed,
    Paragraph,
    PasteFromOffice,
    RedmineAttachmentPicker,
    RemoveFormat,
    ShowBlocks,
    SourceEditing,
    SpecialCharacters,
    SpecialCharactersEssentials,
    Style,
    Strikethrough,
    Subscript,
    Superscript,
    Table,
    TableCaption,
    TableCellProperties,
    TableColumnResize,
    TableProperties,
    TableToolbar,
    TodoList,
    Underline
  ]
};