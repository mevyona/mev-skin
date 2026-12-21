-- Catalogue lookup: "collection/name" -> tattoo entry. Anything outside the catalogue is rejected.
local byKey = {}
for _, tattoo in ipairs(TattooList) do
    byKey[tattoo.c .. '/' .. tattoo.n] = tattoo
end

local function genderOf(src)
    local model = GetEntityModel(GetPlayerPed(src))
    return model == `mp_f_freemode_01` and 'female' or model == `mp_m_freemode_01` and 'male' or nil
end

local function fits(tattoo, gender)
    return tattoo.g == 'both' or tattoo.g == gender
end

RegisterNetEvent('mev_tattoo:load', function()
    local src = source
    TriggerClientEvent('mev_tattoo:owned', src, Bridge.LoadTattoos(src))
end)

--- Buys and removes tattoos. add / remove: lists of "collection/name" keys.
RegisterNetEvent('mev_tattoo:buy', function(add, remove, skin)
    local src = source
    -- Free only during a server-opened /skin session that grants tattoos.
    local free = skin == true and GetResourceState('mev_skin') == 'started' and exports.mev_skin:IsActive(src, 'tattoo')
    if skin == true and not free then return Bridge.Notify(src, L('session_expired')) end
    if type(add) ~= 'table' or type(remove) ~= 'table' then return end
    local gender = genderOf(src)
    if not gender then return end
    if not free and not IsInsideShop(GetEntityCoords(GetPlayerPed(src)), Config.Shops, Config.InteractDistance) then
        return Bridge.Notify(src, L('outside_shop'))
    end
    local function keys(list)
        local out = {}
        for i = 1, math.min(#list, 500) do out[#out + 1] = tostring(list[i]) end
        return out
    end
    add, remove = keys(add), keys(remove)

    local owned, ownedSet = {}, {}
    for _, tattoo in ipairs(Bridge.LoadTattoos(src)) do
        local key = tostring(tattoo.c) .. '/' .. tostring(tattoo.n)
        if byKey[key] and not ownedSet[key] then
            ownedSet[key] = true
            owned[#owned + 1] = key
        end
    end

    local total, toAdd, toRemove = 0, {}, {}
    for _, key in ipairs(add) do
        local tattoo = byKey[key]
        if tattoo and fits(tattoo, gender) and not ownedSet[key] and not toAdd[key] then
            toAdd[key] = true
            total = total + Config.GetPrice(tattoo)
        end
    end
    for _, key in ipairs(remove) do
        if ownedSet[key] and not toRemove[key] then
            toRemove[key] = true
            total = total + Config.RemovalPrice
        end
    end

    if free then total = 0 end
    if total > 0 and not Bridge.TryPay(src, total) then
        return TriggerClientEvent('mev_tattoo:buyResult', src, false, total)
    end

    local result = {}
    for _, key in ipairs(owned) do
        if not toRemove[key] then
            local tattoo = byKey[key]
            result[#result + 1] = { c = tattoo.c, n = tattoo.n }
        end
    end
    for _, key in ipairs(add) do
        if toAdd[key] then
            local tattoo = byKey[key]
            result[#result + 1] = { c = tattoo.c, n = tattoo.n }
            toAdd[key] = nil
        end
    end
    Bridge.SaveTattoos(src, result)
    if free then exports.mev_skin:ConsumePart(src, 'tattoo') end
    TriggerClientEvent('mev_tattoo:buyResult', src, true, total, result)
end)

exports('GetTattoos', function(src) return Bridge.LoadTattoos(src) end)
