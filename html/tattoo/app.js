const MODULE = 'tattoo'; // page module name, used to route NUI callbacks
const $ = (sel) => document.querySelector(sel);

const ICONS = {
    torso: '<path d="M8.6 3.6 3 6.6l2 4 2.5-1.1v11h9V9.5l2.5 1.1 2-4-5.6-3c-.5 1.5-1.9 2.5-3.4 2.5S9.1 5.1 8.6 3.6z"/>',
    head: '<circle cx="12" cy="8.8" r="3.8"/><path d="M4.8 20.5c.9-3.7 3.7-5.6 7.2-5.6s6.3 1.9 7.2 5.6z"/>',
    arm: '<path d="M8 21v-5.2l-2.6-3.5a1.5 1.5 0 0 1 2.3-1.9L9 11.6V5a1.5 1.5 0 0 1 3 0v5V4a1.5 1.5 0 0 1 3 0v6V5.5a1.5 1.5 0 0 1 3 0V16c0 2.9-1.8 5-4.6 5z"/>',
    leg: '<path d="M6.4 3h11.2l1 17.5h-4.6L12 10.6l-2 9.9H5.4z"/>',
    ink: '<path d="M14.5 3.5l6 6-9.5 9.5H5v-6z"/><path d="M12.5 5.5l6 6M5 19l-2 2"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24">${ICONS[name] || ICONS.ink}</svg>`;
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 3.3l2.7 5.4 6 .9-4.3 4.2 1 6L12 17l-5.4 2.8 1-6-4.3-4.2 6-.9z"/></svg>';

const state = {
    zones: [],
    current: null,
    owned: new Set(),
    trying: [],
    removing: new Set(),
    favorites: {},
    favOnly: false,
    newOnly: false,
    ownedOnly: false,
    search: '',
    view: 'torso',
    arms: false,
    currency: '$',
    removalPrice: 0,
};

function post(endpoint, data = {}) {
    return window.parent.nuiPost(`${MODULE}:${endpoint}`, data);
}

function translate(key, vars) {
    const text = (state.texts && state.texts[key]) || key;
    return vars ? text.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? '')) : text;
}

function applyTexts() {
    document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = translate(el.dataset.i18n); });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.placeholder = translate(el.dataset.i18nPlaceholder); });
    document.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = translate(el.dataset.i18nTitle); });
    document.querySelectorAll('[data-i18n-tip]').forEach((el) => { el.dataset.tip = translate(el.dataset.i18nTip); });
}

const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

// ---------------------------------------------------------------------------------------------------------------
// Pictures: served by the server on demand and cached in IndexedDB, so each one is downloaded once.
// ---------------------------------------------------------------------------------------------------------------

const loadedPreviews = new Map();
const pendingPreviews = new Map();
let dbPromise = null;

function openDb() {
    if (!dbPromise) {
        dbPromise = new Promise((resolve) => {
            try {
                const req = indexedDB.open('mev_tattoo_previews', 1);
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

let cacheChecked = null, cacheCheck = Promise.resolve();
function checkCacheVersion() {
    const version = String((state.images && state.images.cacheVersion) || 1);
    if (cacheChecked === version) return cacheCheck;
    cacheChecked = version;
    return (cacheCheck = (async () => {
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
    const base = state.imageBase || 'img/';
    if (!state.localFiles) return `${base}${key}.webp?v=${IMG_VERSION}`;
    const fileVersion = state.localFiles[key];
    return fileVersion ? `${base}${key}.webp?v=${fileVersion}` : '';
}

function remember(url, value) {
    const result = value instanceof Blob ? URL.createObjectURL(value) : null;
    loadedPreviews.set(url, result);
    return result;
}

function loadPreview(url) {
    if (!url) return Promise.resolve(null);
    if (loadedPreviews.has(url)) return Promise.resolve(loadedPreviews.get(url));
    if (pendingPreviews.has(url)) return pendingPreviews.get(url);
    const loadPromise = (async () => {
        await checkCacheVersion();
        const stored = (await dbGetMany([url])).get(url);
        let value = stored;
        if (value === undefined) {
            try {
                const res = await fetch(url);
                value = res.ok ? await res.blob() : null;
            } catch (e) { value = null; }
            if (value) dbPut(url, value);
        }
        pendingPreviews.delete(url);
        return remember(url, value);
    })();
    pendingPreviews.set(url, loadPromise);
    return loadPromise;
}

const observer = new IntersectionObserver((entries) => {
    entries.forEach(async (entry) => {
        if (!entry.isIntersecting) return;
        const box = entry.target;
        observer.unobserve(box);
        const previewUrl = await loadPreview(box.dataset.src);
        if (previewUrl) box.innerHTML = `<img src="${previewUrl}" decoding="async">`;
        else box.closest('.card')?.classList.add('no-preview');
    });
}, { root: document.querySelector('.grid-wrap'), rootMargin: '600px' });

// ---------------------------------------------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------------------------------------------

const zoneOf = (key) => state.zones.find((zone) => zone.items.some((item) => item.k === key));
const itemOf = (key) => { for (const zone of state.zones) { const item = zone.items.find((candidate) => candidate.k === key); if (item) return item; } return null; };
const changesIn = (zone) => zone.items.filter((i) => state.trying.includes(i.k) || state.removing.has(i.k)).length;

// Category icons (Hugeicons MIT, MingCute Apache 2.0, Lucide ISC).
const ZONE_ICONS = {
    "torso": "<svg class=\"zicon\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.5\" d=\"M22 6c0 1-1 3-5 3s-5-2-5-3c0 1-1 3-5 3S2 7 2 6m8-2.5C9.667 3 8.5 2 7 2m7 1.5C14.333 3 15.5 2 17 2M4 9v1c0 1.32.266 2.62.56 3.9c.54 2.346.81 5.68-.56 8.1M20 9v1c0 1.32-.266 2.62-.56 3.9c-.54 2.346-.81 5.68.56 8.1m-4-3c-1.485 1.179-2.356 1.369-3.677.282a.54.54 0 0 0-.664-.021C10.264 20.28 9.4 20.29 8 19m8-5c-1.485 1.179-2.356 1.369-3.677.282a.54.54 0 0 0-.664-.021C10.264 15.28 9.4 15.29 8 14m4 0v-2\"/></svg>",
    "head": "<svg class=\"zicon\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"m12.5 17l-.5-1l-.5 1z\"/><path d=\"M15 22a1 1 0 0 0 1-1v-1a2 2 0 0 0 1.56-3.25a8 8 0 1 0-11.12 0A2 2 0 0 0 8 20v1a1 1 0 0 0 1 1z\"/><circle cx=\"15\" cy=\"12\" r=\"1\"/><circle cx=\"9\" cy=\"12\" r=\"1\"/></g></svg>",
    "arm": "<svg class=\"zicon\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.5\" d=\"M14.057 13.5c.982-.637 2.203-1.015 3.526-1.015q.461 0 .903.07c2.058.316 3.014 2.582 3.014 4.733c0 2.152-.977 4.39-3.041 4.656a7 7 0 0 1-.876.056c-1.505 0-2.905-.212-3.944-1.016c-1.687.727-5.692 1.254-9.776-1.44c-1.298-.857-1.662-2.585-1.122-4.075A49.4 49.4 0 0 1 8.124 4.832l.644-.962c.056-.084.085-.126.114-.165a1.97 1.97 0 0 1 .903-.679c.045-.016.092-.031.187-.06l2.01-.624c.802-.249 1.203-.373 1.586-.335c.291.028.573.124.825.28c.33.205.58.551 1.082 1.243l.388.535c.215.297.323.446.387.584a1.56 1.56 0 0 1-.337 1.78c-.11.102-.263.198-.571.389a3 3 0 0 1-.273.16a1.43 1.43 0 0 1-.944.107a3 3 0 0 1-.3-.095l-.727-.25c-.697-.24-1.046-.36-1.373-.233c-.327.128-.5.438-.847 1.057c-.855 1.526-1.782 3.628-2.152 6.306c1.31-.847 4.52-1.829 6.878 1.016\"/></svg>",
    "leg": "<svg class=\"zicon\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.5\"><path d=\"M5.002 2c2.691.314 8.897 1.896 11.64 5.746c.337.47.69.804 1.27.95c.724.18 1.324.666 1.542 1.4c.232.798.66 1.64.524 2.494c-.052.327-.212.628-.532 1.23L15.099 22\"/><path d=\"M4.002 12c1 1.726 4.164 2.596 8 1.726a10.1 10.1 0 0 0-2.685 2.225c-.559.646-.797 1.544-.836 2.452c-.052 1.212-.232 2.53-.854 3.597M5.002 7s1.959.29 3.5 1.5c1 .786 2.916 1.31 3.5 1.5\"/></g></svg>"
};
const zoneIcon = (name, flip) => ZONE_ICONS[name] ? `<span class="zic${flip ? ' flip' : ''}">${ZONE_ICONS[name]}</span>` : '';

function renderTabs() {
    const bar = $('#zones');
    bar.innerHTML = '';
    state.zones.forEach((zone) => {
        const changes = changesIn(zone);
        const tabButton = document.createElement('button');
        tabButton.type = 'button';
        tabButton.className = 'zbtn' + (zone === state.current ? ' active' : '') + (zone.items.some((i) => i.new) ? ' has-new' : '');
        tabButton.innerHTML = `${zoneIcon(zone.icon, zone.key.startsWith('left_'))}<span class="ztext"><b>${escapeHtml(zone.label)}</b><small>${escapeHtml(translate('zone_count', { n: zone.items.length }))}</small></span>`
            + (changes ? `<span class="chg">${changes}</span>` : '');
        tabButton.onclick = () => selectZone(zone);
        bar.appendChild(tabButton);
    });
}

function totals() {
    let total = 0;
    state.trying.forEach((k) => { total += itemOf(k)?.p || 0; });
    total += state.removing.size * state.removalPrice;
    return { total, count: state.trying.length + state.removing.size };
}

function renderTotal() {
    const { total, count } = totals();
    $('#total').textContent = `${total}${state.currency}`;
    $('#changed-count').textContent = count === 0 ? translate('changed_none') : count === 1 ? translate('changed_one') : translate('changed_many', { n: count });
}

function renderView() {
    document.querySelectorAll('.tool[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === state.view));
    $('#arms').classList.toggle('on', state.arms);
}

function cardHtml(item, cardNumber) {
    const owned = state.owned.has(item.k);
    const removing = state.removing.has(item.k);
    const selected = state.trying.includes(item.k);
    const fav = !!state.favorites[item.k];
    const url = imgUrl(item.k);
    const known = loadedPreviews.get(url);
    const preview = known
        ? `<div class="preview board"><img src="${known}" decoding="async"></div>`
        : `<div class="preview board" data-src="${escapeHtml(url)}"><div class="placeholder">${icon('ink')}</div></div>`;
    const classNames = ['card', selected ? 'selected' : '', owned ? 'owned' : '', removing ? 'removing' : '', item.new ? 'is-new' : '', fav ? 'is-fav' : ''].join(' ');
    const badge = owned ? `<span class="owned-badge">${escapeHtml(translate(removing ? 'to_remove' : 'owned_badge'))}</span>`
        : item.new ? `<span class="new-badge">${escapeHtml(translate('new_item'))}</span>` : '';
    const price = owned ? (removing ? state.removalPrice : 0) : item.p;
    return `<div class="${classNames}" data-k="${escapeHtml(item.k)}">
        ${preview}
        ${badge}
        <button class="star${fav ? ' on' : ''}" data-fav="${escapeHtml(item.k)}">${STAR}</button>
        <span class="num">${cardNumber}</span>
        ${price > 0 ? `<span class="price">${price}${state.currency}</span>` : ''}
    </div>`;
}

// Shows the new-items filter only when the current category has new items.
function syncNewFilter(hasNew) {
    const btn = $('#new-filter');
    if (!btn) return;
    if (!hasNew && state.newOnly) { state.newOnly = false; btn.classList.remove('on'); }
    if (btn.classList.contains('hidden') === !hasNew) return;
    btn.classList.toggle('hidden', !hasNew);
    requestAnimationFrame(fitSearch);
}

function renderGrid() {
    const zone = state.current;
    if (!zone) return;
    observer.disconnect();
    let shown = zone.items.map((item, i) => ({ item, n: i + 1 }));
    if (state.ownedOnly) shown = shown.filter(({ item }) => state.owned.has(item.k));
    if (state.favOnly) shown = shown.filter(({ item }) => state.favorites[item.k]);
    syncNewFilter(zone.items.some((i) => i.new));
    if (state.newOnly) shown = shown.filter(({ item }) => item.new);
    if (state.search) shown = shown.filter(({ n }) => String(n).includes(state.search));
    state.shown = shown;
    $('#grid').innerHTML = shown.map(({ item, n }) => cardHtml(item, n)).join('');
    $('#cat-count').textContent = `(${shown.length})`;
    $('#empty').classList.toggle('hidden', shown.length > 0);
    $('#empty').textContent = translate(state.search ? 'empty_search' : state.newOnly ? 'empty_new' : state.ownedOnly ? 'empty_owned' : state.favOnly ? 'empty_favorites' : 'empty');
    $('#grid').querySelectorAll('.preview[data-src]').forEach((el) => observer.observe(el));
}

function refreshCards() {
    $('#grid').querySelectorAll('.card').forEach((card) => {
        const k = card.dataset.k;
        const entry = (state.shown || []).find(({ item }) => item.k === k);
        if (entry) card.outerHTML = cardHtml(entry.item, entry.n);
    });
    $('#grid').querySelectorAll('.preview[data-src]').forEach((el) => observer.observe(el));
    renderTabs();
    renderTotal();
}

function selectZone(zone) {
    state.current = zone;
    state.view = zone.cam === 'arm' ? 'torso' : zone.cam;
    renderView();
    $('#cat-title').textContent = zone.label;
    $('.grid-wrap').scrollTop = 0;
    post('focus', { key: zone.key });
    renderTabs();
    renderGrid();
}

async function toggle(key) {
    const res = await post('toggle', { key });
    if (!res || !res.trying) return;
    state.trying = res.trying;
    state.removing = new Set(res.removing || []);
    refreshCards();
}

// ---------------------------------------------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------------------------------------------

window.addEventListener('message', ({ data }) => {
    switch (data.action) {
        case 'open':
            $('#ui').classList.remove('fade-out');
            requestAnimationFrame(() => requestAnimationFrame(() => post('shown'))); // drawn: the previous editor's menu can be hidden
            post('light', { get: true }).then((reply) => showLight(reply && reply.on));
            state.zones = data.zones || [];
            state.currency = data.currency || '$';
            state.removalPrice = data.removalPrice || 0;
            state.texts = data.texts || {};
            applyTexts();
            state.images = data.images || {};
            if (data.files) state.localFiles = data.files;
            if (data.imageBase) state.imageBase = data.imageBase;
            if (data.newColor) document.documentElement.style.setProperty('--new', data.newColor);
            // An empty Lua table arrives as an array, which would drop string keys when saved.
            state.favorites = data.favorites && !Array.isArray(data.favorites) ? data.favorites : {};
            state.owned = new Set(data.owned || []);
            // /skin: tattoos tried earlier in the session are still on.
            state.trying = data.pending && Array.isArray(data.pending.trying) ? data.pending.trying : [];
            state.removing = new Set(data.pending && Array.isArray(data.pending.removing) ? data.pending.removing : []);
            state.favOnly = false;
            state.ownedOnly = false;
            state.newOnly = false;
            $('#new-filter').classList.remove('on');
            // Only when the shop has new tattoos.
            $('#new-filter').classList.toggle('hidden', !state.zones.some((zone) => zone.items.some((i) => i.new)));
            requestAnimationFrame(fitSearch);
            $('#fav-filter').classList.remove('on');
            $('#owned-filter').classList.remove('on');
            $('#shop').classList.toggle('collapsed', !!data.collapsed);
            setPanelWidth(data.panelWidth || PANEL_MIN, false);
            $('#shop-name').textContent = data.shop;
            state.search = '';
            $('#search').value = '';
            state.arms = false;
            closeModal();
            $('#ui').classList.remove('hidden');
            renderHub(data.skin);
            $('#error').classList.add('hidden');
            selectZone(state.zones[0]);
            renderTotal();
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

$('#grid').addEventListener('click', (e) => {
    const star = e.target.closest('[data-fav]');
    if (star) {
        const k = star.dataset.fav;
        if (state.favorites[k]) delete state.favorites[k]; else state.favorites[k] = true;
        post('saveFavorites', { favorites: state.favorites });
        star.classList.toggle('on', !!state.favorites[k]);
        star.closest('.card, .tile')?.classList.toggle('is-fav', !!state.favorites[k]);
        if (state.favOnly) renderGrid();
        return;
    }
    const card = e.target.closest('.card');
    if (card) toggle(card.dataset.k);
});

// New-items filter.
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

$('#owned-filter').onclick = () => {
    state.ownedOnly = !state.ownedOnly;
    $('#owned-filter').classList.toggle('on', state.ownedOnly);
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
$('#modal-yes').onclick = () => { const callback = modalAction; closeModal(); if (callback) callback(); };
$('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal') closeModal(); });

$('#reset').onclick = () => {
    if (totals().count === 0) return;
    openModal({
        iconHtml: ICON_RESET,
        title: translate('reset_title'),
        body: escapeHtml(translate('reset_body')),
        no: translate('keep'), yes: translate('reset'),
        onYes: async () => {
            await post('resetAll');
            state.trying = [];
            state.removing = new Set();
            renderGrid();
            renderTabs();
            renderTotal();
        },
    });
};

function lineFor(key, removal) {
    const zone = zoneOf(key);
    const n = zone ? zone.items.findIndex((i) => i.k === key) + 1 : '?';
    const label = translate(removal ? 'line_remove' : 'line_add', { zone: zone ? zone.label : '', n });
    const price = removal ? state.removalPrice : (itemOf(key)?.p || 0);
    return `<div><span>${escapeHtml(label)}</span><b>${price}${escapeHtml(state.currency)}</b></div>`;
}

$('#buy').onclick = () => {
    if (state.skin) { post('buy', {}); return; }
    $('#error').classList.add('hidden');
    const { total, count } = totals();
    if (count === 0) return;
    const lines = state.trying.map((k) => lineFor(k, false)).concat([...state.removing].map((k) => lineFor(k, true))).join('');
    openModal({
        iconHtml: ICON_BAG,
        title: translate('buy_title'),
        body: `<div class="lines">${lines}<hr><div class="total"><span>${escapeHtml(translate('total'))}</span><b>${total}${escapeHtml(state.currency)}</b></div></div>`,
        no: translate('back'), yes: translate('pay', { amount: `${total}${state.currency}` }),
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
        body: escapeHtml(document.body.classList.contains('skin-mode')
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

document.querySelectorAll('.tool[data-view]').forEach((b) => {
    b.onclick = () => { state.view = b.dataset.view; renderView(); post('view', { preset: state.view }); };
});
$('#recenter').onclick = () => post('recenter');
// Character light toggle (drawn locally only, kept between tabs).
function showLight(on) { $('#light').classList.toggle('on', !!on); }
$('#light').onclick = () => post('light', {}).then((reply) => showLight(reply && reply.on));

$('#arms').onclick = async () => {
    const res = await post('arms', { on: !state.arms });
    state.arms = !!(res && res.on);
    renderView();
};
$('#clothes').onclick = async () => {
    const res = await post('clothes');
    $('#clothes').classList.toggle('on', !!(res && res.dressed));
};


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

function setPanelWidth(width, persist) {
    state.panelWidth = Math.max(PANEL_MIN, Math.min(panelMax(), Math.round(width) || PANEL_MIN));
    $('#shop').style.width = `${state.panelWidth}px`;
    applyColumns();
    if (persist) post('setPanelWidth', { width: state.panelWidth });
}

function setCollapsed(on) {
    $('#shop').classList.toggle('collapsed', on);
    post('setPanelCollapsed', { collapsed: on });
}

let panelResize = null;
$('#collapse').addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    panelResize = { x: e.clientX, width: state.panelWidth, moved: false };
    document.body.classList.add('resizing');
});
document.addEventListener('mousemove', (e) => {
    if (!panelResize) return;
    const dx = panelResize.x - e.clientX;
    if (Math.abs(dx) > 3) panelResize.moved = true;
    if (panelResize.moved && !$('#shop').classList.contains('collapsed')) setPanelWidth(panelResize.width + dx, false);
});
document.addEventListener('mouseup', () => {
    if (!panelResize) return;
    const finished = panelResize;
    panelResize = null;
    document.body.classList.remove('resizing');
    if (finished.moved) post('setPanelWidth', { width: state.panelWidth });
    else setCollapsed(!$('#shop').classList.contains('collapsed'));
});
window.addEventListener('resize', () => setPanelWidth(state.panelWidth, false));

// Dragging the scene turns the player (left/right) and moves the camera (up/down); the wheel zooms.
let drag = null;
const onPanel = (e) => e.target.closest('#shop, #hub, #toolbar, #modal, .brand');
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

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        if (modalOpen()) return closeModal();
        if (document.activeElement === $('#search')) return $('#search').blur();
        return confirmQuit();
    }
    if (modalOpen() && e.key === 'Enter') $('#modal-yes').click();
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
    const single = state.skin && (skin.tabs || []).length <= 1;
    document.body.classList.toggle('no-rail', single);
    hub.classList.toggle('hidden', !state.skin || single);
    const buy = $('#buy');
    if (!buy.dataset.label) buy.dataset.label = buy.textContent;
    buy.textContent = buy.dataset.label;
    if (!state.skin) return;
    skin.tabs.forEach((tab) => {
        const tabButton = document.createElement('button');
        tabButton.type = 'button';
        tabButton.dataset.key = tab.key;
        tabButton.className = 'hub-tab' + (tab.key === skin.active ? ' active' : '');
        tabButton.innerHTML = `<span class="hub-ic">${tab.icon || ''}</span><span class="hub-label"></span>`;
        tabButton.querySelector('.hub-label').textContent = tab.label;
        tabButton.onclick = () => { if (!tabButton.classList.contains('active')) post('buy', { hub: tab.key }); };
        hub.appendChild(tabButton);
    });
    buy.textContent = skin.save || 'Enregistrer';
}

// Search bar: buttons collapse to their icon (name in the tooltip) when space runs short.
function fitSearch() {
    const bar = document.querySelector('.search');
    if (!bar) return;
    bar.classList.remove('compact');
    if ($('#search').offsetWidth < 90) bar.classList.add('compact');
}
window.addEventListener('resize', fitSearch);
new ResizeObserver(fitSearch).observe($('#shop'));
document.querySelectorAll('.search .fav').forEach((b) => b.addEventListener('click', () => setTimeout(fitSearch, 0)));

// Character reset: restores the default face and removes hair cut, overlays, clothes and tattoos (identity kept).
// Nothing is saved until the player confirms.
function askResetCharacter(after) {
    openModal({
        iconHtml: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.2"/><path d="M5.5 20c.6-3.3 3.1-5.4 6.5-5.4 1.2 0 2.3.3 3.2.8"/><path d="M15.5 19.5a3.2 3.2 0 1 0 1-4.3M16 13.4v2.2h2.2"/></svg>',
        title: 'Réinitialiser le personnage ?',
        body: escapeHtml('Tout le personnage repart de zéro : visage, apparence, coiffure, vêtements et tatouages. '
            + "L'identité est gardée. Rien n'est enregistré avant « Enregistrer », et Quitter remet le personnage d'avant."),
        no: 'Annuler', yes: 'Tout réinitialiser',
        onYes: async () => { const res = await post('resetCharacter'); if (res) after(res); },
    });
}
$('#reset-char').onclick = () => askResetCharacter((res) => {
    state.trying = [];
    state.removing = new Set(res.removing || []);
    renderGrid();
    renderTabs();
    renderTotal();
});

setupJumpToSelected($('.grid-wrap'));
