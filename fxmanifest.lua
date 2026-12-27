fx_version 'cerulean'
game 'gta5'
lua54 'yes'

name 'mev_skin'
description 'Character creator (/skin) with barber, clothing and tattoo shops in a single menu'
author 'Mev'

-- The barber, clothing and tattoo shops run as modules of this resource (modules/<name>/, pages html/<name>/).
-- See shared/modules.lua.

shared_scripts {
    'shared/identity.lua',
    'shared/shop_zones.lua',
    'shared/modules.lua',
}

client_scripts {
    'client/face.lua',
    'client/modules.lua',
    'client/main.lua',
}

server_scripts {
    'server/main.lua',
    'server/modules.lua',
    'server/photos.js',
}

ui_page 'html/index.html'

files {
    -- Module code loaded by shared/modules.lua. Only the shared and client parts are sent to players.
    'modules/barber/config.lua',
    'modules/barber/locales.lua',
    'modules/barber/client.lua',
    'modules/clothing/config.lua',
    'modules/clothing/locales.lua',
    'modules/clothing/client.lua',
    'modules/tattoo/config.lua',
    'modules/tattoo/locales.lua',
    'modules/tattoo/data/tattoos.lua',
    'modules/tattoo/client.lua',

    'html/index.html',
    'html/shared/jump_selected.js',
    'html/shared/jump_selected.css',

    -- Character creator (/skin): identity, heritage, face and appearance.
    'html/face/index.html',
    'html/face/style.css',
    'html/face/app.js',
    'html/face/logo.png',
    'html/face/fonts/*.ttf',
    'html/face/icons/*.svg',
    'html/face/img/parents/*.webp',
    'html/face/img/eyes/*.webp',
    -- One entry per folder: FiveM does not accept wildcards in the folder part of a path.
    'html/face/img/male/ageing/*.webp',
    'html/face/img/male/blemishes/*.webp',
    'html/face/img/male/bodyblemishes/*.webp',
    'html/face/img/male/complexion/*.webp',
    'html/face/img/male/sundamage/*.webp',
    'html/face/img/female/ageing/*.webp',
    'html/face/img/female/blemishes/*.webp',
    'html/face/img/female/bodyblemishes/*.webp',
    'html/face/img/female/complexion/*.webp',
    'html/face/img/female/sundamage/*.webp',

    -- Shops. Their pictures (html/<shop>/img) are not listed: the server sends them on demand
    -- (server/photos.js and modules/<shop>/server/images.lua).
    'html/barber/index.html',
    'html/barber/style.css',
    'html/barber/app.js',
    'html/barber/logo.png',
    'html/barber/fonts/*.ttf',
    'html/clothing/index.html',
    'html/clothing/style.css',
    'html/clothing/app.js',
    'html/clothing/logo.png',
    'html/clothing/fonts/*.ttf',
    'html/tattoo/index.html',
    'html/tattoo/style.css',
    'html/tattoo/app.js',
    'html/tattoo/logo.png',
    'html/tattoo/fonts/*.ttf',
}
