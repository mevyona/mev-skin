Locales = {}

Locales.fr = {
    blip = 'Coiffeur - {shop}',
    help_open = '~INPUT_CONTEXT~ Ouvrir {shop}',
    purchase_done = 'Achat effectué : ~g~{amount}',
    not_enough_money = 'Fonds insuffisants.',
    outside_shop = 'Tu dois être dans la boutique pour acheter.',
    session_expired = 'Session /skin expirée : la coiffure n\'a pas été enregistrée.',

    shop_subtitle = 'Salon de coiffure',
    search_placeholder = 'Rechercher un numéro…',
    favorites = 'Favoris',
    favorites_title = 'Afficher mes favoris',
    new_item = 'Nouveau',
    new_only = 'Nouveautés',
    new_title = 'Afficher seulement les nouveautés',
    empty_new = 'Aucune nouveauté ici.',
    empty = 'Rien ici.',
    empty_search = 'Aucune coupe avec ce numéro.',
    empty_favorites = 'Aucun favori ici.',
    changed_none = 'Aucun changement',
    changed_one = '1 changement',
    changed_many = '{n} changements',
    reset_all = 'Tout annuler',
    cancel = 'Quitter',
    buy = 'Valider',
    recenter = 'Remettre de face',
    total = 'Total',
    reset_title = 'Tout annuler ?',
    reset_body = 'Tu retrouves la coiffure que tu avais en entrant.',
    keep = 'Garder',
    reset = 'Annuler',
    buy_title = 'Confirmer',
    back = 'Retour',
    pay = 'Payer {amount}',
    jump_selected = 'Revenir à l\'article sélectionné',
    collapse = 'Glisser pour agrandir ou réduire, cliquer pour masquer',
    current = 'Actuel',
    none = 'Aucune',
    shaved = 'Rasé',
    count_items = '{n} choix',
    count_colors = '{n} couleurs',

    cat_hair = 'Coupe',
    cat_color = 'Couleur',
    cat_beard = 'Barbe',
    cat_brows = 'Sourcils',
    cat_chesthair = 'Poils du torse',
    cat_moles = 'Grains de beauté',
    cat_makeup = 'Maquillage',
    cat_blush = 'Blush',
    cat_lipstick = 'Lèvres',

    color_main = 'Couleur des cheveux',
    color_highlight = 'Reflets',
    color_beard = 'Couleur de la barbe',
    color_brows = 'Couleur des sourcils',
    color_chesthair = 'Couleur des poils',
    color_blush = 'Couleur du blush',
    color_lipstick = 'Couleur du rouge à lèvres',
    opacity = 'Densité',
    settings = 'Réglages',
    settings_none = 'Rien à régler ici.',
    none_overlay = 'Aucun',
}

function GetLocale()
    return Locales[Config.Locale] or Locales.fr
end

--- Translates a key, replacing {name} placeholders with values from vars.
function L(key, vars)
    local text = GetLocale()[key] or key
    if vars then
        text = text:gsub('{(%w+)}', function(k) return vars[k] ~= nil and tostring(vars[k]) or '' end)
    end
    return text
end
