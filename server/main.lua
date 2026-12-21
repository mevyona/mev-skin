-- /skin [type] [id] or /skin [id] [type] (admins only, ACE reborn.admin): opens the character creator on yourself
-- or on another player. One type and one id at most, in either order.
--   (no type)      every tab except the identity
--   all / starter  every tab, identity included (first creation of a new player)
--   barber / hair, clothing / clothes, tattoo / tattoos   that tab only
--   face           heritage, face and appearance
-- Everything is free in a /skin session. Editors call IsActive(src, part) before skipping the payment, so a part
-- is only free while a server-opened session grants it. Each editor consumes its part once it has saved
-- (ConsumePart), and the whole session ends on close, on disconnect or after SESSION_MAX_DURATION.
local SESSION_MAX_DURATION = 60 * 60 * 1000 -- ms

local active = {} -- [src] = { [part] = true }
local sessionTokens = {} -- [src] = token of the current session, so an old timer never ends a newer one
local lastSessionToken = 0

local FACE = { 'face:heritage', 'face:features', 'face:appearance' }
local SHOPS = { 'barber', 'clothing', 'tattoo' }
local function parts(...)
    local out = {}
    for _, list in ipairs({ ... }) do for _, k in ipairs(list) do out[#out + 1] = k end end
    return out
end
local MODES = {
    default = parts(FACE, SHOPS),
    all = parts({ 'face:identity' }, FACE, SHOPS),
    face = FACE,
    barber = { 'barber' },
    clothing = { 'clothing' },
    tattoo = { 'tattoo' },
}
MODES.starter, MODES.hair, MODES.clothes, MODES.tattoos = MODES.all, MODES.barber, MODES.clothing, MODES.tattoo

--- Returns true when the player may use /skin (admins only; other players use the shops).
local function canUse(src)
    return IsPlayerAceAllowed(src, 'reborn.admin')
end

local function reply(src, msg)
    if src == 0 then return print('[mev_skin] ' .. msg) end
    TriggerClientEvent('chat:addMessage', src, { args = { 'Skin', msg } })
end

local function endSession(src)
    active[src] = nil
    sessionTokens[src] = nil
end

local function start(target, mode)
    local partList = MODES[mode or 'default'] or MODES.default
    local partSet = {}
    for _, part in ipairs(partList) do partSet[part] = true end
    lastSessionToken = lastSessionToken + 1
    local token = lastSessionToken
    active[target] = partSet
    sessionTokens[target] = token
    SetTimeout(SESSION_MAX_DURATION, function()
        if sessionTokens[target] == token then endSession(target) end
    end)
    TriggerClientEvent('mev_skin:open', target, partList)
end

RegisterCommand('skin', function(src, args)
    if src ~= 0 and not canUse(src) then return reply(src, "Tu n'as pas la permission.") end
    local usage = 'Utilisation : /skin [type] [id] ou /skin [id] [type] (type : all, barber, clothing, tattoo, face)'
    local target, mode
    if tonumber(args[1]) then
        target = tonumber(args[1])
        if args[2] then
            mode = args[2]:lower()
            if not MODES[mode] or args[3] then return reply(src, usage) end
        end
    elseif args[1] then
        mode = args[1]:lower()
        if not MODES[mode] then return reply(src, usage) end
        if args[2] then
            target = tonumber(args[2])
            if not target or args[3] then return reply(src, usage) end
        end
    end
    if not target then
        if src == 0 then return reply(src, 'Utilisation : skin <id>') end
        return start(src, mode)
    end
    target = math.floor(target)
    if not GetPlayerName(target) then return reply(src, ('Aucun joueur avec l\'ID %d.'):format(target)) end
    start(target, mode)
    reply(src, ('Création du personnage ouverte pour %s (ID %d).'):format(GetPlayerName(target), target))
end, false)

-- Client request from exports.mev_skin:Open(): same rights as typing /skin.
RegisterNetEvent('mev_skin:openSelf', function()
    local src = source
    if canUse(src) and not active[src] then start(src) end
end)

-- Sent by the client when the creator closes (saved or cancelled).
RegisterNetEvent('mev_skin:done', function()
    endSession(source)
end)

AddEventHandler('playerDropped', function()
    endSession(source)
end)

--- Returns true when the player's /skin session grants the part ('barber', 'clothing', 'tattoo', 'face:identity'...).
local function isActive(src, part)
    local partSet = active[src]
    if not partSet then return false end
    return part == nil or partSet[part] == true
end
exports('IsActive', isActive)

--- Removes a part from the player's /skin session once its editor has saved; the session ends when none is left.
local function consumePart(src, part)
    local partSet = active[src]
    if not partSet or part == nil then return end
    partSet[part] = nil
    if next(partSet) == nil then endSession(src) end
end
exports('ConsumePart', consumePart)

--- Opens the creator for a player. mode: as in /skin ('all' for a new player's first creation).
exports('Open', function(src, mode)
    if GetPlayerName(src) then start(src, mode) end
end)

------------------------------------------------------------------------------------------------------------------
-- Face (heritage, features, appearance), saved per player and only from a /skin session.
-- Replace loadFace / saveFace to store it with the character in your framework.
------------------------------------------------------------------------------------------------------------------

local function getLicenseIdentifier(src)
    for _, id in ipairs(GetPlayerIdentifiers(src)) do
        if id:sub(1, 8) == 'license:' then return id end
    end
    return GetPlayerIdentifier(src, 0)
end

local function loadFace(src)
    local id = getLicenseIdentifier(src)
    if not id then return nil end
    local ok, face = pcall(json.decode, GetResourceKvpString('face:' .. id) or '')
    return ok and type(face) == 'table' and face or nil
end

local function saveFace(src, face)
    local id = getLicenseIdentifier(src)
    if id then SetResourceKvp('face:' .. id, json.encode(face)) end
end

local PARENTS = {}
for i = 0, 45 do PARENTS[i] = true end
local OVERLAY_KEYS = { blemishes = true, ageing = true, complexion = true, sundamage = true, bodyblemishes = true }

local function clamp(value, minValue, maxValue, default)
    value = tonumber(value)
    if not value or value ~= value then return default end
    return math.max(minValue, math.min(maxValue, value))
end

--- Keeps only known fields, clamped to their range.
local function sanitizeFace(rawFace)
    if type(rawFace) ~= 'table' then return nil end
    local mother, father = math.floor(tonumber(rawFace.mother) or -1), math.floor(tonumber(rawFace.father) or -1)
    if not PARENTS[mother] or not PARENTS[father] then return nil end
    -- Skin parents are separate from the face parents; older faces without them use the face parents.
    local skinMother = math.floor(tonumber(rawFace.skinMother) or mother)
    local skinFather = math.floor(tonumber(rawFace.skinFather) or father)
    if not PARENTS[skinMother] or not PARENTS[skinFather] then return nil end
    local out = {
        mother = mother, father = father, skinMother = skinMother, skinFather = skinFather,
        shape = clamp(rawFace.shape, 0, 1, 0.5), skin = clamp(rawFace.skin, 0, 1, 0.5),
        eyes = math.floor(clamp(rawFace.eyes, 0, 31, 0)),
        features = {}, ov = {},
    }
    for i = 1, 20 do out.features[i] = clamp(type(rawFace.features) == 'table' and rawFace.features[i], -1, 1, 0) end
    if type(rawFace.ov) == 'table' then
        for key, overlay in pairs(rawFace.ov) do
            if OVERLAY_KEYS[key] and type(overlay) == 'table' then
                out.ov[key] = { v = math.floor(clamp(overlay.v, 0, 255, 255)), o = clamp(overlay.o, 0, 1, 1), c = math.floor(clamp(overlay.c, 0, 63, 0)) }
            end
        end
    end
    return out
end

RegisterNetEvent('mev_skin:loadFace', function()
    local src = source
    TriggerClientEvent('mev_skin:face', src, loadFace(src))
end)

RegisterNetEvent('mev_skin:saveFace', function(face)
    local src = source
    -- Only during a /skin session with a face tab.
    if not (isActive(src, 'face:heritage') or isActive(src, 'face:features') or isActive(src, 'face:appearance')) then
        return reply(src, "Session /skin expirée : le visage n'a pas été enregistré.")
    end
    face = sanitizeFace(face)
    if not face then return end
    saveFace(src, face)
    for _, part in ipairs(FACE) do consumePart(src, part) end
    TriggerClientEvent('mev_skin:face', src, face)
end)

------------------------------------------------------------------------------------------------------------------
-- Identity (first name, last name, date of birth, sex, nationality), saved per player and only from a /skin session.
-- Replace loadIdentity / saveIdentity to store it with the character in your framework.
------------------------------------------------------------------------------------------------------------------

local NATIONALITY = {}
for _, nationality in ipairs(IDENTITY_NATIONALITIES) do NATIONALITY[nationality] = true end

local function loadIdentity(src)
    local id = getLicenseIdentifier(src)
    if not id then return nil end
    local ok, identity = pcall(json.decode, GetResourceKvpString('identity:' .. id) or '')
    return ok and type(identity) == 'table' and identity or nil
end

--- Validates a name: 2 to 20 letters (accents allowed), spaces, hyphens and apostrophes.
local function cleanName(name)
    if type(name) ~= 'string' then return nil end
    name = name:gsub('^%s+', ''):gsub('%s+$', ''):gsub('%s+', ' ')
    local len = utf8.len(name)
    if not len or len < 2 or len > 20 then return nil end
    for _, codepoint in utf8.codes(name) do
        local letter = (codepoint >= 65 and codepoint <= 90) or (codepoint >= 97 and codepoint <= 122) or (codepoint >= 192 and codepoint <= 383 and codepoint ~= 215 and codepoint ~= 247)
        if not (letter or codepoint == 32 or codepoint == 45 or codepoint == 39) then return nil end
    end
    if not name:find('%a') and not name:find('[\192-\255]') then return nil end
    return name
end

local DAYS = { 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31 }

--- Validates a date of birth (YYYY-MM-DD): a real date, character aged 18 to 100.
local function cleanDob(dateString)
    if type(dateString) ~= 'string' then return nil end
    local y, m, d = dateString:match('^(%d%d%d%d)%-(%d%d)%-(%d%d)$')
    y, m, d = tonumber(y), tonumber(m), tonumber(d)
    if not (y and m and d) or m < 1 or m > 12 or d < 1 or d > DAYS[m] then return nil end
    if m == 2 and d == 29 and not (y % 4 == 0 and (y % 100 ~= 0 or y % 400 == 0)) then return nil end
    local year = tonumber(os.date('%Y'))
    if y < year - 100 or y > year - 18 then return nil end
    return ('%04d-%02d-%02d'):format(y, m, d)
end

local function cleanIdentity(rawIdentity)
    if type(rawIdentity) ~= 'table' then return nil end
    local out = {
        firstname = cleanName(rawIdentity.firstname), lastname = cleanName(rawIdentity.lastname), dob = cleanDob(rawIdentity.dob),
        sex = (rawIdentity.sex == 'm' or rawIdentity.sex == 'f') and rawIdentity.sex or nil,
        nationality = NATIONALITY[rawIdentity.nationality] and rawIdentity.nationality or nil,
    }
    for _, key in ipairs({ 'firstname', 'lastname', 'dob', 'sex', 'nationality' }) do
        if not out[key] then return nil, key end
    end
    return out
end

RegisterNetEvent('mev_skin:loadIdentity', function()
    local src = source
    TriggerClientEvent('mev_skin:identity', src, loadIdentity(src))
end)

RegisterNetEvent('mev_skin:saveIdentity', function(rawIdentity)
    local src = source
    -- Only during a /skin all (or starter) session.
    if not isActive(src, 'face:identity') then return reply(src, "Session /skin expirée : l'identité n'a pas été enregistrée.") end
    local identity, invalidField = cleanIdentity(rawIdentity)
    if not identity then
        return reply(src, ("Identité non enregistrée : %s invalide."):format(({ firstname = 'prénom', lastname = 'nom', dob = 'date de naissance', sex = 'sexe', nationality = 'nationalité' })[invalidField] or invalidField))
    end
    -- The sex must match the model the player really wears.
    local model = GetEntityModel(GetPlayerPed(src))
    if (identity.sex == 'm' and model ~= `mp_m_freemode_01`) or (identity.sex == 'f' and model ~= `mp_f_freemode_01`) then return end
    local id = getLicenseIdentifier(src)
    if id then SetResourceKvp('identity:' .. id, json.encode(identity)) end
    consumePart(src, 'face:identity')
    TriggerClientEvent('mev_skin:identity', src, identity)
end)

exports('GetIdentity', function(src) return loadIdentity(src) end)
