-- Serves the clothing pictures over the server's HTTP endpoint, so players download each picture only when the
-- menu shows it (the NUI then caches it in IndexedDB).
-- URL: <base>/mev_skin/clothing/img/<male|female>/<category>/<drawable>[_<texture>].webp

local RESOURCE = GetCurrentResourceName()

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
    -- Strict whitelist: only picture files under html/clothing/img, no other characters accepted.
    local gender, category, name = path:match('^/img/(%l+)/([%l_]+)/([%d_]+)%.webp$')
    if not gender or (gender ~= 'male' and gender ~= 'female') then return notFound(res) end
    if not (name:match('^%d+$') or name:match('^%d+_%d+$')) then return notFound(res) end
    local data = LoadResourceFile(RESOURCE, ('html/img/%s/%s/%s.webp'):format(gender, category, name))
    if not data then return notFound(res) end
    res.writeHead(200, HEADERS)
    res.send(data)
end)
