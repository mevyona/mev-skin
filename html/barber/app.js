const MODULE = 'barber'; // page module name, used to route NUI callbacks
const $ = (sel) => document.querySelector(sel);

function post(endpoint, data = {}) {
    return window.parent.nuiPost(`${MODULE}:${endpoint}`, data);
}

function tr(key, vars) {
    const text = (state.texts && state.texts[key]) || key;
    return vars ? text.replace(/\{(\w+)\}/g, (_, name) => (vars[name] ?? '')) : text;
}

function applyTexts() {
    document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = tr(el.dataset.i18n); });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.placeholder = tr(el.dataset.i18nPlaceholder); });
    document.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = tr(el.dataset.i18nTitle); });
    document.querySelectorAll('[data-i18n-tip]').forEach((el) => { el.dataset.tip = tr(el.dataset.i18nTip); });
}

const esc = (text) => String(text).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

// ---------------------------------------------------------------------------------------------------------------
// Pictures: served by the server on demand and cached in IndexedDB, so each one is downloaded once.
// ---------------------------------------------------------------------------------------------------------------

const previewUrls = new Map();
const pendingLoads = new Map();
let dbPromise = null;

function openDb() {
    if (!dbPromise) {
        dbPromise = new Promise((resolve) => {
            try {
                const req = indexedDB.open('mev_barber_previews', 1);
                req.onupgradeneeded = () => req.result.createObjectStore('previews');
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => resolve(null);
            } catch (e) { resolve(null); }
        });
    }
    return dbPromise;
}

async function dbGetMany(keys) {
    const found = new Map();
    const db = await openDb();
    if (!db || !keys.length) return found;
    return new Promise((resolve) => {
        const tx = db.transaction('previews');
        const store = tx.objectStore('previews');
        keys.forEach((key) => {
            const req = store.get(key);
            req.onsuccess = () => { if (req.result !== undefined) found.set(key, req.result); };
        });
        tx.oncomplete = tx.onerror = tx.onabort = () => resolve(found);
    });
}

async function dbPut(key, value) {
    const db = await openDb();
    if (!db) return;
    try { db.transaction('previews', 'readwrite').objectStore('previews').put(value, key); } catch (e) { }
}

let checkedCacheVersion = null, cacheCheckPromise = Promise.resolve();
function checkCacheVersion() {
    const version = String((state.images && state.images.cacheVersion) || 1);
    if (checkedCacheVersion === version) return cacheCheckPromise;
    checkedCacheVersion = version;
    return (cacheCheckPromise = (async () => {
        const db = await openDb();
        if (!db) return;
        if ((await dbGetMany(['__version'])).get('__version') === version) return;
        await new Promise((resolve) => {
            const tx = db.transaction('previews', 'readwrite');
            tx.objectStore('previews').clear();
            tx.objectStore('previews').put(version, '__version');
            tx.oncomplete = tx.onerror = () => resolve();
        });
    })());
}

const IMG_VERSION = Date.now();
function imgUrl(key) {
    const baseUrl = state.imageBase || 'img/';
    if (!state.localFiles) return `${baseUrl}${key}.webp?v=${IMG_VERSION}`;
    const fileVersion = state.localFiles[key];
    return fileVersion ? `${baseUrl}${key}.webp?v=${fileVersion}` : '';
}

function remember(url, value) {
    const result = value instanceof Blob ? URL.createObjectURL(value) : null;
    previewUrls.set(url, result);
    return result;
}

function loadPreview(url) {
    if (!url) return Promise.resolve(null);
    if (previewUrls.has(url)) return Promise.resolve(previewUrls.get(url));
    if (pendingLoads.has(url)) return pendingLoads.get(url);
    const loadPromise = (async () => {
        await checkCacheVersion();
        const stored = (await dbGetMany([url])).get(url);
        let value = stored;
        if (value === undefined) {
            try {
                const response = await fetch(url);
                value = response.ok ? await response.blob() : null;
            } catch (e) { value = null; }
            if (value) dbPut(url, value);
        }
        pendingLoads.delete(url);
        return remember(url, value);
    })();
    pendingLoads.set(url, loadPromise);
    return loadPromise;
}

const observer = new IntersectionObserver((entries) => {
    entries.forEach(async (entry) => {
        if (!entry.isIntersecting) return;
        const box = entry.target;
        observer.unobserve(box);
        const src = await loadPreview(box.dataset.src);
        if (src) box.innerHTML = `<img src="${src}" decoding="async">`;
        else box.closest('.card')?.classList.add('no-preview');
    });
}, { root: document.querySelector('.grid-wrap'), rootMargin: '600px' });

const STAR = '<svg viewBox="0 0 24 24"><path d="M12 3.3l2.7 5.4 6 .9-4.3 4.2 1 6L12 17l-5.4 2.8 1-6-4.3-4.2 6-.9z"/></svg>';
const PLACEHOLDER = '<div class="placeholder"><svg viewBox="0 0 24 24"><circle cx="12" cy="9" r="4.5"/><path d="M4.5 21c1-4 3.9-6 7.5-6s6.5 2 7.5 6"/></svg></div>';
const CROSS = '<div class="placeholder"><svg viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></div>';

// Look fields changed by each category (same grouping as the server prices).
const FIELDS = {
    hair: ['hair', 'hairTex'],
    color: ['color', 'highlight'],
};
const overlayFields = (key) => [key, `${key}Opacity`, `${key}Color`];

const state = {
    categories: [],
    currentCategory: null,
    look: {},
    start: {},
    colours: [],
    favorites: {},
    favOnly: false,
    newOnly: false,
    search: '',
    gender: 'male',
    currency: '$',
};

const sameValue = (first, second) => (typeof first === 'number' && typeof second === 'number' ? Math.abs(first - second) < 0.001 : first === second);
const isCategoryChanged = (cat) => (FIELDS[cat.key] || (cat.overlay ? overlayFields(cat.key) : [])).some((field) => !sameValue(state.look[field], state.start[field]));

function totals() {
    let total = 0, count = 0;
    state.categories.forEach((category) => { if (isCategoryChanged(category)) { total += category.price; count++; } });
    return { total, count };
}

function renderTotal() {
    const { total, count } = totals();
    $('#total').textContent = `${total}${state.currency}`;
    $('#changed-count').textContent = count === 0 ? tr('changed_none') : count === 1 ? tr('changed_one') : tr('changed_many', { n: count });
}

function countLabel(cat) {
    if (cat.key === 'color') return tr('count_colors', { n: state.colours.length });
    return tr('count_items', { n: (cat.items || []).length });
}

// Category icons (Hugeicons MIT, MingCute Apache 2.0, Lucide ISC).
const ZONE_ICONS = {
    "hair": "<svg class=\"zicon\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.5\" d=\"M2.992 6a3 3 0 1 0 6 0a3 3 0 0 0-6 0m6 2l12 11m-12-3l4-4m-10 6a3 3 0 1 0 6 0a3 3 0 0 0-6 0m12.5-8.5l5.5-5.5\"/></svg>",
    "beard": "<svg class=\"zicon\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"currentColor\" d=\"M11.981 13.591c-.365.444-.74.845-1.2 1.193c-1.92 1.453-4.707 1.633-6.761.352c-.912-.569-1.633-1.353-2.169-2.281a7.4 7.4 0 0 1-.625-1.438c-.039-.124-.228-.7-.226-.953c.002-.282.127-.556.339-.742c.528-.466.979-.166 1.53.031q.4.145.823.196a4 4 0 0 0 1.56-.132c.66-.183 1.276-.505 1.849-.877c.504-.328.949-.752 1.47-1.053c1.155-.668 2.428-.608 3.41.329c.981-.937 2.254-.997 3.409-.329c.521.301.966.725 1.471 1.053c.572.372 1.188.694 1.849.877a4 4 0 0 0 1.559.132q.423-.051.823-.196c.218-.078.499-.244.751-.274c.377-.045.756.134.961.455a1 1 0 0 1 .157.53c.002.253-.187.829-.226.953a7.6 7.6 0 0 1-.94 1.943c-1.79 2.659-5.396 3.426-8.125 1.753c-.666-.408-1.197-.922-1.689-1.522m8.335-1.64c-1.479.099-2.868-.329-4.135-1.079a13 13 0 0 1-1.188-.803c-.293-.221-.587-.511-.954-.605c-.565-.145-.906.399-1.011.883c-.396 1.81 1.581 3.349 3.178 3.601c1.75.276 3.195-.528 4.11-1.997m-16.671 0c.915 1.469 2.36 2.273 4.11 1.997c1.597-.252 3.574-1.791 3.178-3.601c-.105-.484-.446-1.028-1.011-.883c-.367.094-.661.384-.954.605c-.382.287-.776.559-1.188.803c-1.267.75-2.656 1.178-4.135 1.079\"/></svg>",
    "chesthair": "<svg class=\"zicon\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.5\" d=\"M22 6c0 1-1 3-5 3s-5-2-5-3c0 1-1 3-5 3S2 7 2 6m8-2.5C9.667 3 8.5 2 7 2m7 1.5C14.333 3 15.5 2 17 2M4 9v1c0 1.32.266 2.62.56 3.9c.54 2.346.81 5.68-.56 8.1M20 9v1c0 1.32-.266 2.62-.56 3.9c-.54 2.346-.81 5.68.56 8.1m-4-3c-1.485 1.179-2.356 1.369-3.677.282a.54.54 0 0 0-.664-.021C10.264 20.28 9.4 20.29 8 19m8-5c-1.485 1.179-2.356 1.369-3.677.282a.54.54 0 0 0-.664-.021C10.264 15.28 9.4 15.29 8 14m4 0v-2\"/></svg>",
    "moles": "<svg class=\"zicon\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"currentColor\" d=\"M18.659 17.013C20.538 17.239 20.356 20 18.5 20c-1.506 0-2.069-2.044-.755-2.792c.278-.158.596-.234.914-.195m-6.5 0C14.038 17.239 13.856 20 12 20c-1.506 0-2.069-2.044-.755-2.792c.278-.158.596-.234.914-.195m-6.5 0c1.411.17 1.853 2.063.596 2.779a1.5 1.5 0 0 1-.914.195c-1.411-.17-1.853-2.063-.596-2.779c.278-.158.596-.234.914-.195m13-6.5c1.879.226 1.697 2.987-.159 2.987c-1.506 0-2.069-2.044-.755-2.792c.278-.158.596-.234.914-.195m-6.5 0c1.879.226 1.697 2.987-.159 2.987c-1.506 0-2.069-2.044-.755-2.792c.278-.158.596-.234.914-.195m-6.5 0c1.411.17 1.853 2.063.596 2.779a1.5 1.5 0 0 1-.914.195c-1.411-.17-1.853-2.063-.596-2.779c.278-.158.596-.234.914-.195m13-6.5C20.538 4.239 20.356 7 18.5 7c-1.506 0-2.069-2.044-.755-2.792c.278-.158.596-.234.914-.195m-6.5 0C14.038 4.239 13.856 7 12 7c-1.506 0-2.069-2.044-.755-2.792c.278-.158.596-.234.914-.195m-6.5 0c1.411.17 1.853 2.063.596 2.779a1.5 1.5 0 0 1-.914.195c-1.411-.17-1.853-2.063-.596-2.779c.278-.158.596-.234.914-.195\"/></svg>",
    "brows": "<svg class=\"zicon\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"currentColor\" d=\"M19.995 14.018c-1.733-.202-3.489-.123-5.211.142a27 27 0 0 0-3.187.7q-1.075.303-2.129.675c-.796.279-1.583.586-2.365.904c-.499.204-.988.413-1.525.499c-1.732.279-3.55-.531-4.288-2.169a3.3 3.3 0 0 1-.288-1.368c.034-2.424 2.518-3.726 4.513-4.422c4.013-1.401 9.767-1.381 13.63.479c1.343.648 2.629 1.571 3.421 2.862c.063.102.343.559.401.776a1.01 1.01 0 0 1-.914 1.255c-.395.021-.78-.138-1.17-.205Zm-.517-2.054c-.735-.541-1.591-.916-2.454-1.2c-3.11-1.025-7.063-1.007-10.202-.102c-1.11.321-4.043 1.339-3.806 2.944c.122.829.957 1.356 1.746 1.39c.388.017.752-.077 1.111-.214c.983-.375 1.948-.79 2.942-1.138c3.388-1.186 7.055-2.001 10.663-1.68\"/></svg>",
    "makeup": "<svg class=\"zicon\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><g fill=\"none\" stroke=\"currentColor\" stroke-linejoin=\"round\" stroke-width=\"1.5\"><path stroke-linecap=\"round\" d=\"m12 13l3 2m-3-2c-4.48 2.746-7.118 1.78-9 .85c0 2.08.681 3.82 1.696 5.15M15 15l2.598-5l3.278-6.31a1.166 1.166 0 0 0-.524-1.567a1.174 1.174 0 0 0-1.544.47L15 8.414L12 13m3 2c-.219 2.037-1.573 6.185-4.844 7c-1.815 0-3.988-1.07-5.46-3m12.902-9L15 8.414M4.696 19c1.038.167 3.584.2 5.46-1\"/><path d=\"m6 4l.221.597c.29.784.435 1.176.72 1.461c.286.286.678.431 1.462.72L9 7l-.597.221c-.784.29-1.176.435-1.461.72c-.286.286-.431.678-.72 1.462L6 10l-.221-.597c-.29-.784-.435-1.176-.72-1.461c-.286-.286-.678-.431-1.462-.72L3 7l.597-.221c.784-.29 1.176-.435 1.461-.72c.286-.286.431-.678.72-1.462z\"/></g></svg>",
    "blush": "<svg class=\"zicon\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.5\" d=\"m8.065 11.032l-5.181 1.791c-2.448.915.851 5.134 1.946 6.224s5.502 4.536 6.421 2.101l1.743-5.212m-9.76.554l2.702-1.378m1.703 5.386l1.254-2.443m3.733-9.805l1.003-.998c.394-.392 1.082-.319 1.476.074l1.564 1.556a1 1 0 0 1 0 1.42l-1.002.997a2 2 0 0 0-.562 1.082l-.495 2.877c-.138.803-1.13 1.117-1.709.54l-4.538-4.787c-.58-.576-.474-1.5.333-1.637l2.892-.492c.412-.07.743-.339 1.038-.633m4.319.753l4.582-4.742c1.357-1.35-.508-3.1-1.808-1.807l-4.794 4.54\"/></svg>",
    "lipstick": "<svg class=\"zicon\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"currentColor\" d=\"M13.741 21.966c-.453-.122-.711-.515-.741-.966v-7c.076-2.847 2.806-4.762 5.496-3.709c1.528.598 2.461 2.101 2.504 3.709v7c-.018.271-.096.511-.293.707c-.196.197-.436.275-.707.293h-6ZM15 20h4v-5.966c-.048-1.437-1.397-2.459-2.778-1.875a2 2 0 0 0-.948.833c-.189.323-.262.671-.274 1.042ZM5 10.273V6.556c.028-1.132.412-2.23 1.19-3.069a4.6 4.6 0 0 1 1.277-.979c.883-.446 2.374-.872 3.154-.033c.173.185.294.422.344.67l.035.299v6.829c.617.392.973.992 1 1.727v9c-.03.451-.288.844-.741.966L11 22H5c-.571-.037-.963-.429-1-1v-9c.027-.735.383-1.335 1-1.727M6 16v4h4v-4Zm.006-3.994L6 14h4l-.006-1.994ZM7 10h2V4.066c-1.223.313-1.961 1.263-2 2.521Z\"/></svg>"
};
const zoneIcon = (name, flip) => ZONE_ICONS[name] ? `<span class="zic${flip ? ' flip' : ''}">${ZONE_ICONS[name]}</span>` : '';

// Returns the fields of a tab: the hair cut tab also holds the hair colours (settings panel).
function tabFields(cat) {
    if (!cat) return [];
    if (cat.key === 'hair') return [...FIELDS.hair, ...FIELDS.color];
    return FIELDS[cat.key] || (cat.overlay ? overlayFields(cat.key) : []);
}
function tabChanged(cat) { return tabFields(cat).some((field) => !sameValue(state.look[field], state.start[field])); }

function renderTabs() {
    $('#cat-reset').disabled = !tabChanged(state.currentCategory);
    const bar = $('#zones');
    bar.innerHTML = '';
    const tabs = state.categories.filter((category) => category.tab !== false);
    bar.style.gridTemplateColumns = `repeat(${Math.min(3, Math.max(1, tabs.length))}, minmax(0, 1fr))`;
    tabs.forEach((cat) => {
        const button = document.createElement('button');
        button.type = 'button';
        const dirty = isCategoryChanged(cat) || (cat.key === 'hair' && state.categories.some((category) => category.key === 'color' && isCategoryChanged(category)));
        button.className = 'zbtn' + (cat === state.currentCategory ? ' active' : '') + (dirty ? ' changed' : '') + ((cat.newItems || []).length ? ' has-new' : '');
        button.innerHTML = `${zoneIcon(cat.key)}<span class="ztext"><b>${esc(cat.label)}</b><small>${esc(countLabel(cat))}</small></span>`;
        button.onclick = () => selectCategory(cat);
        bar.appendChild(button);
    });
}

function swatchesHtml(field, colours = state.colours) {
    return `<div class="swatches">${colours.map((colour) =>
        `<button type="button" class="swatch${state.look[field] === colour.i ? ' selected' : ''}" style="background:${colour.rgb}" data-set="${field}" data-value="${colour.i}" title="${colour.i}"></button>`).join('')}</div>`;
}

function renderOptions() {
    const box = $('#options');
    const cat = state.currentCategory;
    const parts = [];
    let inline = '';
    if (cat && cat.key === 'hair') {
        parts.push(`<div><div class="opt-title">${esc(tr('color_main'))}</div>${swatchesHtml('color')}</div>`);
        parts.push(`<div><div class="opt-title">${esc(tr('color_highlight'))}</div>${swatchesHtml('highlight')}</div>`);
    } else if (cat && cat.overlay) {
        const key = cat.key;
        const opacityField = `${key}Opacity`;
        const value = Math.round((state.look[opacityField] ?? 1) * 100);
        const colours = cat.palette === 'makeup' ? state.makeupColours : cat.palette === 'hair' ? state.colours : null;
        if (colours) parts.push(`<div><div class="opt-title">${esc(tr(`color_${key}`))}</div>${swatchesHtml(`${key}Color`, colours)}</div>`);
        // A standalone slider goes in the right panel, above the choices.
        inline = `<div class="inline-block"><div class="inline-title">${esc(tr('opacity'))}</div><label class="slider"><input class="rng" type="range" min="0" max="100" value="${value}" data-opacity="${opacityField}"><span>${value}%</span></label></div>`;
    }
    $('#inline').innerHTML = inline;
    $('#inline').classList.toggle('hidden', !inline);
    paintRanges($('#inline'));
    box.innerHTML = parts.join('');
    $('#settings-title').textContent = cat ? `${tr('settings')} · ${cat.label}` : tr('settings');
    $('#settings').classList.toggle('hidden', parts.length === 0);
}

// Favourite keys: hair numbers differ between the male and female model, so hair favourites are per model.
// Beards, eyebrows and make-up share their textures, so their favourites are shared.
const favKey = (field, itemNumber) => (field === 'hair' ? `${state.gender}/hair/${itemNumber}` : `${field}/${itemNumber}`);

function hairCard(itemNumber) {
    // Cut 0 is the shaved head: shown as a "remove" card, never a favourite.
    if (itemNumber === 0) {
        return `<div class="card removal${state.look.hair === 0 ? ' selected' : ''}" data-set="hair" data-value="0">
            <div class="preview">${CROSS}</div>
            ${state.start.hair === 0 ? `<span class="current-badge">${esc(tr('current'))}</span>` : ''}
            <span class="num">${esc(tr('shaved'))}</span>
        </div>`;
    }
    const url = imgUrl(`${state.gender}/hair/${itemNumber}`);
    const known = previewUrls.get(url);
    const preview = known
        ? `<div class="preview"><img src="${known}" decoding="async"></div>`
        : `<div class="preview" data-src="${esc(url)}">${PLACEHOLDER}</div>`;
    const fav = !!state.favorites[favKey('hair', itemNumber)];
    const fresh = isNew(state.currentCategory, itemNumber);
    return `<div class="card${state.look.hair === itemNumber ? ' selected' : ''}${fav ? ' is-fav' : ''}${fresh ? ' is-new' : ''}" data-set="hair" data-value="${itemNumber}">
        ${preview}${fresh ? `<span class="new-badge">${esc(tr('new_item'))}</span>` : ''}
        ${state.start.hair === itemNumber ? `<span class="current-badge">${esc(tr('current'))}</span>` : ''}
        <button class="star${fav ? ' on' : ''}" data-fav="${favKey('hair', itemNumber)}">${STAR}</button>
        <span class="num">${itemNumber}</span>
    </div>`;
}

function overlayCard(field, itemNumber) {
    if (itemNumber === 255) {
        return `<div class="card removal${state.look[field] === 255 ? ' selected' : ''}" data-set="${field}" data-value="255">
            <div class="preview">${CROSS}</div>
            ${state.start[field] === 255 ? `<span class="current-badge">${esc(tr('current'))}</span>` : ''}
            <span class="num">${esc(tr('none_overlay'))}</span>
        </div>`;
    }
    const url = imgUrl(`${state.gender}/${field}/${itemNumber}`);
    const known = previewUrls.get(url);
    const preview = known
        ? `<div class="preview"><img src="${known}" decoding="async"></div>`
        : `<div class="preview" data-src="${esc(url)}">${PLACEHOLDER}</div>`;
    const fav = !!state.favorites[favKey(field, itemNumber)];
    const fresh = isNew(state.currentCategory, itemNumber);
    return `<div class="card${state.look[field] === itemNumber ? ' selected' : ''}${fav ? ' is-fav' : ''}${fresh ? ' is-new' : ''}" data-set="${field}" data-value="${itemNumber}">
        ${preview}${fresh ? `<span class="new-badge">${esc(tr('new_item'))}</span>` : ''}
        ${state.start[field] === itemNumber ? `<span class="current-badge">${esc(tr('current'))}</span>` : ''}
        <button class="star${fav ? ' on' : ''}" data-fav="${favKey(field, itemNumber)}">${STAR}</button>
        <span class="num">${itemNumber + 1}</span>
    </div>`;
}

function tile(field, value, label) {
    const fav = value !== 255 && !!state.favorites[favKey(field, value)];
    return `<button type="button" class="tile${state.look[field] === value ? ' selected' : ''}${fav ? ' is-fav' : ''}" data-set="${field}" data-value="${value}">
        ${state.start[field] === value ? `<span class="current-badge">${esc(tr('current'))}</span>` : ''}${esc(label)}
    </button>`;
}

// Shows the new-items filter only when the current category has new items.
function syncNewFilter(has) {
    const btn = $('#new-filter');
    if (!btn) return;
    if (!has && state.newOnly) { state.newOnly = false; btn.classList.remove('on'); }
    if (btn.classList.contains('hidden') === !has) return;
    btn.classList.toggle('hidden', !has);
    requestAnimationFrame(fitSearch);
}

function renderGrid() {
    const cat = state.currentCategory;
    if (!cat) return;
    observer.disconnect();
    const grid = $('#grid');
    let items = cat.items || [];
    const favPrefix = cat.key;
    if (state.favOnly) items = items.filter((itemNumber) => (cat.key !== 'hair' || itemNumber !== 0) && state.favorites[favKey(cat.key, itemNumber)]);
    syncNewFilter((cat.newItems || []).length > 0);
    if (state.newOnly) items = items.filter((itemNumber) => isNew(cat, itemNumber));
    if (state.search) items = items.filter((itemNumber) => String(itemNumber).includes(state.search));
    const hasGrid = cat.key !== 'color';
    $('.search').style.display = hasGrid ? '' : 'none';
    grid.classList.remove('tiles');
    applyColumns();
    // Newest items first: highest number at the top, like the clothing shop. Removal cards stay first.
    items = [...items].sort((first, second) => second - first);
    if (cat.key === 'hair') {
        if (items.includes(0)) items = [0, ...items.filter((itemNumber) => itemNumber !== 0)];
        grid.innerHTML = items.map(hairCard).join('');
    } else if (cat.overlay) {
        const none = state.search || state.favOnly || state.newOnly ? '' : overlayCard(cat.key, 255);
        grid.innerHTML = none + items.map((itemNumber) => overlayCard(cat.key, itemNumber)).join('');
    } else {
        grid.innerHTML = '';
    }
    $('#cat-count').textContent = hasGrid ? `(${items.length})` : '';
    $('#empty').classList.toggle('hidden', !hasGrid || items.length > 0);
    $('#empty').textContent = tr(state.search ? 'empty_search' : state.newOnly ? 'empty_new' : state.favOnly ? 'empty_favorites' : 'empty');
    grid.querySelectorAll('.preview[data-src]').forEach((el) => observer.observe(el));
}

function renderAll() {
    renderTabs();
    renderOptions();
    renderGrid();
    renderTotal();
}

function selectCategory(cat) {
    state.currentCategory = cat;
    $('#cat-title').textContent = cat.label;
    $('.grid-wrap').scrollTop = 0;
    state.search = '';
    $('#search').value = '';
    post('focus', { key: cat.key });
    renderAll();
}

// Sends a change to the game and redraws. While a slider is dragged only its value is sent (at most every 50 ms)
// and nothing is redrawn, so the slider keeps the mouse until release.
async function setValues(values, fromSlider) {
    Object.assign(state.look, values);
    if (values.hair !== undefined && values.hairTex === undefined) state.look.hairTex = 0;
    const response = await post('set', { values });
    if (fromSlider) return;
    if (response && response.look) state.look = response.look;
    const keepScroll = $('.grid-wrap').scrollTop;
    renderTabs();
    renderOptions();
    renderGrid();
    renderTotal();
    $('.grid-wrap').scrollTop = keepScroll;
}

let sliderTimer = null, sliderValues = null;
function sendSlider(values) {
    sliderValues = { ...(sliderValues || {}), ...values };
    Object.assign(state.look, values);
    if (sliderTimer) return;
    sliderTimer = setTimeout(() => {
        const pendingValues = sliderValues;
        sliderTimer = null; sliderValues = null;
        setValues(pendingValues, true);
    }, 50);
}

// ---------------------------------------------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------------------------------------------

window.addEventListener('message', ({ data }) => {
    switch (data.action) {
        case 'open':
            $('#ui').classList.remove('fade-out');
            requestAnimationFrame(() => requestAnimationFrame(() => post('shown'))); // drawn: the previous editor's menu can be hidden
            post('light', { get: true }).then((response) => showLight(response && response.on));
            state.categories = data.categories || [];
            state.colours = data.colours || [];
            state.makeupColours = data.makeupColours || [];
            state.gender = data.gender || 'male';
            state.moveKeys = data.moveKeys || {};
            state.currency = data.currency || '$';
            state.texts = data.texts || {};
            applyTexts();
            state.images = data.images || {};
            if (data.files) state.localFiles = data.files;
            if (data.imageBase) state.imageBase = data.imageBase;
            // An empty Lua table arrives as an array, which would drop string keys when saved.
            state.favorites = data.favorites && !Array.isArray(data.favorites) ? data.favorites : {};
            state.look = { ...(data.look || {}) };
            state.start = { ...(data.start || {}) };
            state.favOnly = false;
            $('#fav-filter').classList.remove('on');
            state.newOnly = false;
            $('#new-filter').classList.remove('on');
            $('#new-filter').classList.toggle('hidden', !(data.categories || []).some((category) => (category.newItems || []).length > 0));
            requestAnimationFrame(fitSearch);
            if (data.newColor) {
                const root = document.documentElement.style;
                root.setProperty('--new', data.newColor);
                const hexMatch = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(data.newColor);
                if (hexMatch) root.setProperty('--new-glow', `rgba(${parseInt(hexMatch[1], 16)}, ${parseInt(hexMatch[2], 16)}, ${parseInt(hexMatch[3], 16)}, 0.22)`);
            }
            $('#shop').classList.toggle('collapsed', !!data.collapsed);
            setPanelWidth(data.panelWidth || PANEL_MIN, false);
            $('#shop-name').textContent = data.shop;
            closeModal();
            $('#ui').classList.remove('hidden');
            renderHub(data.skin);
            $('#error').classList.add('hidden');
            selectCategory(state.categories.find((category) => category.tab !== false) || state.categories[0]);
            break;
        case 'close':
            if (data.fade && !$('#ui').classList.contains('hidden')) {
                $('#ui').classList.add('fade-out');
                setTimeout(() => { if ($('#ui').classList.contains('fade-out')) { $('#ui').classList.remove('fade-out'); $('#ui').classList.add('hidden'); } }, 120);
                closeModal();
                break;
            }
            $('#ui').classList.add('hidden');
            closeModal();
            break;
        case 'error':
            $('#error').textContent = data.message;
            $('#error').classList.remove('hidden');
            break;
    }
});

$('#ui').addEventListener('click', (e) => {
    const star = e.target.closest('[data-fav]');
    if (star) {
        const favoriteKey = star.dataset.fav;
        if (state.favorites[favoriteKey]) delete state.favorites[favoriteKey]; else state.favorites[favoriteKey] = true;
        post('saveFavorites', { favorites: state.favorites });
        star.classList.toggle('on', !!state.favorites[favoriteKey]);
        star.closest('.card, .tile')?.classList.toggle('is-fav', !!state.favorites[favoriteKey]);
        if (state.favOnly) renderGrid();
        return;
    }
    const target = e.target.closest('[data-set]');
    if (target) setValues({ [target.dataset.set]: Number(target.dataset.value) });
});

// Right click on a tile toggles it as a favourite (tiles have no star button).
$('#grid').addEventListener('contextmenu', (e) => {
    const tileElement = e.target.closest('.tile[data-set]');
    if (!tileElement || tileElement.dataset.value === '255') return;
    const favoriteKey = favKey(tileElement.dataset.set, Number(tileElement.dataset.value));
    if (state.favorites[favoriteKey]) delete state.favorites[favoriteKey]; else state.favorites[favoriteKey] = true;
    post('saveFavorites', { favorites: state.favorites });
    renderGrid();
});

// Paints the filled part of a slider.
function paintRange(slider) {
    const percent = ((Number(slider.value) - Number(slider.min)) / (Number(slider.max) - Number(slider.min))) * 100;
    slider.style.setProperty('--to', `${percent}%`);
}
function paintRanges(root) { root.querySelectorAll('input[type=range]').forEach(paintRange); }

$('#inline').addEventListener('input', (e) => {
    const input = e.target.closest('[data-opacity]');
    if (input) paintRange(input);
    if (!input) return;
    input.nextElementSibling.textContent = `${input.value}%`;
    sendSlider({ [input.dataset.opacity]: Number(input.value) / 100 });
});
// On release, refresh the menu (changed marks, total).
$('#inline').addEventListener('change', (e) => {
    if (!e.target.closest('[data-opacity]')) return;
    renderTabs();
    renderTotal();
});

// Items marked as new in the config; the new-items filter shows only them.
const isNew = (cat, itemNumber) => !!cat && (cat.newItems || []).includes(itemNumber);
$('#new-filter').onclick = (e) => {
    e.preventDefault();
    state.newOnly = !state.newOnly;
    $('#new-filter').classList.toggle('on', state.newOnly);
    renderGrid();
};

$('#fav-filter').onclick = () => {
    state.favOnly = !state.favOnly;
    $('#fav-filter').classList.toggle('on', state.favOnly);
    renderGrid();
};

const ICON_RESET = '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 3.8v4.5h4.5"/></svg>';
const ICON_BAG = '<svg viewBox="0 0 24 24"><path d="M5 8h14l-1.1 11.6a1.6 1.6 0 0 1-1.6 1.4H7.7a1.6 1.6 0 0 1-1.6-1.4z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/></svg>';
let modalAction = null;

function openModal({ iconHtml, title, body, no, yes, onYes }) {
    $('#modal-icon').innerHTML = iconHtml;
    $('#modal-title').textContent = title;
    $('#modal-body').innerHTML = body;
    $('#modal-no').textContent = no;
    $('#modal-yes').textContent = yes;
    modalAction = onYes;
    $('#modal').classList.remove('hidden');
}
function closeModal() { modalAction = null; $('#modal').classList.add('hidden'); }
const modalOpen = () => !$('#modal').classList.contains('hidden');

$('#modal-no').onclick = closeModal;
$('#modal-yes').onclick = () => { const action = modalAction; closeModal(); if (action) action(); };
$('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal') closeModal(); });

$('#reset').onclick = () => {
    if (totals().count === 0) return;
    openModal({
        iconHtml: ICON_RESET,
        title: tr('reset_title'),
        body: esc(tr('reset_body')),
        no: tr('keep'), yes: tr('reset'),
        onYes: async () => {
            const response = await post('resetAll');
            state.look = (response && response.look) || { ...state.start };
            renderAll();
        },
    });
};

$('#buy').onclick = () => {
    if (state.skin) { post('buy', {}); return; }
    $('#error').classList.add('hidden');
    const { total, count } = totals();
    if (count === 0) return;
    const lines = state.categories.filter(isCategoryChanged)
        .map((category) => `<div><span>${esc(category.label)}</span><b>${category.price}${esc(state.currency)}</b></div>`).join('');
    openModal({
        iconHtml: ICON_BAG,
        title: tr('buy_title'),
        body: `<div class="lines">${lines}<hr><div class="total"><span>${esc(tr('total'))}</span><b>${total}${esc(state.currency)}</b></div></div>`,
        no: tr('back'), yes: tr('pay', { amount: `${total}${state.currency}` }),
        onYes: () => post('buy'),
    });
};

$('#cancel').onclick = () => confirmQuit();
// Quit / Escape: asks for confirmation, unsaved changes are lost.
const ICON_QUIT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M9 16l-4-4 4-4M5 12h10"/></svg>';
function confirmQuit() {
    if (modalOpen()) return;
    openModal({
        iconHtml: ICON_QUIT,
        title: 'Quitter sans enregistrer ?',
        body: esc(document.body.classList.contains('skin-mode')
            ? 'Tout ce que tu as modifié depuis l’ouverture de la création du personnage sera perdu.'
            : 'Tout ce que tu as essayé et pas encore acheté sera perdu.'),
        no: 'Rester', yes: 'Quitter',
        onYes: () => post('cancel'),
    });
}


$('#search').addEventListener('input', (e) => {
    state.search = e.target.value.replace(/\D/g, '');
    if (e.target.value !== state.search) e.target.value = state.search;
    renderGrid();
});

$('#recenter').onclick = () => post('recenter');
// Character light toggle (drawn locally only, kept between tabs).
function showLight(on) { $('#light').classList.toggle('on', !!on); }
$('#light').onclick = () => post('light', {}).then((response) => showLight(response && response.on));


// Panel handle: drag to resize the menu (3 to 6 card columns), click to hide / show it.
const PANEL_MIN = 480;
const panelMax = () => Math.max(PANEL_MIN, Math.min(960, Math.round(window.innerWidth * 0.5)));
const COLUMN_STEP = (960 - PANEL_MIN) / 3;
state.panelWidth = PANEL_MIN;

function gridColumns() {
    return Math.max(3, Math.min(6, 3 + Math.floor((state.panelWidth - PANEL_MIN + COLUMN_STEP / 2) / COLUMN_STEP)));
}

function applyColumns() {
    const grid = $('#grid');
    if (!grid) return;
    const cols = gridColumns() + (grid.classList.contains('tiles') ? 2 : 0);
    grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
}

function setPanelWidth(width, save) {
    state.panelWidth = Math.max(PANEL_MIN, Math.min(panelMax(), Math.round(width) || PANEL_MIN));
    $('#shop').style.width = `${state.panelWidth}px`;
    applyColumns();
    if (save) post('setPanelWidth', { width: state.panelWidth });
}

function setCollapsed(on) {
    $('#shop').classList.toggle('collapsed', on);
    post('setPanelCollapsed', { collapsed: on });
}

let resize = null;
$('#collapse').addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    resize = { x: e.clientX, width: state.panelWidth, moved: false };
    document.body.classList.add('resizing');
});
document.addEventListener('mousemove', (e) => {
    if (!resize) return;
    const dx = resize.x - e.clientX;
    if (Math.abs(dx) > 3) resize.moved = true;
    if (resize.moved && !$('#shop').classList.contains('collapsed')) setPanelWidth(resize.width + dx, false);
});
document.addEventListener('mouseup', () => {
    if (!resize) return;
    const finishedResize = resize;
    resize = null;
    document.body.classList.remove('resizing');
    if (finishedResize.moved) post('setPanelWidth', { width: state.panelWidth });
    else setCollapsed(!$('#shop').classList.contains('collapsed'));
});
window.addEventListener('resize', () => setPanelWidth(state.panelWidth, false));

// Dragging the scene turns the player (left/right) and moves the camera (up/down); the wheel zooms.
let drag = null;
const onPanel = (e) => e.target.closest('#shop, #hub, #settings, #toolbar, #modal, .brand');
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('mousedown', (e) => {
    if (e.button === 0 && !onPanel(e)) {
        drag = { x: e.clientX, y: e.clientY };
        document.body.classList.add('dragging');
    }
});
document.addEventListener('mouseup', (e) => {
    if (e.button !== 0 || !drag) return;
    drag = null;
    document.body.classList.remove('dragging');
});
document.addEventListener('mousemove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (Math.abs(dx) >= 3) { post('rotate', { amount: dx * 0.6 }); drag.x = e.clientX; }
    if (Math.abs(dy) >= 3) { post('camera', { dy }); drag.y = e.clientY; }
});
document.addEventListener('wheel', (e) => {
    if (onPanel(e) || $('#ui').classList.contains('hidden')) return;
    post('camera', { zoom: e.deltaY > 0 ? 1 : -1 });
}, { passive: true });

// Keyboard: arrows and the game's move keys. Letters come from the game (state.moveKeys, e.g. ZQSD on AZERTY);
// WASD by position as a fallback.
const ARROWS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const PHYSICAL = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };
function moveDir(e) {
    if (ARROWS[e.key]) return ARROWS[e.key];
    const keys = state.moveKeys || {};
    const letter = (e.key || '').toUpperCase();
    for (const dir of ['up', 'down', 'left', 'right']) {
        if (keys[dir] && keys[dir] === letter) return dir;
    }
    const hasAll = keys.up && keys.down && keys.left && keys.right;
    return hasAll ? null : PHYSICAL[e.code] || null;
}
// Scrolls a list just enough to show the element.
function revealIn(wrap, el) {
    if (!wrap || !el) return;
    const wrapRect = wrap.getBoundingClientRect(), elRect = el.getBoundingClientRect();
    if (elRect.top < wrapRect.top) wrap.scrollTop -= wrapRect.top - elRect.top + 8;
    else if (elRect.bottom > wrapRect.bottom) wrap.scrollTop += elRect.bottom - wrapRect.bottom + 8;
}
// Selects the previous / next item of a list, as a click would.
function stepCards(container, selector, dir, wrap) {
    const cards = [...container.querySelectorAll(selector)];
    if (!cards.length) return;
    const i = cards.findIndex((card) => card.classList.contains('selected'));
    const nextIndex = i < 0 ? 0 : Math.max(0, Math.min(cards.length - 1, i + dir));
    if (nextIndex === i) return;
    cards[nextIndex].click();
    revealIn(wrap || container, container.querySelector(`${selector}.selected`) || cards[nextIndex]);
}

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        if (modalOpen()) return closeModal();
        if (document.activeElement === $('#search')) return $('#search').blur();
        return confirmQuit();
    }
    if (modalOpen() && e.key === 'Enter') $('#modal-yes').click();
    if (modalOpen() || ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) && e.target.type !== 'range') return;
    // Up / down: previous / next choice of the category. Left / right: unused.
    const dir = moveDir(e);
    if (dir === 'up' || dir === 'down') {
        e.preventDefault();
        stepCards($('#grid'), '[data-set]', dir === 'up' ? -1 : 1, $('.grid-wrap'));
    }
});

['#ui', 'body', 'html'].forEach((sel) => {
    const el = document.querySelector(sel);
    el.addEventListener('scroll', () => { el.scrollLeft = 0; el.scrollTop = 0; });
});
window.addEventListener('scroll', () => window.scrollTo(0, 0));

// Creator tab rail (/skin mode).
function renderHub(skin) {
    state.skin = !!skin;
    document.body.classList.toggle('skin-mode', state.skin);
    const hub = $('#hub');
    if (hub.parentElement !== $('#ui')) $('#ui').appendChild(hub);
    hub.innerHTML = '';
    // A session with a single tab has no rail: the menu looks like the shop.
    const hasSingleTab = state.skin && (skin.tabs || []).length <= 1;
    document.body.classList.toggle('no-rail', hasSingleTab);
    hub.classList.toggle('hidden', !state.skin || hasSingleTab);
    const buy = $('#buy');
    if (!buy.dataset.label) buy.dataset.label = buy.textContent;
    buy.textContent = buy.dataset.label;
    if (!state.skin) return;
    skin.tabs.forEach((tab) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.key = tab.key;
        button.className = 'hub-tab' + (tab.key === skin.active ? ' active' : '');
        button.innerHTML = `<span class="hub-ic">${tab.icon || ''}</span><span class="hub-label"></span>`;
        button.querySelector('.hub-label').textContent = tab.label;
        button.onclick = () => { if (!button.classList.contains('active')) post('buy', { hub: tab.key }); };
        hub.appendChild(button);
    });
    buy.textContent = skin.save || 'Enregistrer';
}

// Category reset (search bar button): restores this tab only; other tabs keep their changes.
$('#cat-reset').onclick = (e) => {
    e.preventDefault();
    const cat = state.currentCategory;
    if (!tabChanged(cat)) return;
    const values = {};
    tabFields(cat).forEach((field) => { if (state.start[field] !== undefined) values[field] = state.start[field]; });
    setValues(values);
};

// Search bar: buttons collapse to their icon (name in the tooltip) when space runs short.
function fitSearch() {
    const bar = document.querySelector('.search');
    if (!bar) return;
    bar.classList.remove('compact');
    if ($('#search').offsetWidth < 90) bar.classList.add('compact');
}
window.addEventListener('resize', fitSearch);
new ResizeObserver(fitSearch).observe($('#shop'));
document.querySelectorAll('.search .fav').forEach((button) => button.addEventListener('click', () => setTimeout(fitSearch, 0)));

// Character reset: restores the default face and removes hair cut, overlays, clothes and tattoos (identity kept).
// Nothing is saved until the player confirms.
function askResetCharacter(after) {
    openModal({
        iconHtml: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.2"/><path d="M5.5 20c.6-3.3 3.1-5.4 6.5-5.4 1.2 0 2.3.3 3.2.8"/><path d="M15.5 19.5a3.2 3.2 0 1 0 1-4.3M16 13.4v2.2h2.2"/></svg>',
        title: 'Réinitialiser le personnage ?',
        body: esc('Tout le personnage repart de zéro : visage, apparence, coiffure, vêtements et tatouages. '
            + "L'identité est gardée. Rien n'est enregistré avant « Enregistrer », et Quitter remet le personnage d'avant."),
        no: 'Annuler', yes: 'Tout réinitialiser',
        onYes: async () => { const response = await post('resetCharacter'); if (response) after(response); },
    });
}
$('#reset-char').onclick = () => askResetCharacter((response) => { if (response.look) state.look = response.look; renderAll(); });

setupJumpToSelected($('.grid-wrap'));
