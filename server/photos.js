// Picture lists of the barber, clothing and tattoo modules ({ "<picture>": modification time }), so the menus only
// download a picture when it is shown and re-download it only when it changed. The pictures are served by the
// modules' HTTP handlers: <base>/mev_skin/<module>/img/...
const fs = require('fs');
const path = require('path');

const RESOURCE = GetCurrentResourceName();
const HTML = path.join(GetResourcePath(RESOURCE), 'html');
const mtime = (filePath) => Math.floor(fs.statSync(filePath).mtimeMs / 1000);
const dirs = (dir) => { try { return fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name); } catch (error) { return []; } };
const webps = (dir) => { try { return fs.readdirSync(dir).filter((fileName) => fileName.endsWith('.webp')); } catch (error) { return []; } };

// barber: { "male/beard/12": t }
function barber(root) {
    const out = {};
    for (const gender of ['female', 'male']) {
        for (const kind of ['hair', 'beard', 'brows', 'chesthair', 'moles', 'makeup', 'blush', 'lipstick']) {
            const dir = path.join(root, gender, kind);
            for (const fileName of webps(dir)) out[`${gender}/${kind}/${fileName.slice(0, -5)}`] = mtime(path.join(dir, fileName));
        }
    }
    return out;
}

// clothing: { "male/torso": { "12_1": t } }
function clothing(root) {
    const out = {};
    for (const gender of ['male', 'female']) {
        for (const category of dirs(path.join(root, gender))) {
            const dir = path.join(root, gender, category);
            const fileTimes = {};
            for (const fileName of webps(dir)) fileTimes[fileName.slice(0, -5)] = mtime(path.join(dir, fileName));
            out[`${gender}/${category}`] = fileTimes;
        }
    }
    return out;
}

// tattoo: { "collection/name": t }
function tattoo(root) {
    const out = {};
    for (const collection of dirs(root)) {
        const dir = path.join(root, collection);
        for (const fileName of webps(dir)) out[`${collection}/${fileName.slice(0, -5)}`] = mtime(path.join(dir, fileName));
    }
    return out;
}

const BUILDERS = { barber, clothing, tattoo };
const manifests = {};
for (const [name, build] of Object.entries(BUILDERS)) manifests[name] = build(path.join(HTML, name, 'img'));

// Public HTTPS address of this server (set by FiveM for a registered server).
// Empty on a local server: clients then use the address they joined.
function imageBase(name) {
    const web = GetConvar('web_baseUrl', '');
    return web ? `https://${web}/${RESOURCE}/${name}/img/` : '';
}

// Minimum delay between two picture lists sent to the same player for the same module.
const MANIFEST_COOLDOWN_MS = 3000;
const lastManifestSent = new Map(); // source -> { [module]: time }

for (const name of Object.keys(BUILDERS)) {
    const event = `mev_${name}:manifest`;
    onNet(event, () => {
        const src = source;
        const now = Date.now();
        const sentTimes = lastManifestSent.get(src) || {};
        if (now - (sentTimes[name] || 0) < MANIFEST_COOLDOWN_MS) return;
        sentTimes[name] = now;
        lastManifestSent.set(src, sentTimes);
        TriggerLatentClientEvent(event, src, 1000000, manifests[name], imageBase(name));
    });
}

on('playerDropped', () => {
    lastManifestSent.delete(source);
});
