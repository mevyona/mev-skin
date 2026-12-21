-- Framework bridge: replace these functions to plug the tattoo parlour into your money and character storage.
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

--- Returns the tattoos the player owns: list of { c = collection, n = overlay name }.
function Bridge.LoadTattoos(src)
    local id = getLicenseIdentifier(src)
    if not id then return {} end
    local ok, list = pcall(json.decode, GetResourceKvpString('tattoos:' .. id) or '')
    return ok and type(list) == 'table' and list or {}
end

--- Saves the list of tattoos the player owns.
function Bridge.SaveTattoos(src, list)
    local id = getLicenseIdentifier(src)
    if id then SetResourceKvp('tattoos:' .. id, json.encode(list)) end
end

--- Shows a notification to the player.
function Bridge.Notify(src, msg)
    TriggerClientEvent('mev_tattoo:notify', src, msg)
end
