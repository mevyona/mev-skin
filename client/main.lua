-- Character creator (/skin): the face, barber, clothing and tattoo editors opened in skin mode (free of charge),
-- linked by a tab rail. Nothing is saved until the player confirms; cancelling restores the previous look.
local cancel
local EDITORS = {
    clothing = 'mev_clothing',
    barber = 'mev_barber',
    tattoo = 'mev_tattoo',
}

local function message(msg)
    TriggerEvent('chat:addMessage', { args = { 'Skin', msg } })
end

-- Creator tabs, in rail order (icons: Lucide ISC, Hugeicons MIT, MingCute Apache 2.0).
local function icon(name)
    return LoadResourceFile(GetCurrentResourceName(), 'html/face/icons/' .. name .. '.svg') or ''
end

local TABS = {
    { key = 'face:identity', label = 'Identité', icon = icon('idcard-line') },
    { key = 'face:heritage', label = 'Hérédité', icon = icon('dna') },
    { key = 'face:features', label = 'Visage', icon = icon('nose-line') },
    { key = 'face:appearance', label = 'Apparence', icon = icon('sparkles') },
    { key = 'barber', label = 'Coiffure', icon = icon('scissors') },
    { key = 'clothing', label = 'Vêtements', icon = icon('t-shirt-line') },
    { key = 'tattoo', label = 'Tatouages', icon = icon('biceps-flexed') },
}
for _, tab in ipairs(TABS) do
    tab.icon = tab.icon:gsub(' width="1em"', ''):gsub(' height="1em"', '')
end

-- Tabs this session may change, as granted by the server (/skin, /skin all, /skin tattoo...). Only these appear
-- in the rail; with a single tab the rail is hidden.
local allowed = nil

-- Look of the player when /skin opened, per editor: restored on cancel.
local session = nil

-- True from the opening of /skin until it is saved or cancelled, including while switching tabs.
function SkinSessionActive() return session ~= nil end

function SkinAllows(key) return allowed == nil or allowed[key] == true end

-- Resets the whole character except the identity: default face, no hair cut, overlays, clothes or tattoos.
-- Only the tabs of this session are affected. Nothing is saved until the player confirms.
function SkinResetCharacter()
    if not session then return end
    -- Face last, so its head blend is not disturbed while it is built.
    for key, res in pairs(EDITORS) do
        if SkinAllows(key) then
            local ok, err = pcall(function() exports[res]:SkinResetAll() end)
            if not ok then print(('[mev_skin] reset %s : %s'):format(res, tostring(err))) end
        end
    end
    if SkinAllows('face:heritage') or SkinAllows('face:features') or SkinAllows('face:appearance') then
        local ok, err = pcall(Face.SkinResetDefault)
        if not ok then print('[mev_skin] reset face : ' .. tostring(err)) end
    end
end

function SkinTabs()
    if not allowed then return TABS end
    local list = {}
    for _, tab in ipairs(TABS) do if allowed[tab.key] then list[#list + 1] = tab end end
    return list
end
exports('Tabs', SkinTabs)
-- Called by the clothing, barber and tattoo editors when they take over from the face editor.
exports('SkinReleaseCam', function(stopRender) Face.SkinReleaseCam(Face, stopRender) end)

-- Hands the camera and the on-screen menu of the editor being left to the next one. The previous editor
-- releases its camera and hides its menu once the next one is open, so nothing flickers.
local function release(handover, stopRender)
    if not (handover and handover.from) then return end
    if handover.from == GetCurrentResourceName() then return Face.SkinReleaseCam(Face, stopRender) end
    pcall(function() exports[handover.from]:SkinReleaseCam(stopRender) end)
end

local function open(editor, handover)
    editor = editor or 'face:heritage'
    if editor:sub(1, 5) == 'face:' then
        if Face.OpenSkin(Face, handover, editor:sub(6)) == false then
            release(handover, true)
            cancel()
        end
        return
    end
    local res = EDITORS[editor]
    if not res then return end
    if GetResourceState(res) ~= 'started' then
        message(('Le script %s n\'est pas lancé.'):format(res))
        if handover and handover.from then pcall(function() exports[handover.from]:SkinReleaseCam(true) end) end
        return cancel()
    end
    local ok, err = pcall(function() exports[res]:OpenSkin(handover) end)
    if not ok then
        message(('Impossible d\'ouvrir %s : redémarre-le (restart %s).'):format(res, res))
        print('[mev_skin] ' .. tostring(err))
        if handover and handover.from then pcall(function() exports[handover.from]:SkinReleaseCam(true) end) end
        cancel()
    end
end


local function forEachEditor(callback, ...)
    local ok, result = pcall(callback, Face, 'face', ...)
    if not ok then print('[mev_skin] face : ' .. tostring(result)) end
    for key, res in pairs(EDITORS) do
        if GetResourceState(res) == 'started' then
            local ok, result = pcall(callback, exports[res], key, ...)
            if not ok then print(('[mev_skin] %s : %s'):format(res, tostring(result))) end
        end
    end
end

local function finish()
    session = nil
    allowed = nil
    -- Every editor is closed: make sure no script camera is left active.
    forEachEditor(function(editorExports) editorExports:SkinReleaseCam(true) end)
    TriggerServerEvent('mev_skin:done')
end

function cancel()
    if not session then return end
    local snapshots = session
    forEachEditor(function(editorExports, key) editorExports:SkinRestore(snapshots[key]) end)
    finish()
end

RegisterNetEvent('mev_skin:open', function(parts)
    if session then return end
    allowed = {}
    for _, part in ipairs(type(parts) == 'table' and parts or {}) do allowed[part] = true end
    local firstTab = SkinTabs()[1]
    if not firstTab then allowed = nil return end
    session = {}
    forEachEditor(function(editorExports, key) session[key] = editorExports:SkinSnapshot() end)
    open(firstTab.key)
end)

-- Save: every editor of this session commits what changed since /skin opened (free of charge for this session).
AddEventHandler('mev_skin:commit', function()
    if not session then return end
    local snapshots = session
    forEachEditor(function(editorExports, key)
        if key == 'face' or SkinAllows(key) then editorExports:SkinCommit(snapshots[key]) end
    end)
    forEachEditor(function(editorExports) editorExports:SkinEnd() end)
    finish()
end)

-- Cancel: restores the look the player had before /skin.
AddEventHandler('mev_skin:cancel', cancel)

-- Sent by an editor once it has closed, to open the next one.
AddEventHandler('mev_skin:switch', function(editor, handover)
    -- handover = { cam, origin }: the camera is kept between editors.
    SetTimeout(0, function() open(editor, handover) end)
end)


TriggerEvent('chat:addSuggestion', '/skin', 'Character creator', {
    { name = 'type or id', help = 'all, barber, clothing, tattoo, face, or a player id (optional)' },
    { name = 'id or type', help = 'The other one (optional): /skin all 1 or /skin 1 all' },
})

-- Opens the creator from another resource: exports.mev_skin:Open()
exports('Open', function()
    TriggerServerEvent('mev_skin:openSelf')
end)
