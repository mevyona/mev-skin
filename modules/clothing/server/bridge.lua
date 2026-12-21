-- Framework bridge: replace these functions to plug the clothing shop into your money and character storage.
Bridge = {}

--- Charges the player. Returns true when paid (default: always free; plug in your framework's money here).
function Bridge.TryPay(src, amount)
    return true
end

--- Returns a stable identifier for the player's character (default: their license).
local function getLicenseIdentifier(src)
    for _, id in ipairs(GetPlayerIdentifiers(src)) do
        if id:sub(1, 8) == 'license:' then return id end
    end
    return GetPlayerIdentifier(src, 0)
end

--- Returns the saved outfit: { male = { tops = { drawable, texture }, ... }, female = { ... } } (empty if none).
function Bridge.LoadOutfit(src)
    local id = getLicenseIdentifier(src)
    if not id then return {} end
    local ok, outfit = pcall(json.decode, GetResourceKvpString('outfit:' .. id) or '')
    return ok and type(outfit) == 'table' and outfit or {}
end

--- Merges the pieces bought for that sex (changed categories only) into the saved outfit.
function Bridge.SaveOutfit(src, outfit, gender)
    local id = getLicenseIdentifier(src)
    if not id or not gender then return end
    local fullOutfit = Bridge.LoadOutfit(src)
    fullOutfit[gender] = type(fullOutfit[gender]) == 'table' and fullOutfit[gender] or {}
    for key, item in pairs(outfit) do fullOutfit[gender][key] = item end
    SetResourceKvp('outfit:' .. id, json.encode(fullOutfit))
end

--- Shows a notification to the player.
function Bridge.Notify(src, msg, kind)
    TriggerClientEvent('mev_clothing:notify', src, msg, kind)
end
