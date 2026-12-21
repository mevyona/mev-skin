-- Face editor of the character creator (/skin): heritage, face features and appearance details.
-- Exposes the same session interface as the shop editors: OpenSkin, SkinSnapshot, SkinRestore, SkinCommit.

Face = {}

-- Every head can be picked as mother or father: women's heads are listed first for mothers, men's first for fathers.
local WOMEN = { 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 45 }
local MEN = { 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 42, 43, 44 }
local function joinLists(first, second)
    local merged = {}
    for _, item in ipairs(first) do merged[#merged + 1] = item end
    for _, item in ipairs(second) do merged[#merged + 1] = item end
    return merged
end
local MOTHERS = joinLists(WOMEN, MEN)

-- Choices highlighted as new, by card number: mothers / fathers = card in that list, eyes = position in the list
-- (1-32), overlays = card of each detail.
local NEW_ITEMS = {
    color = '#3fd4c4',
    -- Debug sample: one item of each list marked as new. Empty these lists in production.
    mothers = { 1 },
    fathers = { 1 },
    eyes = { 1 },
    overlays = { blemishes = { 1 }, ageing = { 1 }, complexion = { 1 }, sundamage = { 1 }, bodyblemishes = { 1 } },
}
local FATHERS = joinLists(MEN, WOMEN)

--- Converts NEW_ITEMS to the values the page compares: game head numbers per side, eye and overlay indices from 0.
local function newItemsForMenu()
    local function convertCards(cardList, convert)
        local converted = {}
        for _, card in ipairs(cardList or {}) do
            local value = convert(tonumber(card))
            if value then converted[#converted + 1] = value end
        end
        return converted
    end
    local menuItems = {
        color = NEW_ITEMS.color,
        mothers = convertCards(NEW_ITEMS.mothers, function(card) return MOTHERS[card] end),
        fathers = convertCards(NEW_ITEMS.fathers, function(card) return FATHERS[card] end),
        eyes = convertCards(NEW_ITEMS.eyes, function(card) return card - 1 end),
        overlays = {},
    }
    for key, cardList in pairs(NEW_ITEMS.overlays or {}) do menuItems.overlays[key] = convertCards(cardList, function(card) return card - 1 end) end
    return menuItems
end

-- Head overlays edited in the appearance tab (beard, eyebrows and make-up belong to the barber).
local OVERLAYS = {
    { key = 'blemishes',     index = 0,  photos = true },
    { key = 'ageing',        index = 3,  photos = true },
    { key = 'complexion',    index = 6,  photos = true },
    { key = 'sundamage',     index = 7,  photos = true },
    { key = 'bodyblemishes', index = 11, cam = 'torso', photos = true },
}

local CamPresets = {
    body  = { dist = 2.3,  z = 0.15 },
    face  = { dist = 0.6,  z = 0.64 },
    head  = { dist = 0.8,  z = 0.6 },
    torso = { dist = 1.25, z = 0.25 },
}

local savedFace = nil -- face saved on the server (nil = never created)
local savedIdentity = nil -- saved identity: firstname, lastname, dob (YYYY-MM-DD), sex ('m' / 'f'), nationality
local identity = nil -- identity edited in this session
local identityDirty = false
local pendingRelease = nil -- editor whose menu is hidden once this menu is drawn
local releasePrevious -- set with the 'shown' callback
local blendAtStart = nil -- head blend when /skin opened, restored on cancel
local modelAtStart = nil -- model when /skin opened, restored on cancel
local currentFace = nil -- face currently on the player
local faceDirty = false -- face changed during this session
local isOpen = false
local uiHanded = false -- menu kept on screen during a tab change
local section = 'heritage'
local cam, handedCam, origin = nil, nil, nil
local camState = { preset = 'face', extraZ = 0.0, zoom = 1.0 }

local function isFreemode(ped)
    local model = GetEntityModel(ped)
    return model == `mp_m_freemode_01` or model == `mp_f_freemode_01`
end

local function isFemale(ped)
    return GetEntityModel(ped) == `mp_f_freemode_01`
end

local faceAtStart = nil -- face when /skin opened: reference for the "current" badges and resets

local function deepCopy(source)
    if type(source) ~= 'table' then return source end
    local clone = {}
    for key, value in pairs(source) do clone[key] = deepCopy(value) end
    return clone
end

local function toFloat(value, default) return (tonumber(value) or default) + 0.0 end

------------------------------------------------------------------------------------------------------------------
-- Reading and applying
------------------------------------------------------------------------------------------------------------------

--- Returns the head blend the ped really has (GET_PED_HEAD_BLEND_DATA), or nil.
local function readBlend(ped)
    local buffer = string.rep('\0', 80)
    local ok, shapeMother, shapeFather, shapeThird, skinMother, skinFather, skinThird, shapeMix, skinMix, thirdMix = pcall(function()
        Citizen.InvokeNative(0x2746BD9D88C5C5D0, ped, buffer, Citizen.ReturnResultAnyway())
        return string.unpack('<i4xxxxi4xxxxi4xxxxi4xxxxi4xxxxi4xxxxfxxxxfxxxxfxxxx', buffer)
    end)
    if not ok or not shapeMother or shapeMother < 0 or shapeMother > 45 then return nil end
    return { shapeMother, shapeFather, shapeThird, skinMother, skinFather, skinThird, shapeMix, skinMix, thirdMix }
end

--- Returns the player's face: the saved one, or the head the ped wears.
--- readFromPed = true: always read the ped (the face may have changed since it was saved).
local function readFace(ped, readFromPed)
    local headBlend = readBlend(ped)
    -- Face never created: the ped's parents with resemblance and skin tone halfway.
    local face = (not (readFromPed and headBlend) and savedFace and deepCopy(savedFace)) or (headBlend and {
        mother = headBlend[1], father = headBlend[2], skinMother = headBlend[4], skinFather = headBlend[5],
        shape = savedFace and math.max(0.0, math.min(1.0, headBlend[7] + 0.0)) or 0.5,
        skin = savedFace and math.max(0.0, math.min(1.0, headBlend[8] + 0.0)) or 0.5,
    }) or {
        mother = 21, father = isFemale(ped) and 0 or 4, shape = 0.5, skin = 0.5,
    }
    -- Faces saved without skin parents use the face parents.
    face.skinMother = face.skinMother or face.mother
    face.skinFather = face.skinFather or face.father
    face.features = face.features or {}
    for i = 0, 19 do
        if face.features[i + 1] == nil then
            local ok, value = pcall(GetPedFaceFeature, ped, i)
            face.features[i + 1] = ok and tonumber(value) or 0.0
        end
    end
    if face.eyes == nil then
        local ok, value = pcall(GetPedEyeColor, ped)
        face.eyes = ok and tonumber(value) or 0
    end
    -- An eye colour that was never set reads outside 0-31; the game then shows colour 0.
    face.eyes = math.floor(tonumber(face.eyes) or 0)
    if face.eyes < 0 or face.eyes > 31 then face.eyes = 0 end
    face.ov = face.ov or {}
    for _, overlayDef in ipairs(OVERLAYS) do
        if not face.ov[overlayDef.key] then
            local ok, value, _, colour, _, opacity = GetPedHeadOverlayData(ped, overlayDef.index)
            face.ov[overlayDef.key] = { v = ok and value or 255, o = ok and opacity or 1.0, c = ok and colour or 0 }
        end
    end
    return face
end

-- Re-blending the head while a blend is still being built tears the head mesh. A full blend is therefore only
-- run when the parents change, never twice at once; resemblance and skin sliders only update the existing mix.
local blend = { busy = false, pending = nil, parents = nil, after = nil }

local function blendKey(face) return face.mother .. ':' .. face.father .. ':' .. face.skinMother .. ':' .. face.skinFather end

-- Same head as mother and father: nothing to mix (mixing a head with itself is unsafe).
local function mixOf(face, key)
    if key == 'shape' and face.mother == face.father then return 0.0 end
    if key == 'skin' and face.skinMother == face.skinFather then return 0.0 end
    return toFloat(face[key], 0.5)
end

local function runBlend(ped)
    if blend.busy then return end
    blend.busy = true
    CreateThread(function()
        while blend.pending do
            local face = blend.pending
            blend.pending = nil
            if blend.parents ~= blendKey(face) then
                -- The third head has no weight but must differ from both parents, otherwise the mesh tears.
                local function thirdOf(parentA, parentB)
                    local third = 0
                    while third == parentA or third == parentB do third = third + 1 end
                    return third
                end
                -- Face parents (shape) and skin parents are separate, as in the heritage menu.
                SetPedHeadBlendData(ped, face.mother, face.father, thirdOf(face.mother, face.father),
                    face.skinMother, face.skinFather, thirdOf(face.skinMother, face.skinFather), mixOf(face, 'shape'), mixOf(face, 'skin'), 0.0, false)
                blend.parents = blendKey(face)
                local deadline = GetGameTimer() + 1000
                while not HasPedHeadBlendFinished(ped) and GetGameTimer() < deadline do Wait(0) end
            else
                UpdatePedHeadBlendData(ped, mixOf(face, 'shape'), mixOf(face, 'skin'), 0.0)
                Wait(0)
            end
        end
        -- Changes made on top of the blend (features, eyes, overlays) wait until the blend is built.
        local after = blend.after
        blend.after = nil
        if after then after() end
        blend.busy = false
    end)
end

local function applyBlend(ped, face, force, after)
    if force then blend.parents = nil end
    if after then blend.after = after end
    blend.pending = { mother = face.mother, father = face.father, skinMother = face.skinMother or face.mother,
        skinFather = face.skinFather or face.father, shape = face.shape, skin = face.skin }
    runBlend(ped)
end

local function applyFace(ped, face, force, afterBlend)
    if not face or not isFreemode(ped) then return end
    local function applyDetails()
        for i = 0, 19 do SetPedFaceFeature(ped, i, toFloat(face.features and face.features[i + 1], 0)) end
        SetPedEyeColor(ped, math.floor(tonumber(face.eyes) or 0))
        for _, overlayDef in ipairs(OVERLAYS) do
            local overlay = face.ov and face.ov[overlayDef.key]
            if overlay then
                -- + 0.0: an integer opacity of 1 would be read as ~0 by the native.
                SetPedHeadOverlay(ped, overlayDef.index, math.floor(tonumber(overlay.v) or 255), toFloat(overlay.o, 1.0))
                if overlayDef.colour then SetPedHeadOverlayColor(ped, overlayDef.index, 1, math.floor(tonumber(overlay.c) or 0), math.floor(tonumber(overlay.c) or 0)) end
            end
        end
    end
    -- afterBlend: features and overlays are applied once the new blend is built (whole head change).
    applyBlend(ped, face, force ~= false, afterBlend and applyDetails or nil)
    if not afterBlend then applyDetails() end
end

-- Saved face sent by the server at start; applied at every spawn, before the barber look.
RegisterNetEvent('mev_skin:face', function(receivedFace)
    savedFace = type(receivedFace) == 'table' and receivedFace.mother and receivedFace or nil
    if savedFace and not isOpen then
        applyFace(PlayerPedId(), savedFace)
        if GetResourceState('mev_barber') == 'started' then pcall(function() exports.mev_barber:ReapplyLook() end) end
    end
end)

------------------------------------------------------------------------------------------------------------------
-- Sex (player model: mp_m_freemode_01 / mp_f_freemode_01)
------------------------------------------------------------------------------------------------------------------

local MODELS = { m = `mp_m_freemode_01`, f = `mp_f_freemode_01` }

--- Switches the player model to the given sex (no-op if already worn). Must run in a thread.
local function switchModel(sex)
    local model = MODELS[sex]
    if not model or GetEntityModel(PlayerPedId()) == model then return false end
    RequestModel(model)
    local limit = GetGameTimer() + 5000
    while not HasModelLoaded(model) and GetGameTimer() < limit do Wait(0) end
    if not HasModelLoaded(model) then return false end
    local heading = GetEntityHeading(PlayerPedId())
    SetPlayerModel(PlayerId(), model)
    SetModelAsNoLongerNeeded(model)
    local ped = PlayerPedId()
    SetPedDefaultComponentVariation(ped)
    SetEntityHeading(ped, heading)
    blend.parents = nil -- new ped: the next blend is a full one
    return true
end

--- Outside /skin: puts the saved sex, face and barber look on the player.
local function applySavedSex()
    if isOpen or not (savedIdentity and MODELS[savedIdentity.sex]) or not isFreemode(PlayerPedId()) then return end
    if switchModel(savedIdentity.sex) then
        if savedFace then applyFace(PlayerPedId(), savedFace, true) end
        -- New ped: reapply the hair, clothes and tattoos saved by the modules.
        pcall(function() exports.mev_barber:ReapplyLook() end)
        pcall(function() exports.mev_clothing:ReapplyOutfit() end)
        pcall(function() exports.mev_tattoo:ReapplyTattoos() end)
    end
end

RegisterNetEvent('mev_skin:identity', function(receivedIdentity)
    savedIdentity = type(receivedIdentity) == 'table' and receivedIdentity.firstname and receivedIdentity or nil
    CreateThread(applySavedSex)
end)

CreateThread(function()
    while not NetworkIsPlayerActive(PlayerId()) do Wait(500) end
    TriggerServerEvent('mev_skin:loadFace')
    TriggerServerEvent('mev_skin:loadIdentity')
end)

AddEventHandler('playerSpawned', function()
    SetTimeout(500, function()
        applySavedSex()
        if savedFace and not isOpen then applyFace(PlayerPedId(), savedFace) end
    end)
end)

exports('GetIdentity', function() return savedIdentity end)

exports('ReapplyFace', function() if savedFace then applyFace(PlayerPedId(), savedFace) end end)
exports('GetFace', function() return savedFace end)

------------------------------------------------------------------------------------------------------------------
-- Camera and player control
------------------------------------------------------------------------------------------------------------------

local function cameraPlacement()
    local presetDef = CamPresets[camState.preset] or CamPresets.face
    local headingRad = math.rad(origin.camHeading)
    local fwd = vector3(-math.sin(headingRad), math.cos(headingRad), 0.0)
    local target = origin.coords + vector3(0.0, 0.0, math.max(-0.95, math.min(0.75, presetDef.z + camState.extraZ)))
    return target + fwd * (presetDef.dist * camState.zoom), target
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

local function destroyCamera(handOver)
    if handOver then
        handedCam, cam = cam, nil
        return handedCam
    end
    RenderScriptCams(false, true, 400, true, false)
    if cam then DestroyCam(cam, false) end
    cam = nil
end

local passive = false
local ALLOWED_CONTROLS = { 245, 246, 249 }

local function setPassive(ped, enabled)
    if enabled and not passive then
        passive = { invincible = GetPlayerInvincible(PlayerId()) }
        SetEntityInvincible(ped, true)
        SetPlayerInvincible(PlayerId(), true)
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
                InvalidateIdleCam()
                Wait(0)
            end
        end)
    elseif not enabled and passive then
        local wasInvincible = passive.invincible
        passive = false
        SetLocalPlayerAsGhost(false)
        SetEntityInvincible(ped, wasInvincible)
        SetPlayerInvincible(PlayerId(), wasInvincible)
        SetPedCanHeadIk(ped, true)
    end
end

------------------------------------------------------------------------------------------------------------------
-- Editor
------------------------------------------------------------------------------------------------------------------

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

local function presetFor(sectionName, key)
    if sectionName == 'identity' then return 'body' end
    if sectionName == 'appearance' then
        for _, overlayDef in ipairs(OVERLAYS) do if overlayDef.key == key and overlayDef.cam then return overlayDef.cam end end
        return 'head'
    end
    return 'face'
end

local function palette()
    local list = {}
    for i = 0, GetNumHairColors() - 1 do
        local r, g, b = GetPedHairRgbColor(i)
        list[#list + 1] = { i = i, rgb = ('rgb(%d,%d,%d)'):format(r, g, b) }
    end
    return list
end

local function overlayList(ped)
    local list = {}
    for _, overlayDef in ipairs(OVERLAYS) do
        list[#list + 1] = { key = overlayDef.key, count = GetPedHeadOverlayNum(overlayDef.index), photos = overlayDef.photos or false, colour = overlayDef.colour or false }
    end
    return list
end

function Face.OpenSkin(_, handover, sectionName)
    if isOpen then return end
    local ped = PlayerPedId()
    if not isFreemode(ped) then
        TriggerEvent('chat:addMessage', { args = { 'Skin', 'Le visage ne se modifie que sur un personnage freemode.' } })
        return false
    end
    isOpen = true
    section = sectionName or 'heritage'
    currentFace = currentFace or readFace(ped)

    origin = { coords = GetEntityCoords(ped), heading = GetEntityHeading(ped) }
    origin.camHeading = origin.heading
    if handover and handover.origin then
        origin = { coords = handover.origin.coords, heading = handover.origin.heading, camHeading = handover.origin.camHeading or handover.origin.heading }
    else
        ClearPedTasksImmediately(ped)
    end
    setPassive(ped, true)
    FreezeEntityPosition(ped, true)

    if handover and handover.cam and DoesCamExist(handover.cam) then
        -- Copy of the previous editor's camera, so the view does not jump between tabs.
        local pos, rot = GetCamCoord(handover.cam), GetCamRot(handover.cam, 2)
        cam = CreateCamWithParams('DEFAULT_SCRIPTED_CAMERA', pos.x, pos.y, pos.z, rot.x, rot.y, rot.z, GetCamFov(handover.cam), false, 2)
        SetCamActive(cam, true)
        RenderScriptCams(true, false, 0, true, false)
        if handover.from then
            pendingRelease = handover.from
            SetTimeout(1500, function() if pendingRelease == handover.from then releasePrevious() end end) -- fallback if the page never answers
        end
        -- Then move smoothly to this tab's framing.
        focusCamera(presetFor(section))
    else
        focusCamera(presetFor(section))
    end

    SetNuiFocus(true, true)
    DisplayRadar(false)
    SendNUIMessage({
        action = 'open',
        section = section,
        female = isFemale(ped),
        mothers = MOTHERS,
        fathers = FATHERS,
        face = currentFace,
        start = faceAtStart or currentFace,
        newItems = newItemsForMenu(),
        overlays = overlayList(ped),
        colours = palette(),
        eyeCount = 32,
        moveKeys = getMoveKeys(),
        eyePhotos = true, -- iris pictures made with Mev Render
        identity = identity,
        nationalities = IDENTITY_NATIONALITIES,
        panelWidth = GetResourceKvpInt('panel_width'),
        skin = { active = 'face:' .. section, tabs = SkinTabs(), save = 'Enregistrer' },
    })
    return true
end

local function closeEditor(handOver)
    if not isOpen then return end
    isOpen = false
    local ped = PlayerPedId()
    setPassive(ped, false)
    FreezeEntityPosition(ped, false)
    local handover
    if handOver then
        handover = { cam = destroyCamera(true), origin = origin, from = GetCurrentResourceName() }
    else
        SetEntityHeading(ped, origin.heading)
        destroyCamera()
    end
    SetNuiFocus(false, false)
    -- Tab change: the menu stays on screen until the next editor shows its own (see SkinReleaseCam).
    if handOver then
        uiHanded = true
    else
        DisplayRadar(true)
        SendNUIMessage({ action = 'close' })
    end
    return handover
end

function Face.SkinSnapshot()
    faceDirty = false
    local ped = PlayerPedId()
    modelAtStart = GetEntityModel(ped)
    identity = savedIdentity and deepCopy(savedIdentity) or { firstname = '', lastname = '', dob = '', nationality = '' }
    identity.sex = isFemale(ped) and 'f' or 'm' -- the sex follows the worn model
    identityDirty = false
    -- Reference face: what the ped really wears when /skin opens, not the saved face.
    currentFace = readFace(ped, true)
    -- Nothing changes on the ped when /skin opens; the exact head blend is kept for cancel.
    blendAtStart = readBlend(ped)
    blend.parents = nil -- the first change rebuilds the head from the menu's parents
    local snapshot = deepCopy(currentFace)
    faceAtStart = deepCopy(currentFace)
    return snapshot
end

-- Character reset: default face (default parents, sliders centred, no details).
function Face.SkinResetDefault()
    local ped = PlayerPedId()
    local female = isFemale(ped)
    currentFace = {
        mother = 21, father = female and 0 or 4, skinMother = 21, skinFather = female and 0 or 4,
        shape = 0.5, skin = 0.5, eyes = 0, features = {}, ov = {},
    }
    for i = 1, 20 do currentFace.features[i] = 0.0 end
    for _, overlayDef in ipairs(OVERLAYS) do currentFace.ov[overlayDef.key] = { v = 255, o = 1.0, c = 0 } end
    faceDirty = true
    -- Only changed parents are re-blended; the rest waits for the blend.
    applyFace(ped, currentFace, false, true)
end

RegisterNUICallback('resetCharacter', function(_, cb)
    if isOpen then SkinResetCharacter() end
    cb({ face = currentFace })
end)

function Face.SkinRestore(_, snapshot)
    -- Sex changed: restore the old model first; the other editors then reapply their look on it.
    local changedModel = modelAtStart and GetEntityModel(PlayerPedId()) ~= modelAtStart
    if changedModel then switchModel(modelAtStart == MODELS.m and 'm' or 'f') end
    if (faceDirty or changedModel) and snapshot then
        local ped = PlayerPedId()
        applyFace(ped, snapshot, true)
        -- Restore the exact previous head blend, third head included.
        local startBlend = blendAtStart
        if startBlend then
            CreateThread(function()
                while blend.busy do Wait(0) end
                SetPedHeadBlendData(ped, startBlend[1], startBlend[2], startBlend[3], startBlend[4], startBlend[5], startBlend[6], startBlend[7] + 0.0, startBlend[8] + 0.0, startBlend[9] + 0.0, false)
                blend.parents = nil
            end)
        end
    end
    blendAtStart = nil
    currentFace, faceDirty, identity, identityDirty, modelAtStart = nil, false, nil, false, nil
end

function Face.SkinCommit()
    if faceDirty and currentFace then TriggerServerEvent('mev_skin:saveFace', currentFace) end
    if identityDirty and identity then TriggerServerEvent('mev_skin:saveIdentity', identity) end
end

function Face.SkinEnd()
    if faceDirty and currentFace then savedFace = deepCopy(currentFace) end
    currentFace, faceDirty, identity, identityDirty, modelAtStart = nil, false, nil, false, nil
end

--- Returns the identity fields still empty (the menu asks for them before saving).
function Face.IdentityMissing()
    if not identity or not SkinAllows('face:identity') then return nil end
    for _, field in ipairs({ 'firstname', 'lastname', 'dob', 'nationality' }) do
        if not identity[field] or identity[field] == '' then return field end
    end
    return nil
end

function Face.SkinReleaseCam(_, stopRender)
    if stopRender then RenderScriptCams(false, true, 400, true, false) end
    if handedCam then DestroyCam(handedCam, false) end
    handedCam = nil
    -- The menu was kept on screen while the next editor opened: hide it now.
    if uiHanded then
        uiHanded = false
        if not isOpen then SendNUIMessage({ action = 'close', fade = not stopRender }) end
    end
    if stopRender then DisplayRadar(true) end
end

-- Values sent by the menu.
RegisterNUICallback('setFace', function(data, cb)
    cb('ok')
    if not isOpen or type(data) ~= 'table' then return end
    local face = currentFace
    if data.mother then face.mother = math.floor(tonumber(data.mother) or face.mother) end
    if data.father then face.father = math.floor(tonumber(data.father) or face.father) end
    if data.skinMother then face.skinMother = math.floor(tonumber(data.skinMother) or face.skinMother) end
    if data.skinFather then face.skinFather = math.floor(tonumber(data.skinFather) or face.skinFather) end
    if data.shape then face.shape = math.max(0.0, math.min(1.0, toFloat(data.shape, face.shape))) end
    if data.skin then face.skin = math.max(0.0, math.min(1.0, toFloat(data.skin, face.skin))) end
    if data.eyes then face.eyes = math.max(0, math.min(31, math.floor(tonumber(data.eyes) or 0))) end
    if type(data.features) == 'table' then
        for k, v in pairs(data.features) do
            local i = tonumber(k)
            if i and i >= 0 and i <= 19 then face.features[i + 1] = math.max(-1.0, math.min(1.0, toFloat(v, 0))) end
        end
    end
    if type(data.ov) == 'table' then
        for key, change in pairs(data.ov) do
            if face.ov[key] and type(change) == 'table' then
                if change.v ~= nil then face.ov[key].v = math.floor(tonumber(change.v) or 255) end
                if change.o ~= nil then face.ov[key].o = math.max(0.0, math.min(1.0, toFloat(change.o, 1))) end
                if change.c ~= nil then face.ov[key].c = math.floor(tonumber(change.c) or 0) end
            end
        end
    end
    faceDirty = true
    -- Keep the existing blend; only re-blend if the parents changed.
    applyFace(PlayerPedId(), face, false)
end)

-- Identity fields (validated again by the server on save). Changing the sex switches the model at once.
RegisterNUICallback('setIdentity', function(data, cb)
    if not isOpen or not identity or type(data) ~= 'table' then return cb({}) end
    for _, field in ipairs({ 'firstname', 'lastname', 'dob', 'nationality' }) do
        if type(data[field]) == 'string' and #data[field] <= 64 then identity[field] = data[field]; identityDirty = true end
    end
    if data.sex == 'm' or data.sex == 'f' then
        identity.sex = data.sex
        identityDirty = true
        CreateThread(function()
            if switchModel(data.sex) then
                local ped = PlayerPedId()
                FreezeEntityPosition(ped, true)
                SetEntityInvincible(ped, true)
                faceDirty = true
                applyFace(ped, currentFace, true)
            end
            cb({ female = isFemale(PlayerPedId()), overlays = overlayList(PlayerPedId()) })
        end)
        return
    end
    cb({ female = isFemale(PlayerPedId()) })
end)

-- Appearance code: the page encodes and decodes it (nothing is stored); these callbacks only read and apply values.
local BARBER_OVERLAYS = { { key = 'beard', index = 1 }, { key = 'brows', index = 2 }, { key = 'makeup', index = 4 }, { key = 'blush', index = 5 }, { key = 'lipstick', index = 8 } }

RegisterNUICallback('getCode', function(_, cb)
    local look = nil
    if GetResourceState('mev_barber') == 'started' then pcall(function() look = exports.mev_barber:CurrentLook() end) end
    cb({ face = currentFace, barber = look, female = isFemale(PlayerPedId()) })
end)

RegisterNUICallback('applyCode', function(data, cb)
    if not isOpen or type(data) ~= 'table' or type(data.face) ~= 'table' then return cb({ ok = false }) end
    local ped, codeFace = PlayerPedId(), data.face
    local function clampInt(value, minValue, maxValue, default) value = math.floor(tonumber(value) or default) return math.max(minValue, math.min(maxValue, value)) end
    local face = currentFace
    face.mother, face.father = clampInt(codeFace.mother, 0, 45, face.mother), clampInt(codeFace.father, 0, 45, face.father)
    face.skinMother, face.skinFather = clampInt(codeFace.skinMother, 0, 45, face.mother), clampInt(codeFace.skinFather, 0, 45, face.father)
    face.shape = math.max(0.0, math.min(1.0, toFloat(codeFace.shape, 0.5)))
    face.skin = math.max(0.0, math.min(1.0, toFloat(codeFace.skin, 0.5)))
    face.eyes = clampInt(codeFace.eyes, 0, 31, 0)
    for i = 1, 20 do face.features[i] = math.max(-1.0, math.min(1.0, toFloat(type(codeFace.features) == 'table' and codeFace.features[i], 0))) end
    for _, overlayDef in ipairs(OVERLAYS) do
        local overlayCode = type(codeFace.ov) == 'table' and codeFace.ov[overlayDef.key]
        if type(overlayCode) == 'table' then
            local value = clampInt(overlayCode.v, 0, 255, 255)
            if value ~= 255 and value >= GetPedHeadOverlayNum(overlayDef.index) then value = 255 end
            face.ov[overlayDef.key] = { v = value, o = math.max(0.0, math.min(1.0, toFloat(overlayCode.o, 1))), c = clampInt(overlayCode.c, 0, 63, 0) }
        else
            face.ov[overlayDef.key] = { v = 255, o = 1.0, c = 0 }
        end
    end
    faceDirty = true
    applyFace(ped, face, true)
    -- Hair cut, hair colours, beard, eyebrows and make-up: applied on the ped, saved by the barber on save.
    local barberCode = data.barber
    if type(barberCode) == 'table' and GetResourceState('mev_barber') == 'started' then
        local look = {
            hair = clampInt(barberCode.hair, 0, math.max(0, GetNumberOfPedDrawableVariations(ped, 2) - 1), 0),
            color = clampInt(barberCode.color, 0, 63, 0), highlight = clampInt(barberCode.highlight, 0, 63, 0),
        }
        look.hairTex = clampInt(barberCode.hairTex, 0, math.max(0, GetNumberOfPedTextureVariations(ped, 2, look.hair) - 1), 0)
        for _, barberOverlay in ipairs(BARBER_OVERLAYS) do
            local value = clampInt(barberCode[barberOverlay.key], 0, 255, 255)
            if value ~= 255 and value >= GetPedHeadOverlayNum(barberOverlay.index) then value = 255 end
            look[barberOverlay.key] = value
            look[barberOverlay.key .. 'Opacity'] = math.max(0.0, math.min(1.0, toFloat(barberCode[barberOverlay.key .. 'Opacity'], 1)))
            look[barberOverlay.key .. 'Color'] = clampInt(barberCode[barberOverlay.key .. 'Color'], 0, 63, 0)
        end
        pcall(function() exports.mev_barber:SkinRestore(look) end)
    end
    cb({ ok = true, face = face })
end)

RegisterNUICallback('focus', function(data, cb)
    if isOpen then
        -- Steps cross the face tabs (heritage -> features -> appearance): keep the current tab in sync.
        if data.section == 'identity' or data.section == 'heritage' or data.section == 'features' or data.section == 'appearance' then section = data.section end
        local preset = presetFor(section, data.key)
        if preset ~= camState.preset then focusCamera(preset) end
    end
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

-- Character light (toolbar button), drawn locally only. The on/off state is a local player state shared by the
-- /skin editors.
local function faceLight() return LocalPlayer.state.mevFaceLight == true end
CreateThread(function()
    while true do
        -- In /skin the light is drawn here for the whole session, including tab changes; the shops draw it otherwise.
        if faceLight() and (isOpen or (SkinSessionActive and SkinSessionActive())) then
            -- Lights at a fixed distance from the player on the camera side: brightness does not change with zoom.
            local camCoords = GetFinalRenderedCamCoord()
            local pedCoords = GetEntityCoords(PlayerPedId())
            local dx, dy = camCoords.x - pedCoords.x, camCoords.y - pedCoords.y
            local distance = math.sqrt(dx * dx + dy * dy)
            if distance < 0.01 then dx, dy, distance = 0.0, 1.0, 1.0 end
            dx, dy = dx / distance, dy / distance
            DrawLightWithRange(pedCoords.x + dx * 1.5, pedCoords.y + dy * 1.5, pedCoords.z + 0.75, 255, 244, 230, 4.0, 2.2) -- face and chest
            DrawLightWithRange(pedCoords.x + dx * 1.8, pedCoords.y + dy * 1.8, pedCoords.z - 0.2, 255, 244, 230, 4.0, 1.8) -- body and legs
            Wait(0)
        else
            Wait(250)
        end
    end
end)
RegisterNUICallback('light', function(data, cb)
    if not (type(data) == 'table' and data.get) then LocalPlayer.state:set('mevFaceLight', not faceLight(), false) end
    cb({ on = faceLight() })
end)

RegisterNUICallback('recenter', function(_, cb)
    if isOpen then
        SetEntityHeading(PlayerPedId(), origin.camHeading)
        focusCamera(camState.preset)
    end
    cb('ok')
end)

RegisterNUICallback('camera', function(data, cb)
    if isOpen and cam then
        local presetDef = CamPresets[camState.preset] or CamPresets.face
        camState.extraZ = math.max(-0.95 - presetDef.z, math.min(0.75 - presetDef.z, camState.extraZ + (tonumber(data.dy) or 0) * 0.004))
        camState.zoom = math.max(0.45, math.min(1.8, camState.zoom * (1.0 + (tonumber(data.zoom) or 0) * 0.1)))
        local pos, target = cameraPlacement()
        SetCamCoord(cam, pos.x, pos.y, pos.z)
        PointCamAtCoord(cam, target.x, target.y, target.z)
    end
    cb('ok')
end)

RegisterNUICallback('rotate', function(data, cb)
    local ped = PlayerPedId()
    SetEntityHeading(ped, GetEntityHeading(ped) + (tonumber(data.amount) or 0))
    cb('ok')
end)

RegisterNUICallback('setPanelWidth', function(data, cb)
    local width = tonumber(data.width)
    if width then SetResourceKvpInt('panel_width', math.floor(width)) end
    cb('ok')
end)

-- Rail click (another tab) or save.
RegisterNUICallback('buy', function(data, cb)
    cb('ok')
    local nextEditor = type(data) == 'table' and data.hub or nil
    if nextEditor and nextEditor:sub(1, 5) == 'face:' then
        -- Another tab of this editor: nothing to close.
        section = nextEditor:sub(6)
        SendNUIMessage({ action = 'section', section = section, active = nextEditor })
        local preset = presetFor(section)
        if preset ~= camState.preset then focusCamera(preset) end
        return
    end
    if not nextEditor and Face.IdentityMissing() then
        SendNUIMessage({ action = 'identityMissing', field = Face.IdentityMissing() })
        return
    end
    local handover = closeEditor(nextEditor ~= nil)
    if nextEditor then
        TriggerEvent('mev_skin:switch', nextEditor, handover)
    else
        TriggerEvent('mev_skin:commit')
    end
end)

RegisterNUICallback('cancel', function(_, cb)
    cb('ok')
    closeEditor(false)
    TriggerEvent('mev_skin:cancel')
end)

AddEventHandler('onResourceStop', function(res)
    if res == GetCurrentResourceName() and isOpen then
        closeEditor(false)
    end
end)
