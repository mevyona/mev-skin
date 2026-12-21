Config = {}

Config.InteractKey = 38          -- control that opens the shop (38 = E)
Config.InteractDistance = 1.5    -- distance to the shop point when the shop has no zone
Config.DrawDistance = 15.0       -- distance at which the shop marker is drawn
Config.Currency = '$'            -- currency symbol shown with prices
Config.Locale = 'fr'             -- 'fr', 'en' or 'auto' (game language)

-- Menu categories, in order, with the price charged when the category changes.
-- male / female: shown for that model. overlay: game head overlay index.
-- palette: colour palette of the overlay ('hair' or 'makeup'; none = no colour choice).
Config.Categories = {
    { key = 'hair',     price = 150, male = true, female = true },
    { key = 'color',    price = 80,  male = true, female = true, tab = false }, -- edited in the settings panel of the hair cut tab
    { key = 'beard',    price = 60,  male = true, female = true, overlay = 1, palette = 'hair' },
    { key = 'brows',    price = 40,  male = true, female = true, overlay = 2, palette = 'hair' },
    { key = 'chesthair', price = 40, male = true, female = true, overlay = 10, palette = 'hair', cam = 'torso' },
    { key = 'moles',    price = 40,  male = true, female = true, overlay = 9 },
    { key = 'makeup',   price = 70,  male = true, female = true, overlay = 4 },
    { key = 'blush',    price = 40,  male = true, female = true, overlay = 5, palette = 'makeup' },
    { key = 'lipstick', price = 40,  male = true, female = true, overlay = 8, palette = 'makeup' },
}

-- Hair cuts hidden from the menu, per model (drawable numbers). Example: male = { 83 }
Config.HiddenHair = {
    male = {},
    female = {},
}

-- Pictures: served by this server and cached by each player.
Config.Images = {
    cacheVersion = 1,
}

-- Shops: blip position and optional zone ({ radius = 4.0 } or a polygon drawn with /zone).
Config.Shops = {
    { label = 'Herr Kutz',      coords = vector3(136.8, -1708.4, 29.29),  zone = { radius = 3.0 } },
    { label = 'Hair on Hawick', coords = vector3(-32.9, -152.3, 57.08),   zone = { radius = 3.0 } },
    { label = 'Herr Kutz',      coords = vector3(1212.8, -472.9, 66.21),  zone = { radius = 3.0 } },
    { label = "O'Sheas",        coords = vector3(1931.5, 3729.7, 32.84),  zone = { radius = 3.0 } },
    { label = 'Bob Mulet',      coords = vector3(-814.3, -183.8, 37.57),  zone = { radius = 3.0 } },
    { label = 'Beach Combover', coords = vector3(-1282.6, -1116.8, 6.99), zone = { radius = 3.0 } },
    { label = 'Herr Kutz',      coords = vector3(-278.1, 6228.5, 31.70),  zone = { radius = 3.0 } },
}

-- Map blip of the shops.
Config.Blip = { sprite = 71, color = 51, scale = 0.8, shortRange = true }

-- Items highlighted as new, per gender and category: card numbers, single or 'from-to' ranges.
-- Example: female = { hair = { 80, '85-90' }, beard = { 3 } }
local DEBUG_NEW = { hair = { 1 }, beard = { 1 }, brows = { 1 }, chesthair = { 1 }, moles = { 1 }, makeup = { 1 }, blush = { 1 }, lipstick = { 1 } }
Config.NewItems = {
    color = '#3fd4c4',
    -- Debug sample: card 1 of every category marked as new. Empty these lists in production.
    female = DEBUG_NEW,
    male = DEBUG_NEW,
}

--- Returns the game numbers of the items marked as new for a category and gender.
function Config.GetNewItems(key, gender)
    -- Hair cut cards show the game number; overlay cards show the game number + 1.
    local shift = 0
    for _, category in ipairs(Config.Categories) do if category.key == key and category.overlay then shift = 1 end end
    local out = {}
    for _, entry in ipairs((Config.NewItems[gender] or {})[key] or {}) do
        if type(entry) == 'number' then
            out[#out + 1] = entry - shift
        else
            local rangeStart, rangeEnd = tostring(entry):match('^(%d+)%s*%-%s*(%d+)$')
            for itemNumber = tonumber(rangeStart) or 1, tonumber(rangeEnd) or 0 do out[#out + 1] = itemNumber - shift end
        end
    end
    return out
end

--- Returns the category with the given key.
function Config.GetCategory(key)
    for _, category in ipairs(Config.Categories) do
        if category.key == key then return category end
    end
end
