# mev_skin

Créateur de personnage (`/skin`) et boutiques **coiffeur**, **vêtements** et **tatoueur**, réunis dans une seule ressource et un seul menu NUI.

- **/skin** : identité, hérédité, visage, apparence, coiffure, vêtements et tatouages, gratuit, avec un rail d'onglets à gauche pour passer d'un éditeur à l'autre sans clignotement.
- **Boutiques** : les mêmes éditeurs, payants, ouverts depuis des points ou des zones sur la carte.
- **Codes d'apparence et de tenue** : un code court contient tout le personnage ou toute la tenue. Il ne se stocke nulle part et se partage par copier-coller.
- **Images** : toutes produites avec **Mev Render** (`tools\MevRender`), servies par le serveur à la demande et mises en cache par chaque joueur.

---

## Sommaire

1. [Installation](#installation)
2. [Permissions](#permissions)
3. [La commande /skin](#la-commande-skin)
4. [Les boutiques](#les-boutiques)
5. [Nouveautés (badge « Nouveau »)](#nouveautés-badge--nouveau-)
6. [Codes d'apparence et de tenue](#codes-dapparence-et-de-tenue)
7. [Contrôles](#contrôles)
8. [Sauvegarde des données](#sauvegarde-des-données)
9. [Brancher un framework](#brancher-un-framework)
10. [Exports et événements](#exports-et-événements)
11. [Images avec Mev Render](#images-avec-mev-render)
12. [Structure du script](#structure-du-script)
13. [Dépannage](#dépannage)

---

## Installation

1. Place le dossier dans `resources/[mev]/mev_skin`.
2. Dans `server.cfg` :
   ```cfg
   ensure mev_skin
   ```
3. Donne `reborn.admin` aux admins (voir [Permissions](#permissions)).
4. Redémarre le serveur **et reconnecte-toi** : les fichiers NUI et les modèles streamés ne se rechargent pas pour un client déjà connecté.

Dépendances : aucune ressource n'est obligatoire.

---

## Permissions

`/skin` est **réservé aux admins** (ACE `reborn.admin`), avec ou sans arguments. Un joueur sans cette permission ne peut pas taper la commande, même avec des paramètres : il reçoit « Tu n'as pas la permission. ».

Les joueurs modifient leur apparence **dans les boutiques** (coiffeur, vêtements, tatoueur) : touche **E** dans la zone, et c'est payant.

```cfg
add_ace group.admin reborn.admin allow
```

> ⚠️ `add_ace builtin.everyone reborn.admin allow` sert **uniquement en développement**. Ne jamais le laisser en production.

D'autres façons d'ouvrir `/skin` :
- la console serveur, avec `skin <id>` ;
- une autre ressource serveur, avec `exports.mev_skin:Open(src, mode)`, par exemple pour la première création du personnage d'un nouveau joueur.

---

## La commande /skin

```
/skin [type] [id]
/skin [id] [type]
```

Au plus un type et un id, dans n'importe quel ordre. Sans id, la commande s'applique à soi-même.

| Type | Onglets ouverts |
|---|---|
| *(aucun)* | Tout sauf l'identité : hérédité, visage, apparence, coiffure, vêtements, tatouages. |
| `all` / `starter` | Tout, **identité comprise** (première création d'un nouveau joueur). |
| `face` | Hérédité, visage et apparence. |
| `barber` / `hair` | Coiffure seulement (même menu que chez le coiffeur). |
| `clothing` / `clothes` | Vêtements seulement. |
| `tattoo` / `tattoos` | Tatouages seulement. |

Exemples : `/skin`, `/skin 12`, `/skin all 12`, `/skin 12 tattoo`.

Quand la session n'a qu'un onglet, le rail est masqué et le menu ressemble à celui de la boutique.

### Fonctionnement d'une session

- Rien n'est modifié sur le personnage à l'ouverture. La référence (badge **Actuel**, boutons de réinitialisation) est ce que le joueur porte réellement au moment de la commande, pas ce qui est sauvegardé.
- **Enregistrer** sauvegarde tous les éditeurs d'un coup. C'est gratuit.
- **Quitter** ou **Échap** demande confirmation puis remet le personnage tel qu'il était avant `/skin`, modèle compris si le sexe a changé.
- **Réinitialiser le personnage** (bouton de la barre d'outils, visible seulement en `/skin`) : visage par défaut, sans coupe, maquillage, vêtements ni tatouages. L'identité est conservée et rien n'est sauvegardé avant **Enregistrer**.
- Chaque catégorie a aussi son propre bouton de réinitialisation, qui la remet à sa valeur d'ouverture.
- L'identité (prénom, nom, date de naissance, sexe, nationalité) doit être complète avant d'enregistrer une session `all`.
- Changer le sexe change le modèle (`mp_m_freemode_01` / `mp_f_freemode_01`).

### Sécurité

La gratuité est **décidée par le serveur** :
- seul le serveur ouvre une session, et il retient les onglets autorisés pour chaque joueur ;
- les modules n'acceptent un achat gratuit que si `exports.mev_skin:IsActive(src, part)` le confirme ;
- toutes les valeurs reçues sont filtrées et bornées côté serveur (visage, identité, look, tenue, tatouages du catalogue).

Durée de vie d'une session :
- **Enregistrer** : chaque éditeur enregistre une seule fois, puis le serveur retire son onglet de la session (`ConsumePart`). Le visage retire `face:heritage`, `face:features` et `face:appearance` ; l'identité retire `face:identity` ; coiffure, vêtements et tatouages retirent le leur. Un second envoi n'est donc plus gratuit, et il est refusé.
- La session se termine quand tous ses onglets sont consommés, quand le menu se ferme (enregistré ou annulé), quand le joueur se déconnecte, ou au plus tard **60 minutes** après l'ouverture (`SESSION_MAX_DURATION` dans `server/main.lua`). Une nouvelle session repart de zéro : l'ancienne minuterie ne la coupe pas.
- Si la session a expiré avant **Enregistrer**, rien n'est enregistré et le joueur reçoit « Session /skin expirée : … ». Il suffit de relancer `/skin`.
- Seuls les éditeurs des onglets de la session enregistrent : un `/skin face` ne touche pas à la coiffure, à la tenue ni aux tatouages.

La liste des nationalités acceptées se trouve dans `shared/identity.lua`.

---

## Les boutiques

Chaque module a sa config : `modules/<barber|clothing|tattoo>/config.lua`.

### Réglages communs

| Clé | Rôle |
|---|---|
| `Config.InteractKey` | Touche d'ouverture (38 = E). |
| `Config.InteractDistance` | Distance au point quand la boutique n'a pas de zone. |
| `Config.DrawDistance` | Distance d'affichage du marqueur. |
| `Config.Currency` | Symbole affiché avec les prix. |
| `Config.Locale` | `'fr'`, `'en'` ou `'auto'` (langue du jeu). |
| `Config.Blip` | Icône, couleur et taille du blip. |
| `Config.Images.cacheVersion` | À augmenter pour forcer les joueurs à retélécharger les images. |

### Emplacements et zones

```lua
Config.Shops = {
    { label = 'Binco', coords = vector3(427.64, -800.91, 29.49), zone = { radius = 4.0 } },
    { label = 'Binco', coords = vector3(72.3, -1399.1, 29.4) },  -- sans zone : point + InteractDistance
    { label = 'Mon shop', coords = vector3(x, y, z),
      zone = { points = { vector2(x1, y1), vector2(x2, y2), vector2(x3, y3) }, minZ = 28.0, maxZ = 33.0 } },
}
```

`coords` place le blip. La zone peut être :
- un cercle (`radius`) ;
- un polygone, que l'on dessine en jeu avec `/zone` de `reborn_admin`.

**Contrôle côté serveur** : un achat payant n'est accepté que si le joueur se trouve réellement dans une boutique du module (position du ped lue par le serveur). Le serveur applique les mêmes règles que le client (`radius`, polygone avec `minZ` / `maxZ`, ou `Config.InteractDistance` autour de `coords` sans zone), avec **2 m de tolérance** (`SHOP_ZONE_TOLERANCE` dans `shared/shop_zones.lua`). Hors zone, l'achat est refusé avec « Tu dois être dans la boutique pour acheter. » et le menu reste ouvert. Les enregistrements d'une session `/skin` ne sont pas concernés.

Les achats sont aussi refusés sur un personnage qui n'est pas un modèle freemode (`mp_m_freemode_01` / `mp_f_freemode_01`).

### Prix

| Module | Où régler les prix |
|---|---|
| **Coiffeur** | `Config.Categories` : un prix par catégorie modifiée (coupe, couleur, barbe, sourcils, maquillage…). `Config.HiddenHair` masque des coupes ; le serveur refuse aussi de les vendre (une coupe masquée déjà portée et sauvegardée peut être gardée). |
| **Vêtements** | `Config.Categories` donne le prix par défaut de chaque catégorie. `Config.PriceOverrides` fixe le prix d'un vêtement précis, par exemple `tops = { [120] = 500 }`. Les pièces « Retirer » sont gratuites (`Config.Removal`). `Config.Blacklist` interdit des vêtements (voir plus bas). |
| **Tatoueur** | `Config.Zones` donne le prix par zone du corps. `Config.PriceOverrides` fixe le prix d'un tatouage par son nom d'overlay. `Config.RemovalPrice` est le prix d'un retrait. |

Le prix est toujours calculé par le serveur, jamais à partir de données du client. Au coiffeur, il compare le look demandé au look **sauvegardé** ; si rien n'est encore sauvegardé, il le compare au look d'un personnage freemode neuf (coupe 0, couleurs 0, aucun overlay). Un joueur sans look sauvegardé paie donc toute catégorie qui diffère de ce look par défaut, même s'il la portait déjà en entrant.

### Vêtements interdits (`Config.Blacklist`)

Dans `modules/clothing/config.lua`, par sexe et par catégorie, avec le même format que `Config.NewItems` (numéros seuls ou plages `'de-à'`) :

```lua
Config.Blacklist = {
    male = { tops = { 55, '200-210' } },
    female = { mask = { 12 } },
}
```

- Les vêtements listés sont masqués dans le menu (boutique et `/skin`).
- Le serveur refuse tout achat ou enregistrement qui en contient un, avec « Cet article n'est pas disponible. », sauf si c'est la pièce déjà sauvegardée du joueur dans cette catégorie (il peut la garder).
- Vide par défaut.

Le serveur borne aussi chaque pièce : numéro entier de 0 à 4095 (-1 autorisé pour les accessoires, qui veut dire « retiré »), variante de 0 à 63. Une valeur hors limites fait refuser tout l'achat.

---

## Nouveautés (badge « Nouveau »)

Les éléments marqués s'affichent :
- avec un badge et une bordure de couleur ;
- dans le filtre **Nouveautés**, qui n'apparaît que si la catégorie courante en contient au moins un.

Partout, on indique le **numéro affiché sur la carte**, seul ou en plage `'de-à'`.

| Où | Fichier | Exemple |
|---|---|---|
| Vêtements | `modules/clothing/config.lua` → `Config.NewItems` | `female = { tops = { 655, '700-720' }, legs = { 230 } }` |
| Coiffeur | `modules/barber/config.lua` → `Config.NewItems` | `male = { hair = { 80, '85-90' }, beard = { 3 } }` |
| Tatouages | `modules/tattoo/config.lua` → `Config.NewTattoos` | `male = { torso = { 12, '40-45' } }` |
| Visage | `client/face.lua` → `NEW_ITEMS` | `mothers = { 3 }, fathers = { 1 }, eyes = { 5 }, overlays = { ageing = { 2 } }` |

- La couleur du badge se règle avec `color` dans chaque table.
- Catégories des vêtements : `tops undershirt arms legs shoes hat glasses mask ears chain bags watch bracelet`.
- Catégories du coiffeur : `hair beard brows chesthair moles makeup blush lipstick`.
- Zones de tatouage : `torso head left_arm right_arm left_leg right_leg`.
- Détails du visage (`overlays`) : `blemishes ageing complexion sundamage bodyblemishes`.

### Désactiver le mode debug

Pour voir le style, un élément de chaque catégorie est actuellement marqué comme nouveau. En production, vide ces listes :

- `modules/clothing/config.lua` : remplace les tables `female` / `male` de `Config.NewItems` par `{}`.
- `modules/barber/config.lua` : `local DEBUG_NEW = {}` (ou mets directement `female = {}, male = {}`).
- `modules/tattoo/config.lua` : `local DEBUG_NEW = {}`.
- `client/face.lua` : dans `NEW_ITEMS`, mets `mothers = {}`, `fathers = {}`, `eyes = {}` et `overlays = {}`.

---

## Codes d'apparence et de tenue

| Code | Où | Contenu |
|---|---|---|
| **Code d'apparence** | Bouton code du menu `/skin` (onglets visage) | Hérédité, visage, apparence, coupe, couleurs, barbe, sourcils, maquillage. |
| **Code de tenue** | Bouton code de la boutique de vêtements | Tous les vêtements et accessoires. |

- Le code contient toutes les valeurs (bits → base64url) et un octet de contrôle contre les fautes de frappe. **Il n'est enregistré nulle part.**
- Il se met à jour automatiquement à chaque modification et part de l'état réel du personnage à l'ouverture.
- Appliquer un code de tenue ne fait qu'**essayer** les pièces : le jeu les vérifie une à une et la tenue se paie normalement.
- Un code de tenue ne s'applique que sur un personnage du même sexe : les numéros de vêtements diffèrent entre les modèles homme et femme.
- Les deux formats ont des versions différentes : un code d'apparence n'est jamais lu comme un code de tenue.

---

## Contrôles

| Action | Contrôle |
|---|---|
| Ouvrir une boutique | **E** dans la zone ou près du point. |
| Tourner le personnage / monter-descendre la caméra | Glisser sur la scène. |
| Zoom | Molette. |
| Choix précédent / suivant | **↑ / ↓** ou les touches de déplacement du jeu (ZQSD en AZERTY, WASD en QWERTY). |
| Vêtements : variante précédente / suivante | **← / →**. |
| Hérédité : ressemblance | **← / →**. |
| Apparence : intensité | **← / →**. |
| Visage : couleur des yeux | **↑ / ↓**. |
| Quitter | **Échap** (avec confirmation). **Entrée** valide une fenêtre de confirmation. |
| Ordre des listes | Du plus grand numéro (les ajouts les plus récents) au plus petit, dans les vêtements comme au coiffeur (coupes, barbes, sourcils, maquillage…). Les cartes « Rasé » et « Aucun » restent en tête. |
| Revenir à l'article sélectionné | Petit bouton fléché, en haut de la liste quand l'article est au-dessus et en bas quand il est en dessous (vêtements, coiffeur, tatoueur, visages des parents et apparence). Il apparaît quand la carte sélectionnée sort de la zone visible, la flèche indique dans quelle direction elle se trouve, et un clic fait défiler la liste jusqu'à elle. Avec plusieurs tatouages essayés, il n'apparaît que si aucun n'est visible, et vise alors le plus proche. |
| Favori (coiffeur) | Clic droit sur une vignette. |
| Largeur du panneau | Glisser la poignée (3 à 6 colonnes). Un simple clic masque ou affiche le panneau. |
| Lumière sur le personnage | Bouton de la barre d'outils, en `/skin` seulement. Elle est dessinée localement : les autres joueurs ne la voient pas. |

Pendant un menu, le joueur est en mode « fantôme » : les autres passent à travers lui mais le voient normalement.

---

## Sauvegarde des données

Par défaut, tout est stocké en **KVP de ressource**, par licence du joueur :

| Clé | Contenu |
|---|---|
| `face:<license>` | Hérédité, visage, apparence. |
| `identity:<license>` | Prénom, nom, date de naissance, sexe, nationalité. |
| `barber:<license>` | Coupe, couleurs, overlays du coiffeur. |
| `outfit:<license>` | Tenue, par sexe. |
| `tattoos:<license>` | Tatouages possédés. |

> ⚠️ Le KVP est lié au **nom de la ressource**. Si tu renommes `mev_skin`, les données sauvegardées ne sont plus lues.

Le look sauvegardé est réappliqué à chaque spawn, dans cet ordre : sexe (modèle), visage, coiffure, tenue, tatouages.

---

## Brancher un framework

| Fichier | Fonctions à remplacer |
|---|---|
| `modules/barber/server/bridge.lua` | `TryPay`, `LoadLook`, `SaveLook`, `Notify` |
| `modules/clothing/server/bridge.lua` | `TryPay`, `LoadOutfit`, `SaveOutfit`, `Notify` |
| `modules/tattoo/server/bridge.lua` | `TryPay`, `LoadTattoos`, `SaveTattoos`, `Notify` |
| `server/main.lua` | `loadFace` / `saveFace`, `loadIdentity` / `saveIdentity` |

> `Bridge.TryPay` renvoie `true` par défaut : **les boutiques sont gratuites tant qu'il n'est pas branché sur l'argent du framework.**

L'identifiant par défaut est la licence du joueur (`owner(src)`). Remplace-le par l'id du personnage si ton framework gère plusieurs personnages.

---

## Exports et événements

### Serveur

```lua
exports.mev_skin:Open(src, mode)      -- ouvre /skin pour un joueur (mode : comme la commande, 'all' pour une création)
exports.mev_skin:IsActive(src, part)  -- true si la session /skin du joueur accorde cet onglet
exports.mev_skin:ConsumePart(src, part) -- retire l'onglet de la session après son enregistrement (appelé par les modules)
exports.mev_skin:GetIdentity(src)     -- identité sauvegardée
```

### Client

```lua
exports.mev_skin:Open()           -- ouvre /skin, admins seulement (même contrôle serveur que la commande)
exports.mev_skin:GetFace()        -- visage sauvegardé
exports.mev_skin:GetIdentity()    -- identité sauvegardée
exports.mev_skin:ReapplyFace()    -- réapplique le visage sauvegardé
```

Pour les modules, appelés **depuis la ressource** sous leur nom de module :

```lua
exports.mev_barber:ReapplyLook()      exports.mev_barber:GetLook()       exports.mev_barber:CurrentLook()
exports.mev_clothing:ReapplyOutfit()  exports.mev_clothing:GetOutfit()
exports.mev_tattoo:ReapplyTattoos()   exports.mev_tattoo:GetOwnedTattoos()
```

Une ressource externe qui reconstruit le ped doit ensuite rappeler les `Reapply*` dans cet ordre : visage, coiffure, tenue, tatouages.

---

## Images avec Mev Render

Toutes les images du script se génèrent avec **Mev Render** :
- application : `tools\MevRender\bin\Release\net48\MevRender.exe` ;
- raccourci « Mev Render » dans le menu Démarrer.

Ne jamais utiliser d'images prises sur internet.

| Onglet Mev Render | Dossier de sortie | Contenu |
|---|---|---|
| **Vêtements** | `html/clothing/img/<male\|female>/<catégorie>/` | Chaque vêtement et chaque variante (`<drawable>_<texture>.webp`). |
| **Cheveux** | `html/barber/img/<male\|female>/<type>/` | Coupes, barbes, sourcils, maquillage… |
| **Visage et apparence** | `html/face/img/` | Visages des parents, iris des yeux, imperfections, vieillissement, teint, dégâts du soleil, taches du corps. |
| **Tatouages** | `html/tattoo/img/<collection>/` | Chaque tatouage du catalogue. |

Mev Render s'utilise aussi en ligne de commande :

```
MevRender clothing <female|male|both> <cat> <ids|de-à> <sortie> [alltex]
MevRender heads <sortie>
MevRender eyes <sortie>
MevRender overlays <genres> <types> <sortie>
MevRender tattoos all <sortie>
MevRender tattoolist        # régénère modules/tattoo/data/tattoos.lua
```

Pour les listes d'ids, préfère une plage (`18-20`) à une liste séparée par des virgules.

### Livraison aux joueurs

- Les images des boutiques **ne sont pas** dans `files` du manifeste : elles restent sur le serveur.
- Chaque image est téléchargée seulement quand le menu l'affiche, via `/mev_skin/<module>/img/...` (voir `server/photos.js` et `modules/<module>/server/images.lua`).
- Le navigateur du jeu la garde ensuite en cache (IndexedDB).
- Une image modifiée est retéléchargée automatiquement : la liste envoyée au client contient la date de modification de chaque image.
- Le serveur envoie cette liste au plus une fois toutes les 3 secondes par joueur et par module (`MANIFEST_COOLDOWN_MS` dans `server/photos.js`) : les demandes en trop sont ignorées.
- Les images du visage (`html/face/img`) font partie des fichiers de la ressource.
- Mev Render ignore les vêtements invisibles en jeu (rendu vide) : le menu masque donc toute pièce qui n'a aucune image, sauf celle que le joueur porte. Une nouvelle pièce n'apparaît qu'une fois sa photo générée.
- Les images des boutiques (`html/barber/img`, `html/clothing/img`, `html/tattoo/img`) ne sont **pas versionnées dans git** (près de 470 Mo). Après un clone, régénère-les avec Mev Render.

---

## Structure du script

```
mev_skin/
├─ fxmanifest.lua
├─ client/
│  ├─ main.lua        session /skin (rail, enregistrer, annuler, réinitialiser)
│  ├─ face.lua        éditeur identité / hérédité / visage / apparence
│  └─ modules.lua     chargement des modules côté client
├─ server/
│  ├─ main.lua        commande /skin, droits, sauvegarde du visage et de l'identité
│  ├─ modules.lua     chargement des modules côté serveur
│  └─ photos.js       listes d'images des boutiques
├─ shared/
│  ├─ modules.lua     chargeur de modules (environnements, exports, routage NUI)
│  ├─ shop_zones.lua  test « dans la boutique » (zones, polygones), utilisé par le serveur
│  └─ identity.lua    nationalités autorisées
├─ modules/
│  ├─ barber/         coiffeur   (config, locales, client, server/)
│  ├─ clothing/       vêtements  (config, locales, client, server/)
│  └─ tattoo/         tatoueur   (config, locales, client, server/, data/tattoos.lua)
└─ html/
   ├─ index.html      page unique qui contient les 4 menus (iframes)
   ├─ face/  barber/  clothing/  tattoo/   (index.html, app.js, style.css, img/)
   └─ shared/      bouton « Revenir à l'article sélectionné », commun aux 4 menus
```

Chaque module tourne dans son propre environnement Lua, sous son nom de module (`mev_barber`, `mev_clothing`, `mev_tattoo`) :
- ses callbacks NUI sont préfixés (`barber:buy`…) ;
- ses messages arrivent sur sa propre page.

Les traductions des boutiques sont dans `modules/<module>/locales.lua`.

---

## Dépannage

| Problème | Solution |
|---|---|
| Changements invisibles en jeu | Redémarre la ressource **et reconnecte-toi** (cache NUI, fichiers streamés). |
| Images qui ne s'affichent pas | Vérifie que les dossiers `html/<module>/img` existent. Augmente `Config.Images.cacheVersion` pour vider le cache des joueurs. |
| `/skin` refusé | Le joueur n'a pas `reborn.admin`. |
| « Tu dois être dans la boutique pour acheter. » | Le serveur voit le joueur hors de toute zone du module. Vérifie `Config.Shops` (zone, `minZ` / `maxZ`) et que OneSync est actif (position du ped lue par le serveur). |
| « Session /skin expirée » à l'enregistrement | La session a duré plus de 60 minutes ou a déjà été enregistrée. Relance `/skin`. |
| Données perdues après un renommage | Normal : le KVP dépend du nom de la ressource. |
| Yeux blancs après un code | Une couleur d'yeux jamais définie est ramenée à la couleur 0. Choisis une couleur dans l'onglet visage. |
