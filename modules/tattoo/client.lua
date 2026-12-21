local shopOpen = false
local cam = nil
local origin = nil

local owned = {} -- owned tattoos: list of { c = collection, n = overlay name }
local trying = {} -- keys ("collection/name") being tried on, in order
local removing = {} -- set of owned keys marked for removal
local skinActive = false -- a /skin session is running: keep trying / removing between editors
local savedClothes = nil
local dressed = true

local byKey = {}
for _, tattoo in ipairs(TattooList) do byKey[tattoo.c .. '/' .. tattoo.n] = tattoo end

local zonesByKey = {}
for _, zone in ipairs(Config.Zones) do zonesByKey[zone.key] = zone end

local CamPresets = {
    head  = { dist = 0.75, z = 0.62 },
    torso = { dist = 1.25, z = 0.25 },
    arm   = { dist = 1.25, z = 0.30 },
    legs  = { dist = 1.50, z = -0.45 },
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

local function keyOf(tattoo) return tattoo.c .. '/' .. tattoo.n end

--- Puts exactly the given tattoos on the ped (list of { c, n }).
local function applyTattoos(ped, list)
    ClearPedDecorations(ped)
    for _, tattoo in ipairs(list) do
        AddPedDecorationFromHashes(ped, GetHashKey(tattoo.c), GetHashKey(tattoo.n))
    end
end

--- Returns the tattoos shown on the player: owned ones not marked for removal, plus the ones being tried on.
local function currentLook()
    local list = {}
    for _, tattoo in ipairs(owned) do
        if not removing[keyOf(tattoo)] then list[#list + 1] = tattoo end
    end
    for _, key in ipairs(trying) do
        local tattoo = byKey[key]
        if tattoo then list[#list + 1] = tattoo end
    end
    return list
end

local function refreshPed()
    applyTattoos(PlayerPedId(), (shopOpen or skinActive) and currentLook() or owned)
end

-- Owned tattoos sent by the server at start; reapplied whenever the player spawns.
RegisterNetEvent('mev_tattoo:owned', function(list)
    owned = type(list) == 'table' and list or {}
    if not shopOpen then refreshPed() end
end)

CreateThread(function()
    while not NetworkIsPlayerActive(PlayerId()) do Wait(500) end
    TriggerServerEvent('mev_tattoo:load')
end)

AddEventHandler('playerSpawned', function()
    SetTimeout(1000, refreshPed)
end)

-- Reapplies the tattoos; called by resources that rebuild the ped (which clears decorations).
exports('ReapplyTattoos', function() refreshPed() end)
exports('GetOwnedTattoos', function() return owned end)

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
    local heading = math.rad(origin.camHeading)
    local forward = vector3(-math.sin(heading), math.cos(heading), 0.0)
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
        local old = cam
        SetTimeout(450, function() DestroyCam(old, false) end)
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
        local keep = passive.invincible
        passive = nil
        SetLocalPlayerAsGhost(false)
        SetEntityProofs(ped, false, false, false, false, false, false, false, false)
        SetEntityInvincible(ped, keep)
        SetPlayerInvincible(PlayerId(), keep)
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
-- Clothes: taken off in the parlour so the skin shows, restored when leaving
------------------------------------------------------------------------------------------------------------------

local function undress(ped)
    local gender = getGender(ped)
    local undressSet = gender and Config.Undress[gender]
    if not undressSet then return end
    if not savedClothes then
        savedClothes = { components = {}, props = {} }
        for comp in pairs(undressSet) do
            savedClothes.components[comp] = { GetPedDrawableVariation(ped, comp), GetPedTextureVariation(ped, comp), GetPedPaletteVariation(ped, comp) }
        end
        for _, prop in ipairs(Config.Undress.props or {}) do
            savedClothes.props[prop] = { GetPedPropIndex(ped, prop), GetPedPropTextureIndex(ped, prop) }
        end
    end
    for comp, drawable in pairs(undressSet) do SetPedComponentVariation(ped, comp, drawable, 0, 0) end
    for _, prop in ipairs(Config.Undress.props or {}) do ClearPedProp(ped, prop) end
    dressed = false
end

local function redress(ped)
    if not savedClothes then return end
    for comp, v in pairs(savedClothes.components) do SetPedComponentVariation(ped, comp, v[1], v[2], v[3]) end
    for prop, v in pairs(savedClothes.props) do
        if v[1] >= 0 then SetPedPropIndex(ped, prop, v[1], math.max(v[2], 0), true) else ClearPedProp(ped, prop) end
    end
    dressed = true
end

------------------------------------------------------------------------------------------------------------------
-- Pictures: served by this server on demand and cached by the NUI
------------------------------------------------------------------------------------------------------------------

local manifest, manifestSent = nil, false
local imageBase = nil

RegisterNetEvent('mev_tattoo:manifest', function(data, base)
    manifest = type(data) == 'table' and data or {}
    manifestSent = false
    if type(base) == 'string' and base ~= '' then
        imageBase = base
    else
        imageBase = ('http://%s/mev_skin/tattoo/img/'):format(GetCurrentServerEndpoint() or '127.0.0.1:30120')
    end
end)

CreateThread(function()
    TriggerServerEvent('mev_tattoo:manifest')
end)

local function takeManifest()
    if not manifest then
        TriggerServerEvent('mev_tattoo:manifest')
        local timeout = GetGameTimer() + 1500
        while not manifest and GetGameTimer() < timeout do Wait(0) end
    end
    if not manifest or manifestSent then return nil end
    manifestSent = true
    return manifest
end

------------------------------------------------------------------------------------------------------------------
-- Parlour
------------------------------------------------------------------------------------------------------------------

local FAVORITES_KVP = 'favorites'
local COLLAPSED_KVP = 'panel_collapsed'

local function loadFavorites()
    local ok, data = pcall(json.decode, GetResourceKvpString(FAVORITES_KVP) or '')
    return ok and type(data) == 'table' and data or {}
end

--- Builds the tattoos of each zone the player's model can wear, in catalogue order: { key, price, new }.
local function buildZones(gender)
    local itemsByZone = {}
    for _, zone in ipairs(Config.Zones) do itemsByZone[zone.key] = {} end
    for _, tattoo in ipairs(TattooList) do
        local zoneItems = itemsByZone[tattoo.z]
        if zoneItems and (tattoo.g == 'both' or tattoo.g == gender) then
            zoneItems[#zoneItems + 1] = { k = keyOf(tattoo), p = Config.GetPrice(tattoo) }
        end
    end
    -- New tattoos: card numbers within the zone, single or 'from-to'.
    for zone, entries in pairs(Config.NewTattoos[gender] or {}) do
        local zoneItems = itemsByZone[zone]
        for _, entry in ipairs(zoneItems and entries or {}) do
            local rangeStart, rangeEnd = tostring(entry):match('^(%d+)%s*%-%s*(%d+)$')
            for cardNumber = tonumber(rangeStart) or tonumber(entry) or 1, tonumber(rangeEnd) or tonumber(entry) or 0 do
                if zoneItems[cardNumber] then zoneItems[cardNumber].new = true end
            end
        end
    end
    local zones = {}
    for _, zone in ipairs(Config.Zones) do
        zones[#zones + 1] = { key = zone.key, icon = zone.icon, cam = zone.cam, label = L('zone_' .. zone.key), items = itemsByZone[zone.key] }
    end
    return zones
end

local function ownedKeys()
    local list = {}
    for _, tattoo in ipairs(owned) do list[#list + 1] = keyOf(tattoo) end
    return list
end

local function faceZone(zone)
    local ped = PlayerPedId()
    SetEntityHeading(ped, origin.camHeading + (zone and zone.turn or 0))
end

-- /skin mode: this editor opened free of charge, with tabs to the other editors.
local skinMode, skinNext, skinHand = false, nil, nil
local function skinTabs()
    if GetResourceState('mev_skin') ~= 'started' then return {} end
    local ok, tabs = pcall(function() return exports.mev_skin:Tabs() end)
    return ok and tabs or {}
end

local function openShop(label)
    if shopOpen then return end
    local ped = PlayerPedId()
    shopOpen = true
    if not skinActive then trying, removing = {}, {} end

    origin = { coords = GetEntityCoords(ped), heading = GetEntityHeading(ped) }
    origin.camHeading = origin.heading
    if skinHand and skinHand.origin then
        origin = { coords = skinHand.origin.coords, heading = skinHand.origin.heading, camHeading = skinHand.origin.camHeading or skinHand.origin.heading }
    else
        ClearPedTasksImmediately(ped)
    end
    setPassive(ped, true)
    holdStill(ped, true)
    savedClothes = nil
    undress(ped)
    refreshPed()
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
        focusCamera('torso')
    else
        focusCamera('torso')
    end
    skinHand = nil

    SetNuiFocus(true, true)
    SendNUIMessage({
        action = 'open',
        shop = label,
        currency = Config.Currency,
        images = Config.Images,
        files = takeManifest(),
        imageBase = imageBase,
        newColor = Config.NewTattoos.color,
        removalPrice = Config.RemovalPrice,
        favorites = loadFavorites(),
        collapsed = GetResourceKvpInt(COLLAPSED_KVP) == 1,
        panelWidth = GetResourceKvpInt('panel_width'),
        texts = GetLocale(),
        skin = skinMode and { active = 'tattoo', tabs = skinTabs(), save = 'Enregistrer' } or nil,
        zones = buildZones(getGender(ped)),
        owned = ownedKeys(),
        pending = skinActive and { trying = trying, removing = (function() local keys = {} for k in pairs(removing) do keys[#keys + 1] = k end return keys end)() } or nil,
    })
    DisplayRadar(false)
end

local function closeShop()
    if not shopOpen then return end
    local ped = PlayerPedId()
    shopOpen = false
    if not skinActive then trying, removing = {}, {} end
    if armsUp then stopArms(ped) end
    armsUp = false
    redress(ped)
    savedClothes = nil
    refreshPed()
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
end

RegisterNUICallback('toggle', function(data, cb)
    if not shopOpen then return cb({}) end
    local key = tostring(data.key or '')
    if not byKey[key] then return cb({}) end
    local isOwned = false
    for _, ownedTattoo in ipairs(owned) do if keyOf(ownedTattoo) == key then isOwned = true break end end

    if isOwned then
        removing[key] = (not removing[key]) or nil
    else
        local tryingIndex = nil
        for i, k in ipairs(trying) do if k == key then tryingIndex = i break end end
        if tryingIndex then table.remove(trying, tryingIndex) else trying[#trying + 1] = key end
    end
    refreshPed()
    local removingKeys = {}
    for k in pairs(removing) do removingKeys[#removingKeys + 1] = k end
    cb({ trying = trying, removing = removingKeys })
end)

RegisterNUICallback('resetAll', function(_, cb)
    trying, removing = {}, {}
    refreshPed()
    cb({ trying = {}, removing = {} })
end)

RegisterNUICallback('focus', function(data, cb)
    local zone = zonesByKey[data.key]
    if zone and shopOpen then
        focusCamera(zone.cam)
        faceZone(zone)
    end
    cb('ok')
end)

RegisterNUICallback('view', function(data, cb)
    if shopOpen and CamPresets[data.preset] then focusCamera(data.preset) end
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

RegisterNUICallback('arms', function(data, cb)
    if not shopOpen then return cb({ on = false }) end
    armsUp = data.on == true
    local ped = PlayerPedId()
    if armsUp then playArms(ped) else stopArms(ped) end
    cb({ on = armsUp })
end)

RegisterNUICallback('clothes', function(_, cb)
    if not shopOpen then return cb({ dressed = dressed }) end
    local ped = PlayerPedId()
    if dressed then undress(ped) else redress(ped) end
    cb({ dressed = dressed })
end)

RegisterNUICallback('camera', function(data, cb)
    if shopOpen then
        local preset = CamPresets[camState.preset] or CamPresets.torso
        local extra = camState.extraZ + (tonumber(data.dy) or 0) * 0.004
        camState.extraZ = math.max(CAM_Z_MIN - preset.z, math.min(CAM_Z_MAX - preset.z, extra))
        local zoom = camState.zoom * (1.0 + (tonumber(data.zoom) or 0) * 0.1)
        camState.zoom = math.max(ZOOM_MIN, math.min(ZOOM_MAX, zoom))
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
    closeShop()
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
    local remove = {}
    for k in pairs(removing) do remove[#remove + 1] = k end
    TriggerServerEvent('mev_tattoo:buy', trying, remove)
    cb('ok')
end)

RegisterNetEvent('mev_tattoo:buyResult', function(success, total, list)
    if success then
        if type(list) == 'table' then owned = list end
        if not shopOpen then refreshPed() end
        closeShop()
        if total > 0 then notify(L('purchase_done', { amount = total .. Config.Currency })) end
    else
        SendNUIMessage({ action = 'error', message = L('not_enough_money') })
    end
end)

RegisterNetEvent('mev_tattoo:notify', function(msg) notify(msg) end)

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
        local vertex, previousVertex = points[i], points[j]
        if (vertex.y > y) ~= (previousVertex.y > y) and x < (previousVertex.x - vertex.x) * (y - vertex.y) / (previousVertex.y - vertex.y) + vertex.x then
            inside = not inside
        end
        j = i
    end
    return inside
end

local function insideShop(shop, pos, dist)
    local area = shop.zone
    if not area then return dist < Config.InteractDistance end
    if area.radius then return dist < area.radius end
    if pos.z < (area.minZ or -1000.0) or pos.z > (area.maxZ or 1000.0) then return false end
    return pointInPolygon(pos.x, pos.y, area.points)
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

-- Tattoos tried during a /skin session stay on the player between editors until the session ends.
exports('SkinSnapshot', function()
    skinActive = true
    trying, removing = {}, {}
    return true
end)

exports('SkinRestore', function()
    skinActive = false
    trying, removing = {}, {}
    refreshPed()
end)

exports('SkinCommit', function()
    local remove = {}
    for k in pairs(removing) do remove[#remove + 1] = k end
    TriggerServerEvent('mev_tattoo:buy', trying, remove, true)
end)

-- Character reset: every tattoo off (owned ones are removed when the player saves).
exports('SkinResetAll', function()
    trying, removing = {}, {}
    for _, tattoo in ipairs(owned) do removing[keyOf(tattoo)] = true end
    refreshPed()
end)

RegisterNUICallback('resetCharacter', function(_, cb)
    if shopOpen and skinMode then SkinResetCharacter() end
    local removingKeys = {}
    for k in pairs(removing) do removingKeys[#removingKeys + 1] = k end
    cb({ trying = trying, removing = removingKeys })
end)

exports('SkinEnd', function()
    skinActive = false
    trying, removing = {}, {}
end)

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
