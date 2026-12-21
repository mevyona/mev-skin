local shopOpen = false
local cam = nil
local origin = nil

local saved = {} -- look saved on the server (empty until the first purchase)
local openingLook = nil -- look when the menu opened
local skinStart = nil -- /skin: look when the command was run (reference for the whole session)
local currentLook = nil -- look being tried
local hidden = nil -- hat / glasses / mask taken off during the visit

local CamPresets = {
    head  = { dist = 0.75, z = 0.62 },
    face  = { dist = 0.55, z = 0.64 },
    torso = { dist = 1.25, z = 0.25 },
}

local function notify(msg)
    BeginTextCommandThefeedPost('STRING')
    AddTextComponentSubstringPlayerName(msg)
    EndTextCommandThefeedPostTicker(false, true)
end

local function getGender(ped)
    local model = GetEntityModel(ped)
    if model == `mp_m_freemode_01` then return 'male' end
    if model == `mp_f_freemode_01` then return 'female' end
    return nil
end

------------------------------------------------------------------------------------------------------------------
-- Look: hair cut, hair colours and head overlays (beard, eyebrows, chest hair, moles, make-up)
------------------------------------------------------------------------------------------------------------------

local function readOverlay(ped, index)
    local ok, value, _, colour, _, opacity = GetPedHeadOverlayData(ped, index)
    if not ok then return 255, 1.0, 0 end
    return value, opacity, colour
end

local OVERLAYS = {}
for _, category in ipairs(Config.Categories) do
    if category.overlay then OVERLAYS[#OVERLAYS + 1] = category end
end

local function readLook(ped)
    local look = {
        hair = GetPedDrawableVariation(ped, 2),
        hairTex = GetPedTextureVariation(ped, 2),
        color = GetPedHairColor(ped),
        highlight = GetPedHairHighlightColor(ped),
    }
    for _, category in ipairs(OVERLAYS) do
        look[category.key], look[category.key .. 'Opacity'], look[category.key .. 'Color'] = readOverlay(ped, category.overlay)
    end
    return look
end

local COLOUR_TYPE = { hair = 1, makeup = 2 }

local function applyLook(ped, look)
    if not look or not look.hair then return end
    SetPedComponentVariation(ped, 2, look.hair, look.hairTex or 0, 0)
    SetPedHairTint(ped, look.color or 0, look.highlight or look.color or 0)
    for _, category in ipairs(OVERLAYS) do
        local value = look[category.key]
        if value then
            -- + 0.0: an integer density of 1 would be read as ~0 by the native (overlay hidden).
            SetPedHeadOverlay(ped, category.overlay, value, (tonumber(look[category.key .. 'Opacity']) or 1.0) + 0.0)
            if category.palette then
                local colour = look[category.key .. 'Color'] or 0
                SetPedHeadOverlayColor(ped, category.overlay, COLOUR_TYPE[category.palette], colour, colour)
            end
        end
    end
end

local function shallowCopy(source)
    local out = {}
    for k, v in pairs(source) do out[k] = v end
    return out
end

-- Saved look sent by the server at start; reapplied whenever the player spawns.
RegisterNetEvent('mev_barber:look', function(look)
    saved = type(look) == 'table' and look or {}
    if not shopOpen and saved.hair then applyLook(PlayerPedId(), saved) end
end)

CreateThread(function()
    while not NetworkIsPlayerActive(PlayerId()) do Wait(500) end
    TriggerServerEvent('mev_barber:load')
end)

AddEventHandler('playerSpawned', function()
    SetTimeout(1000, function()
        if saved.hair and not shopOpen then applyLook(PlayerPedId(), saved) end
    end)
end)

-- Reapplies the saved look; called by resources that rebuild the ped.
exports('ReapplyLook', function() if saved.hair then applyLook(PlayerPedId(), saved) end end)
exports('GetLook', function() return saved end)
-- Returns the look the player wears right now (used by the appearance code).
exports('CurrentLook', function() return readLook(PlayerPedId()) end)

------------------------------------------------------------------------------------------------------------------
-- Camera and player control
------------------------------------------------------------------------------------------------------------------

local camState = { preset = 'torso', extraZ = 0.0, zoom = 1.0 }
local CAM_Z_MIN, CAM_Z_MAX = -0.95, 0.75
local ZOOM_MIN, ZOOM_MAX = 0.45, 1.8

local function cameraPlacement()
    local preset = CamPresets[camState.preset] or CamPresets.torso
    local dist = preset.dist * camState.zoom
    local z = math.max(CAM_Z_MIN, math.min(CAM_Z_MAX, preset.z + camState.extraZ))
    local headingRadians = math.rad(origin.camHeading)
    local forward = vector3(-math.sin(headingRadians), math.cos(headingRadians), 0.0)
    local target = origin.coords + vector3(0.0, 0.0, z)
    return target + forward * dist, target
end

local function updateCamera()
    if not cam then return end
    local pos, target = cameraPlacement()
    SetCamCoord(cam, pos.x, pos.y, pos.z)
    PointCamAtCoord(cam, target.x, target.y, target.z)
end

local function focusCamera(preset)
    camState = { preset = preset, extraZ = 0.0, zoom = 1.0 }
    local pos, target = cameraPlacement()
    local newCam = CreateCamWithParams('DEFAULT_SCRIPTED_CAMERA', pos.x, pos.y, pos.z, 0.0, 0.0, 0.0, 50.0, false, 0)
    PointCamAtCoord(newCam, target.x, target.y, target.z)
    if cam then
        SetCamActiveWithInterp(newCam, cam, 400, 1, 1)
        local oldCam = cam
        SetTimeout(450, function() DestroyCam(oldCam, false) end)
    else
        SetCamActive(newCam, true)
        RenderScriptCams(true, true, 400, true, false)
    end
    cam = newCam
end

-- Tab change (handOver): the camera keeps rendering and is handed to the next editor, so the view does not move.
-- Only the script that created a camera can destroy it: the handed camera is kept here until the next editor
-- has made its own copy and calls SkinReleaseCam.
local handedCam = nil
local pendingRelease = nil -- editor whose menu is hidden once this menu is drawn
local releasePrevious -- set with the 'shown' callback
local uiHanded = false -- menu kept on screen during a tab change

local function destroyCamera(handOver)
    if handOver then
        handedCam = cam
        cam = nil
        return handedCam
    end
    RenderScriptCams(false, true, 400, true, false)
    if cam then DestroyCam(cam, false) end
    cam = nil
end

local ARMS = { dict = 'missminuteman_1ig_2', anim = 'handsup_base' }
local armsUp = false

local function playArms(ped)
    RequestAnimDict(ARMS.dict)
    local timeout = GetGameTimer() + 2000
    while not HasAnimDictLoaded(ARMS.dict) and GetGameTimer() < timeout do Wait(0) end
    TaskPlayAnim(ped, ARMS.dict, ARMS.anim, 8.0, 8.0, -1, 49, 0.0, false, false, false)
end

local function stopArms(ped)
    StopAnimTask(ped, ARMS.dict, ARMS.anim, 2.0)
end

local passive = nil
local ALLOWED_CONTROLS = { 245, 246, 249 }

-- Players in a shop menu are ghosted (others walk through them). Each client renders ghosts with its own alpha,
-- see-through by default: force it opaque so other players still look normal.
SetGhostedEntityAlpha(254)

local function setPassive(ped, enabled)
    if enabled then
        passive = { invincible = GetPlayerInvincible(PlayerId()) }
        SetEntityInvincible(ped, true)
        SetPlayerInvincible(PlayerId(), true)
        SetEntityProofs(ped, true, true, true, true, true, true, true, true)
        SetLocalPlayerAsGhost(true)
        SetGhostedEntityAlpha(254)
        CreateThread(function()
            while passive do
                local me = PlayerPedId()
                for _, player in ipairs(GetActivePlayers()) do
                    local other = GetPlayerPed(player)
                    if other ~= me then
                        SetEntityNoCollisionEntity(me, other, true)
                        SetEntityNoCollisionEntity(other, me, true)
                    end
                end
                DisablePlayerFiring(PlayerId(), true)
                DisableAllControlActions(0)
                DisableAllControlActions(1)
                DisableAllControlActions(2)
                for _, control in ipairs(ALLOWED_CONTROLS) do EnableControlAction(0, control, true) end
                SetPedCanHeadIk(me, false)
                SetPedCanPlayAmbientAnims(me, false)
                SetPedCanPlayAmbientBaseAnims(me, false)
                InvalidateIdleCam()
                Wait(0)
            end
        end)
    elseif passive then
        local wasInvincible = passive.invincible
        passive = nil
        SetLocalPlayerAsGhost(false)
        SetEntityProofs(ped, false, false, false, false, false, false, false, false)
        SetEntityInvincible(ped, wasInvincible)
        SetPlayerInvincible(PlayerId(), wasInvincible)
    end
end

local function holdStill(ped, still)
    if still then TaskClearLookAt(ped) end
    SetPedCanHeadIk(ped, not still)
    SetPedCanPlayAmbientAnims(ped, not still)
    SetPedCanPlayAmbientBaseAnims(ped, not still)
    SetPedCanPlayGestureAnims(ped, not still)
end

------------------------------------------------------------------------------------------------------------------
-- Pictures: served by this server on demand and cached by the NUI
------------------------------------------------------------------------------------------------------------------

local manifest, manifestSent = nil, false
local imageBase = nil

RegisterNetEvent('mev_barber:manifest', function(data, baseUrl)
    manifest = type(data) == 'table' and data or {}
    manifestSent = false
    if type(baseUrl) == 'string' and baseUrl ~= '' then
        imageBase = baseUrl
    else
        imageBase = ('http://%s/mev_skin/barber/img/'):format(GetCurrentServerEndpoint() or '127.0.0.1:30120')
    end
end)

CreateThread(function()
    TriggerServerEvent('mev_barber:manifest')
end)

local function takeManifest()
    if not manifest then
        TriggerServerEvent('mev_barber:manifest')
        local timeout = GetGameTimer() + 1500
        while not manifest and GetGameTimer() < timeout do Wait(0) end
    end
    if not manifest or manifestSent then return nil end
    manifestSent = true
    return manifest
end

------------------------------------------------------------------------------------------------------------------
-- Shop
------------------------------------------------------------------------------------------------------------------

local FAVORITES_KVP = 'favorites'
local COLLAPSED_KVP = 'panel_collapsed'

local function loadFavorites()
    local ok, data = pcall(json.decode, GetResourceKvpString(FAVORITES_KVP) or '')
    return ok and type(data) == 'table' and data or {}
end

local function palette(count, getter)
    local list = {}
    for i = 0, count - 1 do
        local r, g, b = getter(i)
        list[#list + 1] = { i = i, rgb = ('rgb(%d,%d,%d)'):format(r, g, b) }
    end
    return list
end

--- Builds the categories for the player's model, with the items each one lists.
local function buildCategories(ped, gender)
    local hiddenSet = {}
    for _, drawable in ipairs((Config.HiddenHair or {})[gender] or {}) do hiddenSet[drawable] = true end
    local menuCategories = {}
    for _, category in ipairs(Config.Categories) do
        if category[gender] ~= false then
            local menuCategory = { key = category.key, label = L('cat_' .. category.key), price = category.price, tab = category.tab ~= false, newItems = Config.GetNewItems(category.key, gender) }
            if category.key == 'hair' then
                menuCategory.items = {}
                for i = 0, GetNumberOfPedDrawableVariations(ped, 2) - 1 do
                    if not hiddenSet[i] then menuCategory.items[#menuCategory.items + 1] = i end
                end
            elseif category.overlay then
                menuCategory.overlay = true
                menuCategory.palette = category.palette
                menuCategory.items = {}
                for i = 0, GetPedHeadOverlayNum(category.overlay) - 1 do menuCategory.items[#menuCategory.items + 1] = i end
            end
            menuCategories[#menuCategories + 1] = menuCategory
        end
    end
    return menuCategories
end

local function hideAccessories(ped)
    hidden = {
        mask = { GetPedDrawableVariation(ped, 1), GetPedTextureVariation(ped, 1), GetPedPaletteVariation(ped, 1) },
        props = {},
    }
    for _, prop in ipairs({ 0, 1 }) do
        hidden.props[prop] = { GetPedPropIndex(ped, prop), GetPedPropTextureIndex(ped, prop) }
        ClearPedProp(ped, prop)
    end
    SetPedComponentVariation(ped, 1, 0, 0, 0)
end

local function restoreAccessories(ped)
    if not hidden then return end
    SetPedComponentVariation(ped, 1, hidden.mask[1], hidden.mask[2], hidden.mask[3])
    for prop, propState in pairs(hidden.props) do
        if propState[1] >= 0 then SetPedPropIndex(ped, prop, propState[1], math.max(propState[2], 0), true) end
    end
    hidden = nil
end

-- /skin mode: this editor opened free of charge, with tabs to the other editors.
local skinMode, skinNext, skinHand = false, nil, nil
-- Letters of the game's move keys (ZQSD on AZERTY, WASD on QWERTY...), for keyboard control in the menu.
local MoveControls = { up = 32, down = 33, left = 34, right = 35 }
local function getMoveKeys()
    local keys = {}
    for dir, control in pairs(MoveControls) do
        local letter = (GetControlInstructionalButton(0, control, true) or ''):match('^t_(%w)$')
        keys[dir] = letter and letter:upper() or nil
    end
    return keys
end

local function skinTabs()
    if GetResourceState('mev_skin') ~= 'started' then return {} end
    local ok, tabs = pcall(function() return exports.mev_skin:Tabs() end)
    return ok and tabs or {}
end

local function openShop(shopLabel)
    if shopOpen then return end
    local ped = PlayerPedId()
    local gender = getGender(ped)
    shopOpen = true

    origin = { coords = GetEntityCoords(ped), heading = GetEntityHeading(ped) }
    origin.camHeading = origin.heading
    if skinHand and skinHand.origin then
        origin = { coords = skinHand.origin.coords, heading = skinHand.origin.heading, camHeading = skinHand.origin.camHeading or skinHand.origin.heading }
    else
        ClearPedTasksImmediately(ped)
    end
    setPassive(ped, true)
    holdStill(ped, true)
    hideAccessories(ped)
    currentLook = readLook(ped)
    -- In /skin the reference stays the look from when the command was run.
    openingLook = (skinMode and skinStart) and shallowCopy(skinStart) or shallowCopy(currentLook)
    if skinHand and skinHand.cam and DoesCamExist(skinHand.cam) then
        -- Tab change: copy the previous camera at the same spot, so the view does not move and this script owns it.
        local previousCam = skinHand.cam
        local pos, rot = GetCamCoord(previousCam), GetCamRot(previousCam, 2)
        cam = CreateCamWithParams('DEFAULT_SCRIPTED_CAMERA', pos.x, pos.y, pos.z, rot.x, rot.y, rot.z, GetCamFov(previousCam), false, 2)
        SetCamActive(cam, true)
        RenderScriptCams(true, false, 0, true, false)
        local from = skinHand.from
        if from then
            pendingRelease = from
            SetTimeout(1500, function() if pendingRelease == from then releasePrevious() end end) -- fallback if the page never answers
        end
        -- Then move smoothly to this tab's framing.
        focusCamera('head')
    else
        focusCamera('head')
    end
    skinHand = nil

    SetNuiFocus(true, true)
    SendNUIMessage({
        action = 'open',
        shop = shopLabel,
        newColor = Config.NewItems.color,
        gender = gender or 'male',
        currency = Config.Currency,
        images = Config.Images,
        files = takeManifest(),
        imageBase = imageBase,
        moveKeys = getMoveKeys(),
        favorites = loadFavorites(),
        collapsed = GetResourceKvpInt(COLLAPSED_KVP) == 1,
        panelWidth = GetResourceKvpInt('panel_width'),
        texts = GetLocale(),
        skin = skinMode and { active = 'barber', tabs = skinTabs(), save = 'Enregistrer' } or nil,
        categories = buildCategories(ped, gender or 'male'),
        colours = palette(GetNumHairColors(), GetPedHairRgbColor),
        makeupColours = palette(GetNumMakeupColors(), GetPedMakeupRgbColor),
        look = currentLook,
        start = openingLook,
    })
    DisplayRadar(false)
end

local function closeShop(lookToKeep)
    if not shopOpen then return end
    local ped = PlayerPedId()
    shopOpen = false
    applyLook(ped, lookToKeep or openingLook)
    restoreAccessories(ped)
    holdStill(ped, false)
    setPassive(ped, false)
    local handOver = skinNext ~= nil
    if handOver then
        skinHand = { cam = destroyCamera(true), origin = origin, from = GetCurrentResourceName() }
    else
        SetEntityHeading(ped, origin.heading)
    end
    if not handOver then destroyCamera() end
    SetNuiFocus(false, false)
    -- Tab change: the menu stays on screen until the next editor shows its own (see SkinReleaseCam).
    if handOver then
        uiHanded = true
    else
        DisplayRadar(true)
        SendNUIMessage({ action = 'close' })
    end
    openingLook, currentLook = nil, nil
end

local NUMBER_FIELDS = { hair = true, hairTex = true, color = true, highlight = true }
for _, category in ipairs(OVERLAYS) do
    NUMBER_FIELDS[category.key], NUMBER_FIELDS[category.key .. 'Opacity'], NUMBER_FIELDS[category.key .. 'Color'] = true, true, true
end

RegisterNUICallback('set', function(data, cb)
    if not shopOpen or type(data.values) ~= 'table' then return cb({}) end
    for field, value in pairs(data.values) do
        if NUMBER_FIELDS[field] and tonumber(value) then currentLook[field] = tonumber(value) end
    end
    if data.values.hair ~= nil and data.values.hairTex == nil then currentLook.hairTex = 0 end
    applyLook(PlayerPedId(), currentLook)
    cb({ look = currentLook })
end)

RegisterNUICallback('resetAll', function(_, cb)
    if shopOpen then
        currentLook = shallowCopy(openingLook)
        applyLook(PlayerPedId(), currentLook)
    end
    cb({ look = currentLook })
end)

RegisterNUICallback('focus', function(data, cb)
    if shopOpen then local category = Config.GetCategory(data.key)
        focusCamera(category and category.cam or (category and category.overlay and 'face') or 'head') end
    cb('ok')
end)

-- Tab change: the previous editor's menu stays on screen until this page reports 'shown', then it is hidden,
-- so there is a single swap with no blank frame.
releasePrevious = function()
    local from = pendingRelease
    pendingRelease = nil
    if from then pcall(function() exports[from]:SkinReleaseCam(false) end) end
end
RegisterNUICallback('shown', function(_, cb)
    releasePrevious()
    cb('ok')
end)

-- Character light toggle (toolbar button). The light itself is drawn by client/face.lua during /skin only;
-- the on/off state is a local player state shared by the editors.
local function faceLight() return LocalPlayer.state.mevFaceLight == true end
RegisterNUICallback('light', function(data, cb)
    if not (type(data) == 'table' and data.get) then LocalPlayer.state:set('mevFaceLight', not faceLight(), false) end
    cb({ on = faceLight() })
end)

RegisterNUICallback('recenter', function(_, cb)
    if shopOpen then
        SetEntityHeading(PlayerPedId(), origin.camHeading)
        focusCamera(camState.preset)
    end
    cb('ok')
end)

RegisterNUICallback('camera', function(data, cb)
    if shopOpen then
        local preset = CamPresets[camState.preset] or CamPresets.head
        local newExtraZ = camState.extraZ + (tonumber(data.dy) or 0) * 0.004
        camState.extraZ = math.max(CAM_Z_MIN - preset.z, math.min(CAM_Z_MAX - preset.z, newExtraZ))
        local newZoom = camState.zoom * (1.0 + (tonumber(data.zoom) or 0) * 0.1)
        camState.zoom = math.max(ZOOM_MIN, math.min(ZOOM_MAX, newZoom))
        updateCamera()
    end
    cb('ok')
end)

RegisterNUICallback('rotate', function(data, cb)
    local ped = PlayerPedId()
    SetEntityHeading(ped, GetEntityHeading(ped) + (tonumber(data.amount) or 0))
    cb('ok')
end)

RegisterNUICallback('saveFavorites', function(data, cb)
    if type(data.favorites) == 'table' then SetResourceKvp(FAVORITES_KVP, json.encode(data.favorites)) end
    cb('ok')
end)

RegisterNUICallback('setPanelWidth', function(data, cb)
    local width = tonumber(data.width)
    if width then SetResourceKvpInt('panel_width', math.floor(width)) end
    cb('ok')
end)

RegisterNUICallback('setPanelCollapsed', function(data, cb)
    SetResourceKvpInt(COLLAPSED_KVP, data.collapsed and 1 or 0)
    cb('ok')
end)

-- /skin: leaving this editor never saves. A tab click keeps the changes and opens the next editor with the same
-- camera; saving commits every editor at once (client/main.lua); cancelling restores everything.
local function skinLeave(nextEditor)
    skinNext = nextEditor
    closeShop(currentLook)
    skinMode, skinNext = false, nil
    if nextEditor then
        local handover = skinHand
        skinHand = nil
        TriggerEvent('mev_skin:switch', nextEditor, handover)
    else
        TriggerEvent('mev_skin:commit')
    end
end

RegisterNUICallback('cancel', function(_, cb)
    local wasSkin = skinMode
    skinNext = nil
    closeShop()
    skinMode = false
    -- /skin cancelled: client/main.lua restores the previous look.
    if wasSkin then TriggerEvent('mev_skin:cancel') end
    cb('ok')
end)

RegisterNUICallback('buy', function(data, cb)
    if skinMode then
        cb('ok')
        return skinLeave(type(data) == 'table' and data.hub or nil)
    end
    if shopOpen then TriggerServerEvent('mev_barber:buy', currentLook, openingLook) end
    cb('ok')
end)

RegisterNetEvent('mev_barber:buyResult', function(success, total, look)
    if success then
        if type(look) == 'table' then saved = look end
        closeShop(saved)
        if total > 0 then notify(L('purchase_done', { amount = total .. Config.Currency })) end
    else
        SendNUIMessage({ action = 'error', message = L('not_enough_money') })
    end
end)

RegisterNetEvent('mev_barber:notify', function(msg) notify(msg) end)

------------------------------------------------------------------------------------------------------------------
-- Blips and shop zones
------------------------------------------------------------------------------------------------------------------

CreateThread(function()
    for _, shop in ipairs(Config.Shops) do
        local blip = AddBlipForCoord(shop.coords.x, shop.coords.y, shop.coords.z)
        SetBlipSprite(blip, Config.Blip.sprite)
        SetBlipColour(blip, Config.Blip.color)
        SetBlipScale(blip, Config.Blip.scale)
        SetBlipAsShortRange(blip, Config.Blip.shortRange)
        BeginTextCommandSetBlipName('STRING')
        AddTextComponentSubstringPlayerName(L('blip', { shop = shop.label }))
        EndTextCommandSetBlipName(blip)
    end
end)

local function pointInPolygon(x, y, points)
    local inside, j = false, #points
    for i = 1, #points do
        local currentPoint, previousPoint = points[i], points[j]
        if (currentPoint.y > y) ~= (previousPoint.y > y) and x < (previousPoint.x - currentPoint.x) * (y - currentPoint.y) / (previousPoint.y - currentPoint.y) + currentPoint.x then
            inside = not inside
        end
        j = i
    end
    return inside
end

local function insideShop(shop, pos, dist)
    local zone = shop.zone
    if not zone then return dist < Config.InteractDistance end
    if zone.radius then return dist < zone.radius end
    if pos.z < (zone.minZ or -1000.0) or pos.z > (zone.maxZ or 1000.0) then return false end
    return pointInPolygon(pos.x, pos.y, zone.points)
end

CreateThread(function()
    while true do
        local sleep = 750
        if not shopOpen then
            local pos = GetEntityCoords(PlayerPedId())
            for _, shop in ipairs(Config.Shops) do
                local dist = #(pos - shop.coords)
                if insideShop(shop, pos, dist) then
                    sleep = 0
                    BeginTextCommandDisplayHelp('STRING')
                    AddTextComponentSubstringPlayerName(L('help_open', { shop = shop.label }))
                    EndTextCommandDisplayHelp(0, false, true, -1)
                    if IsControlJustReleased(0, Config.InteractKey) and not IsPedInAnyVehicle(PlayerPedId(), false) then
                        openShop(shop.label)
                    end
                elseif dist < Config.DrawDistance then
                    sleep = math.min(sleep, 200)
                end
            end
        end
        Wait(sleep)
    end
end)

AddEventHandler('onResourceStop', function(resourceName)
    if resourceName == GetCurrentResourceName() and shopOpen then closeShop() end
end)

exports('OpenSkin', function(handover)
    if shopOpen then return end
    skinMode, skinNext, skinHand = true, nil, handover
    openShop('Création du personnage')
end)

exports('SkinSnapshot', function()
    skinStart = readLook(PlayerPedId())
    return shallowCopy(skinStart)
end)

exports('SkinRestore', function(look)
    if type(look) == 'table' then applyLook(PlayerPedId(), look) end
end)

exports('SkinCommit', function(startSnapshot)
    TriggerServerEvent('mev_barber:buy', readLook(PlayerPedId()), startSnapshot or {}, true)
end)

-- Character reset: no hair cut, default colours, no overlays.
exports('SkinResetAll', function()
    local ped = PlayerPedId()
    local look = { hair = 0, hairTex = 0, color = 0, highlight = 0 }
    for _, category in ipairs(OVERLAYS) do look[category.key], look[category.key .. 'Opacity'], look[category.key .. 'Color'] = 255, 1.0, 0 end
    applyLook(ped, look)
    if shopOpen then currentLook = readLook(ped) end
end)

RegisterNUICallback('resetCharacter', function(_, cb)
    if shopOpen and skinMode then SkinResetCharacter() end
    cb({ look = currentLook })
end)

exports('SkinEnd', function() skinStart = nil end)

-- Called by the next editor once it has its own camera (stopRender = also leave script cameras, on failure).
exports('SkinReleaseCam', function(stopRender)
    if stopRender then RenderScriptCams(false, true, 400, true, false) end
    if handedCam then DestroyCam(handedCam, false) end
    handedCam = nil
    -- The menu was kept on screen while the next editor opened: hide it now.
    if uiHanded then
        uiHanded = false
        if not shopOpen then SendNUIMessage({ action = 'close', fade = not stopRender }) end
    end
    if stopRender then DisplayRadar(true) end
end)
