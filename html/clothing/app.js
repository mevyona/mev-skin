const MODULE = 'clothing'; // page module name, used to route NUI callbacks
const $ = (sel) => document.querySelector(sel);

const ICONS = {
    jacket: '<path d="M8 3.5 4 5.5 2.6 11.2l3 1.1v8.2h12.8v-8.2l3-1.1L20 5.5l-4-2-4 3.2z"/><path d="M12 6.7v13.8M8.8 13.5h1.6M13.6 13.5h1.6"/>',
    shirt: '<path d="M8.6 3.6 3 6.6l2 4 2.5-1.1v11h9V9.5l2.5 1.1 2-4-5.6-3c-.5 1.5-1.9 2.5-3.4 2.5S9.1 5.1 8.6 3.6z"/>',
    glove: '<path d="M8 21v-5.2l-2.6-3.5a1.5 1.5 0 0 1 2.3-1.9L9 11.6V5a1.5 1.5 0 0 1 3 0v5V4a1.5 1.5 0 0 1 3 0v6V5.5a1.5 1.5 0 0 1 3 0V16c0 2.9-1.8 5-4.6 5z"/><path d="M9 18h8"/>',
    pants: '<path d="M6.4 3h11.2l1 17.5h-4.6L12 10.6l-2 9.9H5.4z"/><path d="M12 3v3.5M6.6 6.5h10.8"/>',
    shoe: '<path d="M2.5 16v-4.4l5.3-1.1 2.9-3.9 2.7 1.6-.9 2 3.7 1.7 4 .9a2.3 2.3 0 0 1 1.8 2.2V16z"/><path d="M2.5 16h19v1.8a1.2 1.2 0 0 1-1.2 1.2H3.7a1.2 1.2 0 0 1-1.2-1.2z"/><path d="M10.2 9.6l1.5.9M9.2 11l1.5.9"/>',
    hat: '<path d="M4.5 14.5a7.5 7.5 0 0 1 15 0z"/><path d="M3 14.5h17.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 7v2.2"/>',
    glasses: '<path d="M2.5 10H10v3.5A3.5 3.5 0 0 1 6.5 17H6a3.5 3.5 0 0 1-3.5-3.5z"/><path d="M14 10h7.5v3.5A3.5 3.5 0 0 1 18 17h-.5a3.5 3.5 0 0 1-3.5-3.5z"/><path d="M10 11.2c1.3-.9 2.7-.9 4 0"/>',
    mask: '<path d="M4 5.5c5-2.2 11-2.2 16 0v5.2c0 5-3.6 8.8-8 8.8s-8-3.8-8-8.8z"/><path d="M7.8 10.5h2.6M13.6 10.5h2.6M10 15c1.3.8 2.7.8 4 0"/>',
    ear: '<path d="M17.5 9.5a5.5 5.5 0 0 0-11 0c0 3.2 2.2 3.8 2.2 6.8a2.6 2.6 0 0 0 4.6 1.6"/><path d="M9.5 9.5a2.5 2.5 0 0 1 5 0c0 1.5-1.5 2-1.5 3.5"/><circle cx="16.6" cy="18.2" r="2.1"/>',
    chain: '<path d="M5 4c0 6.6 3 10.3 7 10.3S19 10.6 19 4"/><path d="M12 14.3l2.3 2.9L12 21l-2.3-3.8z"/>',
    bag: '<path d="M6.5 8.5a5.5 5.5 0 0 1 11 0v11a1.5 1.5 0 0 1-1.5 1.5H8a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M9.5 4.6V3.2h5v1.4"/><path d="M9.5 13.5h5v4h-5z"/>',
    watch: '<path d="M9 7.2 9.6 3h4.8l.6 4.2M9 16.8l.6 4.2h4.8l.6-4.2"/><circle cx="12" cy="12" r="5.3"/><path d="M12 9.6V12l1.6 1.2"/>',
    bracelet: '<ellipse cx="12" cy="12" rx="8.5" ry="5"/><ellipse cx="12" cy="12" rx="5" ry="2.6"/><circle cx="18.4" cy="15.6" r="1.7"/>',
    none: '<circle cx="12" cy="12" r="8"/><path d="M6.4 17.6 17.6 6.4"/>',
    remove: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24">${ICONS[name] || ICONS.shirt}</svg>`;
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 3.3l2.7 5.4 6 .9-4.3 4.2 1 6L12 17l-5.4 2.8 1-6-4.3-4.2 6-.9z"/></svg>';

const state = {
    categories: [],
    original: {},
    current: null,
    gender: null,
    currency: '$',
    favOnly: false,
    newOnly: false,
    favorites: {},
    search: '',
    view: 'body',
    arms: false,
};

function post(endpoint, data = {}) {
    return window.parent.nuiPost(`${MODULE}:${endpoint}`, data);
}

/**
 * Translates a UI key with the texts sent by the client, replacing {name} placeholders.
 * @param {string} key locale key
 * @param {object} [vars] placeholder values
 */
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

const isRemoval = (cat, drawable) => drawable < 0 || drawable === cat.removeDrawable || drawable === cat.noneDrawable;
const priceOf = (cat, drawable) => (isRemoval(cat, drawable) ? 0 : (cat.prices[String(drawable)] ?? cat.price));
const isChanged = (cat) => {
    const originalItem = state.original[cat.key];
    return originalItem.drawable !== cat.drawable || originalItem.texture !== cat.texture;
};
const esc = (text) => String(text).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const favKey = (cat, drawable) => `${state.gender}:${cat.key}:${drawable}`;

const INVISIBLE = 'invisible';
const invisibleUrls = new Set();
const FLAT = 'flat';

function previewWorker() {
    const INVISIBLE = 'invisible', FLAT = 'flat';
    const MAX_SIDE = 768;

    function toDataURL(canvas) {
        return canvas.convertToBlob({ type: 'image/webp', quality: 0.9 });
    }

    const KEY_IN = 70, KEY_OUT = 130;
    const EDGE_RINGS = 3;

    async function keyGreen(img) {
        const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
        const canvas = new OffscreenCanvas(Math.round(img.width * scale), Math.round(img.height * scale));
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const { width, height } = canvas;
        const imageData = ctx.getImageData(0, 0, width, height);
        const pixels = imageData.data;

        const pixelCount = width * height;
        const alpha = new Uint8Array(pixelCount);
        const transparent = pixels[3] < 255 || pixels[(width - 1) * 4 + 3] < 255 || pixels[(pixelCount - 1) * 4 + 3] < 255;
        for (let pixelIndex = 0, i = 0; pixelIndex < pixelCount; pixelIndex++, i += 4) {
            if (transparent) { alpha[pixelIndex] = pixels[i + 3]; continue; }
            const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
            const dist = Math.sqrt(r * r + (255 - g) * (255 - g) + b * b);
            alpha[pixelIndex] = dist < KEY_IN ? 0 : dist >= KEY_OUT ? 255 : Math.round(255 * (dist - KEY_IN) / (KEY_OUT - KEY_IN));
        }
        if (transparent) return cropToContent(canvas, ctx, imageData, alpha, width, height);

        const isMagenta = (i) => {
            const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
            return r > 100 && b > 100 && Math.abs(r - b) < 60 && g < Math.min(r, b) * 0.5;
        };
        const seen = new Uint8Array(pixelCount);
        const maxBlob = Math.max(400, pixelCount * 0.004);
        for (let start = 0; start < pixelCount; start++) {
            if (seen[start] || alpha[start] === 0 || !isMagenta(start * 4)) continue;
            const blob = [start], stack = [start];
            seen[start] = 1;
            let touchesOther = false;
            while (stack.length && blob.length <= maxBlob) {
                const pixelIndex = stack.pop(), x = pixelIndex % width;
                for (const neighborIndex of [x > 0 ? pixelIndex - 1 : -1, x < width - 1 ? pixelIndex + 1 : -1, pixelIndex - width, pixelIndex + width]) {
                    if (neighborIndex < 0 || neighborIndex >= pixelCount || seen[neighborIndex] || alpha[neighborIndex] === 0) continue;
                    if (isMagenta(neighborIndex * 4)) { seen[neighborIndex] = 1; blob.push(neighborIndex); stack.push(neighborIndex); }
                    else if (alpha[neighborIndex] === 255) touchesOther = true;
                }
            }
            if (!touchesOther && blob.length <= maxBlob) for (const pixelIndex of blob) alpha[pixelIndex] = 0;
        }

        const ring = new Uint8Array(pixelCount);
        let frontier = [];
        for (let pixelIndex = 0; pixelIndex < pixelCount; pixelIndex++) {
            if (alpha[pixelIndex] === 0) continue;
            const x = pixelIndex % width, y = (pixelIndex / width) | 0;
            if ((x > 0 && alpha[pixelIndex - 1] === 0) || (x < width - 1 && alpha[pixelIndex + 1] === 0)
                || (y > 0 && alpha[pixelIndex - width] === 0) || (y < height - 1 && alpha[pixelIndex + width] === 0)) {
                ring[pixelIndex] = 1; frontier.push(pixelIndex);
            }
        }
        for (let ringLevel = 2; ringLevel <= EDGE_RINGS; ringLevel++) {
            const next = [];
            for (const pixelIndex of frontier) {
                const x = pixelIndex % width;
                for (const neighborIndex of [x > 0 ? pixelIndex - 1 : -1, x < width - 1 ? pixelIndex + 1 : -1, pixelIndex - width, pixelIndex + width]) {
                    if (neighborIndex >= 0 && neighborIndex < pixelCount && alpha[neighborIndex] > 0 && !ring[neighborIndex]) { ring[neighborIndex] = ringLevel; next.push(neighborIndex); }
                }
            }
            frontier = next;
        }

        let minX = width, minY = height, maxX = -1, maxY = -1, opaque = 0;
        for (let pixelIndex = 0, i = 0; pixelIndex < pixelCount; pixelIndex++, i += 4) {
            let pixelAlpha = alpha[pixelIndex];
            const ringLevel = ring[pixelIndex];
            if (ringLevel === 1) pixelAlpha = 0;
            else if (ringLevel > 1 || pixelAlpha < 255) {
                if (ringLevel > 1) pixelAlpha = Math.min(pixelAlpha, Math.round(255 * Math.min(1, (ringLevel - 1) / (EDGE_RINGS - 1) + 0.35)));
                const maxChannel = Math.max(pixels[i], pixels[i + 2]);
                if (pixels[i + 1] > maxChannel) pixels[i + 1] = maxChannel;
            }
            pixels[i + 3] = pixelAlpha;
            if (pixelAlpha === 0) continue;
            opaque++;
            const x = pixelIndex % width, y = (pixelIndex / width) | 0;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
        }
        if (maxX < 0 || opaque < width * height * 0.002) return null;
        if (opaque > pixelCount * 0.6) {
            let sum = 0, sum2 = 0, cnt = 0;
            for (let i = 0; i < pixels.length; i += 4 * 13) { const v = pixels[i] + pixels[i + 1] + pixels[i + 2]; sum += v; sum2 += v * v; cnt++; }
            const mean = sum / cnt;
            if (sum2 / cnt - mean * mean < 100) return null;
        }
        ctx.putImageData(imageData, 0, 0);

        const cropWidth = maxX - minX + 1, cropHeight = maxY - minY + 1;
        const side = Math.round(Math.max(cropWidth, cropHeight) * 1.06) + 2;
        const outputCanvas = new OffscreenCanvas(side, side);
        outputCanvas.getContext('2d').drawImage(canvas, minX, minY, cropWidth, cropHeight,
            Math.round((side - cropWidth) / 2), Math.round((side - cropHeight) / 2), cropWidth, cropHeight);
        return toDataURL(outputCanvas);
    }

    function isChecker(pixels, alpha, width, height, boxArea) {
        let visibleCount = 0, redCount = 0;
        for (let pixelIndex = 0, i = 0; pixelIndex < width * height; pixelIndex += 7, i += 28) {
            if (alpha[pixelIndex] < 200) continue;
            visibleCount++;
            const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
            if (r > 100 && g < 90 && b < 110 && r > g * 2) redCount++;
        }
        return visibleCount > 0 && redCount / visibleCount > 0.85 && (visibleCount * 7) / boxArea > 0.85;
    }

    function cropToContent(canvas, ctx, imageData, alpha, width, height) {
        let minX = width, minY = height, maxX = -1, maxY = -1;
        for (let pixelIndex = 0; pixelIndex < width * height; pixelIndex++) {
            if (alpha[pixelIndex] < 16) continue;
            const x = pixelIndex % width, y = (pixelIndex / width) | 0;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
        }
        if (maxX < 0) return null;
        const cropWidth = maxX - minX + 1, cropHeight = maxY - minY + 1;
        if (isChecker(imageData.data, alpha, width, height, cropWidth * cropHeight)) return INVISIBLE;
        if (cropHeight < cropWidth * 0.12) return FLAT;
        const side = Math.round(Math.max(cropWidth, cropHeight) * 1.06) + 2;
        const size = Math.min(side, 384);
        const outputCanvas = new OffscreenCanvas(size, size);
        const scale = size / side;
        outputCanvas.getContext('2d').drawImage(canvas, minX, minY, cropWidth, cropHeight,
            Math.round((side - cropWidth) / 2 * scale), Math.round((side - cropHeight) / 2 * scale), Math.round(cropWidth * scale), Math.round(cropHeight * scale));
        return toDataURL(outputCanvas);
    }

    self.onmessage = async ({ data: { id, url } }) => {
        let result = null;
        try {
            const res = await fetch(url);
            if (res.ok) result = await keyGreen(await createImageBitmap(await res.blob()));
        } catch (e) { result = null; }
        self.postMessage({ id, result });
    };
}

let worker = null;
const workerJobs = new Map();
let workerSeq = 0;
try {
    const workerSource = `(${previewWorker.toString()})()`;
    worker = new Worker(URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' })));
    worker.onmessage = ({ data }) => {
        const resolveJob = workerJobs.get(data.id);
        workerJobs.delete(data.id);
        if (resolveJob) resolveJob(data.result);
    };
} catch (e) { worker = null; }

function loadOne(url) {
    if (!worker) return Promise.resolve(url);
    return new Promise((resolve) => {
        const id = ++workerSeq;
        workerJobs.set(id, resolve);
        worker.postMessage({ id, url: new URL(url, location.href).href });
    });
}

const resolvedPreviews = new Map();
const pendingLoads = new Map();

let dbPromise = null;
function openDb() {
    if (!dbPromise) {
        dbPromise = new Promise((resolve) => {
            try {
                const req = indexedDB.open('mev_clothing_previews', 2);
                req.onupgradeneeded = () => {
                    const db = req.result;
                    if (db.objectStoreNames.contains('previews')) db.deleteObjectStore('previews');
                    db.createObjectStore('previews');
                };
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

const cacheKey = (urls) => `${(state.images && state.images.cacheVersion) || 1}|${urls}`;

function remember(urls, value) {
    const result = value instanceof Blob ? URL.createObjectURL(value) : (value || null);
    if (result === INVISIBLE) invisibleUrls.add(urls);
    resolvedPreviews.set(urls, result);
    return result;
}

async function fetchPreview(urls) {
    let result = null, flat = false;
    for (const url of urls.split('|').filter(Boolean)) {
        const loaded = await loadOne(url);
        if (loaded === FLAT) { flat = true; continue; }
        if (loaded) { result = loaded; break; }
    }
    if (flat && !result) result = INVISIBLE;
    if (result === null || result === INVISIBLE || result instanceof Blob) dbPut(cacheKey(urls), result || '');
    return result;
}

/**
 * Resolves a preview (object URL, INVISIBLE or null) from memory, then IndexedDB, then the network.
 * @param {string} urls candidate URLs joined with '|', tried in order
 */
function loadPreview(urls) {
    if (resolvedPreviews.has(urls)) return Promise.resolve(resolvedPreviews.get(urls));
    if (pendingLoads.has(urls)) return pendingLoads.get(urls);
    const loadPromise = (async () => {
        await checkCacheVersion();
        const key = cacheKey(urls);
        const stored = (await dbGetMany([key])).get(key);
        const value = stored !== undefined ? stored : await fetchPreview(urls);
        pendingLoads.delete(urls);
        return remember(urls, value);
    })();
    pendingLoads.set(urls, loadPromise);
    return loadPromise;
}

/** Loads every cached preview of the given URL sets in a single IndexedDB transaction. */
async function warm(urlSets) {
    const missingUrls = urlSets.filter((url) => !resolvedPreviews.has(url) && !pendingLoads.has(url));
    if (!missingUrls.length) return;
    await checkCacheVersion();
    const found = await dbGetMany(missingUrls.map(cacheKey));
    missingUrls.forEach((url) => {
        const preview = found.get(cacheKey(url));
        if (preview !== undefined) remember(url, preview);
    });
}

function categoryUrls(cat) {
    const hidden = new Set(cat.hidden || []);
    const urls = [];
    for (let drawable = 0; drawable < cat.maxDrawable; drawable++) {
        if (!hidden.has(drawable) && !isRemoval(cat, drawable)) urls.push(imgUrl(cat, drawable, 0));
    }
    return urls;
}

const prefetchDone = {};
async function prefetchAll() {
    const gender = state.gender;
    if (!gender || prefetchDone[gender]) return;
    prefetchDone[gender] = true;
    const allUrls = state.categories.flatMap(categoryUrls);
    await warm(allUrls);
    const missingUrls = allUrls.filter((url) => !resolvedPreviews.has(url));
    let i = 0;
    const loadNext = async () => {
        while (i < missingUrls.length && state.gender === gender) await loadPreview(missingUrls[i++]);
    };
    await Promise.all([loadNext(), loadNext()]);
}

const observer = new IntersectionObserver((entries) => {
    entries.forEach(async (entry) => {
        if (!entry.isIntersecting) return;
        const box = entry.target;
        observer.unobserve(box);
        const src = await loadPreview(box.dataset.src);
        if (src === INVISIBLE) {
            const card = box.closest('.card');
            if (card && !card.classList.contains('selected')) {
                card.remove();
                state.shown = (state.shown || []).filter((drawable) => drawable !== Number(card.dataset.d));
                $('#cat-count').textContent = `(${state.shown.filter((drawable) => !isRemoval(state.current, drawable)).length})`;
            } else if (card) {
                box.innerHTML = `<div class="placeholder">${icon('none')}<span>${esc(tr('invisible'))}</span></div>`;
                card.classList.add('invisible-item');
            }
        } else if (src) box.innerHTML = `<img src="${src}" decoding="async">`;
        else box.closest('.card')?.classList.add('no-preview');
    });
}, { root: document.querySelector('.grid-wrap'), rootMargin: '600px' });

const lastInGroup = {};
function groupsList() {
    const groupedCategories = new Set();
    const groups = (state.groups || []).map((group) => {
        const cats = (group.categories || []).map((categoryKey) => state.categories.find((category) => category.key === categoryKey)).filter(Boolean);
        cats.forEach((category) => groupedCategories.add(category));
        return { ...group, cats };
    }).filter((group) => group.cats.length);
    const ungroupedCategories = state.categories.filter((category) => !groupedCategories.has(category));
    if (ungroupedCategories.length) groups.push({ key: 'other', label: tr('group_other'), icon: 'bag', cats: ungroupedCategories });
    return groups;
}

/** Scrolls only the given container so that el is visible, never its ancestors (unlike scrollIntoView). */
function revealIn(box, el, axis) {
    const boxRect = box.getBoundingClientRect(), elRect = el.getBoundingClientRect();
    if (axis === 'x') {
        if (elRect.left < boxRect.left) box.scrollLeft -= boxRect.left - elRect.left;
        else if (elRect.right > boxRect.right) box.scrollLeft += elRect.right - boxRect.right;
    } else {
        if (elRect.top < boxRect.top) box.scrollTop -= boxRect.top - elRect.top;
        else if (elRect.bottom > boxRect.bottom) box.scrollTop += elRect.bottom - boxRect.bottom;
    }
}

function renderTabs() {
    $('#cat-reset').disabled = !(state.current && isChanged(state.current));
    const groups = groupsList();
    const currentGroup = groups.find((group) => group.cats.includes(state.current)) || groups[0];
    if (currentGroup && state.current) lastInGroup[currentGroup.key] = state.current.key;

    const groupsEl = $('#groups');
    groupsEl.innerHTML = '';
    groups.forEach((group) => {
        const button = document.createElement('button');
        button.className = 'group' + (group === currentGroup ? ' active' : '') + (group.cats.some(isChanged) ? ' changed' : '') + (group.cats.some(hasNew) ? ' has-new' : '');
        button.innerHTML = `${icon(group.icon)}<span>${esc(group.label)}</span>`;
        button.onclick = () => {
            if (group === currentGroup) return;
            selectCategory(group.cats.find((category) => category.key === lastInGroup[group.key]) || group.cats[0]);
        };
        groupsEl.appendChild(button);
    });

    const tabs = $('#tabs');
    tabs.innerHTML = '';
    (currentGroup ? currentGroup.cats : state.categories).forEach((cat) => {
        const button = document.createElement('button');
        button.className = 'tab' + (cat === state.current ? ' active' : '') + (isChanged(cat) ? ' changed' : '') + (hasNew(cat) ? ' has-new' : '');
        button.innerHTML = `<span class="sic">${icon(cat.icon)}</span><span>${esc(cat.label)}</span>`;
        button.onclick = () => selectCategory(cat);
        tabs.appendChild(button);
    });
    const active = tabs.querySelector('.active');
    if (active) revealIn(tabs, active, 'x');
}

function renderTotal() {
    const changed = state.categories.filter(isChanged);
    const total = changed.reduce((sum, category) => sum + priceOf(category, category.drawable), 0);
    $('#total').textContent = `${total}${state.currency}`;
    $('#changed-count').textContent = changed.length === 0 ? tr('changed_none')
        : changed.length === 1 ? tr('changed_one') : tr('changed_many', { n: changed.length });
}

function renderView() {
    document.querySelectorAll('.tool[data-view]').forEach((button) => button.classList.toggle('on', button.dataset.view === state.view));
    $('#arms').classList.toggle('on', state.arms);
}

const IMG_VERSION = Date.now();
// Returns the picture URL of a drawable / texture, or '' when no picture exists.
// Pictures are served by the server on demand (modules/clothing/server/images.lua), then cached by the NUI.
function imgUrl(cat, drawable, texture) {
    const fileName = texture > 0 ? `${drawable}_${texture}` : `${drawable}`;
    const baseUrl = state.imageBase || 'img/';
    if (!state.localFiles) return `${baseUrl}${state.gender}/${cat.key}/${fileName}.webp?v=${IMG_VERSION}`;
    const files = state.localFiles[`${state.gender}/${cat.key}`];
    return files && files[fileName] ? `${baseUrl}${state.gender}/${cat.key}/${fileName}.webp?v=${files[fileName]}` : '';
}

let renderedVariantsId = null;
function renderSwatches() {
    const cat = state.current;
    const variantsBar = $('#variants');
    if ($('#ui').classList.contains('hidden') || !cat || cat.drawable < 0 || cat.maxTexture <= 1) {
        renderedVariantsId = null;
        return variantsBar.classList.add('hidden');
    }
    variantsBar.classList.remove('hidden');
    const variantList = $('#variant-list');
    const variantsId = `${cat.key}:${cat.drawable}:${cat.maxTexture}`;

    if (renderedVariantsId !== variantsId) {
        renderedVariantsId = variantsId;
        variantList.innerHTML = '';
        for (let texture = 0; texture < cat.maxTexture; texture++) {
            const variant = document.createElement('div');
            variant.className = 'variant';
            variant.dataset.t = texture;
            variant.innerHTML = `<div class="thumb"><div class="preview"><div class="placeholder">${icon(cat.icon)}</div></div></div><span class="num">${texture + 1}</span><span class="bar"></span>`;
            variant.onclick = () => apply(cat.drawable, texture);
            variantList.appendChild(variant);
            if (state.gender) {
                loadPreview(imgUrl(cat, cat.drawable, texture)).then((src) => {
                    if (src && src !== INVISIBLE && renderedVariantsId === variantsId) variant.querySelector('.preview').innerHTML = `<img src="${src}" decoding="async">`;
                });
            }
        }
    }
    variantList.querySelectorAll('.variant').forEach((variant) => variant.classList.toggle('active', Number(variant.dataset.t) === cat.texture));
    const active = variantList.querySelector('.variant.active');
    if (active) {
        const left = active.offsetLeft - (variantList.clientWidth - active.offsetWidth) / 2;
        variantList.scrollTo({ left, behavior: 'smooth' });
    }
}

function stepItem(dir) {
    const cat = state.current;
    const shownDrawables = state.shown || [];
    if (!cat || shownDrawables.length === 0) return;
    let i = shownDrawables.indexOf(cat.drawable);
    i = i < 0 ? 0 : Math.min(shownDrawables.length - 1, Math.max(0, i + dir));
    if (shownDrawables[i] === cat.drawable) return;
    apply(shownDrawables[i], 0).then(() => {
        const card = $('#grid').querySelector(`.card[data-d="${shownDrawables[i]}"]`);
        if (card) revealIn($('.grid-wrap'), card, 'y');
    });
}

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

function renderKeyHelp() {
    const keys = state.moveKeys || {};
    const show = (firstKey, secondKey, fallback) => (keys[firstKey] && keys[secondKey] ? `<b>${keys[firstKey]}</b> <b>${keys[secondKey]}</b>` : fallback);
    void show;
}

function stepTexture(dir) {
    const cat = state.current;
    if (!cat || cat.drawable < 0 || cat.maxTexture <= 1) return;
    apply(cat.drawable, (cat.texture + dir + cat.maxTexture) % cat.maxTexture);
}

const isNew = (cat, drawable) => {
    if (!cat.newSet) cat.newSet = new Set(cat.newItems || []);
    return cat.newSet.has(drawable);
};
const hasNew = (cat) => (cat.newItems || []).length > 0;

function cardHtml(cat, drawable) {
    const selected = drawable === cat.drawable;
    const isFavorite = !!state.favorites[favKey(cat, drawable)];
    const price = priceOf(cat, drawable);
    const isRemovalCard = isRemoval(cat, drawable);
    let preview;
    if (isRemovalCard) preview = `<div class="preview"><div class="placeholder">${icon('remove')}</div></div>`;
    else {
        const urls = imgUrl(cat, drawable, 0);
        const knownPreview = resolvedPreviews.get(urls);
        preview = knownPreview && knownPreview !== INVISIBLE
            ? `<div class="preview"><img src="${knownPreview}" decoding="async"></div>`
            : `<div class="preview" data-src="${urls}"><div class="placeholder">${icon(cat.icon)}</div></div>`;
    }
    const isNewItem = !isRemovalCard && isNew(cat, drawable);
    return `<div class="card${selected ? ' selected' : ''}${isRemovalCard ? ' removal' : ''}${isNewItem ? ' is-new' : ''}${isFavorite && !isRemovalCard ? ' is-fav' : ''}" data-d="${drawable}">
        ${preview}
        ${isNewItem ? `<span class="new-badge">${esc(tr('new_item'))}</span>` : ''}
        ${isRemovalCard ? '' : `<button class="star${isFavorite ? ' on' : ''}" data-fav="${drawable}">${STAR}</button>`}
        <span class="num">${isRemovalCard ? esc(tr('remove')) : drawable}</span>
        ${price > 0 ? `<span class="price">${price}${state.currency}</span>` : ''}
    </div>`;
}

// Shows the new-items filter only when the current category has new items.
function syncNewFilter(hasNewItems) {
    const button = $('#new-filter');
    if (!button) return;
    if (!hasNewItems && state.newOnly) { state.newOnly = false; button.classList.remove('on'); }
    if (button.classList.contains('hidden') === !hasNewItems) return;
    button.classList.toggle('hidden', !hasNewItems);
    requestAnimationFrame(fitSearch);
}

function renderGrid() {
    const cat = state.current;
    const grid = $('#grid');
    observer.disconnect();

    const items = [];
    const hidden = new Set(cat.hidden || []);
    const removalDrawable = cat.kind === 'prop' ? -1 : (cat.removeDrawable ?? cat.noneDrawable);
    // Mev Render skips pieces that render empty: a piece without any picture is invisible in game.
    const categoryPictures = state.localFiles && state.localFiles[`${state.gender}/${cat.key}`];
    for (let drawable = cat.maxDrawable - 1; drawable >= 0; drawable--) {
        if (hidden.has(drawable) || drawable === removalDrawable || drawable === cat.noneDrawable) continue;
        if (drawable !== cat.drawable && invisibleUrls.has(imgUrl(cat, drawable, 0))) continue;
        if (drawable !== cat.drawable && categoryPictures && !categoryPictures[String(drawable)]) continue;
        items.push(drawable);
    }
    if (removalDrawable !== undefined && removalDrawable !== null) items.unshift(removalDrawable);

    let shown = state.favOnly ? items.filter((drawable) => state.favorites[favKey(cat, drawable)]) : items;
    syncNewFilter(hasNew(cat));
    if (state.newOnly) shown = shown.filter((drawable) => isNew(cat, drawable));
    if (state.search) shown = shown.filter((drawable) => drawable >= 0 && String(drawable).includes(state.search));
    state.shown = shown;
    grid.innerHTML = shown.map((drawable) => cardHtml(cat, drawable)).join('');
    $('#cat-count').textContent = `(${shown.filter((drawable) => !isRemoval(cat, drawable)).length})`;
    $('#empty').classList.toggle('hidden', shown.length > 0);
    $('#empty').textContent = tr(state.search ? 'empty_search' : state.newOnly ? 'empty_new' : state.favOnly ? 'empty_favorites' : 'empty');

    if (state.gender) grid.querySelectorAll('.preview[data-src]').forEach((el) => observer.observe(el));
}

function refreshSelection() {
    const cat = state.current;
    $('#grid').querySelectorAll('.card').forEach((card) => {
        card.classList.toggle('selected', Number(card.dataset.d) === cat.drawable);
    });
    renderSwatches();
    renderTabs();
    renderTotal();
}

let selectToken = 0;
function selectCategory(cat) {
    state.current = cat;
    state.view = cat.cam || 'body';
    renderView();
    $('#cat-title').textContent = cat.label;
    $('.grid-wrap').scrollTop = 0;
    post('focus', { key: cat.key });
    renderTabs();
    const token = ++selectToken;
    warm(categoryUrls(cat)).then(() => {
        if (token !== selectToken) return;
        renderGrid();
        renderSwatches();
    });
}

async function apply(drawable, texture) {
    const cat = state.current;
    const res = await post('change', { key: cat.key, drawable, texture });
    if (!res || res.drawable === undefined) return;
    Object.assign(cat, res);
    refreshSelection();
}

window.addEventListener('message', ({ data }) => {
    switch (data.action) {
        case 'open':
            $('#ui').classList.remove('fade-out');
            requestAnimationFrame(() => requestAnimationFrame(() => post('shown'))); // drawn: the previous editor's menu can be hidden
            post('light', { get: true }).then((light) => showLight(light && light.on));
            state.categories = data.categories;
            state.currency = data.currency || '$';
            state.gender = data.gender;
            state.texts = data.texts || {};
            applyTexts();
            state.images = data.images || {};
            if (data.files) state.localFiles = data.files;
            if (data.imageBase) state.imageBase = data.imageBase;
            state.moveKeys = data.moveKeys || {};
            state.groups = data.groups || [];
            if (data.newColor) {
                const root = document.documentElement.style;
                root.setProperty('--new', data.newColor);
                const hexMatch = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(data.newColor);
                if (hexMatch) root.setProperty('--new-glow', `rgba(${parseInt(hexMatch[1], 16)}, ${parseInt(hexMatch[2], 16)}, ${parseInt(hexMatch[3], 16)}, 0.22)`);
            }
            // An empty Lua table arrives as an array, which would drop string keys when saved.
            state.favorites = data.favorites && !Array.isArray(data.favorites) ? data.favorites : {};
            $('#shop').classList.toggle('collapsed', !!data.collapsed);
            setPanelWidth(data.panelWidth || PANEL_MIN, false);
            migrateFavorites();
            renderKeyHelp();
            state.favOnly = false;
            $('#fav-filter').classList.remove('on');
            state.newOnly = false;
            $('#new-filter').classList.remove('on');
            // Only when the shop has new items.
            $('#new-filter').classList.toggle('hidden', !data.categories.some((category) => (category.newItems || []).length > 0));
            requestAnimationFrame(fitSearch);
            state.original = {};
            data.categories.forEach((category) => { state.original[category.key] = { drawable: category.drawable, texture: category.texture }; });
            // /skin: reference = clothes worn when the command was run (sent by the game).
            Object.entries(data.original || {}).forEach(([key, originalItem]) => { state.original[key] = { drawable: originalItem.drawable, texture: originalItem.texture }; });
            $('#shop-name').textContent = data.shop;
            state.search = '';
            $('#search').value = '';
            state.arms = false;
            closeModal();
            $('#ui').classList.remove('hidden');
            renderHub(data.skin);
            $('#error').classList.add('hidden');
            selectCategory(state.categories[0]);
            renderTotal();
            setTimeout(prefetchAll, 1500);
            break;
        case 'close':
            if (data.fade && !$('#ui').classList.contains('hidden')) {
                $('#ui').classList.add('fade-out');
                setTimeout(() => { if ($('#ui').classList.contains('fade-out')) { $('#ui').classList.remove('fade-out'); $('#ui').classList.add('hidden'); } }, 120);
                closeModal();
                break;
            }
            $('#ui').classList.add('hidden');
            $('#variants').classList.add('hidden');
            closeModal();
            renderedVariantsId = null;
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
        const favoriteKey = favKey(state.current, Number(star.dataset.fav));
        if (state.favorites[favoriteKey]) delete state.favorites[favoriteKey]; else state.favorites[favoriteKey] = true;
        post('saveFavorites', { favorites: state.favorites });
        star.classList.toggle('on', !!state.favorites[favoriteKey]);
        star.closest('.card, .tile')?.classList.toggle('is-fav', !!state.favorites[favoriteKey]);
        if (state.favOnly) renderGrid();
        return;
    }
    const card = e.target.closest('.card');
    if (card) apply(Number(card.dataset.d), 0);
});

// New-items filter (combinable with favourites).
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
    const changedCount = state.categories.filter(isChanged).length;
    if (changedCount === 0) return;
    openModal({
        iconHtml: ICON_RESET,
        title: tr('reset_title'),
        body: esc(changedCount === 1 ? tr('reset_body_one') : tr('reset_body_many', { n: changedCount })),
        no: tr('keep'), yes: tr('reset'),
        onYes: async () => {
            const res = await post('resetAll');
            (res?.categories || []).forEach((categoryUpdate) => {
                const cat = state.categories.find((category) => category.key === categoryUpdate.key);
                if (cat) Object.assign(cat, categoryUpdate);
            });
            refreshSelection();
            renderGrid();
        },
    });
};

$('#buy').onclick = () => {
    if (state.skin) { post('buy', {}); return; }
    $('#error').classList.add('hidden');
    const changed = state.categories.filter(isChanged);
    if (changed.length === 0) return;
    const total = changed.reduce((sum, category) => sum + priceOf(category, category.drawable), 0);
    const lines = changed.map((category) => {
        const isRemoved = isRemoval(category, category.drawable);
        const description = isRemoved ? tr('removed') : `#${category.drawable}${category.maxTexture > 1 ? ` · ${tr('variant', { n: category.texture + 1 })}` : ''}`;
        return `<div><span>${esc(category.label)} ${description}</span><b>${priceOf(category, category.drawable)}${esc(state.currency)}</b></div>`;
    }).join('');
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

document.querySelectorAll('.tool[data-view]').forEach((button) => {
    button.onclick = () => { state.view = button.dataset.view; renderView(); post('view', { preset: state.view }); };
});
$('#recenter').onclick = () => post('recenter');
// Character light toggle (drawn locally only, kept between tabs).
function showLight(on) { $('#light').classList.toggle('on', !!on); }
$('#light').onclick = () => post('light', {}).then((r) => showLight(r && r.on));


$('#tabs').addEventListener('wheel', (e) => {
    e.preventDefault();
    $('#tabs').scrollBy({ left: (e.deltaY || e.deltaX) * 0.8, behavior: 'smooth' });
}, { passive: false });

$('#arms').onclick = async () => {
    const res = await post('arms', { on: !state.arms });
    state.arms = !!(res && res.on);
    renderView();
};

function migrateFavorites() {
    let legacyFavorites = null;
    try { legacyFavorites = JSON.parse(localStorage.getItem('mev_clothing_favs') || 'null'); } catch (e) { legacyFavorites = null; }
    if (!legacyFavorites) return;
    Object.assign(state.favorites, legacyFavorites);
    localStorage.removeItem('mev_clothing_favs');
    post('saveFavorites', { favorites: state.favorites });
}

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

function setPanelWidth(width, shouldSave) {
    state.panelWidth = Math.max(PANEL_MIN, Math.min(panelMax(), Math.round(width) || PANEL_MIN));
    $('#shop').style.width = `${state.panelWidth}px`;
    applyColumns();
    if (shouldSave) post('setPanelWidth', { width: state.panelWidth });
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
    const finishedResize = panelResize;
    panelResize = null;
    document.body.classList.remove('resizing');
    if (finishedResize.moved) post('setPanelWidth', { width: state.panelWidth });
    else setCollapsed(!$('#shop').classList.contains('collapsed'));
});
window.addEventListener('resize', () => setPanelWidth(state.panelWidth, false));

let cameraDrag = null;
const onPanel = (e) => e.target.closest('#shop, #hub, #toolbar, #variants, #modal, .brand');
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('mousedown', (e) => {
    if (e.button === 0 && !onPanel(e)) {
        cameraDrag = { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY };
        document.body.classList.add('dragging');
    }
});
document.addEventListener('mouseup', (e) => {
    if (e.button !== 0 || !cameraDrag) return;
    const isClick = Math.abs(e.clientX - cameraDrag.startX) < 4 && Math.abs(e.clientY - cameraDrag.startY) < 4;
    cameraDrag = null;
    document.body.classList.remove('dragging');
    if (isClick && state.current) {
        post('pickClone', { x: e.clientX / window.innerWidth, y: e.clientY / window.innerHeight }).then((res) => {
            if (res && Number.isInteger(res.texture)) apply(state.current.drawable, res.texture);
        });
    }
});
document.addEventListener('mousemove', (e) => {
    if (!cameraDrag) return;
    const dx = e.clientX - cameraDrag.x;
    const dy = e.clientY - cameraDrag.y;
    if (Math.abs(dx) >= 3) { post('rotate', { amount: dx * 0.6 }); cameraDrag.x = e.clientX; }
    if (Math.abs(dy) >= 3) { post('camera', { dy }); cameraDrag.y = e.clientY; }
});
document.addEventListener('wheel', (e) => {
    if (onPanel(e) || $('#ui').classList.contains('hidden')) return;
    post('camera', { zoom: e.deltaY > 0 ? 1 : -1 });
}, { passive: true });

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        if (codeOpen()) return closeCode();
        if (modalOpen()) return closeModal();
        if (document.activeElement === $('#search')) return $('#search').blur();
        return confirmQuit();
    }
    if (modalOpen()) {
        if (e.key === 'Enter') $('#modal-yes').click();
        return;
    }
    if (codeOpen() || e.target.tagName === 'INPUT') return;
    const dir = moveDir(e);
    if (dir === 'left')  { e.preventDefault(); stepTexture(-1); }
    if (dir === 'right') { e.preventDefault(); stepTexture(1); }
    if (dir === 'up')    { e.preventDefault(); stepItem(-1); }
    if (dir === 'down')  { e.preventDefault(); stepItem(1); }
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

// ---------------------------------------------------------------------------------------------------------------
// Outfit code (clothing only): every piece of clothing and accessory, no appearance. Nothing is stored.
// Applying a code only tries the pieces on: the game validates each one, and the outfit is paid like any other
// (or reverted on cancel).
// ---------------------------------------------------------------------------------------------------------------
const OUTFIT_KEYS = ['tops', 'undershirt', 'arms', 'legs', 'shoes', 'hat', 'glasses', 'mask', 'ears', 'chain', 'bags', 'watch', 'bracelet'];
const OUTFIT_VERSION = 5; // distinct from the appearance code versions, so one is never read as the other
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const checkByte = (bytes) => bytes.reduce((hash, byte, i) => (hash * 31 + byte + i) & 255, 7);

function packOutfit() {
    const bits = [];
    const writeBits = (value, bitCount) => { value = Math.max(0, Math.min((1 << bitCount) - 1, Math.round(Number(value) || 0))); for (let i = bitCount - 1; i >= 0; i--) bits.push((value >> i) & 1); };
    writeBits(OUTFIT_VERSION, 3);
    writeBits(state.gender === 'female' ? 1 : 0, 1);
    OUTFIT_KEYS.forEach((key) => {
        const category = state.categories.find((x) => x.key === key);
        writeBits(category ? 1 : 0, 1);
        if (category) { writeBits(Number(category.drawable) + 1, 11); writeBits(category.texture, 6); } // + 1: a removed accessory is -1
    });
    while (bits.length % 8) bits.push(0);
    const bytes = [];
    for (let i = 0; i < bits.length; i += 8) bytes.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
    bytes.push(checkByte(bytes));
    let out = '', accumulator = 0, bitCount = 0;
    bytes.forEach((b) => { accumulator = (accumulator << 8) | b; bitCount += 8; while (bitCount >= 6) { bitCount -= 6; out += B64[(accumulator >> bitCount) & 63]; } accumulator &= (1 << bitCount) - 1; });
    if (bitCount) out += B64[(accumulator << (6 - bitCount)) & 63];
    return out;
}

function unpackOutfit(text) {
    const clean = String(text || '').trim().replace(/\s+/g, '');
    if (!/^[A-Za-z0-9_-]{8,200}$/.test(clean)) return null;
    let accumulator = 0, bitCount = 0;
    const bytes = [];
    for (const ch of clean) { accumulator = (accumulator << 6) | B64.indexOf(ch); bitCount += 6; if (bitCount >= 8) { bitCount -= 8; bytes.push((accumulator >> bitCount) & 255); accumulator &= (1 << bitCount) - 1; } }
    if (bytes.length < 2) return null;
    const check = bytes.pop();
    if (checkByte(bytes) !== check) return null;
    const bits = [];
    bytes.forEach((b) => { for (let i = 7; i >= 0; i--) bits.push((b >> i) & 1); });
    let pos = 0;
    const readBits = (bitCount) => { let value = 0; for (let i = 0; i < bitCount; i++) value = (value << 1) | (bits[pos++] || 0); return value; };
    if (readBits(3) !== OUTFIT_VERSION) return null;
    const female = readBits(1) === 1;
    const items = {};
    OUTFIT_KEYS.forEach((key) => { if (readBits(1)) items[key] = { drawable: readBits(11) - 1, texture: readBits(6) }; });
    if (pos > bits.length) return null;
    return { female, items };
}

const codeOpen = () => !$('#codebox').classList.contains('hidden');
function openCode() {
    $('#code-value').value = packOutfit();
    $('#code-input').value = '';
    $('#code-msg').textContent = '';
    $('#code-msg').className = 'code-msg';
    $('#codebox').classList.remove('hidden');
}
function closeCode() { $('#codebox').classList.add('hidden'); }
$('#code').onclick = openCode;
$('#code-close').onclick = closeCode;
$('#codebox').addEventListener('mousedown', (e) => { if (e.target.id === 'codebox') closeCode(); });
$('#code-copy').onclick = () => {
    const codeField = $('#code-value');
    codeField.select();
    document.execCommand('copy');
    codeField.blur();
    $('#code-copy').textContent = 'Copié !';
    setTimeout(() => { $('#code-copy').textContent = 'Copier'; }, 1500);
};
$('#code-apply').onclick = async () => {
    const msg = $('#code-msg');
    const data = unpackOutfit($('#code-input').value);
    if (!data) { msg.textContent = 'Code invalide : vérifie qu’il est complet et sans faute.'; msg.className = 'code-msg error'; return; }
    // Piece numbers differ between the male and female model.
    if (data.female !== (state.gender === 'female')) {
        msg.textContent = `Ce code est une tenue ${data.female ? 'féminine' : 'masculine'} : il ne va pas sur ce personnage.`;
        msg.className = 'code-msg error';
        return;
    }
    let missing = 0;
    for (const [key, item] of Object.entries(data.items)) {
        const cat = state.categories.find((c) => c.key === key);
        if (!cat || (cat.hidden || []).includes(item.drawable)) { missing++; continue; } // piece hidden by the shop
        const res = await post('change', { key, drawable: item.drawable, texture: item.texture });
        if (!res || res.drawable === undefined) { missing++; continue; }
        Object.assign(cat, res);
    }
    if (state.current) { renderGrid(); refreshSelection(); }
    msg.textContent = missing ? `Tenue appliquée, sauf ${missing} pièce${missing > 1 ? 's' : ''} qui n'existe${missing > 1 ? 'nt' : ''} pas ici.` : 'Tenue appliquée.';
    msg.className = missing ? 'code-msg error' : 'code-msg ok';
    $('#code-value').value = packOutfit();
};

// Category reset (search bar button): restores this category only; others keep their changes.
$('#cat-reset').onclick = async (e) => {
    e.preventDefault();
    const cat = state.current;
    if (!cat || !isChanged(cat)) return;
    const res = await post('reset', { key: cat.key });
    if (!res || res.drawable === undefined) return;
    Object.assign(cat, res);
    renderGrid();
    refreshSelection();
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
document.querySelectorAll('.search .fav').forEach((b) => b.addEventListener('click', () => setTimeout(fitSearch, 0)));

// Character reset: restores the default face and removes hair cut, overlays, clothes and tattoos (identity kept).
// Nothing is saved until the player confirms.
function askResetCharacter(onDone) {
    openModal({
        iconHtml: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.2"/><path d="M5.5 20c.6-3.3 3.1-5.4 6.5-5.4 1.2 0 2.3.3 3.2.8"/><path d="M15.5 19.5a3.2 3.2 0 1 0 1-4.3M16 13.4v2.2h2.2"/></svg>',
        title: 'Réinitialiser le personnage ?',
        body: esc('Tout le personnage repart de zéro : visage, apparence, coiffure, vêtements et tatouages. '
            + "L'identité est gardée. Rien n'est enregistré avant « Enregistrer », et Quitter remet le personnage d'avant."),
        no: 'Annuler', yes: 'Tout réinitialiser',
        onYes: async () => { const res = await post('resetCharacter'); if (res) onDone(res); },
    });
}
$('#reset-char').onclick = () => askResetCharacter((res) => {
    (res.categories || []).forEach((categoryUpdate) => {
        const cat = state.categories.find((category) => category.key === categoryUpdate.key);
        if (cat) Object.assign(cat, categoryUpdate);
    });
    refreshSelection();
    renderGrid();
});

setupJumpToSelected($('.grid-wrap'));
