local categoriesByKey = {}
for _, cat in ipairs(Config.Categories) do
    categoriesByKey[cat.key] = cat
end

-- Game limits of a drawable and a texture. Props use -1 for "no prop".
local MAX_DRAWABLE, MAX_TEXTURE = 4095, 63

RegisterNetEvent('mev_clothing:load', function()
    local src = source
    TriggerClientEvent('mev_clothing:outfit', src, Bridge.LoadOutfit(src))
end)

exports('GetOutfit', function(src) return Bridge.LoadOutfit(src) end)

--- Returns the value as an integer when it is a whole number within [minValue, maxValue], otherwise nil.
local function toBoundedInteger(value, minValue, maxValue)
    value = tonumber(value)
    if not value or value ~= value or value % 1 ~= 0 or value < minValue or value > maxValue then return nil end
    return math.tointeger(value)
end

RegisterNetEvent('mev_clothing:buy', function(changes, skin)
    local src = source
    -- Free only during a server-opened /skin session that grants clothing.
    local free = skin == true and GetResourceState('mev_skin') == 'started' and exports.mev_skin:IsActive(src, 'clothing')
    if skin == true and not free then return Bridge.Notify(src, L('session_expired'), 'error') end
    if type(changes) ~= 'table' then return end

    local model = GetEntityModel(GetPlayerPed(src))
    local gender = model == `mp_f_freemode_01` and 'female' or model == `mp_m_freemode_01` and 'male' or nil
    if not gender then return end
    if not free and not IsInsideShop(GetEntityCoords(GetPlayerPed(src)), Config.Shops, Config.InteractDistance) then
        return Bridge.Notify(src, L('outside_shop'), 'error')
    end

    local savedOutfit = Bridge.LoadOutfit(src)
    local savedPieces = type(savedOutfit[gender]) == 'table' and savedOutfit[gender] or {}
    local total, outfit = 0, {}
    for key, item in pairs(changes) do
        local cat = categoriesByKey[key]
        if cat and type(item) == 'table' then
            local drawable = toBoundedInteger(item.drawable, cat.kind == 'prop' and -1 or 0, MAX_DRAWABLE)
            local texture = toBoundedInteger(item.texture, 0, MAX_TEXTURE)
            if not drawable or not texture then return end
            -- A blacklisted item can only be kept when it is already saved.
            local savedPiece = type(savedPieces[key]) == 'table' and savedPieces[key] or {}
            if drawable >= 0 and Config.IsBlacklisted(key, drawable, gender) and tonumber(savedPiece.drawable) ~= drawable then
                return Bridge.Notify(src, L('item_unavailable'), 'error')
            end
            if drawable >= 0 then total = total + Config.GetPrice(key, drawable, gender) end
            outfit[key] = { drawable = drawable, texture = texture }
        end
    end

    if free then total = 0 end
    if total == 0 or Bridge.TryPay(src, total) then
        Bridge.SaveOutfit(src, outfit, gender)
        if free then exports.mev_skin:ConsumePart(src, 'clothing') end
        TriggerClientEvent('mev_clothing:outfit', src, Bridge.LoadOutfit(src))
        TriggerClientEvent('mev_clothing:buyResult', src, true, total)
    else
        TriggerClientEvent('mev_clothing:buyResult', src, false, total)
    end
end)
