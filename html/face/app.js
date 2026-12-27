const MODULE = 'face'; // page module name, used to route NUI callbacks
const $ = (sel) => document.querySelector(sel);

function post(endpoint, data = {}) {
    return window.parent.nuiPost(endpoint, data);
}

const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const CROSS = '<div class="placeholder"><svg viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></div>';
const RESET = '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 3.8v4.5h4.5"/></svg>';

// ---------------------------------------------------------------------------------------------------------------
// Editable values
// ---------------------------------------------------------------------------------------------------------------

// Face features: a pad sets two of them (x, y), a slider sets one. Values range from -1 to 1.
const FEATURES = [
    { label: 'Sourcils', x: 7, y: 6, left: 'Creusés', right: 'Saillants', top: 'Hauts', bottom: 'Bas' },
    { label: 'Ouverture des yeux', line: 11, left: 'Ouverts', right: 'Plissés' },
    { label: 'Nez', x: 0, y: 1, left: 'Étroit', right: 'Large', top: 'Haut', bottom: 'Bas' },
    { label: 'Profil du nez', x: 2, y: 3, left: 'Court', right: 'Long', top: 'Bossu', bottom: 'Creux' },
    { label: 'Pointe du nez', x: 5, y: 4, left: 'Gauche', right: 'Droite', top: 'Relevée', bottom: 'Tombante' },
    { label: 'Pommettes', x: 9, y: 8, left: 'Étroites', right: 'Larges', top: 'Hautes', bottom: 'Basses' },
    { label: 'Joues', line: 10, left: 'Pleines', right: 'Creuses' },
    { label: 'Lèvres', line: 12, left: 'Épaisses', right: 'Fines' },
    { label: 'Mâchoire', x: 13, y: 14, left: 'Étroite', right: 'Large', top: 'Ronde', bottom: 'Carrée' },
    { label: 'Profil du menton', x: 16, y: 15, left: 'Court', right: 'Long', top: 'Haut', bottom: 'Bas' },
    { label: 'Forme du menton', x: 17, y: 18, left: 'Pointu', right: 'Large', top: 'Lisse', bottom: 'Fendu' },
    { label: 'Cou', line: 19, left: 'Fin', right: 'Épais' },
];

// The creator as one ordered path: parents, skin, face features from top to bottom, then details.
// The rail tabs (heritage, face, appearance) jump to the first step of their section.
const STEPS = [
    { key: 'identity', section: 'identity', label: 'Identité', type: 'identity' },
    { key: 'parents', section: 'heritage', label: 'Parents', type: 'parents', who: ['mother', 'father'], mix: 'shape',
        hint: 'Le visage mélange celui de la mère et celui du père.', mixLabel: 'Ressemblance' },
    { key: 'skintone', section: 'heritage', label: 'Couleur de peau', type: 'parents', who: ['skinMother', 'skinFather'], mix: 'skin',
        hint: 'La couleur de peau mélange celle de la mère et celle du père.', mixLabel: 'Couleur de peau' },
    { key: 'brows', section: 'features', label: 'Sourcils', type: 'features', feats: [0] },
    { key: 'eyes', section: 'features', label: 'Yeux', type: 'features', feats: [1], eyes: true },
    { key: 'nose', section: 'features', label: 'Nez', type: 'features', feats: [2, 3, 4] },
    { key: 'cheeks', section: 'features', label: 'Pommettes', type: 'features', feats: [5, 6] },
    { key: 'lips', section: 'features', label: 'Lèvres', type: 'features', feats: [7] },
    { key: 'jaw', section: 'features', label: 'Mâchoire', type: 'features', feats: [8, 9, 10] },
    { key: 'neck', section: 'features', label: 'Cou', type: 'features', feats: [11] },
    { key: 'blemishes', section: 'appearance', label: 'Imperfections', type: 'overlay' },
    { key: 'ageing', section: 'appearance', label: 'Vieillissement', type: 'overlay' },
    { key: 'complexion', section: 'appearance', label: 'Teint', type: 'overlay' },
    { key: 'sundamage', section: 'appearance', label: 'Soleil', type: 'overlay' },
    { key: 'bodyblemishes', section: 'appearance', label: 'Peau du corps', type: 'overlay' },
];
// Step icons (Hugeicons MIT, MingCute Apache 2.0).
const STEP_ICONS = {
    "parents": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.5\" d=\"M18.5 20.5c-.234-2.931-2.658-5.252-5.692-5.448L11.999 15q-.431.012-.811.03C8.18 15.172 5.73 17.597 5.5 20.5m9.75-11.25a3.25 3.25 0 1 1-6.5 0a3.25 3.25 0 0 1 6.5 0M5.502 8.5A3.25 3.25 0 0 1 9.5 3.752M18.496 8.5A3.25 3.25 0 0 0 14.5 3.752M22 18c-.18-2.263-2-4.5-4-5M2 18c.18-2.263 2-4.5 4-5\"/></svg>",
    "skintone": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"currentColor\" d=\"m7.975 11.064l.418.216c.985.72.742 2.274-.418 2.656l-.475.077l-.475-.077l-.418-.216c-.985-.72-.742-2.274.418-2.656l.475-.077Zm7-4l.418.216c.985.72.742 2.274-.418 2.656l-.475.077l-.475-.077l-.418-.216c-.985-.72-.742-2.274.418-2.656l.475-.077Zm-5 0l.418.216c.985.72.742 2.274-.418 2.656l-.475.077l-.475-.077l-.418-.216c-.985-.72-.742-2.274.418-2.656l.475-.077Zm2.805-5.035c4.591.355 8.396 3.875 9.102 8.426c.217 1.4.249 3.652-.697 4.817c-.825 1.016-2.16 1.374-3.418 1.203l-1.73-.288c-.455-.058-.859.057-1.191.381c-.318.311-.471.748-.334 1.182l.244.597c.093.288.144.589.149.891c.021 1.239-.766 2.41-2.004 2.693c-.528.121-1.153.08-1.681.04a10 10 0 0 1-4.888-1.73C.822 16.445.525 8.385 5.745 4.197a10 10 0 0 1 3.237-1.734a10.1 10.1 0 0 1 3.798-.434m-1.406 1.996a8 8 0 0 0-3.411 1.067C2.241 8.443 2.867 16.959 9.024 19.428c.995.399 2.193.647 3.269.566c.541-.041.709-.554.555-1.027l-.093-.227l-.156-.387l-.11-.476a3.16 3.16 0 0 1 .999-2.779a3.38 3.38 0 0 1 2.799-.897l1.75.291c.563.077 1.21-.016 1.591-.485c.225-.277.263-.64.307-.982a8.1 8.1 0 0 0-.147-2.86c-.897-3.829-4.5-6.442-8.414-6.14\"/></svg>",
    "brows": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"currentColor\" d=\"M19.995 14.018c-1.733-.202-3.489-.123-5.211.142a27 27 0 0 0-3.187.7q-1.075.303-2.129.675c-.796.279-1.583.586-2.365.904c-.499.204-.988.413-1.525.499c-1.732.279-3.55-.531-4.288-2.169a3.3 3.3 0 0 1-.288-1.368c.034-2.424 2.518-3.726 4.513-4.422c4.013-1.401 9.767-1.381 13.63.479c1.343.648 2.629 1.571 3.421 2.862c.063.102.343.559.401.776a1.01 1.01 0 0 1-.914 1.255c-.395.021-.78-.138-1.17-.205Zm-.517-2.054c-.735-.541-1.591-.916-2.454-1.2c-3.11-1.025-7.063-1.007-10.202-.102c-1.11.321-4.043 1.339-3.806 2.944c.122.829.957 1.356 1.746 1.39c.388.017.752-.077 1.111-.214c.983-.375 1.948-.79 2.942-1.138c3.388-1.186 7.055-2.001 10.663-1.68\"/></svg>",
    "eyes": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"currentColor\" d=\"M12.485 9.036c.618.1 1.196.398 1.638.841c2.047 2.046.245 5.55-2.608 5.087a3 3 0 0 1-1.638-.841c-2.047-2.046-.245-5.55 2.608-5.087m-.649 1.98c-1.286.211-.967 2.18.328 1.968c1.286-.211.967-2.18-.328-1.968m.915-5.986c2.861.228 5.585 1.746 7.529 3.82c.739.788 1.726 2.006 1.726 3.15c0 1.266-1.269 2.724-2.121 3.551c-2.457 2.387-5.917 3.876-9.371 3.332a11 11 0 0 1-3.333-1.12c-1.778-.92-3.65-2.437-4.666-4.191c-.274-.472-.521-1.014-.521-1.572c0-1.144.987-2.362 1.726-3.15c2.286-2.439 5.641-4.091 9.031-3.82m-1.343 1.995c-1.157.092-2.28.457-3.307.989c-1.436.743-3.031 1.997-3.854 3.417c-.085.147-.241.385-.241.569s.156.422.241.569c.415.716 1.007 1.337 1.623 1.882c2.152 1.905 5.005 3.011 7.876 2.342c1.931-.449 3.725-1.572 5.074-3.011c.281-.3 1.174-1.346 1.174-1.782c0-.524-1.15-1.774-1.502-2.116c-1.86-1.805-4.447-3.07-7.084-2.859\"/></svg>",
    "nose": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"currentColor\" d=\"M17.077 18.982c-.421-.032-1.248-.268-1.639-.079c-.264.129-.459.417-.645.631c-.619.712-1.313 1.293-2.281 1.433c-1.263.183-2.275-.292-3.108-1.209c-.25-.275-.495-.686-.842-.855c-.391-.189-1.218.047-1.639.079c-.33.026-.608.032-.939-.017a3.5 3.5 0 0 1-1.782-.822c-1.107-.963-1.424-2.457-1.036-3.841c.433-1.542 1.616-2.675 2.48-3.972a9.7 9.7 0 0 0 .832-1.581c.539-1.258.896-2.596.993-3.963c.044-.612-.084-1.328.56-1.669a1.01 1.01 0 0 1 1 .035c.612.384.48 1.168.436 1.776a13 13 0 0 1-.264 1.853c-.39 1.821-1.114 3.596-2.208 5.109c-.546.756-1.193 1.461-1.628 2.292c-.447.855-.606 1.974.318 2.575c.623.405 1.352.18 2.034.109c.422-.045.849-.055 1.263.058c.533.146.967.465 1.345.857c.421.437.791 1.106 1.448 1.201c.956.138 1.323-.604 1.898-1.201c.378-.392.812-.711 1.345-.857c.414-.113.841-.103 1.263-.058c.848.088 1.702.36 2.349-.384a1.5 1.5 0 0 0 .304-.549c.416-1.385-1.195-3.029-1.929-4.043c-1.094-1.513-1.818-3.288-2.208-5.109a13 13 0 0 1-.264-1.853c-.044-.608-.176-1.392.436-1.776a1 1 0 0 1 1.212.116c.427.397.311.997.348 1.518l.084.787c.116.81.32 1.606.595 2.377c.296.829.656 1.645 1.146 2.38c.864 1.297 2.047 2.43 2.48 3.972c.723 2.579-1.059 4.889-3.757 4.68\"/></svg>",
    "cheeks": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.5\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M8 15a5 5 0 0 0 4 2a5 5 0 0 0 4-2m-.375-6.613v.53m-7.25-.53v.53m.375-.167c0-.414-.168-.75-.375-.75S8 8.336 8 8.75s.168.75.375.75s.375-.336.375-.75m7.25 0c0-.414-.168-.75-.375-.75s-.375.336-.375.75s.168.75.375.75s.375-.336.375-.75\"/></g></svg>",
    "lips": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"currentColor\" d=\"M13.741 21.966c-.453-.122-.711-.515-.741-.966v-7c.076-2.847 2.806-4.762 5.496-3.709c1.528.598 2.461 2.101 2.504 3.709v7c-.018.271-.096.511-.293.707c-.196.197-.436.275-.707.293h-6ZM15 20h4v-5.966c-.048-1.437-1.397-2.459-2.778-1.875a2 2 0 0 0-.948.833c-.189.323-.262.671-.274 1.042ZM5 10.273V6.556c.028-1.132.412-2.23 1.19-3.069a4.6 4.6 0 0 1 1.277-.979c.883-.446 2.374-.872 3.154-.033c.173.185.294.422.344.67l.035.299v6.829c.617.392.973.992 1 1.727v9c-.03.451-.288.844-.741.966L11 22H5c-.571-.037-.963-.429-1-1v-9c.027-.735.383-1.335 1-1.727M6 16v4h4v-4Zm.006-3.994L6 14h4l-.006-1.994ZM7 10h2V4.066c-1.223.313-1.961 1.263-2 2.521Z\"/></svg>",
    "jaw": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"currentColor\" d=\"M19.43 15.337c-2.292 5.271-7.967 7.782-12.528 3.42c-1.015-.97-1.776-2.139-2.332-3.422c-.352-.112-.663-.242-.964-.462c-1.537-1.125-2.121-3.631-1.057-5.256c.363-.553.905-.948 1.558-1.073c.398-1.633 1.05-3.169 2.249-4.38c1.295-1.309 3.051-1.997 4.869-2.135c3.526-.269 6.547 1.217 8.02 4.51c.291.649.48 1.316.647 2.004c.655.125 1.199.519 1.563 1.074c1.065 1.626.479 4.134-1.06 5.258c-.302.22-.613.35-.965.462m-13.653-5.24a1.01 1.01 0 0 1-.91.456c-.108-.008-.212-.061-.32-.056c-.377.017-.494.558-.52.849c-.044.482.078.989.323 1.406c.144.245.363.523.642.624c.151.055.266.02.427.041c.293.039.56.212.716.463c.156.253.219.553.337.826q.259.593.606 1.139c1.128 1.769 3.179 3.393 5.398 3.126c2.078-.251 3.821-1.899 4.769-3.678l.283-.588c.118-.272.181-.573.338-.825c.156-.252.424-.425.717-.463c.162-.022.277.014.428-.04c.279-.101.499-.379.643-.624a2.5 2.5 0 0 0 .307-.884c.053-.36.038-.783-.148-1.107c-.208-.361-.333-.233-.678-.208a1.01 1.01 0 0 1-1.007-.646c-.111-.296-.116-.621-.184-.93c-.19-.864-.496-1.712-.972-2.462C15.854 4.754 14.042 4 12 4c-.839 0-1.686.12-2.471.427c-1.696.665-2.781 2.163-3.296 3.868l-.177.682c-.071.325-.078.807-.279 1.12\"/></svg>",
    "neck": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"currentColor\" d=\"M12.75 13.022c2.566.154 5.641 1.2 7.328 3.241c.893 1.081 1.347 2.552.391 3.761c-.914 1.154-2.707 1.521-4.081 1.719c-1.451.209-2.924.257-4.388.257c-1.675 0-3.373-.054-5.023-.361c-1.215-.225-2.64-.597-3.446-1.615c-1.094-1.384-.345-3.044.741-4.146c2.097-2.129 5.57-3.031 8.478-2.856m-1.38 1.998a10.4 10.4 0 0 0-2.88.588a8.7 8.7 0 0 0-1.823.896c-.584.382-1.193.87-1.519 1.504c-.088.17-.18.394-.131.591c.159.634 1.816.979 2.325 1.073c1.284.239 2.601.301 3.904.322c1.418.023 2.845-.001 4.256-.156c.715-.078 3.092-.383 3.451-1.156c.286-.615-.857-1.624-1.254-1.922c-1.773-1.333-4.142-1.872-6.329-1.74m1.212-12.988a5.03 5.03 0 0 1 2.955 1.431a5.03 5.03 0 0 1 1.333 2.391c.787 3.362-2.024 6.511-5.452 6.114a5.03 5.03 0 0 1-2.955-1.431A5.03 5.03 0 0 1 7.13 8.146c-.787-3.362 2.024-6.511 5.452-6.114m-.933 1.99a3 3 0 0 0-1.524.638c-2.339 1.876-.751 5.663 2.226 5.318a3 3 0 0 0 1.524-.638c2.339-1.876.751-5.663-2.226-5.318\"/></svg>",
    "blemishes": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.5\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M10 2.2c4.565.927 8 4.962 8 9.8s-3.435 8.874-8 9.8\"/></g></svg>",
    "ageing": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.5\" d=\"M4 3h16M5.5 3v2.03A4 4 0 0 0 7.061 8.2L12 12l4.939-3.8A4 4 0 0 0 18.5 5.03V3m-13 18v-2.03a4 4 0 0 1 1.561-3.17L12 12l4.939 3.8a4 4 0 0 1 1.561 3.17V21M4 21h16\"/></svg>",
    "complexion": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"currentColor\" d=\"M11.382 2.214L12 3zc.474-.278.762-.278 1.236 0L12 3l.618-.786c2.897 2.339 6.147 6.01 7.095 9.652C21.044 16.979 17.338 22 12 22s-9.044-5.021-7.713-10.134c.948-3.642 4.198-7.313 7.095-9.652M12 4.308C9.625 6.39 6.816 9.536 6.144 12.696C5.347 16.45 8.136 20 12 20s6.653-3.55 5.856-7.304C17.184 9.536 14.375 6.39 12 4.308m.618-.522\"/></svg>",
    "sundamage": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\"><path d=\"M17 12a5 5 0 1 1-10 0a5 5 0 0 1 10 0Z\"/><path stroke-linecap=\"round\" d=\"M12 2v1.5m0 17V22m7.07-2.929l-1.06-1.06M5.99 5.989L4.928 4.93M22 12h-1.5m-17 0H2m17.071-7.071l-1.06 1.06M5.99 18.011l-1.06 1.06\"/></g></svg>",
    "moles": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"currentColor\" d=\"M18.659 17.013C20.538 17.239 20.356 20 18.5 20c-1.506 0-2.069-2.044-.755-2.792c.278-.158.596-.234.914-.195m-6.5 0C14.038 17.239 13.856 20 12 20c-1.506 0-2.069-2.044-.755-2.792c.278-.158.596-.234.914-.195m-6.5 0c1.411.17 1.853 2.063.596 2.779a1.5 1.5 0 0 1-.914.195c-1.411-.17-1.853-2.063-.596-2.779c.278-.158.596-.234.914-.195m13-6.5c1.879.226 1.697 2.987-.159 2.987c-1.506 0-2.069-2.044-.755-2.792c.278-.158.596-.234.914-.195m-6.5 0c1.879.226 1.697 2.987-.159 2.987c-1.506 0-2.069-2.044-.755-2.792c.278-.158.596-.234.914-.195m-6.5 0c1.411.17 1.853 2.063.596 2.779a1.5 1.5 0 0 1-.914.195c-1.411-.17-1.853-2.063-.596-2.779c.278-.158.596-.234.914-.195m13-6.5C20.538 4.239 20.356 7 18.5 7c-1.506 0-2.069-2.044-.755-2.792c.278-.158.596-.234.914-.195m-6.5 0C14.038 4.239 13.856 7 12 7c-1.506 0-2.069-2.044-.755-2.792c.278-.158.596-.234.914-.195m-6.5 0c1.411.17 1.853 2.063.596 2.779a1.5 1.5 0 0 1-.914.195c-1.411-.17-1.853-2.063-.596-2.779c.278-.158.596-.234.914-.195\"/></svg>",
    "chesthair": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.5\" d=\"M22 6c0 1-1 3-5 3s-5-2-5-3c0 1-1 3-5 3S2 7 2 6m8-2.5C9.667 3 8.5 2 7 2m7 1.5C14.333 3 15.5 2 17 2M4 9v1c0 1.32.266 2.62.56 3.9c.54 2.346.81 5.68-.56 8.1M20 9v1c0 1.32-.266 2.62-.56 3.9c-.54 2.346-.81 5.68.56 8.1m-4-3c-1.485 1.179-2.356 1.369-3.677.282a.54.54 0 0 0-.664-.021C10.264 20.28 9.4 20.29 8 19m8-5c-1.485 1.179-2.356 1.369-3.677.282a.54.54 0 0 0-.664-.021C10.264 15.28 9.4 15.29 8 14m4 0v-2\"/></svg>",
    "bodyblemishes": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"currentColor\" d=\"M18.035 13.913c-2.199.588-3.698 1.618-4.457 3.827c-.235.684-.374 1.398-.467 2.115l-.065.593c-.056.594-.005 1.192-.65 1.47l-.261.073a1 1 0 0 1-.763-.213c-.418-.337-.372-.845-.418-1.33l-.065-.593a12 12 0 0 0-.316-1.628c-.691-2.494-2.151-3.654-4.605-4.314c-.216 1.612.1 3.181.77 4.654q.27.59.603 1.144c.209.347.598.746.651 1.163c.033.261-.04.53-.201.738c-.414.534-1.17.48-1.587-.007c-.224-.261-.406-.579-.582-.873a12.5 12.5 0 0 1-1.497-3.666c-.312-1.385-.343-2.854.027-4.232c.194-.724.512-1.385.788-2.08c.435-1.098.786-2.234.997-3.397c.152-.835.235-1.684.222-2.533l-.041-.833c-.055-.621-.316-1.337.277-1.787a1 1 0 0 1 1.218.006c.219.17.327.398.379.664l.115.903l.052.982c.056 2.499-.614 4.961-1.576 7.247c2.528.73 4.283 1.86 5.417 4.299c1.135-2.441 2.89-3.57 5.42-4.3c-.962-2.285-1.632-4.748-1.576-7.246l.052-.982c.06-.611.046-1.416.72-1.699a.996.996 0 0 1 1.177.309c.366.472.139 1.075.092 1.604l-.042.833c-.012.849.071 1.698.222 2.533c.212 1.163.563 2.299.998 3.397c.276.695.594 1.356.788 2.08c.369 1.378.339 2.847.027 4.232a12.5 12.5 0 0 1-1.497 3.666c-.176.294-.358.612-.582.873c-.493.576-1.409.521-1.718-.218a1 1 0 0 1-.07-.513c.053-.417.442-.816.651-1.163q.334-.555.602-1.144c.671-1.473.986-3.042.771-4.654m-6.294-3.947a1 1 0 0 1-.607-.466c-.439-.76.29-1.69 1.127-1.466c.254.068.475.238.607.466c.439.76-.29 1.69-1.127 1.466\"/></svg>"
};

const UI_ICONS = {
    "male": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M16 3h5v5m0-5l-6.75 6.75\"/><circle cx=\"10\" cy=\"14\" r=\"6\"/></g></svg>",
    "female": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M12 15v7m-3-3h6\"/><circle cx=\"12\" cy=\"9\" r=\"6\"/></g></svg>",
    "code": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"currentColor\" d=\"M14.486 3.144c.551.154.805.7.693 1.233l-4.431 15.787c-.181.514-.683.847-1.233.693c-.551-.155-.805-.701-.693-1.233l4.431-15.788c.181-.513.683-.847 1.233-.692M20.329 12l-3.536-3.536c-.422-.481-.381-1.233.208-1.573c.406-.235.867-.139 1.207.159l4.242 4.243c.179.204.293.429.293.707s-.114.503-.293.707l-4.242 4.243c-.205.179-.43.293-.708.293c-.755 0-1.243-.846-.866-1.5l.159-.208ZM3.672 12l3.536 3.535l.158.208c.378.654-.11 1.5-.866 1.5c-.277 0-.503-.114-.707-.293l-4.242-4.243c-.179-.204-.293-.429-.293-.707s.114-.503.293-.707L5.793 7.05c.34-.298.801-.394 1.207-.159c.589.34.63 1.092.208 1.573Z\"/></svg>",
    "id": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill=\"currentColor\" d=\"M9.994 14.006H7.006c-.009.244.025.511-.04.753c-.226.842-1.396.996-1.832.241c-.178-.308-.153-.723-.134-1.057c.034-.593.275-1.131.745-1.508c.352-.282.753-.409 1.198-.435h3.114c.326.019.524.051.825.198c.535.262.937.763 1.072 1.344c.086.368.113 1.11-.088 1.458c-.436.755-1.606.601-1.832-.241c-.065-.242-.031-.509-.04-.753m8.265-.972c.842.226.996 1.396.241 1.832c-.175.101-.302.121-.5.134h-4c-.451-.03-.844-.288-.966-.741c-.176-.656.327-1.217.966-1.259h4Zm-2-3c.842.226.996 1.396.241 1.832c-.175.101-.302.121-.5.134h-2c-.36-.024-.68-.178-.866-.5a1 1 0 0 1-.1-.759c.122-.453.515-.711.966-.741h2Zm-7.284-1.97l.418.216c.985.72.742 2.274-.418 2.656l-.475.077l-.475-.077l-.418-.216c-.985-.72-.742-2.274.418-2.656l.475-.077Zm11.483-4.018c.9.21 1.49.995 1.542 1.897v12.114c-.034.593-.275 1.131-.745 1.508c-.352.282-.753.409-1.198.435H3.943c-.593-.034-1.131-.275-1.508-.745c-.282-.352-.409-.753-.435-1.198V5.943c.063-1.1.843-1.88 1.943-1.943h16.114ZM4.006 6.006v11.988h15.988V6.006Z\"/></svg>"
};

const EYES = [
    ['Vert', '#4f7f3a'], ['Émeraude', '#1f8a5b'], ['Bleu clair', '#7fb2d8'], ['Bleu océan', '#2c5f9e'],
    ['Marron clair', '#9a6a3c'], ['Marron foncé', '#4e3220'], ['Noisette', '#7c6a32'], ['Gris foncé', '#4f565c'],
    ['Gris clair', '#9aa3aa'], ['Rose', '#d8849e'], ['Jaune', '#d6c043'], ['Violet', '#7a4bb0'],
    ['Noir', '#111111'], ['Nuances de gris', '#6d6d6d'], ['Tequila sunrise', '#e07b2c'], ['Atomique', '#9bd43c'],
    ['Distorsion', '#3cc0c4'], ['ECola', '#c0262e'], ['Ranger', '#2b8fd6'], ['Yin-yang', '#e8e8e8'],
    ['Cible', '#c23b3b'], ['Lézard', '#8fb52c'], ['Dragon', '#d4561e'], ['Extraterrestre', '#7ad957'],
    ['Chèvre', '#c9a23a'], ['Smiley', '#f2d13a'], ['Possédé', '#f4f4f4'], ['Démon', '#b3121c'],
    ['Infecté', '#c8d24a'], ['Alien', '#1a1a1a'], ['Mort-vivant', '#d9dcc8'], ['Zombie', '#bfc6a0'],
];

const state = {
    face: null, step: 0, pick: {}, mothers: [], fathers: [], overlays: {}, colours: [], female: false, skin: null,
    panelWidth: 480, eyePhotos: false, identity: null, nationalities: [],
    start: { features: [], ov: {} }, // face when /skin opened
};

const currentStep = () => STEPS[state.step];
const imgParent = (faceId) => `img/parents/${faceId}.webp`;
const imgOverlay = (key, index) => `img/${state.female ? 'female' : 'male'}/${key}/${index}.webp`;
const imgEye = (index) => `img/eyes/${index}.webp`;

// ---------------------------------------------------------------------------------------------------------------
// Sending values (throttled while dragging)
// ---------------------------------------------------------------------------------------------------------------

let pendingSend = null;
let sendTimer = null;
function send(patch, immediate) {
    pendingSend = merge(pendingSend || {}, patch);
    setTimeout(renderCatReset, 0); // refresh the category reset button after every change
    if (immediate) return flush();
    if (!sendTimer) sendTimer = setTimeout(flush, 40);
}
function flush() {
    clearTimeout(sendTimer);
    sendTimer = null;
    if (pendingSend) post('setFace', pendingSend);
    pendingSend = null;
}
function merge(target, source) {
    for (const k of Object.keys(source)) {
        if (source[k] && typeof source[k] === 'object' && !Array.isArray(source[k])) target[k] = merge(target[k] || {}, source[k]);
        else target[k] = source[k];
    }
    return target;
}

const feature = (i) => Number(state.face.features[i] ?? 0);
function setFeature(index, value) {
    value = Math.round(Math.max(-1, Math.min(1, value)) * 100) / 100;
    state.face.features[index] = value;
    send({ features: { [index]: value } });
}

// ---------------------------------------------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------------------------------------------

function goStep(i) {
    if (i < 0 || i >= STEPS.length) return;
    flush();
    const before = currentStep();
    state.step = i;
    const step = currentStep();
    if (step.section !== before.section && state.skin) { state.skin.active = `face:${step.section}`; renderHub(state.skin); }
    post('focus', { section: step.section, key: step.key });
    // Face features share one list: the group icon only scrolls to its group.
    if (step.type === 'features' && before.type === 'features') {
        markStep();
        const group = $(`#g-${step.key}`);
        // Keep the clicked group highlighted during the smooth scroll.
        spyPause = Date.now() + 900;
        if (group) $('#features').scrollTo({ top: group.offsetTop - $('#features').offsetTop, behavior: 'smooth' });
        return;
    }
    render();
    $('#grid-wrap').scrollTop = 0;
    if (step.type === 'features') {
        const group = $(`#g-${step.key}`);
        $('#features').scrollTop = group ? group.offsetTop - $('#features').offsetTop : 0;
    }
}

const firstStepOf = (section) => Math.max(0, STEPS.findIndex((step) => step.section === section));

// ---------------------------------------------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------------------------------------------

function render() {
    const step = currentStep();
    $('#cat-title').textContent = { identity: 'Identité', heritage: 'Hérédité', features: 'Visage', appearance: 'Apparence' }[step.section] || step.label;
    $('#cat-count').textContent = '';
    renderSteps();
    renderPick();
    const showFeatures = step.type === 'features';
    const showIdentity = step.type === 'identity';
    $('#features').classList.toggle('hidden', !showFeatures);
    $('#identity').classList.toggle('hidden', !showIdentity);
    $('#grid-wrap').classList.toggle('hidden', showFeatures || showIdentity);
    if (showFeatures) renderFeatures(); else if (showIdentity) renderIdentity(); else renderGrid();
    renderSettings();
    applyColumns();
    renderCatReset();
}

// Renders the steps of the current section with their icons.
function renderSteps() {
    const bar = $('#zones');
    const step = currentStep();
    const list = STEPS.map((entry, i) => ({ ...entry, i })).filter((entry) => entry.section === step.section);
    bar.classList.add('steps');
    // Appearance uses category cards (4 per row: icon, name, number of choices).
    bar.classList.toggle('cards', step.section === 'appearance');
    if (list.length <= 1) { bar.innerHTML = ''; return; }
    bar.innerHTML = list.map((entry) => `<button type="button" class="zbtn step${entry.i === state.step ? ' active' : ''}${stepHasNew(entry) ? ' has-new' : ''}" data-step="${entry.i}">
        <span class="sic">${STEP_ICONS[entry.key] || ''}</span><span class="ztext"><b>${escapeHtml(entry.label)}</b>${stepCount(entry)}</span></button>`).join('');
}
// Returns the number of choices shown under a step name (appearance only).
function stepCount(step) {
    if (step.type !== 'overlay') return '';
    const n = state.overlays[step.key]?.count;
    return n ? `<small>${n} choix</small>` : '';
}
function markStep() {
    document.querySelectorAll('#zones [data-step]').forEach((button) => button.classList.toggle('active', Number(button.dataset.step) === state.step));
}
$('#zones').addEventListener('click', (e) => {
    const button = e.target.closest('[data-step]');
    if (button) goStep(Number(button.dataset.step));
});

// Parent steps: mother / father buttons showing the current choice, with the face grid below.
function renderPick() {
    const step = currentStep();
    const pickPanel = $('#pick');
    if (step.type !== 'parents') { pickPanel.classList.add('hidden'); pickPanel.innerHTML = ''; return; }
    const selectedParent = state.pick[step.key] || step.who[0];
    state.pick[step.key] = selectedParent;
    pickPanel.classList.remove('hidden');
    pickPanel.innerHTML = `<p class="pick-hint">${escapeHtml(step.hint)}</p><div class="pick-row">${step.who.map((parentKey, i) => {
        const parentIds = i === 0 ? state.mothers : state.fathers;
        const faceId = state.face[parentKey];
        return `<button type="button" class="pick${parentKey === selectedParent ? ' active' : ''}" data-pick="${parentKey}">
            <span class="pick-face" style="background-image:url('${imgParent(faceId)}')"></span>
            <span class="pick-text"><b>${i === 0 ? 'Mère' : 'Père'}</b><small>Visage ${parentIds.indexOf(faceId) + 1}</small></span>
        </button>`;
    }).join('')}</div>`;
}
$('#pick').addEventListener('click', (e) => {
    const button = e.target.closest('[data-pick]');
    if (!button) return;
    state.pick[currentStep().key] = button.dataset.pick;
    render();
});

const BADGE = '<span class="current-badge">Actuel</span>';
// Items marked as new (sent by the game): parent faces, eye colours, appearance details.
const newList = (listName) => (state.newItems && state.newItems[listName]) || [];
// Mothers and fathers have separate lists (the same head is a different card in each).
const isNewParent = (faceId, side) => newList(side === 0 ? 'mothers' : 'fathers').includes(faceId);
const isNewEye = (index) => newList('eyes').includes(index);
const isNewOv = (key, index) => ((state.newItems && state.newItems.overlays && state.newItems.overlays[key]) || []).includes(index);
const newBadge = (isNew) => (isNew ? '<span class="new-badge">Nouveau</span>' : '');
function stepHasNew(step) {
    if (step.type === 'parents') return newList('mothers').length > 0 || newList('fathers').length > 0;
    if (step.type === 'overlay') return isNewOv(step.key, 0) || ((state.newItems?.overlays?.[step.key]) || []).length > 0;
    return !!step.eyes && newList('eyes').length > 0;
}
const badge = (isCurrent) => (isCurrent ? BADGE : '');
function card(url, selected, value, label, attrs, isCurrent, isNew) {
    return `<div class="card${selected ? ' selected' : ''}${isNew ? ' is-new' : ''}" ${attrs} data-value="${value}">
        <div class="preview"><img src="${url}" decoding="async" loading="lazy"></div>${newBadge(isNew)}${badge(isCurrent)}
        <span class="num">${escapeHtml(label)}</span>
    </div>`;
}

function removalCard(selected, attrs, isCurrent) {
    return `<div class="card removal${selected ? ' selected' : ''}" ${attrs} data-value="255">
        <div class="preview">${CROSS}</div>${badge(isCurrent)}<span class="num">Aucun</span>
    </div>`;
}

function renderGrid() {
    const grid = $('#grid');
    grid.classList.remove('tiles');
    const face = state.face;
    const step = currentStep();
    if (step.type === 'parents') {
        const parentKey = state.pick[step.key];
        const side = parentKey === step.who[0] ? 0 : 1;
        const parentIds = side === 0 ? state.mothers : state.fathers;
        grid.innerHTML = parentIds.map((n, i) => card(imgParent(n), face[parentKey] === n, n, String(i + 1), `data-parent="${parentKey}"`, state.start[parentKey] === n, isNewParent(n, side))).join('');
        return;
    }
    const key = step.key;
    const overlay = state.overlays[key] || { count: 0 };
    const value = face.ov[key]?.v ?? 255;
    const startValue = state.start.ov?.[key]?.v ?? 255;
    const indexes = Array.from({ length: overlay.count }, (_, n) => n);
    if (overlay.photos) {
        grid.innerHTML = removalCard(value === 255, `data-ov="${key}"`, startValue === 255)
            + indexes.map((n) => card(imgOverlay(key, n), value === n, n, String(n + 1), `data-ov="${key}"`, startValue === n, isNewOv(key, n))).join('');
    } else {
        grid.classList.add('tiles');
        grid.innerHTML = `<div class="tile${value === 255 ? ' selected' : ''}" data-ov="${key}" data-value="255">${badge(startValue === 255)}${CROSS.replace('class="placeholder"', '')}<small>Aucun</small></div>`
            + indexes.map((n) => `<div class="tile${value === n ? ' selected' : ''}${isNewOv(key, n) ? ' is-new' : ''}" data-ov="${key}" data-value="${n}">${badge(startValue === n)}${newBadge(isNewOv(key, n))}${n + 1}</div>`).join('');
    }
}

// Face feature: a square pad (two features) beside one slider per axis.
const pct = (v) => Math.round(v * 100);
const showPct = (v) => (pct(v) > 0 ? `+${pct(v)}` : String(pct(v)));
function axisHtml(featureIndex, leftLabel, rightLabel) {
    const value = feature(featureIndex);
    return `<div class="axis">
        <div class="axis-top"><span>${escapeHtml(leftLabel)}</span><em data-val="${featureIndex}">${showPct(value)}</em><span>${escapeHtml(rightLabel)}</span></div>
        <input class="rng" type="range" min="-100" max="100" step="1" value="${pct(value)}" data-axis="${featureIndex}">
    </div>`;
}
function padHtml(i) {
    const featureDef = FEATURES[i];
    const header = `<div class="feat-head"><b>${escapeHtml(featureDef.label)}</b><button class="feat-reset" type="button" title="Remettre l'actuel">${RESET}</button></div>`;
    if (featureDef.line !== undefined) return `<div class="feat" data-feat="${i}">${header}<div class="feat-body line-only">${axisHtml(featureDef.line, featureDef.left, featureDef.right)}</div></div>`;
    const x = feature(featureDef.x), y = feature(featureDef.y);
    return `<div class="feat" data-feat="${i}">${header}
        <div class="feat-body">
            <div class="pad" data-x="${featureDef.x}" data-y="${featureDef.y}"><span class="dot" style="left:${(x + 1) * 50}%;top:${(y + 1) * 50}%"></span></div>
            <div class="axes">${axisHtml(featureDef.x, featureDef.left, featureDef.right)}${axisHtml(featureDef.y, featureDef.top, featureDef.bottom)}</div>
        </div>
    </div>`;
}

function eyesHtml() {
    const face = state.face;
    return `<div class="feat"><div class="feat-head"><b>Couleur des yeux</b><button class="feat-reset eyes-reset" type="button" title="Remettre la couleur actuelle">${RESET}</button></div><div class="eyes">${EYES.map(([name, colour], i) =>
        `<div class="tile${face.eyes === i ? ' selected' : ''}${isNewEye(i) ? ' is-new' : ''}" data-eyes="${i}" title="${escapeHtml(name)}">${badge(state.start.eyes === i)}${newBadge(isNewEye(i))}${state.eyePhotos
            ? `<img src="${imgEye(i)}" decoding="async" loading="lazy">`
            : `<span class="eye" style="background:radial-gradient(circle, #050505 0 26%, ${colour} 30% 70%, #222 74%)"></span>`}
        <small>${escapeHtml(name)}</small></div>`).join('')}</div></div>`;
}

// Renders every face feature in one list, grouped by part; the part icons scroll to a group.
function renderFeatures() {
    const featuresList = $('#features');
    const savedScrollTop = featuresList.scrollTop;
    featuresList.innerHTML = STEPS.filter((step) => step.type === 'features').map((step) => `<section class="fgroup" id="g-${step.key}">
        <h3><span class="sic">${STEP_ICONS[step.key] || ''}</span>${escapeHtml(step.label)}</h3>
        ${step.feats.map(padHtml).join('')}${step.eyes ? eyesHtml() : ''}
    </section>`).join('');
    featuresList.scrollTop = savedScrollTop;
    paintRanges(featuresList);
}
// Scroll spy: highlights the visible group, paused while a click scrolls to a group.
let spyPause = 0;
$('#features').addEventListener('scrollend', () => { spyPause = 0; });
$('#features').addEventListener('scroll', () => {
    if (currentStep().type !== 'features' || Date.now() < spyPause) return;
    const featuresList = $('#features');
    let current = null;
    featuresList.querySelectorAll('.fgroup').forEach((group) => { if (group.offsetTop - featuresList.offsetTop <= featuresList.scrollTop + 40) current = group.id.slice(2); });
    if (featuresList.scrollTop + featuresList.clientHeight >= featuresList.scrollHeight - 4) current = featuresList.querySelector('.fgroup:last-child')?.id.slice(2) || current;
    const i = STEPS.findIndex((step) => step.key === current);
    if (i >= 0 && i !== state.step) { state.step = i; markStep(); }
});

// Updates the pad dot, sliders and values of a feature without redrawing the list.
function showFeature(featureIndex) {
    const value = feature(featureIndex);
    document.querySelectorAll(`[data-axis="${featureIndex}"]`).forEach((slider) => { if (Number(slider.value) !== pct(value)) slider.value = pct(value); paintRange(slider); });
    document.querySelectorAll(`[data-val="${featureIndex}"]`).forEach((label) => { label.textContent = showPct(value); });
    document.querySelectorAll(`.pad[data-x="${featureIndex}"] .dot`).forEach((dot) => { dot.style.left = `${(value + 1) * 50}%`; });
    document.querySelectorAll(`.pad[data-y="${featureIndex}"] .dot`).forEach((dot) => { dot.style.top = `${(value + 1) * 50}%`; });
}
$('#features').addEventListener('input', (e) => {
    const featureIndex = e.target.dataset.axis;
    if (featureIndex === undefined) return;
    setFeature(Number(featureIndex), Number(e.target.value) / 100);
    showFeature(Number(featureIndex));
});
$('#features').addEventListener('change', () => flush());

function swatches(key, selected) {
    return `<div class="swatches">${state.colours.map((colour) =>
        `<button type="button" class="swatch${selected === colour.i ? ' selected' : ''}" style="background:${colour.rgb}" data-colour="${key}" data-value="${colour.i}"></button>`).join('')}</div>`;
}

// Renders the settings of the current choice (resemblance, opacity, colour) in the right panel.
function renderSettings() {
    const face = state.face;
    const step = currentStep();
    const parts = [];
    if (step.type === 'parents') {
        parts.push(`<div class="inline-block">
            <div class="inline-title">${escapeHtml(step.mixLabel)}</div>
            <div class="mix">
                <span class="face" style="background-image:url('${imgParent(face[step.who[0]])}')"></span>
                <input class="rng" type="range" min="-100" max="100" value="${Math.round(Number(face[step.mix]) * 200 - 100)}" data-mix="${step.mix}">
                <span class="face" style="background-image:url('${imgParent(face[step.who[1]])}')"></span>
            </div>
            <div class="mix-ends"><span>Mère</span><span>Père</span></div>
        </div>`);
    } else if (step.type === 'overlay') {
        const overlay = face.ov[step.key] || { v: 255, o: 1, c: 0 };
        // Always shown so the panel does not jump; disabled while "none" is selected.
        const noneSelected = overlay.v === 255;
        const value = Math.round((overlay.o ?? 1) * 100);
        parts.push(`<div class="inline-block${noneSelected ? ' off' : ''}"><div class="inline-title">Intensité</div><label class="slider"><input class="rng" type="range" min="0" max="100" value="${value}" data-opacity="${step.key}"${noneSelected ? ' disabled' : ''}><span>${noneSelected ? '—' : `${value}%`}</span></label></div>`);
        if (state.overlays[step.key]?.colour) parts.push(`<div class="inline-block${noneSelected ? ' off' : ''}"><div class="inline-title">Couleur</div>${swatches(step.key, overlay.c)}</div>`);
    }
    $('#inline').innerHTML = parts.join('');
    $('#inline').classList.toggle('hidden', parts.length === 0);
    $('#settings').classList.add('hidden');
    paintRanges($('#inline'));
}

// Paints the filled part of a slider (from the centre for centred sliders).
function paintRange(slider) {
    const min = Number(slider.min), max = Number(slider.max), value = Number(slider.value);
    const percent = ((value - min) / (max - min)) * 100;
    if (min < 0) {
        const centrePercent = ((0 - min) / (max - min)) * 100;
        slider.style.setProperty('--from', `${Math.min(percent, centrePercent)}%`);
        slider.style.setProperty('--to', `${Math.max(percent, centrePercent)}%`);
    } else {
        slider.style.setProperty('--from', '0%');
        slider.style.setProperty('--to', `${percent}%`);
    }
}
function paintRanges(root) { root.querySelectorAll('input[type=range]').forEach(paintRange); }
document.addEventListener('input', (e) => { if (e.target.matches && e.target.matches('input[type=range]')) paintRange(e.target); });

// ---------------------------------------------------------------------------------------------------------------
// Identity: first name, last name, date of birth, sex, nationality (validated again by the server)
// ---------------------------------------------------------------------------------------------------------------

const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const NAME_RE = /^[A-Za-zÀ-ÖØ-öø-ſ' -]{2,20}$/;
const capitalise = (v) => v.trim().replace(/\s+/g, ' ').toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
const nameOk = (v) => NAME_RE.test(v.trim()) && /\p{L}/u.test(v);

function renderIdentity() {
    const identity = state.identity || {};
    const [birthYear, birthMonth, birthDay] = (identity.dob || '').split('-').map(Number);
    const year = new Date().getFullYear();
    const years = Array.from({ length: 83 }, (_, i) => year - 18 - i);
    const opt = (value, label, isSelected) => `<option value="${value}"${isSelected ? ' selected' : ''}>${escapeHtml(label)}</option>`;
    const nameField = (key, label, placeholder) => `<label class="field">
        <span class="field-label">${label}</span>
        <input type="text" maxlength="20" data-id="${key}" value="${escapeHtml(identity[key] || '')}" placeholder="${placeholder}" autocomplete="off" spellcheck="false">
        <small class="field-error" data-err="${key}"></small>
    </label>`;
    $('#identity').innerHTML = `
        <div class="id-row">${nameField('firstname', 'Prénom', 'Ex. : Lucas')}${nameField('lastname', 'Nom', 'Ex. : Martin')}</div>
        <div class="field">
            <span class="field-label">Sexe</span>
            <div class="sex-row">
                <button type="button" class="sex${identity.sex === 'm' ? ' active' : ''}" data-sex="m"><span class="sex-ic">${UI_ICONS.male}</span>Homme</button>
                <button type="button" class="sex${identity.sex === 'f' ? ' active' : ''}" data-sex="f"><span class="sex-ic">${UI_ICONS.female}</span>Femme</button>
            </div>
        </div>
        <div class="field">
            <span class="field-label">Date de naissance</span>
            <div class="dob-row">
                <select data-dob="d">${opt('', 'Jour', !birthDay)}${Array.from({ length: 31 }, (_, i) => opt(i + 1, String(i + 1), birthDay === i + 1)).join('')}</select>
                <select data-dob="m">${opt('', 'Mois', !birthMonth)}${MONTHS.map((monthName, i) => opt(i + 1, monthName, birthMonth === i + 1)).join('')}</select>
                <select data-dob="y">${opt('', 'Année', !birthYear)}${years.map((optionYear) => opt(optionYear, String(optionYear), birthYear === optionYear)).join('')}</select>
            </div>
            <small class="field-error" data-err="dob"></small>
        </div>
        <label class="field">
            <span class="field-label">Nationalité</span>
            <select data-id="nationality">${opt('', 'Choisir…', !identity.nationality)}${state.nationalities.map((n) => opt(escapeHtml(n), n, identity.nationality === n)).join('')}</select>
            <small class="field-error" data-err="nationality"></small>
        </label>
        <div class="idcard" id="idcard"></div>`;
    $('#identity').querySelectorAll('select').forEach(dropdown);
    renderCard();
}

// Custom drop-down lists: the hidden native <select> keeps the value. Long lists (nationality, year) have a
// search field; arrows, Enter, Escape and type-to-jump are supported.
let openDropdown = null;
function dropdown(select) {
    const wrap = document.createElement('div');
    wrap.className = 'dd';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'dd-btn';
    const popup = document.createElement('div');
    popup.className = 'dd-pop';
    const isLong = select.options.length > 20;
    popup.innerHTML = (isLong ? '<div class="dd-search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg><input type="text" placeholder="Rechercher…" spellcheck="false" autocomplete="off"></div>' : '')
        + '<div class="dd-list"></div>';
    const list = popup.querySelector('.dd-list');
    const search = popup.querySelector('input');
    const options = [...select.options].filter((option) => option.value !== '');
    const foldText = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    let activeIndex = -1;
    const updateLabel = () => {
        const option = select.selectedOptions[0];
        const empty = !option || option.value === '';
        button.innerHTML = `<span class="dd-value${empty ? ' dd-ph' : ''}">${escapeHtml(empty ? select.options[0].textContent : option.textContent)}</span><svg class="dd-chev" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>`;
    };
    const listItems = () => [...list.querySelectorAll('.dd-item')];
    const highlight = (i, scroll = true) => {
        const itemEls = listItems();
        if (!itemEls.length) return;
        activeIndex = Math.max(0, Math.min(itemEls.length - 1, i));
        itemEls.forEach((el, n) => el.classList.toggle('hover', n === activeIndex));
        if (scroll) {
            const el = itemEls[activeIndex];
            const top = el.offsetTop - list.offsetTop;
            if (top < list.scrollTop) list.scrollTop = top;
            else if (top + el.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top + el.offsetHeight - list.clientHeight;
        }
    };
    const fillList = (query = '') => {
        const needle = foldText(query.trim());
        const shown = options.filter((option) => !needle || foldText(option.textContent).includes(needle));
        list.innerHTML = shown.length
            ? shown.map((option) => `<button type="button" class="dd-item${option.value === select.value ? ' selected' : ''}" data-v="${escapeHtml(option.value)}">${escapeHtml(option.textContent)}<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>`).join('')
            : '<div class="dd-empty">Aucun résultat</div>';
        const selectedIndex = listItems().findIndex((el) => el.classList.contains('selected'));
        highlight(selectedIndex >= 0 ? selectedIndex : 0, false);
    };
    const close = () => { wrap.classList.remove('open'); if (openDropdown === close) openDropdown = null; };
    const open = () => {
        if (openDropdown) openDropdown();
        if (search) search.value = '';
        fillList();
        wrap.classList.add('open');
        // Open upward when there is no room below.
        const room = window.innerHeight - button.getBoundingClientRect().bottom;
        wrap.classList.toggle('up', room < 280);
        openDropdown = close;
        const selectedItem = list.querySelector('.selected');
        if (selectedItem) list.scrollTop = selectedItem.offsetTop - list.offsetTop - list.clientHeight / 2 + selectedItem.offsetHeight / 2;
        (search || button).focus();
    };
    const pick = (value) => {
        select.value = value;
        updateLabel();
        close();
        button.focus();
        select.dispatchEvent(new Event('change', { bubbles: true }));
    };
    button.onclick = () => (wrap.classList.contains('open') ? close() : open());
    list.addEventListener('mousedown', (e) => { const item = e.target.closest('.dd-item'); if (item) { e.preventDefault(); pick(item.dataset.v); } });
    list.addEventListener('mousemove', (e) => { const item = e.target.closest('.dd-item'); if (item) highlight(listItems().indexOf(item), false); });
    if (search) search.addEventListener('input', () => { fillList(search.value); list.scrollTop = 0; highlight(0, false); });
    let typed = '', typedAt = 0;
    wrap.addEventListener('keydown', (e) => {
        const isOpen = wrap.classList.contains('open');
        if (e.key === 'Escape' && isOpen) { e.stopPropagation(); close(); button.focus(); return; }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!isOpen) return open();
            highlight(activeIndex + (e.key === 'ArrowDown' ? 1 : -1));
        } else if (e.key === 'Enter' && isOpen) {
            e.preventDefault();
            const item = listItems()[activeIndex];
            if (item) pick(item.dataset.v);
        } else if (isOpen && !search && e.key.length === 1) {
            const now = Date.now();
            typed = (now - typedAt > 700 ? '' : typed) + foldText(e.key);
            typedAt = now;
            const i = listItems().findIndex((el) => foldText(el.textContent).startsWith(typed));
            if (i >= 0) highlight(i);
        }
    });
    select.classList.add('dd-native');
    select.tabIndex = -1;
    select.parentNode.insertBefore(wrap, select);
    wrap.append(select, button, popup);
    updateLabel();
}
document.addEventListener('mousedown', (e) => { if (openDropdown && !e.target.closest('.dd')) openDropdown(); });

// Renders the live identity card preview under the form.
function renderCard() {
    const identity = state.identity || {};
    const [birthYear, birthMonth, birthDay] = (identity.dob || '').split('-').map(Number);
    let age = '';
    if (birthYear && birthMonth && birthDay) {
        const now = new Date();
        age = now.getFullYear() - birthYear - ((now.getMonth() + 1 < birthMonth || (now.getMonth() + 1 === birthMonth && now.getDate() < birthDay)) ? 1 : 0);
    }
    const dash = '<span class="idc-empty">—</span>';
    const valueOrDash = (text) => (text ? escapeHtml(text) : dash);
    $('#idcard').innerHTML = `
        <div class="idc-top"><span class="idc-ic">${UI_ICONS.id}</span><b>Carte d'identité</b><small>Los Santos</small></div>
        <div class="idc-body">
            <div class="idc-photo">${identity.sex === 'f' ? UI_ICONS.female : UI_ICONS.male}</div>
            <div class="idc-lines">
                <div><span>Nom</span><b>${valueOrDash((identity.lastname || '').toUpperCase())}</b></div>
                <div><span>Prénom</span><b>${valueOrDash(identity.firstname)}</b></div>
                <div class="idc-two">
                    <div><span>Né${identity.sex === 'f' ? 'e' : ''} le</span><b>${birthYear && birthMonth && birthDay ? `${String(birthDay).padStart(2, '0')}/${String(birthMonth).padStart(2, '0')}/${birthYear}` : dash}${age !== '' ? ` <em>${age} ans</em>` : ''}</b></div>
                    <div><span>Sexe</span><b>${identity.sex === 'f' ? 'F' : 'M'}</b></div>
                </div>
                <div><span>Nationalité</span><b>${valueOrDash(identity.nationality)}</b></div>
            </div>
        </div>`;
}

function setIdentity(patch) {
    Object.assign(state.identity, patch);
    if ($('#idcard')) renderCard();
    return post('setIdentity', patch);
}
function showError(key, msg) {
    const errorEl = document.querySelector(`[data-err="${key}"]`);
    if (errorEl) errorEl.textContent = msg || '';
    const field = document.querySelector(`[data-id="${key}"]`) || document.querySelector(`[data-err="${key}"]`)?.parentElement;
    if (field) field.classList.toggle('invalid', !!msg);
}
$('#identity').addEventListener('input', (e) => {
    const fieldKey = e.target.dataset.id;
    if (fieldKey === 'firstname' || fieldKey === 'lastname') { showError(fieldKey, ''); setIdentity({ [fieldKey]: e.target.value.trim() }); }
});
$('#identity').addEventListener('focusout', (e) => {
    const fieldKey = e.target.dataset.id;
    if (fieldKey !== 'firstname' && fieldKey !== 'lastname') return;
    const name = capitalise(e.target.value);
    e.target.value = name;
    setIdentity({ [fieldKey]: name });
    showError(fieldKey, name && !nameOk(name) ? '2 à 20 lettres (accents, espaces, tirets et apostrophes acceptés).' : '');
});
$('#identity').addEventListener('change', (e) => {
    const target = e.target;
    if (target.dataset.id === 'nationality') { setIdentity({ nationality: target.value }); showError('nationality', ''); }
    if (target.dataset.dob) {
        const dobValue = (k) => $(`[data-dob="${k}"]`).value;
        const day = Number(dobValue('d')), month = Number(dobValue('m')), year = Number(dobValue('y'));
        let dob = '';
        if (day && month && year) {
            const date = new Date(year, month - 1, day);
            if (date.getMonth() !== month - 1) return showError('dob', "Cette date n'existe pas.");
            dob = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        }
        showError('dob', '');
        setIdentity({ dob });
    }
});
$('#identity').addEventListener('click', (e) => {
    const button = e.target.closest('[data-sex]');
    if (!button || button.dataset.sex === state.identity.sex || button.disabled) return;
    document.querySelectorAll('[data-sex]').forEach((sexButton) => { sexButton.disabled = true; });
    setIdentity({ sex: button.dataset.sex }).then((result) => {
        if (result) {
            state.female = !!result.female;
            if (result.overlays) { state.overlays = {}; result.overlays.forEach((o) => { state.overlays[o.key] = o; }); }
        }
        renderIdentity();
    });
});

const FIELD_NAMES = { firstname: 'le prénom', lastname: 'le nom', dob: 'la date de naissance', nationality: 'la nationalité' };
function identityMissing(field) {
    goStep(0);
    setTimeout(() => showError(field, `Indique ${FIELD_NAMES[field] || 'ce champ'} avant d'enregistrer.`), 50);
}

// ---------------------------------------------------------------------------------------------------------------
// Appearance code: heritage, face, appearance and barber look packed into a short code (bits -> base64url) with
// a check byte against typos. Nothing is stored: the code holds every value.
// ---------------------------------------------------------------------------------------------------------------

const CODE_FACE_OV = [['blemishes'], ['ageing'], ['complexion'], ['sundamage'], ['bodyblemishes']];
const CODE_BARBER_OV = [['beard', true], ['brows', true], ['makeup', false], ['blush', true], ['lipstick', true], ['chesthair', true], ['moles', false]];
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function packCode(face, barber, female) {
    const bits = [];
    const writeBits = (value, bitCount) => { value = Math.max(0, Math.min((1 << bitCount) - 1, Math.round(Number(value) || 0))); for (let i = bitCount - 1; i >= 0; i--) bits.push((value >> i) & 1); };
    writeBits(3, 3); // format version
    writeBits(female ? 1 : 0, 1);
    ['mother', 'father', 'skinMother', 'skinFather'].forEach((k) => writeBits(face[k], 6));
    writeBits(Number(face.shape) * 100, 7); writeBits(Number(face.skin) * 100, 7);
    const eyes = Number(face.eyes);
    writeBits(eyes >= 0 && eyes <= 31 ? eyes : 0, 5); // unset eye colour packs as the default colour 0
    const featureValues = face.features.map((featureValue) => Math.round(Number(featureValue) * 100));
    featureValues.forEach((featureValue) => writeBits(featureValue !== 0 ? 1 : 0, 1));
    featureValues.forEach((featureValue) => { if (featureValue !== 0) writeBits(featureValue + 100, 8); });
    CODE_FACE_OV.forEach(([k, colour]) => {
        const overlay = face.ov[k];
        const isPresent = overlay && overlay.v !== 255 && overlay.v !== undefined;
        writeBits(isPresent ? 1 : 0, 1);
        if (isPresent) { writeBits(overlay.v, 5); writeBits((overlay.o ?? 1) * 100, 7); if (colour) writeBits(overlay.c, 6); }
    });
    writeBits(barber ? 1 : 0, 1);
    if (barber) {
        writeBits(barber.hair, 9); writeBits(barber.hairTex, 5); writeBits(barber.color, 6); writeBits(barber.highlight, 6);
        CODE_BARBER_OV.forEach(([k, colour]) => {
            const value = barber[k];
            const isPresent = value !== undefined && value !== 255 && value !== null;
            writeBits(isPresent ? 1 : 0, 1);
            if (isPresent) { writeBits(value, 7); writeBits((barber[`${k}Opacity`] ?? 1) * 100, 7); if (colour) writeBits(barber[`${k}Color`], 6); }
        });
    }
    while (bits.length % 8) bits.push(0);
    const bytes = [];
    for (let i = 0; i < bits.length; i += 8) bytes.push(bits.slice(i, i + 8).reduce((byteValue, bit) => (byteValue << 1) | bit, 0));
    bytes.push(checkByte(bytes));
    let out = '', buffer = 0, bufferBits = 0;
    bytes.forEach((byte) => { buffer = (buffer << 8) | byte; bufferBits += 8; while (bufferBits >= 6) { bufferBits -= 6; out += B64[(buffer >> bufferBits) & 63]; } buffer &= (1 << bufferBits) - 1; });
    if (bufferBits) out += B64[(buffer << (6 - bufferBits)) & 63];
    return out;
}
function checkByte(bytes) { return bytes.reduce((hash, byte, i) => (hash * 31 + byte + i) & 255, 7); }

function unpackCode(text) {
    const clean = String(text || '').trim().replace(/\s+/g, '');
    if (!/^[A-Za-z0-9_-]{8,200}$/.test(clean)) return null;
    let buffer = 0, bufferBits = 0;
    const bytes = [];
    for (const ch of clean) { buffer = (buffer << 6) | B64.indexOf(ch); bufferBits += 6; if (bufferBits >= 8) { bufferBits -= 8; bytes.push((buffer >> bufferBits) & 255); buffer &= (1 << bufferBits) - 1; } }
    if (bytes.length < 2) return null;
    const storedCheck = bytes.pop();
    if (checkByte(bytes) !== storedCheck) return null;
    const bits = [];
    bytes.forEach((byte) => { for (let i = 7; i >= 0; i--) bits.push((byte >> i) & 1); });
    let pos = 0;
    const readBits = (bitCount) => { let value = 0; for (let i = 0; i < bitCount; i++) value = (value << 1) | (bits[pos++] || 0); return value; };
    if (readBits(3) !== 3) return null;
    const female = readBits(1) === 1;
    const face = { features: [], ov: {} };
    ['mother', 'father', 'skinMother', 'skinFather'].forEach((k) => { face[k] = readBits(6); });
    face.shape = readBits(7) / 100; face.skin = readBits(7) / 100;
    face.eyes = readBits(5);
    const presenceMask = Array.from({ length: 20 }, () => readBits(1));
    face.features = presenceMask.map((isPresent) => (isPresent ? (readBits(8) - 100) / 100 : 0));
    CODE_FACE_OV.forEach(([k, colour]) => {
        if (readBits(1)) { const v = readBits(5), o = readBits(7) / 100; face.ov[k] = { v, o, c: colour ? readBits(6) : 0 }; } else face.ov[k] = { v: 255, o: 1, c: 0 };
    });
    let barber = null;
    if (readBits(1)) {
        barber = { hair: readBits(9), hairTex: readBits(5), color: readBits(6), highlight: readBits(6) };
        CODE_BARBER_OV.forEach(([k, colour]) => {
            if (readBits(1)) { barber[k] = readBits(7); barber[`${k}Opacity`] = readBits(7) / 100; barber[`${k}Color`] = colour ? readBits(6) : 0; } else barber[k] = 255;
        });
    }
    if (pos > bits.length) return null;
    return { female, face, barber };
}

async function openCode() {
    flush();
    const result = await post('getCode');
    if (!result || !result.face) return;
    const face = normaliseFace(result.face);
    $('#code-value').value = packCode(face, result.barber, result.female);
    $('#code-input').value = '';
    $('#code-msg').textContent = '';
    $('#code-msg').className = 'code-msg';
    $('#codebox').classList.remove('hidden');
}
function closeCode() { $('#codebox').classList.add('hidden'); }
$('#code').onclick = openCode;
$('#code-icon').innerHTML = UI_ICONS.code;
$('#code-close').onclick = closeCode;
$('#codebox').addEventListener('mousedown', (e) => { if (e.target.id === 'codebox') closeCode(); });
$('#code-copy').onclick = () => {
    const codeInput = $('#code-value');
    codeInput.select();
    document.execCommand('copy');
    codeInput.blur();
    $('#code-copy').textContent = 'Copié !';
    setTimeout(() => { $('#code-copy').textContent = 'Copier'; }, 1500);
};
$('#code-apply').onclick = async () => {
    const msg = $('#code-msg');
    const data = unpackCode($('#code-input').value);
    if (!data) { msg.textContent = 'Code invalide : vérifie qu’il est complet et sans faute.'; msg.className = 'code-msg error'; return; }
    const result = await post('applyCode', { face: { ...data.face, features: data.face.features }, barber: data.barber });
    if (!result || !result.ok) { msg.textContent = "Le code n'a pas pu être appliqué."; msg.className = 'code-msg error'; return; }
    state.face = normaliseFace(result.face);
    render();
    const isOtherSex = data.female !== state.female;
    msg.textContent = isOtherSex
        ? `Skin appliqué. Ce code vient d'un personnage ${data.female ? 'féminin' : 'masculin'} : la coiffure peut être différente.`
        : 'Skin appliqué.';
    msg.className = 'code-msg ok';
    $('#code-value').value = packCode(state.face, data.barber, state.female);
};

// Keyboard: arrows and the game's move keys. Letters come from the game (state.moveKeys, e.g. ZQSD on AZERTY);
// WASD by position as a fallback.
const ARROWS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const PHYSICAL = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };
function moveDir(e) {
    if (ARROWS[e.key]) return ARROWS[e.key];
    const keys = state.moveKeys || {};
    const letter = (e.key || '').toUpperCase();
    for (const dir of ['up', 'down', 'left', 'right']) {
        if (keys[dir] && keys[dir] === letter) return dir;
    }
    const hasAll = keys.up && keys.down && keys.left && keys.right;
    return hasAll ? null : PHYSICAL[e.code] || null;
}
// Scrolls a list just enough to show the element.
function revealIn(wrap, el) {
    if (!wrap || !el) return;
    const wrapRect = wrap.getBoundingClientRect(), elRect = el.getBoundingClientRect();
    if (elRect.top < wrapRect.top) wrap.scrollTop -= wrapRect.top - elRect.top + 8;
    else if (elRect.bottom > wrapRect.bottom) wrap.scrollTop += elRect.bottom - wrapRect.bottom + 8;
}
// Selects the previous / next item of a list, as a click would.
function stepCards(container, selector, dir, wrap) {
    const cards = [...container.querySelectorAll(selector)];
    if (!cards.length) return;
    const selectedIndex = cards.findIndex((card) => card.classList.contains('selected'));
    const nextIndex = selectedIndex < 0 ? 0 : Math.max(0, Math.min(cards.length - 1, selectedIndex + dir));
    if (nextIndex === selectedIndex) return;
    cards[nextIndex].click();
    revealIn(wrap || container, container.querySelector(`${selector}.selected`) || cards[nextIndex]);
}

// ---------------------------------------------------------------------------------------------------------------
// Interaction
// ---------------------------------------------------------------------------------------------------------------

function onPick(e) {
    const face = state.face;
    const choice = e.target.closest('[data-value], [data-eyes]');
    if (!choice) return;
    if (choice.dataset.parent) {
        face[choice.dataset.parent] = Number(choice.dataset.value);
        send({ [choice.dataset.parent]: face[choice.dataset.parent] }, true);
        renderPick();
        renderGrid();
        renderSettings();
    } else if (choice.dataset.eyes !== undefined) {
        face.eyes = Number(choice.dataset.eyes);
        send({ eyes: face.eyes }, true);
        renderFeatures();
    } else if (choice.dataset.ov) {
        const key = choice.dataset.ov;
        face.ov[key] = face.ov[key] || { v: 255, o: 1, c: 0 };
        face.ov[key].v = Number(choice.dataset.value);
        if (face.ov[key].v !== 255 && !(face.ov[key].o > 0)) face.ov[key].o = 1;
        send({ ov: { [key]: { v: face.ov[key].v, o: face.ov[key].o } } }, true);
        renderGrid();
        renderSettings();
    }
}
$('#grid').addEventListener('click', onPick);
$('#features').addEventListener('click', onPick);

$('#inline').addEventListener('input', (e) => {
    const target = e.target;
    const face = state.face;
    if (target.dataset.mix) {
        // Centred slider: 0 in the middle (half mother, half father).
        face[target.dataset.mix] = (Number(target.value) + 100) / 200;
        send({ [target.dataset.mix]: face[target.dataset.mix] });
    } else if (target.dataset.opacity) {
        const key = target.dataset.opacity;
        face.ov[key].o = Number(target.value) / 100;
        target.parentElement.querySelector('span').textContent = `${target.value}%`;
        send({ ov: { [key]: { o: face.ov[key].o } } });
    }
});
$('#inline').addEventListener('change', () => flush());
$('#inline').addEventListener('click', (e) => {
    const button = e.target.closest('[data-colour]');
    if (!button) return;
    const key = button.dataset.colour;
    state.face.ov[key].c = Number(button.dataset.value);
    send({ ov: { [key]: { c: state.face.ov[key].c } } }, true);
    renderSettings();
});

// Pads: the dot follows the mouse while the button is held, even outside the pad.
let padDrag = null;
function padMove(e) {
    const { el: pad, rect } = padDrag;
    const ratioX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ratioY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setFeature(Number(pad.dataset.x), ratioX * 2 - 1);
    setFeature(Number(pad.dataset.y), ratioY * 2 - 1);
    showFeature(Number(pad.dataset.x));
    showFeature(Number(pad.dataset.y));
}
function featureNumbers(featureDef) { return featureDef.line !== undefined ? [featureDef.line] : [featureDef.x, featureDef.y]; }
$('#features').addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    const resetButton = e.target.closest('.feat-reset');
    if (resetButton && resetButton.classList.contains('eyes-reset')) {
        // Eye colour: back to the value from when /skin opened.
        if (state.face.eyes !== state.start.eyes) { state.face.eyes = state.start.eyes; send({ eyes: state.face.eyes }, true); renderFeatures(); }
        return;
    }
    if (resetButton) {
        // Back to the values from when /skin opened.
        featureNumbers(FEATURES[Number(resetButton.closest('.feat').dataset.feat)]).forEach((featureIndex) => { setFeature(featureIndex, Number(state.start.features[featureIndex] ?? 0)); showFeature(featureIndex); });
        flush();
        return;
    }
    const pad = e.target.closest('.pad');
    if (!pad) return;
    e.preventDefault();
    padDrag = { el: pad, rect: pad.getBoundingClientRect() };
    pad.classList.add('dragging');
    padMove(e);
});
document.addEventListener('mousemove', (e) => { if (padDrag) padMove(e); });
document.addEventListener('mouseup', () => {
    if (!padDrag) return;
    padDrag.el.classList.remove('dragging');
    padDrag = null;
    flush();
});
$('#features').addEventListener('dblclick', (e) => {
    const target = e.target.closest('.pad, input[data-axis]');
    if (!target) return;
    const featureIndexes = target.classList.contains('pad') ? [Number(target.dataset.x), Number(target.dataset.y)] : [Number(target.dataset.axis)];
    featureIndexes.forEach((featureIndex) => { setFeature(featureIndex, 0); showFeature(featureIndex); });
    flush();
});

// Section reset (toolbar button): every category of the current section back to its value from when /skin
// opened, after confirmation.
function sectionPatch(section) {
    let patch = null;
    STEPS.filter((step) => step.section === section).forEach((step) => { const stepPatch = resetPatch(step); if (stepPatch) patch = merge(patch || {}, stepPatch); });
    return patch;
}
const SECTION_NAMES = { heritage: 'l’hérédité', features: 'le visage', appearance: 'l’apparence' };
const ICON_RESET_ALL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 3.8v4.5h4.5"/></svg>';
$('#reset').onclick = () => {
    if (modalOpen()) return;
    const section = currentStep().section;
    const patch = sectionPatch(section);
    if (!patch) return;
    openModal({
        iconHtml: ICON_RESET_ALL,
        title: 'Tout remettre comme avant ?',
        body: escapeHtml(`Tout ${SECTION_NAMES[section] ? `ce que tu as modifié dans ${SECTION_NAMES[section]}` : 'ce que tu as modifié ici'} revient comme à l’ouverture de la création du personnage.`),
        no: 'Garder', yes: 'Tout remettre',
        onYes: () => {
            const face = state.face;
            Object.entries(patch).forEach(([field, value]) => {
                if (field === 'features') Object.entries(value).forEach(([featureIndex, featureValue]) => { face.features[featureIndex] = featureValue; });
                else if (field === 'ov') Object.entries(value).forEach(([key, o]) => { face.ov[key] = { ...o }; });
                else face[field] = value;
            });
            send(patch, true);
            render();
        },
    });
};

let modalAction = null;
function openModal({ iconHtml, title, body, no, yes, onYes }) {
    $('#modal-icon').innerHTML = iconHtml;
    $('#modal-title').textContent = title;
    $('#modal-body').innerHTML = body;
    $('#modal-no').textContent = no;
    $('#modal-yes').textContent = yes;
    modalAction = onYes;
    $('#modal').classList.remove('hidden');
}
function closeModal() { modalAction = null; $('#modal').classList.add('hidden'); }
const modalOpen = () => !$('#modal').classList.contains('hidden');
$('#modal-no').onclick = closeModal;
$('#modal-yes').onclick = () => { const action = modalAction; closeModal(); if (action) action(); };
$('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal') closeModal(); });

$('#cancel').onclick = () => confirmQuit();
// Quit / Escape: asks for confirmation, unsaved changes are lost.
const ICON_QUIT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M9 16l-4-4 4-4M5 12h10"/></svg>';
function confirmQuit() {
    if (modalOpen()) return;
    openModal({
        iconHtml: ICON_QUIT,
        title: 'Quitter sans enregistrer ?',
        body: escapeHtml(document.body.classList.contains('skin-mode')
            ? 'Tout ce que tu as modifié depuis l’ouverture de la création du personnage sera perdu.'
            : 'Tout ce que tu as essayé et pas encore acheté sera perdu.'),
        no: 'Rester', yes: 'Quitter',
        onYes: () => post('cancel'),
    });
}

$('#buy').onclick = () => { flush(); post('buy', {}); };
$('#recenter').onclick = () => post('recenter');
// Character light toggle (drawn locally only, kept between tabs).
function showLight(on) { $('#light').classList.toggle('on', !!on); }
$('#light').onclick = () => post('light', {}).then((r) => showLight(r && r.on));


// ---------------------------------------------------------------------------------------------------------------
// Creator tab rail
// ---------------------------------------------------------------------------------------------------------------

function renderHub(skin) {
    state.skin = skin;
    document.body.classList.add('skin-mode');
    const hub = $('#hub');
    if (hub.parentElement !== $('#ui')) $('#ui').appendChild(hub);
    hub.innerHTML = '';
    hub.classList.remove('hidden');
    skin.tabs.forEach((tab) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'hub-tab' + (tab.key === skin.active ? ' active' : '');
        button.innerHTML = `<span class="hub-ic">${tab.icon || ''}</span><span class="hub-label"></span>`;
        button.querySelector('.hub-label').textContent = tab.label;
        button.onclick = () => { if (!button.classList.contains('active')) { flush(); post('buy', { hub: tab.key }); } };
        hub.appendChild(button);
    });
}

// ---------------------------------------------------------------------------------------------------------------
// Resizable panel width
// ---------------------------------------------------------------------------------------------------------------

const PANEL_MIN = 480;
const panelMax = () => Math.max(PANEL_MIN, Math.min(960, Math.round(window.innerWidth * 0.5)));
const COLUMN_STEP = (960 - PANEL_MIN) / 3;
function gridColumns() {
    return Math.max(3, Math.min(6, 3 + Math.floor((state.panelWidth - PANEL_MIN + COLUMN_STEP / 2) / COLUMN_STEP)));
}
function applyColumns() {
    const grid = $('#grid');
    grid.style.gridTemplateColumns = `repeat(${gridColumns() + (grid.classList.contains('tiles') ? 1 : 0)}, minmax(0, 1fr))`;
    $('#features').style.setProperty('--fcols', state.panelWidth >= 720 ? 3 : 2);
    $('#features').style.setProperty('--ecols', gridColumns() + 1);
}
function setPanelWidth(width, persist) {
    state.panelWidth = Math.max(PANEL_MIN, Math.min(panelMax(), Math.round(width) || PANEL_MIN));
    $('#shop').style.width = `${state.panelWidth}px`;
    applyColumns();
    if (persist) post('setPanelWidth', { width: state.panelWidth });
}
let panelResize = null;
$('#collapse').addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    panelResize = { x: e.clientX, width: state.panelWidth, moved: false };
    document.body.classList.add('resizing');
});
document.addEventListener('mousemove', (e) => {
    if (!panelResize) return;
    const dx = panelResize.x - e.clientX;
    if (Math.abs(dx) > 3) panelResize.moved = true;
    if (panelResize.moved && !$('#shop').classList.contains('collapsed')) setPanelWidth(panelResize.width + dx, false);
});
document.addEventListener('mouseup', () => {
    if (!panelResize) return;
    const endedResize = panelResize;
    panelResize = null;
    document.body.classList.remove('resizing');
    if (endedResize.moved) post('setPanelWidth', { width: state.panelWidth });
    else $('#shop').classList.toggle('collapsed');
});
window.addEventListener('resize', () => setPanelWidth(state.panelWidth, false));

// Dragging the scene turns the player (left/right) and moves the camera (up/down); the wheel zooms.
let sceneDrag = null;
const onPanel = (e) => e.target.closest('#shop, #hub, #settings, #toolbar, .brand, #modal, #codebox');
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('mousedown', (e) => {
    if (e.button === 0 && !onPanel(e)) {
        sceneDrag = { x: e.clientX, y: e.clientY };
        document.body.classList.add('dragging');
    }
});
document.addEventListener('mouseup', (e) => {
    if (e.button !== 0 || !sceneDrag) return;
    sceneDrag = null;
    document.body.classList.remove('dragging');
});
document.addEventListener('mousemove', (e) => {
    if (!sceneDrag) return;
    const dx = e.clientX - sceneDrag.x;
    const dy = e.clientY - sceneDrag.y;
    if (Math.abs(dx) >= 3) { post('rotate', { amount: dx * 0.6 }); sceneDrag.x = e.clientX; }
    if (Math.abs(dy) >= 3) { post('camera', { dy }); sceneDrag.y = e.clientY; }
});
document.addEventListener('wheel', (e) => {
    if (onPanel(e) || $('#ui').classList.contains('hidden')) return;
    post('camera', { zoom: e.deltaY > 0 ? 1 : -1 });
}, { passive: true });
document.addEventListener('keydown', (e) => {
    if ($('#ui').classList.contains('hidden')) return;
    if (e.key === 'Escape') {
        if (openDropdown) return openDropdown();
        if (!$('#codebox').classList.contains('hidden')) return closeCode();
        return modalOpen() ? closeModal() : confirmQuit();
    }
    if (e.key === 'Enter' && modalOpen()) $('#modal-yes').click();
    if (modalOpen() || !$('#codebox').classList.contains('hidden') || openDropdown) return;
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) && e.target.type !== 'range') return;
    const dir = moveDir(e);
    if (!dir) return;
    const step = currentStep();
    const vertical = dir === 'up' || dir === 'down' ? (dir === 'up' ? -1 : 1) : 0;
    const side = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
    // Heritage and appearance: up / down = list, left / right = resemblance or opacity.
    // Face: up / down = eye colour only.
    if (step.type === 'parents' || step.type === 'overlay') {
        e.preventDefault();
        if (vertical) stepCards($('#grid'), '[data-value]', vertical, $('#grid-wrap'));
        else nudgeRange($(step.type === 'parents' ? '#inline [data-mix]' : '#inline [data-opacity]'), side * (step.type === 'parents' ? 10 : 5));
    } else if (step.type === 'features' && vertical) {
        e.preventDefault();
        stepCards($('#features'), '[data-eyes]', vertical);
    }
});

// Moves a slider by one step from the keyboard, as if dragged.
function nudgeRange(input, delta) {
    if (!input || input.disabled) return;
    const value = Math.max(Number(input.min), Math.min(Number(input.max), Number(input.value) + delta));
    if (value === Number(input.value)) return;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
}

// ---------------------------------------------------------------------------------------------------------------
// Messages from the game
// ---------------------------------------------------------------------------------------------------------------

function normaliseFace(face) {
    // Lua arrays arrive 1-based: normalised to features[0..19].
    const features = Array.isArray(face.features) ? face.features : Object.values(face.features || {});
    face.features = Array.from({ length: 20 }, (_, i) => Number(features[i] ?? 0));
    face.ov = face.ov && !Array.isArray(face.ov) ? face.ov : {};
    if (face.skinMother === undefined) face.skinMother = face.mother;
    if (face.skinFather === undefined) face.skinFather = face.father;
    return face;
}

window.addEventListener('message', (event) => {
    const data = event.data || {};
    switch (data.action) {
        case 'open':
            $('#ui').classList.remove('fade-out');
            requestAnimationFrame(() => requestAnimationFrame(() => post('shown'))); // drawn: the previous editor's menu can be hidden
            post('light', { get: true }).then((r) => showLight(r && r.on));
            state.face = normaliseFace(data.face || {});
            state.newItems = data.newItems || {};
            if (data.newItems && data.newItems.color) {
                const root = document.documentElement.style;
                root.setProperty('--new', data.newItems.color);
                const hexMatch = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(data.newItems.color);
                if (hexMatch) root.setProperty('--new-glow', `rgba(${parseInt(hexMatch[1], 16)}, ${parseInt(hexMatch[2], 16)}, ${parseInt(hexMatch[3], 16)}, 0.22)`);
            }
            state.start = normaliseFace(JSON.parse(JSON.stringify(data.start || data.face || {})));
            state.step = firstStepOf(data.section || 'heritage');
            state.eyePhotos = !!data.eyePhotos;
            state.moveKeys = data.moveKeys || {};
            state.identity = data.identity || { firstname: '', lastname: '', dob: '', nationality: '', sex: data.female ? 'f' : 'm' };
            state.nationalities = data.nationalities || [];
            state.female = !!data.female;
            state.mothers = data.mothers || [];
            state.fathers = data.fathers || [];
            state.colours = data.colours || [];
            state.overlays = {};
            (data.overlays || []).forEach((o) => { state.overlays[o.key] = o; });
            setPanelWidth(data.panelWidth || PANEL_MIN, false);
            renderHub(data.skin);
            $('#ui').classList.remove('hidden');
            render();
            break;
        case 'section':
            state.step = firstStepOf(data.section);
            if (state.skin) { state.skin.active = data.active; renderHub(state.skin); }
            render();
            break;
        case 'identityMissing':
            identityMissing(data.field);
            break;
        case 'close':
            if (data.fade && !$('#ui').classList.contains('hidden')) {
                $('#ui').classList.add('fade-out');
                setTimeout(() => { if ($('#ui').classList.contains('fade-out')) { $('#ui').classList.remove('fade-out'); $('#ui').classList.add('hidden'); } }, 120);
                closeModal();
                break;
            }
            closeModal();
            closeCode();
            $('#ui').classList.add('hidden');
            break;
    }
});

// ---------------------------------------------------------------------------------------------------------------
// Category reset (button beside the title): restores the current category to its value from when /skin opened;
// other categories keep their changes.
// ---------------------------------------------------------------------------------------------------------------
const near = (a, b) => Math.abs(Number(a ?? 0) - Number(b ?? 0)) < 0.001;
function featIndices(step) {
    const list = [];
    (step.feats || []).forEach((i) => { const featureDef = FEATURES[i]; [featureDef.x, featureDef.y, featureDef.line].forEach((featureIndex) => { if (featureIndex !== undefined) list.push(featureIndex); }); });
    return list;
}
// Returns the patch that would reset this step (null when nothing differs).
function resetPatch(step) {
    const face = state.face, startFace = state.start;
    if (!startFace || !step) return null;
    const patch = {};
    if (step.type === 'parents') {
        [...step.who, step.mix].forEach((k) => { if (!near(face[k], startFace[k])) patch[k] = startFace[k]; });
    } else if (step.type === 'features') {
        featIndices(step).forEach((n) => { if (!near(face.features[n], startFace.features[n])) (patch.features ||= {})[n] = startFace.features[n]; });
        if (step.eyes && face.eyes !== startFace.eyes) patch.eyes = startFace.eyes;
    } else if (step.type === 'overlay') {
        const current = face.ov[step.key] || { v: 255, o: 1, c: 0 }, initial = startFace.ov[step.key] || { v: 255, o: 1, c: 0 };
        if (current.v !== initial.v || !near(current.o ?? 1, initial.o ?? 1) || (current.c ?? 0) !== (initial.c ?? 0)) patch.ov = { [step.key]: { v: initial.v, o: initial.o ?? 1, c: initial.c ?? 0 } };
    }
    return Object.keys(patch).length ? patch : null;
}
function renderCatReset() {
    const step = currentStep();
    const button = $('#cat-reset');
    button.classList.toggle('hidden', !step || step.type === 'identity' || step.type === 'features');
    button.disabled = !resetPatch(step);
    $('#reset').disabled = !step || !sectionPatch(step.section);
}
$('#cat-reset').onclick = () => {
    const step = currentStep();
    const patch = resetPatch(step);
    if (!patch) return;
    const face = state.face;
    Object.entries(patch).forEach(([field, value]) => {
        if (field === 'features') Object.entries(value).forEach(([featureIndex, featureValue]) => { face.features[featureIndex] = featureValue; });
        else if (field === 'ov') Object.assign(face.ov, JSON.parse(JSON.stringify(value)));
        else face[field] = value;
    });
    send(patch, true);
    if (step.type === 'features') { renderFeatures(); renderCatReset(); } else render();
};

// Character reset: restores the default face and removes hair cut, overlays, clothes and tattoos (identity kept).
// Nothing is saved until the player confirms.
function askResetCharacter(onDone) {
    openModal({
        iconHtml: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.2"/><path d="M5.5 20c.6-3.3 3.1-5.4 6.5-5.4 1.2 0 2.3.3 3.2.8"/><path d="M15.5 19.5a3.2 3.2 0 1 0 1-4.3M16 13.4v2.2h2.2"/></svg>',
        title: 'Réinitialiser le personnage ?',
        body: escapeHtml('Tout le personnage repart de zéro : visage, apparence, coiffure, vêtements et tatouages. '
            + "L'identité est gardée. Rien n'est enregistré avant « Enregistrer », et Quitter remet le personnage d'avant."),
        no: 'Annuler', yes: 'Tout réinitialiser',
        onYes: async () => { const result = await post('resetCharacter'); if (result) onDone(result); },
    });
}
$('#reset-char').onclick = () => askResetCharacter((result) => { if (result.face) { state.face = normaliseFace(result.face); render(); } });

setupJumpToSelected($('#grid-wrap'));
