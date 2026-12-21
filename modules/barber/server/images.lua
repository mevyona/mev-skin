-- Serves the barber pictures over the server's HTTP endpoint, so players download each picture only when the
-- menu shows it (the NUI then caches it in IndexedDB).
-- URL: <base>/mev_skin/barber/img/<male|female>/<kind>/<number>.webp

local RESOURCE = GetCurrentResourceName()
local KINDS = { hair = true, beard = true, brows = true, chesthair = true, moles = true, makeup = true, blush = true, lipstick = true }

local HEADERS = {
    ['Content-Type'] = 'image/webp',
    ['Cache-Control'] = 'public, max-age=604800',
    ['Access-Control-Allow-Origin'] = '*',
}

local function notFound(res)
    res.writeHead(404, { ['Access-Control-Allow-Origin'] = '*' })
    res.send('')
end

SetHttpHandler(function(req, res)
    if req.method ~= 'GET' then return notFound(res) end
    local path = (req.path or ''):gsub('%?.*$', '')
    -- Strict whitelist: known genders and kinds, numeric picture names.
    local gender, kind, pictureNumber = path:match('^/img/(%l+)/(%l+)/(%d+)%.webp$')
    if (gender ~= 'male' and gender ~= 'female') or not KINDS[kind] then return notFound(res) end
    local imageData = LoadResourceFile(RESOURCE, ('html/img/%s/%s/%s.webp'):format(gender, kind, pictureNumber))
    if not imageData then return notFound(res) end
    res.writeHead(200, HEADERS)
    res.send(imageData)
end)
