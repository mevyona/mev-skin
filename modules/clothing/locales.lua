Locales = {}

Locales.en = {
    blip = 'Clothing - {shop}',
    help_open = '~INPUT_CONTEXT~ Browse {shop}',
    purchase_done = 'Purchase complete: ~g~{amount}',
    not_enough_money = 'Not enough money.',
    outside_shop = 'You must be inside the shop to buy.',
    session_expired = '/skin session expired: the outfit was not saved.',
    item_unavailable = 'This item is not available.',

    shop_subtitle = 'Clothing store',
    search_placeholder = 'Item number…',
    favorites = 'Favorites',
    favorites_title = 'Show my favorites',
    new_only = 'New',
    new_title = 'Show only the new items',
    empty_new = 'No new item in this category.',
    empty = 'No items.',
    empty_search = 'No item with this number.',
    empty_favorites = 'No favorites in this category.',
    changed_none = 'No item changed',
    changed_one = '1 item changed',
    changed_many = '{n} items changed',
    reset_all = 'Reset all',
    cancel = 'Cancel',
    buy = 'Buy',
    cam_head = 'Head camera',
    cam_body = 'Body camera',
    cam_legs = 'Legs camera',
    cam_feet = 'Feet camera',
    recenter = 'Reset camera to front',
    raise_arms = 'Raise arms',
    invisible = 'Invisible',
    remove = 'Remove',
    removed = 'removed',
    variant = 'variant {n}',
    total = 'Total',
    reset_title = 'Reset everything?',
    reset_body_one = 'Your outfit goes back to how it was when you entered. The item you tried is removed from the cart.',
    reset_body_many = 'Your outfit goes back to how it was when you entered. The {n} items you tried are removed from the cart.',
    keep = 'Keep',
    reset = 'Reset',
    buy_title = 'Confirm purchase',
    back = 'Back',
    wardrobe = 'Wardrobe',
    new_item = 'New',
    collapse = 'Drag to resize, click to hide',
    pay = 'Pay {amount}',
    jump_selected = 'Back to the selected item',

    group_top = 'Top',
    group_down = 'Bottom',
    group_head = 'Head',
    group_acc = 'Accessories',
    group_other = 'Other',

    cat_tops = 'Tops',
    cat_undershirt = 'Undershirts',
    cat_arms = 'Arms / gloves',
    cat_legs = 'Pants',
    cat_shoes = 'Shoes',
    cat_hat = 'Hats',
    cat_glasses = 'Glasses',
    cat_mask = 'Masks',
    cat_ears = 'Ears',
    cat_chain = 'Accessories',
    cat_bags = 'Bags',
    cat_watch = 'Watches',
    cat_bracelet = 'Bracelets',
}

Locales.fr = {
    blip = 'Vêtements - {shop}',
    help_open = '~INPUT_CONTEXT~ Ouvrir {shop}',
    purchase_done = 'Achat effectué : ~g~{amount}',
    not_enough_money = 'Fonds insuffisants.',
    outside_shop = 'Tu dois être dans la boutique pour acheter.',
    session_expired = 'Session /skin expirée : la tenue n\'a pas été enregistrée.',
    item_unavailable = 'Cet article n\'est pas disponible.',

    shop_subtitle = 'Magasin de vêtements',
    search_placeholder = "Numéro d'article…",
    favorites = 'Favoris',
    favorites_title = 'Afficher mes favoris',
    new_only = 'Nouveautés',
    new_title = 'Afficher seulement les nouveaux articles',
    empty_new = 'Aucune nouveauté dans cette catégorie.',
    empty = 'Aucun article.',
    empty_search = 'Aucun article avec ce numéro.',
    empty_favorites = 'Aucun favori dans cette catégorie.',
    changed_none = 'Aucun article modifié',
    changed_one = '1 article modifié',
    changed_many = '{n} articles modifiés',
    reset_all = 'Tout réinitialiser',
    cancel = 'Annuler',
    buy = 'Acheter',
    cam_head = 'Caméra tête',
    cam_body = 'Caméra corps',
    cam_legs = 'Caméra jambes',
    cam_feet = 'Caméra pieds',
    recenter = 'Remettre la caméra devant',
    raise_arms = 'Lever les bras',
    invisible = 'Invisible',
    remove = 'Retirer',
    removed = 'retiré',
    variant = 'variante {n}',
    total = 'Total',
    reset_title = 'Tout réinitialiser ?',
    reset_body_one = "Ta tenue revient comme à l'entrée du magasin. L'article essayé est retiré du panier.",
    reset_body_many = "Ta tenue revient comme à l'entrée du magasin. Les {n} articles essayés sont retirés du panier.",
    keep = 'Garder',
    reset = 'Réinitialiser',
    buy_title = "Confirmer l'achat",
    back = 'Retour',
    wardrobe = 'Garde-robe',
    new_item = 'Nouveau',
    collapse = 'Glisser pour agrandir ou réduire, cliquer pour masquer',
    pay = 'Payer {amount}',
    jump_selected = 'Revenir à l\'article sélectionné',

    group_top = 'Haut',
    group_down = 'Bas',
    group_head = 'Tête',
    group_acc = 'Accessoires',
    group_other = 'Autres',

    cat_tops = 'Hauts',
    cat_undershirt = 'T-shirts',
    cat_arms = 'Bras / gants',
    cat_legs = 'Pantalons',
    cat_shoes = 'Chaussures',
    cat_hat = 'Chapeaux',
    cat_glasses = 'Lunettes',
    cat_mask = 'Masques',
    cat_ears = 'Oreilles',
    cat_chain = 'Accessoires',
    cat_bags = 'Sacs',
    cat_watch = 'Montres',
    cat_bracelet = 'Bracelets',
}

local GAME_LANGUAGES = { [1] = 'fr' }

--- Returns the active locale table: Config.Locale if set, otherwise the game language, falling back to English.
function GetLocale()
    local lang = Config.Locale
    if not lang or lang == 'auto' then
        lang = IsDuplicityVersion() and 'en' or (GAME_LANGUAGES[GetCurrentLanguage()] or 'en')
    end
    return Locales[lang] or Locales.en
end

--- Translates a key, replacing {name} placeholders with values from vars.
function L(key, vars)
    local text = GetLocale()[key] or Locales.en[key] or key
    if vars then
        text = text:gsub('{(%w+)}', function(k) return vars[k] ~= nil and tostring(vars[k]) or '' end)
    end
    return text
end
