Config = {}

Config.InteractKey = 38          -- control that opens the shop (38 = E)
Config.InteractDistance = 1.5    -- distance to the shop point when the shop has no zone
Config.DrawDistance = 15.0       -- distance at which the shop marker is drawn
Config.Currency = '$'            -- currency symbol shown with prices
Config.Locale = 'fr'             -- 'fr', 'en' or 'auto' (game language)

-- Preview clones shown beside the player in the clothing shop.
Config.Clones = {
    enabled = true,
    scale = 0.5,
    height = { shoes = 'ground', hat = 'head', glasses = 'head', mask = 'head', ears = 'head' },
    slots = {
        { offset = -2, side = -1.02, back = 0.0 },
        { offset = -1, side = -0.62, back = 0.0 },
        { offset =  1, side =  0.62, back = 0.0 },
        { offset =  2, side =  1.02, back = 0.0 },
    },
}

Config.CameraSideOffset = 0.0    -- horizontal camera offset

-- Category groups shown as tabs, in order.
Config.CategoryGroups = {
    { key = 'top',   icon = 'jacket', categories = { 'tops', 'undershirt', 'arms' } },
    { key = 'down',  icon = 'pants',  categories = { 'legs', 'shoes' } },
    { key = 'head',  icon = 'hat',    categories = { 'hat', 'glasses', 'mask', 'ears' } },
    { key = 'acc',   icon = 'watch',  categories = { 'chain', 'bags', 'watch', 'bracelet' } },
}

-- Items highlighted as new, per gender and category: card numbers, single or 'from-to' ranges.
-- Example: female = { tops = { 655, '700-720' }, legs = { 230 } }
Config.NewItems = {
    color = '#3fd4c4',
    -- Debug sample: card 5 of every category marked as new. Empty these lists in production.
    female = { tops = { 5 }, undershirt = { 5 }, arms = { 5 }, legs = { 5 }, shoes = { 5 }, hat = { 5 }, glasses = { 5 }, mask = { 5 }, ears = { 5 }, chain = { 5 }, bags = { 5 }, watch = { 5 }, bracelet = { 5 } },
    male = { tops = { 5 }, undershirt = { 5 }, arms = { 5 }, legs = { 5 }, shoes = { 5 }, hat = { 5 }, glasses = { 5 }, mask = { 5 }, ears = { 5 }, chain = { 5 }, bags = { 5 }, watch = { 5 }, bracelet = { 5 } },
}

--- Returns a set { [drawable] = true } of the items marked as new for a category and gender.
function Config.GetNewItems(key, gender)
    local set = {}
    local list = Config.NewItems[gender] and Config.NewItems[gender][key]
    for _, entry in ipairs(list or {}) do
        if type(entry) == 'number' then
            set[entry] = true
        else
            local rangeStart, rangeEnd = tostring(entry):match('^(%d+)%s*%-%s*(%d+)$')
            for drawable = tonumber(rangeStart) or 1, tonumber(rangeEnd) or 0 do set[drawable] = true end
        end
    end
    return set
end

-- Items that can never be bought (hidden from the menu, refused by the server), per gender and category:
-- drawable numbers, single or 'from-to' ranges. An item the player already has saved can still be kept.
-- Example: male = { tops = { 55, '200-210' } }, female = { mask = { 12 } }
Config.Blacklist = {
    male = {},
    female = {},
}

--- Returns true when a drawable is blacklisted for a category and gender.
function Config.IsBlacklisted(key, drawable, gender)
    local byGender = (Config.Blacklist or {})[gender or '']
    local list = byGender and byGender[key]
    for _, entry in ipairs(list or {}) do
        if type(entry) == 'number' then
            if entry == drawable then return true end
        else
            local rangeStart, rangeEnd = tostring(entry):match('^(%d+)%s*%-%s*(%d+)$')
            if rangeStart and drawable >= tonumber(rangeStart) and drawable <= tonumber(rangeEnd) then return true end
        end
    end
    return false
end

-- Pictures made with Mev Render, served by this server and cached by each player.
-- Raise cacheVersion to make clients re-download them.
Config.Images = {
    cacheVersion = 7,
}

-- Shop categories. kind: 'component' or 'prop'; id: game component / prop slot; price: default price;
-- cam: camera preset; part: picture folder; noneDrawable: drawable that counts as "nothing" (free).
Config.Categories = {
    { key = 'tops',       icon = 'jacket',   kind = 'component', id = 11, price = 120, cam = 'body', part = 'jbib' },
    { key = 'undershirt', icon = 'shirt',    kind = 'component', id = 8,  price = 50,  cam = 'body', part = 'accs' },
    { key = 'arms',       icon = 'glove',    kind = 'component', id = 3,  price = 30,  cam = 'body', part = 'uppr' },
    { key = 'legs',       icon = 'pants',    kind = 'component', id = 4,  price = 90,  cam = 'legs', part = 'lowr' },
    { key = 'shoes',      icon = 'shoe',     kind = 'component', id = 6,  price = 100, cam = 'feet', part = 'feet' },
    { key = 'hat',        icon = 'hat',      kind = 'prop',      id = 0,  price = 40,  cam = 'head', part = 'p_head' },
    { key = 'glasses',    icon = 'glasses',  kind = 'prop',      id = 1,  price = 60,  cam = 'head', part = 'p_eyes' },
    { key = 'mask',       icon = 'mask',     kind = 'component', id = 1,  price = 80,  cam = 'head', noneDrawable = 0, part = 'berd' },
    { key = 'ears',       icon = 'ear',      kind = 'prop',      id = 2,  price = 50,  cam = 'head', part = 'p_ears' },
    { key = 'chain',      icon = 'chain',    kind = 'component', id = 7,  price = 70,  cam = 'body', part = 'teef' },
    { key = 'bags',       icon = 'bag',      kind = 'component', id = 5,  price = 90,  cam = 'body', part = 'hand' },
    { key = 'watch',      icon = 'watch',    kind = 'prop',      id = 6,  price = 150, cam = 'body', part = 'p_lwrist' },
    { key = 'bracelet',   icon = 'bracelet', kind = 'prop',      id = 7,  price = 60,  cam = 'body', part = 'p_rwrist' },
}

-- Price of specific drawables, per category. Example: tops = { [120] = 500 }
Config.PriceOverrides = {
}

-- Drawable used by the "Remove" card for each component category (props always use -1).
Config.Removal = {
    male   = { tops = 15, undershirt = 15, arms = 15, legs = 61, shoes = 34, mask = 0, chain = 0, bags = 0 },
    female = { tops = 15, undershirt = 14, arms = 15, legs = 15, shoes = 35, mask = 0, chain = 0, bags = 0 },
}

--- Returns the drawable of the "Remove" card for a category and gender.
function Config.GetRemoval(key, gender)
    for _, cat in ipairs(Config.Categories) do
        if cat.key == key then
            if cat.kind == 'prop' then return -1 end
            local list = Config.Removal[gender or ''] or {}
            return list[key] or cat.noneDrawable
        end
    end
end

--- Returns the price of a drawable (removal pieces are free).
function Config.GetPrice(key, drawable, gender)
    if drawable < 0 or (gender and drawable == Config.GetRemoval(key, gender)) then return 0 end
    local override = Config.PriceOverrides[key]
    if override and override[drawable] then return override[drawable] end
    for _, cat in ipairs(Config.Categories) do
        if cat.key == key then
            if drawable == cat.noneDrawable then return 0 end
            return cat.price
        end
    end
    return 0
end

-- Each shop has a blip position (coords). Add a zone to let players change anywhere inside it:
-- zone = { radius = 4.0 }  (circle around coords)
-- zone = { points = { vector2(x, y), ... }, minZ = 28.0, maxZ = 33.0 }  (any shape, drawn with /zone from reborn_admin)
-- Without a zone, players must stand within Config.InteractDistance of coords.
Config.Shops = {
    { label = 'Binco',          coords = vector3(427.64, -800.91, 29.49), zone = { radius = 4.0 } },
    { label = 'Binco',          coords = vector3(72.3, -1399.1, 29.4) },
    { label = 'Binco',          coords = vector3(-822.4, -1073.7, 11.3) },
    { label = 'Suburban',       coords = vector3(123.6, -219.4, 54.6) },
    { label = 'Suburban',       coords = vector3(-1193.4, -772.3, 17.3) },
    { label = 'Suburban',       coords = vector3(614.2, 2761.9, 42.1) },
    { label = 'Suburban',       coords = vector3(-3170.5, 1043.5, 20.9) },
    { label = 'Ponsonbys',      coords = vector3(-164.6, -302.4, 39.7) },
    { label = 'Ponsonbys',      coords = vector3(-708.7, -152.1, 37.4) },
    { label = 'Ponsonbys',      coords = vector3(-1450.0, -237.0, 49.8) },
    { label = 'Discount Store', coords = vector3(1693.9, 4822.8, 42.1) },
    { label = 'Discount Store', coords = vector3(-1101.5, 2710.6, 19.1) },
    { label = 'Discount Store', coords = vector3(1196.6, 2710.2, 38.2) },
    { label = 'Discount Store', coords = vector3(5.8, 6511.4, 31.9) },
}

-- Map blip of the shops.
Config.Blip = { sprite = 73, color = 47, scale = 0.8, shortRange = true }

