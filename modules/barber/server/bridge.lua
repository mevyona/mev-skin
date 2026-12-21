-- Framework bridge: replace these functions to plug the barber into your money and character storage.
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

--- Returns the saved barber look of the player (table, empty when never set).
function Bridge.LoadLook(src)
    local id = getLicenseIdentifier(src)
    if not id then return {} end
    local ok, look = pcall(json.decode, GetResourceKvpString('barber:' .. id) or '')
    return ok and type(look) == 'table' and look or {}
end

--- Saves the barber look of the player.
function Bridge.SaveLook(src, look)
    local id = getLicenseIdentifier(src)
    if id then SetResourceKvp('barber:' .. id, json.encode(look)) end
end

--- Shows a notification to the player.
function Bridge.Notify(src, msg)
    TriggerClientEvent('mev_barber:notify', src, msg)
end
