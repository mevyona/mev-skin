local shopOpen = false
local original = {}
local skinStart = nil -- /skin: clothes when the command was run (reference for the whole session)
local cam = nil
local origin = nil

local categoriesByKey = {}
for _, cat in ipairs(Config.Categories) do
    categoriesByKey[cat.key] = cat
end

local CamPresets = {
    head = { dist = 0.9, z = 0.65 },
    body = { dist = 1.9, z = 0.2 },
    legs = { dist = 1.6, z = -0.45 },
    feet = { dist = 1.2, z = -0.85 },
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

local function getItem(ped, cat)
    if cat.kind == 'prop' then
        return GetPedPropIndex(ped, cat.id), math.max(GetPedPropTextureIndex(ped, cat.id), 0)
    end
    return GetPedDrawableVariation(ped, cat.id), GetPedTextureVariation(ped, cat.id)
end

local function getMaxDrawable(ped, cat)
    if cat.kind == 'prop' then return GetNumberOfPedPropDrawableVariations(ped, cat.id) end
    return GetNumberOfPedDrawableVariations(ped, cat.id)
end

local function getMaxTexture(ped, cat, drawable)
    if drawable < 0 then return 1 end
    local textureCount = cat.kind == 'prop'
        and GetNumberOfPedPropTextureVariations(ped, cat.id, drawable)
        or GetNumberOfPedTextureVariations(ped, cat.id, drawable)
    if cat.kind ~= 'prop' then
        local valid = 0
        while valid < textureCount and IsPedComponentVariationValid(ped, cat.id, drawable, valid) do valid = valid + 1 end
        textureCount = valid
    end
    return math.max(textureCount, 1)
end

local function setItem(ped, cat, drawable, texture)
    if cat.kind == 'prop' then
        if drawable < 0 then
            ClearPedProp(ped, cat.id)
        else
            SetPedPropIndex(ped, cat.id, drawable, texture, true)
        end
    else
        SetPedComponentVariation(ped, cat.id, drawable, texture, 0)
    end
end

-- Saved outfit, per sex (an item number is a different piece on each model). Sent by the server at start and
-- reapplied whenever the player spawns.
local savedOutfit = {}

local function applyOutfit(ped)
    local list = savedOutfit[getGender(ped) or ''] or {}
    for _, cat in ipairs(Config.Categories) do
        local item = list[cat.key]
        if type(item) == 'table' and tonumber(item.drawable) and tonumber(item.texture) then
            setItem(ped, cat, math.floor(item.drawable), math.floor(item.texture))
        end
    end
end

RegisterNetEvent('mev_clothing:outfit', function(outfit)
    savedOutfit = type(outfit) == 'table' and outfit or {}
    if not shopOpen then applyOutfit(PlayerPedId()) end
end)

CreateThread(function()
    while not NetworkIsPlayerActive(PlayerId()) do Wait(500) end
    TriggerServerEvent('mev_clothing:load')
end)

AddEventHandler('playerSpawned', function()
    SetTimeout(1000, function()
        if not shopOpen then applyOutfit(PlayerPedId()) end
    end)
end)

-- Reapplies the saved outfit after the ped is rebuilt (e.g. sex change in /skin).
exports('ReapplyOutfit', function() applyOutfit(PlayerPedId()) end)
exports('GetOutfit', function() return savedOutfit end)

Clothing = {
    notify = notify,
    getGender = getGender,
    getItem = getItem,
    setItem = setItem,
    getMaxDrawable = getMaxDrawable,
    getMaxTexture = getMaxTexture,
    categoriesByKey = categoriesByKey,
}

local camState = { preset = 'body', extraZ = 0.0, zoom = 1.0 }
local CAM_Z_MIN, CAM_Z_MAX = -0.95, 0.75
local ZOOM_MIN, ZOOM_MAX = 0.45, 1.8

local function cameraPlacement()
    local camPreset = CamPresets[camState.preset] or CamPresets.body
    local dist = camPreset.dist * camState.zoom
    local z = math.max(CAM_Z_MIN, math.min(CAM_Z_MAX, camPreset.z + camState.extraZ))
    local heading = math.rad(origin.camHeading)
    local fwd = vector3(-math.sin(heading), math.cos(heading), 0.0)
    local camRight = vector3(-math.cos(heading), -math.sin(heading), 0.0)
    local shift = camRight * (dist * Config.CameraSideOffset)
    local target = origin.coords + vector3(0.0, 0.0, z) + shift
    return target + fwd * dist, target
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
        local previousCam = cam
        SetTimeout(450, function() DestroyCam(previousCam, false) end)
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

local function holdStill(ped)
    TaskClearLookAt(ped)
    SetPedCanHeadIk(ped, false)
    SetPedCanPlayAmbientAnims(ped, false)
    SetPedCanPlayAmbientBaseAnims(ped, false)
    SetPedCanPlayGestureAnims(ped, false)
end

local function releaseStill(ped)
    SetPedCanHeadIk(ped, true)
    SetPedCanPlayAmbientAnims(ped, true)
    SetPedCanPlayAmbientBaseAnims(ped, true)
    SetPedCanPlayGestureAnims(ped, true)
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

local clones = {}
local cloneCat = nil

local clonesMeasured = false

local function deleteClones()
    for _, clone in pairs(clones) do
        if DoesEntityExist(clone.ped) then DeletePed(clone.ped) end
    end
    clones = {}
    clonesMeasured = false
end

local groundZ, rootHeight, headOffset = 0.0, 1.0, 0.65

local function clonePosition(slot, cat)
    local heading = math.rad(origin.camHeading)
    local fwd = vector3(-math.sin(heading), math.cos(heading), 0.0)
    local camRight = vector3(-math.cos(heading), -math.sin(heading), 0.0)
    local position = origin.coords - fwd * (slot.back or 0.0) + camRight * slot.side
    local scale = Config.Clones.scale or 1.0
    local mode = Config.Clones.height and Config.Clones.height[cat.key]
    local z = origin.coords.z
    if mode == 'ground' then
        z = groundZ + rootHeight * scale
    elseif mode == 'head' then
        z = origin.coords.z + headOffset * (1.0 - scale)
    end
    return vector3(position.x, position.y, z)
end

local function applyCloneMatrix(clone)
    local scale = Config.Clones.scale or 1.0
    local heading = math.rad(origin.camHeading)
    local forward = vector3(-math.sin(heading), math.cos(heading), 0.0) * scale
    local right = vector3(math.cos(heading), math.sin(heading), 0.0) * scale
    local up = vector3(0.0, 0.0, scale)
    local position = clone.pos
    SetEntityMatrix(clone.ped, forward.x, forward.y, forward.z, right.x, right.y, right.z, up.x, up.y, up.z, position.x, position.y, position.z)
end

local function hideClones()
    for _, clone in pairs(clones) do
        if clone.visible and DoesEntityExist(clone.ped) then SetEntityVisible(clone.ped, false, false) end
        clone.visible = false
    end
end

local function spawnClone(ped)
    local clonePed = ClonePed(ped, false, false, true)
    SetEntityCollision(clonePed, false, false)
    SetEntityInvincible(clonePed, true)
    SetBlockingOfNonTemporaryEvents(clonePed, true)
    SetPedCanRagdoll(clonePed, false)
    FreezeEntityPosition(clonePed, true)
    stopArms(clonePed)
    return { ped = clonePed, visible = true }
end

--- Keeps one clone per configured slot for the whole visit: clones are only shown, hidden, moved or re-dressed,
--- never recreated, so their idle animation does not restart.
local function updateClones()
    local cfg = Config.Clones
    local ped = PlayerPedId()
    local cat = cloneCat
    if not shopOpen or not cfg or not cfg.enabled or not cat then return hideClones() end

    local drawable, texture = getItem(ped, cat)
    local maxTexture = getMaxTexture(ped, cat, drawable)
    if drawable < 0 or maxTexture < 2 or drawable == Config.GetRemoval(cat.key, getGender(ped)) then return hideClones() end

    if not clonesMeasured then
        clonesMeasured = true
        rootHeight = GetEntityHeightAboveGround(ped)
        if rootHeight <= 0.3 or rootHeight > 1.5 then rootHeight = 1.0 end
        groundZ = origin.coords.z - rootHeight
        headOffset = GetPedBoneCoords(ped, 31086, 0.0, 0.0, 0.0).z - GetEntityCoords(ped).z
        if headOffset < 0.3 or headOffset > 1.0 then headOffset = 0.65 end
    end

    for i, slot in ipairs(cfg.slots) do
        local cloneTexture = texture + slot.offset
        local clone = clones[i]
        if cloneTexture >= 0 and cloneTexture < maxTexture then
            if not clone or not DoesEntityExist(clone.ped) then
                clone = spawnClone(ped)
                clones[i] = clone
            elseif clone.syncedCat ~= cat.key then
                ClonePedToTarget(ped, clone.ped)
                clone.cat = nil
            end
            clone.syncedCat = cat.key

            local pos = clonePosition(slot, cat)
            if not clone.pos or #(clone.pos - pos) > 0.001 or clone.heading ~= origin.camHeading then
                clone.pos, clone.heading = pos, origin.camHeading
                SetEntityCoordsNoOffset(clone.ped, pos.x, pos.y, pos.z, false, false, false)
                SetEntityHeading(clone.ped, origin.camHeading)
            end
            applyCloneMatrix(clone)

            if clone.drawable ~= drawable or clone.texture ~= cloneTexture or clone.cat ~= cat.key then
                setItem(clone.ped, cat, drawable, cloneTexture)
                clone.drawable, clone.texture, clone.cat = drawable, cloneTexture, cat.key
            end
            if not clone.visible then
                SetEntityVisible(clone.ped, true, false)
                clone.visible = true
            end
        elseif clone then
            if clone.visible and DoesEntityExist(clone.ped) then SetEntityVisible(clone.ped, false, false) end
            clone.visible = false
        end
    end
end


CreateThread(function()
    while true do
        if shopOpen and next(clones) then
            for _, clone in pairs(clones) do
                if DoesEntityExist(clone.ped) then
                    applyCloneMatrix(clone)
                end
            end
            Wait(0)
        else
            Wait(250)
        end
    end
end)

local function cloneAt(x, y)
    local aspect = GetAspectRatio(false)
    for _, clone in pairs(clones) do
        if clone.visible and DoesEntityExist(clone.ped) then
            local scale = Config.Clones.scale or 1.0
            local feet = clone.pos - vector3(0.0, 0.0, rootHeight * scale)
            local head = clone.pos + vector3(0.0, 0.0, 0.9 * scale)
            local headVisible, headX, headY = GetScreenCoordFromWorldCoord(head.x, head.y, head.z)
            local feetVisible, feetX, feetY = GetScreenCoordFromWorldCoord(feet.x, feet.y, feet.z)
            if headVisible and feetVisible then
                local half = (feetY - headY) * 0.22 / aspect
                local centerX = (headX + feetX) / 2
                if y >= headY and y <= feetY and math.abs(x - centerX) <= half then return clone.texture end
            end
        end
    end
    return nil
end

local function buildCategories(ped)
    local gender = getGender(ped)
    local list = {}
    for _, cat in ipairs(Config.Categories) do
        local drawable, texture = getItem(ped, cat)
        local maxDrawable = getMaxDrawable(ped, cat)
        local prices, hidden = {}, {}
        for i = 0, maxDrawable - 1 do
            local valid = cat.kind == 'prop'
                and GetNumberOfPedPropTextureVariations(ped, cat.id, i) > 0
                or cat.kind ~= 'prop' and IsPedComponentVariationValid(ped, cat.id, i, 0)
            if (not valid or Config.IsBlacklisted(cat.key, i, gender)) and i ~= drawable then hidden[#hidden + 1] = i end
            local price = Config.GetPrice(cat.key, i, gender)
            if price ~= cat.price then prices[tostring(i)] = price end
        end
        list[#list + 1] = {
            key = cat.key, label = L('cat_' .. cat.key), icon = cat.icon, kind = cat.kind, noneDrawable = cat.noneDrawable, cam = cat.cam, part = cat.part,
            newItems = (function() local newList = {} for newDrawable in pairs(Config.GetNewItems(cat.key, gender)) do newList[#newList + 1] = newDrawable end return newList end)(),
            removeDrawable = Config.GetRemoval(cat.key, gender),
            price = cat.price, prices = prices, hidden = hidden,
            drawable = drawable, texture = texture,
            maxDrawable = maxDrawable, maxTexture = getMaxTexture(ped, cat, drawable),
        }
    end
    return list
end

local MoveControls = { up = 32, down = 33, left = 34, right = 35 }

local function getMoveKeys()
    local keys = {}
    for dir, control in pairs(MoveControls) do
        local button = GetControlInstructionalButton(0, control, true) or ''
        local letter = button:match('^t_(%w)$')
        keys[dir] = letter and letter:upper() or nil
    end
    return keys
end

local radarWasOn = false

local function localizedGroups()
    local groups = {}
    for i, group in ipairs(Config.CategoryGroups) do
        groups[i] = { key = group.key, icon = group.icon, categories = group.categories, label = L('group_' .. group.key) }
    end
    return groups
end

local FAVORITES_KVP = 'favorites'
local COLLAPSED_KVP = 'panel_collapsed'

local function loadFavorites()
    local ok, data = pcall(json.decode, GetResourceKvpString(FAVORITES_KVP) or '')
    return ok and type(data) == 'table' and data or {}
end

RegisterNUICallback('saveFavorites', function(data, cb)
    if type(data.favorites) == 'table' then
        SetResourceKvp(FAVORITES_KVP, json.encode(data.favorites))
    end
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

local manifest, manifestSent = nil, false
local imageBase = nil

RegisterNetEvent('mev_clothing:manifest', function(data, base)
    manifest = type(data) == 'table' and data or {}
    manifestSent = false
    if type(base) == 'string' and base ~= '' then
        imageBase = base
    else
        imageBase = ('http://%s/mev_skin/clothing/img/'):format(GetCurrentServerEndpoint() or '127.0.0.1:30120')
    end
end)

CreateThread(function()
    TriggerServerEvent('mev_clothing:manifest')
end)

--- Returns the picture manifest once per change, so the NUI only receives it when needed.
local function takeManifest()
    if not manifest then
        TriggerServerEvent('mev_clothing:manifest')
        local timeout = GetGameTimer() + 1500
        while not manifest and GetGameTimer() < timeout do Wait(0) end
    end
    if not manifest or manifestSent then return nil end
    manifestSent = true
    return manifest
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

    original = {}
    for _, cat in ipairs(Config.Categories) do
        local drawable, texture = getItem(ped, cat)
        -- In /skin the reference stays the clothes worn when the command was run.
        local startItem = skinMode and skinStart and skinStart[cat.key]
        original[cat.key] = startItem and { drawable = startItem.drawable, texture = startItem.texture } or { drawable = drawable, texture = texture }
    end

    origin = { coords = GetEntityCoords(ped), heading = GetEntityHeading(ped) }
    origin.camHeading = origin.heading
    if skinHand and skinHand.origin then
        origin = { coords = skinHand.origin.coords, heading = skinHand.origin.heading, camHeading = skinHand.origin.camHeading or skinHand.origin.heading }
    else
        ClearPedTasksImmediately(ped)
    end
    setPassive(ped, true)
    holdStill(ped)
    if skinHand and skinHand.cam and DoesCamExist(skinHand.cam) then
        -- Tab change: copy the previous camera at the same spot, so the view does not move and this script owns it.
        local handedOverCam = skinHand.cam
        local pos, rot = GetCamCoord(handedOverCam), GetCamRot(handedOverCam, 2)
        cam = CreateCamWithParams('DEFAULT_SCRIPTED_CAMERA', pos.x, pos.y, pos.z, rot.x, rot.y, rot.z, GetCamFov(handedOverCam), false, 2)
        SetCamActive(cam, true)
        RenderScriptCams(true, false, 0, true, false)
        local from = skinHand.from
        if from then
            pendingRelease = from
            SetTimeout(1500, function() if pendingRelease == from then releasePrevious() end end) -- fallback if the page never answers
        end
        -- Then move smoothly to this tab's framing.
        focusCamera('body')
    else
        focusCamera('body')
    end
    skinHand = nil

    SetNuiFocus(true, true)
    radarWasOn = not IsRadarHidden()
    DisplayRadar(false)
    SendNUIMessage({
        action = 'open',
        shop = label,
        currency = Config.Currency,
        images = Config.Images,
        files = takeManifest(),
        imageBase = imageBase,
        gender = getGender(ped),
        moveKeys = getMoveKeys(),
        groups = localizedGroups(),
        newColor = Config.NewItems.color,
        favorites = loadFavorites(),
        collapsed = GetResourceKvpInt(COLLAPSED_KVP) == 1,
        panelWidth = GetResourceKvpInt('panel_width'),
        texts = GetLocale(),
        skin = skinMode and { active = 'clothing', tabs = skinTabs(), save = 'Enregistrer' } or nil,
        categories = buildCategories(ped),
        original = original,
    })
end

local function closeShop(restore)
    if not shopOpen then return end
    local ped = PlayerPedId()

    if restore then
        for key, item in pairs(original) do
            setItem(ped, categoriesByKey[key], item.drawable, item.texture)
        end
    end

    deleteClones()
    cloneCat = nil
    if armsUp then stopArms(ped) end
    armsUp = false
    releaseStill(ped)
    setPassive(ped, false)

    local handOver = skinNext ~= nil
    if handOver then
        skinHand = { cam = destroyCamera(true), origin = origin, from = GetCurrentResourceName() }
    else
        SetEntityHeading(ped, origin.heading)
    end
    FreezeEntityPosition(ped, false)
    if not handOver then destroyCamera() end
    SetNuiFocus(false, false)
    -- Tab change: the menu stays on screen until the next editor shows its own (see SkinReleaseCam).
    if handOver then
        uiHanded = true
    else
        if radarWasOn then DisplayRadar(true) end
        SendNUIMessage({ action = 'close' })
    end
    shopOpen = false
end

RegisterNUICallback('change', function(data, cb)
    local cat = categoriesByKey[data.key]
    if not cat or not shopOpen then return cb({}) end
    local ped = PlayerPedId()

    local maxDrawable = getMaxDrawable(ped, cat)
    local minDrawable = cat.kind == 'prop' and -1 or 0
    local drawable = math.floor(tonumber(data.drawable) or 0)
    if drawable < minDrawable or drawable >= maxDrawable then return cb({}) end

    local maxTexture = getMaxTexture(ped, cat, drawable)
    local texture = math.floor(tonumber(data.texture) or 0)
    if texture < 0 or texture >= maxTexture then texture = 0 end

    setItem(ped, cat, drawable, texture)
    cloneCat = cat
    updateClones()
    cb({ drawable = drawable, texture = texture, maxTexture = maxTexture })
end)

RegisterNUICallback('reset', function(data, cb)
    local cat = categoriesByKey[data.key]
    local originalItem = original[data.key]
    if not cat or not originalItem then return cb({}) end
    local ped = PlayerPedId()
    setItem(ped, cat, originalItem.drawable, originalItem.texture)
    for _, clone in pairs(clones) do clone.syncedCat = nil end
    updateClones()
    cb({ drawable = originalItem.drawable, texture = originalItem.texture, maxTexture = getMaxTexture(ped, cat, originalItem.drawable) })
end)

RegisterNUICallback('resetAll', function(_, cb)
    if not shopOpen then return cb({}) end
    local ped = PlayerPedId()
    local list = {}
    for _, cat in ipairs(Config.Categories) do
        local originalItem = original[cat.key]
        setItem(ped, cat, originalItem.drawable, originalItem.texture)
        list[#list + 1] = { key = cat.key, drawable = originalItem.drawable, texture = originalItem.texture, maxTexture = getMaxTexture(ped, cat, originalItem.drawable) }
    end
    for _, clone in pairs(clones) do clone.syncedCat = nil end
    updateClones()
    cb({ categories = list })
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
        origin.camHeading = GetEntityHeading(PlayerPedId())
        focusCamera(camState.preset)
        updateClones()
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

RegisterNUICallback('pickClone', function(data, cb)
    if not shopOpen then return cb({}) end
    cb({ texture = cloneAt(tonumber(data.x) or -1, tonumber(data.y) or -1) })
end)

RegisterNUICallback('focus', function(data, cb)
    local cat = categoriesByKey[data.key]
    if cat and shopOpen then
        focusCamera(cat.cam)
        cloneCat = cat
        updateClones()
    end
    cb('ok')
end)

RegisterNUICallback('camera', function(data, cb)
    if shopOpen then
        local camPreset = CamPresets[camState.preset] or CamPresets.body
        local extra = camState.extraZ + (tonumber(data.dy) or 0) * 0.004
        camState.extraZ = math.max(CAM_Z_MIN - camPreset.z, math.min(CAM_Z_MAX - camPreset.z, extra))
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

-- /skin: leaving this editor never saves. A tab click keeps the changes and opens the next editor with the same
-- camera; saving commits every editor at once (client/main.lua); cancelling restores everything.
local function skinLeave(nextEditor)
    skinNext = nextEditor
    closeShop(false)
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
    closeShop(true)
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
    local ped = PlayerPedId()
    local changes = {}
    for _, cat in ipairs(Config.Categories) do
        local drawable, texture = getItem(ped, cat)
        local originalItem = original[cat.key]
        if drawable ~= originalItem.drawable or texture ~= originalItem.texture then
            changes[cat.key] = { drawable = drawable, texture = texture }
        end
    end
    TriggerServerEvent('mev_clothing:buy', changes)
    cb('ok')
end)

RegisterNetEvent('mev_clothing:buyResult', function(success, total)
    if success then
        closeShop(false)
        if total > 0 then
            notify(L('purchase_done', { amount = total .. Config.Currency }))
        end
    else
        SendNUIMessage({ action = 'error', message = L('not_enough_money') })
    end
end)

RegisterNetEvent('mev_clothing:notify', function(msg) notify(msg) end)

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

--- Returns true when the 2D point lies inside the polygon (even-odd rule).
local function pointInPolygon(x, y, points)
    local inside, j = false, #points
    for i = 1, #points do
        local current, previous = points[i], points[j]
        if (current.y > y) ~= (previous.y > y) and x < (previous.x - current.x) * (y - current.y) / (previous.y - current.y) + current.x then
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
    if resourceName == GetCurrentResourceName() and shopOpen then
        closeShop(true)
    end
end)

exports('OpenSkin', function(handover)
    if shopOpen then return end
    skinMode, skinNext, skinHand = true, nil, handover
    openShop('Création du personnage')
end)

exports('SkinSnapshot', function()
    local ped, snap = PlayerPedId(), {}
    for _, cat in ipairs(Config.Categories) do
        local drawable, texture = getItem(ped, cat)
        snap[cat.key] = { drawable = drawable, texture = texture }
    end
    skinStart = {}
    for k, v in pairs(snap) do skinStart[k] = { drawable = v.drawable, texture = v.texture } end
    return snap
end)

exports('SkinRestore', function(snap)
    if type(snap) ~= 'table' then return end
    local ped = PlayerPedId()
    for key, item in pairs(snap) do
        if categoriesByKey[key] then setItem(ped, categoriesByKey[key], item.drawable, item.texture) end
    end
end)

exports('SkinCommit', function(snap)
    local ped, changes = PlayerPedId(), {}
    for _, cat in ipairs(Config.Categories) do
        local drawable, texture = getItem(ped, cat)
        local snapItem = type(snap) == 'table' and snap[cat.key]
        if not snapItem or drawable ~= snapItem.drawable or texture ~= snapItem.texture then changes[cat.key] = { drawable = drawable, texture = texture } end
    end
    TriggerServerEvent('mev_clothing:buy', changes, true)
end)

-- Character reset: every category set to its empty piece, accessories removed.
exports('SkinResetAll', function()
    local ped = PlayerPedId()
    local gender = getGender(ped)
    for _, cat in ipairs(Config.Categories) do
        setItem(ped, cat, Config.GetRemoval(cat.key, gender) or 0, 0)
    end
end)

RegisterNUICallback('resetCharacter', function(_, cb)
    if not (shopOpen and skinMode) then return cb({}) end
    SkinResetCharacter()
    local ped, list = PlayerPedId(), {}
    for _, cat in ipairs(Config.Categories) do
        local drawable, texture = getItem(ped, cat)
        list[#list + 1] = { key = cat.key, drawable = drawable, texture = texture, maxTexture = getMaxTexture(ped, cat, drawable) }
    end
    for _, clone in pairs(clones) do clone.syncedCat = nil end
    updateClones()
    cb({ categories = list })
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
