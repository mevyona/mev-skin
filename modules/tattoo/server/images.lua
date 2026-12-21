-- Serves the tattoo pictures over the server's HTTP endpoint, so players download each picture only when the
-- menu shows it (the NUI then caches it in IndexedDB).
-- URL: <base>/mev_skin/tattoo/img/<collection>/<overlay name>.webp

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
    -- Strict whitelist: letters, digits and underscores only, so nothing outside html/tattoo/img can be read.
    local collection, name = path:match('^/img/([%w_]+)/([%w_]+)%.webp$')
    if not collection then return notFound(res) end
    local data = LoadResourceFile(RESOURCE, ('html/img/%s/%s.webp'):format(collection, name))
    if not data then return notFound(res) end
    res.writeHead(200, HEADERS)
    res.send(data)
end)
