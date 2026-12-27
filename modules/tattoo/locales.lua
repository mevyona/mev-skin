Locales = {}

Locales.fr = {
    blip = 'Tatoueur - {shop}',
    help_open = '~INPUT_CONTEXT~ Ouvrir {shop}',
    purchase_done = 'Achat effectué : ~g~{amount}',
    not_enough_money = 'Fonds insuffisants.',
    outside_shop = 'Tu dois être dans la boutique pour acheter.',
    session_expired = 'Session /skin expirée : les tatouages n\'ont pas été enregistrés.',

    shop_subtitle = 'Salon de tatouage',
    search_placeholder = 'N° du tatouage…',
    favorites = 'Favoris',
    favorites_title = 'Afficher mes favoris',
    new_only = 'Nouveautés',
    new_title = 'Afficher seulement les nouveaux tatouages',
    empty_new = 'Aucune nouveauté dans cette zone.',
    owned = 'Mes tatouages',
    owned_title = 'Afficher les tatouages que je possède',
    owned_badge = 'Possédé',
    to_remove = 'À retirer',
    empty = 'Aucun tatouage.',
    empty_search = 'Aucun tatouage avec ce numéro.',
    empty_favorites = 'Aucun favori dans cette zone.',
    empty_owned = "Tu n'as aucun tatouage dans cette zone.",
    changed_none = 'Aucun changement',
    changed_one = '1 changement',
    changed_many = '{n} changements',
    reset_all = 'Tout annuler',
    cancel = 'Quitter',
    buy = 'Valider',
    cam_head = 'Caméra tête',
    cam_body = 'Caméra torse',
    cam_legs = 'Caméra jambes',
    recenter = 'Remettre de face',
    raise_arms = 'Lever les bras',
    clothes = 'Remettre / enlever les vêtements',
    total = 'Total',
    reset_title = 'Tout annuler ?',
    reset_body = 'Les tatouages essayés sont enlevés et ceux que tu voulais retirer sont gardés.',
    keep = 'Garder',
    reset = 'Annuler',
    buy_title = 'Confirmer',
    back = 'Retour',
    pay = 'Payer {amount}',
    jump_selected = 'Revenir à l\'article sélectionné',
    line_add = '{zone} n°{n}',
    line_remove = 'Retrait {zone} n°{n}',
    new_item = 'Nouveau',
    collapse = 'Glisser pour agrandir ou réduire, cliquer pour masquer',

    zone_count = '{n} tatouages',

    zone_torso = 'Torse / dos',
    zone_head = 'Tête / cou',
    zone_left_arm = 'Bras gauche',
    zone_right_arm = 'Bras droit',
    zone_left_leg = 'Jambe gauche',
    zone_right_leg = 'Jambe droite',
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
