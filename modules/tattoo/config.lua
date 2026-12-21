Config = {}

Config.InteractKey = 38          -- control that opens the shop (38 = E)
Config.InteractDistance = 1.5    -- distance to the shop point when the shop has no zone
Config.DrawDistance = 15.0       -- distance at which the shop marker is drawn
Config.Currency = '$'            -- currency symbol shown with prices
Config.Locale = 'fr'             -- 'fr', 'en' or 'auto' (game language)

-- Body zones shown as tabs, in order. cam: camera preset; turn: degrees the player turns to show that side.
Config.Zones = {
    { key = 'torso',     icon = 'torso', cam = 'torso', turn = 0,   price = 600 },
    { key = 'head',      icon = 'head',  cam = 'head',  turn = 0,   price = 450 },
    { key = 'left_arm',  icon = 'arm',   cam = 'arm',   turn = -90, price = 350 },
    { key = 'right_arm', icon = 'arm',   cam = 'arm',   turn = 90,  price = 350 },
    { key = 'left_leg',  icon = 'leg',   cam = 'legs',  turn = -90, price = 300 },
    { key = 'right_leg', icon = 'leg',   cam = 'legs',  turn = 90,  price = 300 },
}

-- Price of a tattoo by overlay name, when it differs from its zone price. Example: ['MP_Bea_M_Back_000'] = 900
Config.PriceOverrides = {
}

-- Price to remove an owned tattoo (0 = free).
Config.RemovalPrice = 100

-- Tattoos highlighted as new, per gender and zone: card numbers, single or 'from-to' ranges.
-- Zones: torso, head, left_arm, right_arm, left_leg, right_leg. Example: male = { torso = { 12, '40-45' } }
-- Debug sample: card 1 of every zone marked as new. Empty these lists in production.
local DEBUG_NEW = { torso = { 1 }, head = { 1 }, left_arm = { 1 }, right_arm = { 1 }, left_leg = { 1 }, right_leg = { 1 } }
Config.NewTattoos = {
    color = '#3fd4c4',
    female = DEBUG_NEW,
    male = DEBUG_NEW,
}

-- Clothes taken off in the parlour so the skin shows (component = drawable), restored when leaving.
Config.Undress = {
    male   = { [3] = 15, [4] = 61, [6] = 34, [8] = 15, [11] = 15 },
    female = { [3] = 15, [4] = 15, [6] = 35, [8] = 14, [11] = 15 },
    props  = { 0, 1 }, -- hat and glasses
}

-- Pictures: served by this server and cached by each player.
Config.Images = {
    cacheVersion = 1,
}

--- Returns the price of a tattoo (override, otherwise its zone price).
function Config.GetPrice(tattoo)
    local override = Config.PriceOverrides[tattoo.n]
    if override then return override end
    for _, zone in ipairs(Config.Zones) do
        if zone.key == tattoo.z then return zone.price end
    end
    return 0
end

-- Shops: blip position and optional zone ({ radius = 4.0 } or a polygon drawn with /zone).
Config.Shops = {
    { label = 'Blazing Tattoo',      coords = vector3(1322.6, -1651.9, 52.27), zone = { radius = 3.0 } },
    { label = 'Alamo Tattoo Studio', coords = vector3(-1153.6, -1425.6, 4.95), zone = { radius = 3.0 } },
    { label = 'Tattoo Parlor',       coords = vector3(322.1, 180.4, 103.58), zone = { radius = 3.0 } },
    { label = 'The Pit',             coords = vector3(-3170.0, 1075.0, 20.83), zone = { radius = 3.0 } },
    { label = 'Ink Inc',             coords = vector3(1864.6, 3747.7, 33.03), zone = { radius = 3.0 } },
    { label = 'Tattoo Parlor',       coords = vector3(-293.7, 6200.0, 31.48), zone = { radius = 3.0 } },
}

-- Map blip of the shops.
Config.Blip = { sprite = 75, color = 1, scale = 0.8, shortRange = true }
