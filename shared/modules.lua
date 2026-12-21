-- Module loader. The barber, clothing and tattoo shops run inside mev_skin as modules, so a single NUI page
-- (html/index.html) hosts the character creator and the three shops.
--
-- Each module runs in its own environment (its own Config, L, Bridge...) under its module name (mev_barber,
-- mev_clothing, mev_tattoo). Its NUI callbacks and messages are routed to its own page (html/<module>/), and
-- exports.mev_barber:Fn() called from this resource reaches the module.

local RESOURCE = GetCurrentResourceName()
local SERVER = IsDuplicityVersion()

local MODULES = {
    { legacy = 'mev_barber', name = 'barber',
      shared = { 'config.lua', 'locales.lua' }, client = { 'client.lua' },
      server = { 'server/bridge.lua', 'server/main.lua', 'server/images.lua' } },
    { legacy = 'mev_clothing', name = 'clothing',
      shared = { 'config.lua', 'locales.lua' }, client = { 'client.lua' },
      server = { 'server/bridge.lua', 'server/main.lua', 'server/images.lua' } },
    { legacy = 'mev_tattoo', name = 'tattoo',
      shared = { 'config.lua', 'locales.lua', 'data/tattoos.lua' }, client = { 'client.lua' },
      server = { 'server/bridge.lua', 'server/main.lua', 'server/images.lua' } },
}

local byLegacy = {}
for _, moduleDef in ipairs(MODULES) do
    moduleDef.exports = {}
    byLegacy[moduleDef.legacy] = moduleDef
end

------------------------------------------------------------------------------------------------------------------
-- Exports: exports('Fn', fn) inside a module is stored here, and exports.<module>:Fn() / exports.mev_skin:Fn()
-- called from this resource is answered here. Exports of other resources are passed through.
------------------------------------------------------------------------------------------------------------------

local realExports = exports
local ownExports = {} -- own exports of this resource, reachable from the modules

local function caller(exportList, res)
    return setmetatable({}, {
        __index = function(_, exportName)
            local exportFn = exportList[exportName]
            if not exportFn then error(('export %s:%s not found'):format(res, exportName), 2) end
            return function(_, ...) return exportFn(...) end
        end,
    })
end

exports = setmetatable({}, {
    __index = function(_, res)
        local moduleDef = byLegacy[res]
        if moduleDef then return caller(moduleDef.exports, res) end
        if res == RESOURCE then return caller(ownExports, res) end
        return realExports[res]
    end,
    __call = function(_, name, fn)
        ownExports[name] = fn
        return realExports(name, fn)
    end,
})

-- Modules always report as started.
local originalGetResourceState = GetResourceState
GetResourceState = function(res)
    if byLegacy[res] then return 'started' end
    return originalGetResourceState(res)
end

------------------------------------------------------------------------------------------------------------------
-- Module environments
------------------------------------------------------------------------------------------------------------------

local LIFECYCLE = {
    onResourceStart = true, onResourceStop = true, onClientResourceStart = true, onClientResourceStop = true,
    onServerResourceStart = true, onServerResourceStop = true, onResourceStarting = true,
}

local httpRoutes = {}

local function makeEnv(moduleDef)
    local dir = 'modules/' .. moduleDef.name .. '/'
    local env = setmetatable({}, { __index = _G })

    env.GetCurrentResourceName = function() return moduleDef.legacy end
    env.exports = setmetatable({}, {
        __index = function(_, res) return exports[res] end,
        __call = function(_, name, fn) moduleDef.exports[name] = fn end,
    })
    -- File reads: html/... maps to html/<module>/..., anything else to modules/<module>/...
    env.LoadResourceFile = function(res, path)
        if res == moduleDef.legacy then
            res = RESOURCE
            path = path:sub(1, 5) == 'html/' and ('html/' .. moduleDef.name .. '/' .. path:sub(6)) or (dir .. path)
        end
        return LoadResourceFile(res, path)
    end
    -- Resource start / stop events reach the module under its module name.
    env.AddEventHandler = function(name, cb)
        if LIFECYCLE[name] then
            return AddEventHandler(name, function(res, ...)
                if res == RESOURCE then res = moduleDef.legacy elseif res == moduleDef.legacy then return end
                return cb(res, ...)
            end)
        end
        return AddEventHandler(name, cb)
    end

    if SERVER then
        env.SetHttpHandler = function(handler) httpRoutes[moduleDef.name] = handler end
    else
        -- NUI callbacks and messages of the module go to its own page (html/<module>/).
        env.RegisterNUICallback = function(name, cb) return RegisterNUICallback(moduleDef.name .. ':' .. name, cb) end
        env.SendNUIMessage = function(msg)
            if type(msg) == 'table' then msg.module = moduleDef.name end
            return SendNUIMessage(msg)
        end
    end
    return env
end

local function run(moduleDef, file)
    local path = 'modules/' .. moduleDef.name .. '/' .. file
    local code = LoadResourceFile(RESOURCE, path)
    if not code then return print(('^1[mev_skin] %s introuvable^0'):format(path)) end
    local chunk, err = load(code, '@@' .. RESOURCE .. '/' .. path, 't', moduleDef.env)
    if not chunk then return print(('^1[mev_skin] %s^0'):format(err)) end
    local ok, runErr = pcall(chunk)
    if not ok then print(('^1[mev_skin] %s : %s^0'):format(path, tostring(runErr))) end
end

--- Loads every module for this side. Called once by client/modules.lua and server/modules.lua.
function LoadSkinModules()
    for _, moduleDef in ipairs(MODULES) do
        moduleDef.env = makeEnv(moduleDef)
        for _, file in ipairs(moduleDef.shared) do run(moduleDef, file) end
        for _, file in ipairs(SERVER and moduleDef.server or moduleDef.client) do run(moduleDef, file) end
    end
    if SERVER then
        -- Single HTTP handler for the resource: /mev_skin/<module>/img/... is routed to that module's picture handler.
        SetHttpHandler(function(req, res)
            local name, rest = (req.path or ''):match('^/(%l+)(/.*)$')
            local handler = name and httpRoutes[name]
            if not handler then
                res.writeHead(404, { ['Access-Control-Allow-Origin'] = '*' })
                return res.send('')
            end
            handler(setmetatable({ path = rest }, { __index = req }), res)
        end)
    end
end
