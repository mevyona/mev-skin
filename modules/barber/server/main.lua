-- Look fields, grouped by the category whose price they cost, with the allowed range of each.
local FIELDS = {
    hair  = { hair = { 0, 255 }, hairTex = { 0, 63 } },
    color = { color = { 0, 63 }, highlight = { 0, 63 } },
}
for _, category in ipairs(Config.Categories) do
    if category.overlay then
        FIELDS[category.key] = { [category.key] = { 0, 255 }, [category.key .. 'Opacity'] = { 0, 1 }, [category.key .. 'Color'] = { 0, 63 } }
    end
end

--- Keeps only known fields, as numbers within their range. Returns nil when the table is not a look.
local function sanitizeLook(look)
    if type(look) ~= 'table' then return nil end
    local out = {}
    for _, fields in pairs(FIELDS) do
        for name, range in pairs(fields) do
            local value = tonumber(look[name])
            if value and value == value then
                if range[2] > 1 then value = math.floor(value) end
                out[name] = math.max(range[1], math.min(range[2], value))
            end
        end
    end
    return out
end

-- Look of a fresh freemode ped (no hair cut, default colours, no overlay), used as the reference price when the
-- player has nothing saved yet.
local DEFAULT_LOOK = { hair = 0, hairTex = 0, color = 0, highlight = 0 }
for _, category in ipairs(Config.Categories) do
    if category.overlay then
        DEFAULT_LOOK[category.key], DEFAULT_LOOK[category.key .. 'Opacity'], DEFAULT_LOOK[category.key .. 'Color'] = 255, 1.0, 0
    end
end

local function getGender(src)
    local model = GetEntityModel(GetPlayerPed(src))
    return model == `mp_f_freemode_01` and 'female' or model == `mp_m_freemode_01` and 'male' or nil
end

local function lookDiffers(lookA, lookB, fields, overlayKey)
    -- Two looks without this overlay (255 = none) are the same, whatever their opacity or colour.
    if overlayKey and lookA[overlayKey] == 255 and lookB[overlayKey] == 255 then return false end
    for name in pairs(fields) do
        local valueA, valueB = lookA[name], lookB[name]
        if valueA ~= valueB and not (type(valueA) == 'number' and type(valueB) == 'number' and math.abs(valueA - valueB) < 0.001) then return true end
    end
    return false
end

RegisterNetEvent('mev_barber:load', function()
    local src = source
    TriggerClientEvent('mev_barber:look', src, Bridge.LoadLook(src))
end)

--- Buys a look. look: the wanted look. openingLook: the look when the menu opened, never used for the price
--- (only to keep a hidden hair cut the player already wore when a /skin session opened).
RegisterNetEvent('mev_barber:buy', function(look, openingLook, isSkinSession)
    local src = source
    -- Free only during a server-opened /skin session that grants the barber.
    local isFree = isSkinSession == true and GetResourceState('mev_skin') == 'started' and exports.mev_skin:IsActive(src, 'barber')
    if isSkinSession == true and not isFree then return Bridge.Notify(src, L('session_expired')) end
    look, openingLook = sanitizeLook(look), sanitizeLook(openingLook) or {}
    if not look then return end
    local gender = getGender(src)
    if not gender then return end
    if not isFree and not IsInsideShop(GetEntityCoords(GetPlayerPed(src)), Config.Shops, Config.InteractDistance) then
        return Bridge.Notify(src, L('outside_shop'))
    end
    local saved = Bridge.LoadLook(src)
    local previousLook = next(saved) and saved or DEFAULT_LOOK

    -- Hidden hair cuts can only be kept, not bought.
    for _, hiddenHair in ipairs((Config.HiddenHair or {})[gender] or {}) do
        if look.hair == hiddenHair and look.hair ~= previousLook.hair and not (isFree and look.hair == openingLook.hair) then return end
    end

    local total = 0
    for _, category in ipairs(Config.Categories) do
        if FIELDS[category.key] and lookDiffers(look, previousLook, FIELDS[category.key], category.overlay and category.key) then
            total = total + category.price
        end
    end

    if isFree then total = 0 end
    if total > 0 and not Bridge.TryPay(src, total) then
        return TriggerClientEvent('mev_barber:buyResult', src, false, total)
    end
    Bridge.SaveLook(src, look)
    if isFree then exports.mev_skin:ConsumePart(src, 'barber') end
    TriggerClientEvent('mev_barber:buyResult', src, true, total, look)
end)

exports('GetLook', function(src) return Bridge.LoadLook(src) end)
