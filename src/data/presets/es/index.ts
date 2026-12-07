import { computeSyncHash } from '../../../core/model/commandEngine';
import type {
  AacElement,
  CommandAction,
  ElementPlacement,
  GrammarRole,
  Page,
  PageLayout,
  PageSet,
  ScanGroup,
  UserProfile,
} from '../../../core/model/types';
import { createDefaultSettings } from '../../../core/model/types';

interface CellSpec {
  id: string;
  label: string;
  vocalization?: string;
  role: GrammarRole;
  symbolId?: string;
  commands?: CommandAction[];
  linkIndicator?: 'none' | 'folder' | 'arrow';
}

function makeElement(spec: CellSpec): AacElement {
  return {
    id: spec.id,
    elementType: 'button',
    label: spec.label,
    vocalization: spec.vocalization,
    role: spec.role,
    symbol: spec.symbolId ? { provider: 'local', id: spec.symbolId, alt: spec.label } : undefined,
    linkIndicator: spec.linkIndicator ?? 'none',
    commands: spec.commands ?? [{ type: 'do_message', mode: 'append_and_speak' }],
  };
}

function buildGridLayout(
  cols: number,
  rows: number,
  orderedIds: Array<string | null>,
  scanGroups: ScanGroup[] = [],
): PageLayout {
  const placements: ElementPlacement[] = [];
  for (let i = 0; i < Math.min(orderedIds.length, cols * rows); i++) {
    const id = orderedIds[i];
    if (!id) continue;
    placements.push({
      elementId: id,
      col: i % cols,
      row: Math.floor(i / cols),
      colSpan: 1,
      rowSpan: 1,
      visible: true,
    });
  }
  return {
    dimensionKey: `${cols}x${rows}`,
    cols,
    rows,
    placements,
    scanGroups,
  };
}

function finalizePageSet(ps: Omit<PageSet, 'syncHash'>): PageSet {
  const syncHash = computeSyncHash({
    id: ps.id,
    activeGridDimension: ps.activeGridDimension,
    pages: ps.pages,
    elements: ps.elements,
  });
  return { ...ps, syncHash };
}

export function createCoreEsPageSet(): PageSet {
  const now = Date.now();
  const elements: Record<string, AacElement> = {};
  const add = (spec: CellSpec) => {
    elements[spec.id] = makeElement(spec);
    return spec.id;
  };

  // Core words (motor-consistent positions across 2x2, 4x4, 6x6)
  const elYo = add({ id: 'core-yo', label: 'yo', role: 'pronoun', symbolId: 'i' });
  const elTu = add({ id: 'core-tu', label: 'tú', role: 'pronoun', symbolId: 'you' });
  const elNosotros = add({ id: 'core-nosotros', label: 'nosotros', role: 'pronoun', symbolId: 'we' });
  const elQuiero = add({ id: 'core-quiero', label: 'quiero', role: 'verb', symbolId: 'want' });
  const elNecesito = add({ id: 'core-necesito', label: 'necesito', role: 'verb', symbolId: 'help' });
  const elIr = add({ id: 'core-ir', label: 'ir', role: 'verb', symbolId: 'go' });
  const elHacer = add({ id: 'core-hacer', label: 'hacer', role: 'verb', symbolId: 'make' });
  const elVer = add({ id: 'core-ver', label: 'ver', role: 'verb', symbolId: 'look' });
  const elComer = add({ id: 'core-comer', label: 'comer', role: 'verb', symbolId: 'eat' });
  const elMas = add({ id: 'core-mas', label: 'más', role: 'adjective', symbolId: 'more' });
  const elSi = add({ id: 'core-si', label: 'sí', role: 'social', symbolId: 'yes' });
  const elNo = add({ id: 'core-no', label: 'no', role: 'negation', symbolId: 'no' });
  const elParar = add({ id: 'core-parar', label: 'parar', role: 'negation', symbolId: 'stop' });
  const elAyuda = add({ id: 'core-ayuda', label: 'ayuda', role: 'negation', symbolId: 'help' });
  const elQue = add({ id: 'core-que', label: 'qué', role: 'question', symbolId: 'question' });
  const elGusta = add({ id: 'core-gusta', label: 'me gusta', role: 'adjective', symbolId: 'like' });
  const elAhora = add({ id: 'core-ahora', label: 'ahora', role: 'adjective', symbolId: 'time' });
  const elGrande = add({ id: 'core-grande', label: 'mucho', role: 'adjective', symbolId: 'big' });
  const elDormir = add({ id: 'core-dormir', label: 'dormir', role: 'verb', symbolId: 'sleep' });
  const elJugar = add({ id: 'core-jugar', label: 'jugar', role: 'verb', symbolId: 'play' });

  // Navigation folder links (Visit Mode enabled on category folders for automatic return!)
  const elLinkFood = add({
    id: 'nav-comida',
    label: 'Comida',
    role: 'navigation',
    symbolId: 'eat',
    linkIndicator: 'folder',
    commands: [{ type: 'link', pageId: 'page-food', isVisit: true }],
  });
  const elLinkFeelings = add({
    id: 'nav-sentimientos',
    label: 'Sentimientos',
    role: 'navigation',
    symbolId: 'happy',
    linkIndicator: 'folder',
    commands: [{ type: 'link', pageId: 'page-feelings', isVisit: true }],
  });
  const elLinkPlaces = add({
    id: 'nav-lugares',
    label: 'Lugares',
    role: 'navigation',
    symbolId: 'home',
    linkIndicator: 'folder',
    commands: [{ type: 'link', pageId: 'page-places', isVisit: true }],
  });
  const elLinkQuick = add({
    id: 'nav-charla',
    label: 'Charla rápida',
    role: 'navigation',
    symbolId: 'chat',
    linkIndicator: 'folder',
    commands: [{ type: 'link', pageId: 'page-quick', isVisit: false }],
  });

  // Food items (Visit page -> auto returns to Home after picking a word!)
  const elAgua = add({ id: 'food-agua', label: 'agua', role: 'noun', symbolId: 'water' });
  const elPan = add({ id: 'food-pan', label: 'pan', role: 'noun', symbolId: 'bread' });
  const elFruta = add({ id: 'food-fruta', label: 'fruta', role: 'noun', symbolId: 'apple' });
  const elLeche = add({ id: 'food-leche', label: 'leche', role: 'noun', symbolId: 'water' });
  const elComida = add({ id: 'food-comida', label: 'comida', role: 'noun', symbolId: 'eat' });
  const elJugo = add({ id: 'food-jugo', label: 'jugo', role: 'noun', symbolId: 'water' });
  const elHambre = add({ id: 'food-hambre', label: 'tengo hambre', role: 'social', symbolId: 'eat' });
  const elSed = add({ id: 'food-sed', label: 'tengo sed', role: 'social', symbolId: 'water' });

  // Feelings items
  const elFeliz = add({ id: 'feel-feliz', label: 'feliz', role: 'adjective', symbolId: 'happy' });
  const elTriste = add({ id: 'feel-triste', label: 'triste', role: 'adjective', symbolId: 'sad' });
  const elEnojado = add({ id: 'feel-enojado', label: 'enojado', role: 'adjective', symbolId: 'angry' });
  const elDolor = add({ id: 'feel-dolor', label: 'me duele', role: 'negation', symbolId: 'pain' });
  const elCansado = add({ id: 'feel-cansado', label: 'cansado', role: 'adjective', symbolId: 'sleep' });
  const elBien = add({ id: 'feel-bien', label: 'bien', role: 'adjective', symbolId: 'yes' });

  // Places items
  const elCasa = add({ id: 'place-casa', label: 'casa', role: 'noun', symbolId: 'home' });
  const elBano = add({ id: 'place-bano', label: 'baño', role: 'noun', symbolId: 'bathroom' });
  const elEscuela = add({ id: 'place-escuela', label: 'escuela', role: 'noun', symbolId: 'school' });
  const elMusica = add({ id: 'place-musica', label: 'música', role: 'noun', symbolId: 'music' });
  const elFamilia = add({ id: 'place-familia', label: 'familia', role: 'pronoun', symbolId: 'family' });
  const elParque = add({ id: 'place-parque', label: 'parque', role: 'noun', symbolId: 'play' });

  // QuickFires (speak immediately without cluttering message bar)
  const elHola = add({
    id: 'qf-hola',
    label: 'Hola',
    vocalization: 'Hola, ¿cómo estás?',
    role: 'social',
    symbolId: 'hello',
    commands: [{ type: 'do_message', mode: 'speak_immediate' }],
  });
  const elGracias = add({
    id: 'qf-gracias',
    label: 'Gracias',
    role: 'social',
    symbolId: 'thanks',
    commands: [{ type: 'do_message', mode: 'speak_immediate' }],
  });
  const elPorFavor = add({
    id: 'qf-porfavor',
    label: 'Por favor',
    role: 'social',
    symbolId: 'please',
    commands: [{ type: 'do_message', mode: 'speak_immediate' }],
  });
  const elAdios = add({
    id: 'qf-adios',
    label: 'Adiós',
    vocalization: 'Adiós, nos vemos pronto',
    role: 'social',
    symbolId: 'goodbye',
    commands: [{ type: 'do_message', mode: 'speak_immediate' }],
  });
  const elEspera = add({
    id: 'qf-espera',
    label: 'Espera un momento',
    role: 'social',
    symbolId: 'time',
    commands: [{ type: 'do_message', mode: 'speak_immediate' }],
  });
  const elNecesitoAyuda = add({
    id: 'qf-ayuda',
    label: 'Necesito ayuda',
    role: 'negation',
    symbolId: 'help',
    commands: [{ type: 'do_message', mode: 'speak_immediate' }],
  });
  const elNoEntiendo = add({
    id: 'qf-noentiendo',
    label: 'No entiendo',
    role: 'question',
    symbolId: 'question',
    commands: [{ type: 'do_message', mode: 'speak_immediate' }],
  });
  const elIrBano = add({
    id: 'qf-bano',
    label: 'Necesito ir al baño',
    role: 'social',
    symbolId: 'bathroom',
    commands: [{ type: 'do_message', mode: 'speak_immediate' }],
  });

  // Back button shared on subpages
  const elBack = add({
    id: 'sys-back',
    label: 'Volver',
    role: 'navigation',
    symbolId: 'home',
    linkIndicator: 'arrow',
    commands: [{ type: 'go_back' }],
  });
  const elStay = add({
    id: 'sys-stay',
    label: 'Quedarse aquí',
    role: 'navigation',
    symbolId: 'more',
    commands: [{ type: 'extend_visit' }],
  });

  // Custom ScanGroups for 4x4 Core Home (mirrors TD Snap ScanGroup blocks!)
  const core4x4ScanGroups: ScanGroup[] = [
    {
      id: 'sg-core-left',
      name: 'Personas y acciones',
      scanOrder: 0,
      stayInside: false,
      color: '#D97706',
      audioCue: 'Personas y acciones',
      positions: [
        { col: 0, row: 0 }, { col: 1, row: 0 },
        { col: 0, row: 1 }, { col: 1, row: 1 },
        { col: 0, row: 2 }, { col: 1, row: 2 },
        { col: 0, row: 3 }, { col: 1, row: 3 },
      ],
    },
    {
      id: 'sg-core-right',
      name: 'Respuestas y carpetas',
      scanOrder: 1,
      stayInside: false,
      color: '#0284C7',
      audioCue: 'Respuestas y carpetas',
      positions: [
        { col: 2, row: 0 }, { col: 3, row: 0 },
        { col: 2, row: 1 }, { col: 3, row: 1 },
        { col: 2, row: 2 }, { col: 3, row: 2 },
        { col: 2, row: 3 }, { col: 3, row: 3 },
      ],
    },
  ];

  const homePage: Page = {
    id: 'page-home',
    title: 'Vocabulario núcleo',
    type: 'grid',
    locale: 'es',
    messageBarVisible: true,
    updatedAt: now,
    layouts: {
      '2x2': buildGridLayout(2, 2, [elYo, elQuiero, elMas, elAyuda]),
      '4x4': buildGridLayout(
        4,
        4,
        [
          elYo, elQuiero, elSi, elLinkFood,
          elTu, elNecesito, elNo, elLinkFeelings,
          elIr, elComer, elMas, elLinkPlaces,
          elAyuda, elParar, elQue, elLinkQuick,
        ],
        core4x4ScanGroups,
      ),
      '6x6': buildGridLayout(6, 6, [
        elYo, elQuiero, elHacer, elSi, elGusta, elLinkFood,
        elTu, elNecesito, elVer, elNo, elMas, elLinkFeelings,
        elNosotros, elIr, elJugar, elParar, elAhora, elLinkPlaces,
        elFamilia, elComer, elDormir, elAyuda, elGrande, elLinkQuick,
        elQue, elAgua, elCasa, elBano, elFeliz, elTriste,
        elHola, elPorFavor, elGracias, elAdios, elEspera, elDolor,
      ]),
    },
  };

  const topicsPage: Page = {
    id: 'page-topics',
    title: 'Temas',
    type: 'grid',
    locale: 'es',
    messageBarVisible: true,
    updatedAt: now,
    layouts: {
      '4x4': buildGridLayout(4, 4, [
        elLinkFood, elLinkFeelings, elLinkPlaces, elLinkQuick,
        elAgua, elFeliz, elCasa, elBano,
        elFamilia, elEscuela, elMusica, elJugar,
        elBack, null, null, null,
      ]),
    },
  };

  const foodPage: Page = {
    id: 'page-food',
    title: 'Comida y bebida',
    type: 'grid',
    locale: 'es',
    messageBarVisible: true,
    updatedAt: now,
    layouts: {
      '4x4': buildGridLayout(4, 4, [
        elAgua, elPan, elFruta, elLeche,
        elComida, elJugo, elHambre, elSed,
        elMas, elSi, elNo, elGusta,
        elBack, elStay, null, null,
      ]),
    },
  };

  const feelingsPage: Page = {
    id: 'page-feelings',
    title: 'Sentimientos',
    type: 'grid',
    locale: 'es',
    messageBarVisible: true,
    updatedAt: now,
    layouts: {
      '4x4': buildGridLayout(4, 4, [
        elFeliz, elTriste, elEnojado, elDolor,
        elCansado, elBien, elAyuda, elParar,
        elYo, elNecesito, elSi, elNo,
        elBack, elStay, null, null,
      ]),
    },
  };

  const placesPage: Page = {
    id: 'page-places',
    title: 'Lugares y personas',
    type: 'grid',
    locale: 'es',
    messageBarVisible: true,
    updatedAt: now,
    layouts: {
      '4x4': buildGridLayout(4, 4, [
        elCasa, elBano, elEscuela, elParque,
        elFamilia, elMusica, elJugar, elDormir,
        elIr, elQuiero, elAhora, elMas,
        elBack, elStay, null, null,
      ]),
    },
  };

  const quickPage: Page = {
    id: 'page-quick',
    title: 'Charla rápida',
    type: 'grid',
    locale: 'es',
    messageBarVisible: true,
    updatedAt: now,
    layouts: {
      '4x4': buildGridLayout(4, 4, [
        elHola, elGracias, elPorFavor, elAdios,
        elEspera, elNecesitoAyuda, elNoEntiendo, elIrBano,
        elSi, elNo, elParar, elBien,
        elBack, null, null, null,
      ]),
    },
  };

  return finalizePageSet({
    id: 'core-es',
    name: 'Pictágora Núcleo (ES)',
    description: 'Vocabulario núcleo progresivo con carpetas en modo visita, charla rápida y cuadrículas 2x2, 4x4 y 6x6.',
    kind: 'core',
    locale: 'es',
    homePageId: homePage.id,
    topicsPageId: topicsPage.id,
    quickFiresPageId: quickPage.id,
    preferredGridDimensions: ['2x2', '4x4', '6x6'],
    activeGridDimension: '4x4',
    pages: {
      [homePage.id]: homePage,
      [topicsPage.id]: topicsPage,
      [foodPage.id]: foodPage,
      [feelingsPage.id]: feelingsPage,
      [placesPage.id]: placesPage,
      [quickPage.id]: quickPage,
    },
    elements,
    vocabLists: [
      {
        id: 'vl-primeras-palabras',
        name: 'Primeras palabras núcleo',
        words: ['yo', 'quiero', 'más', 'sí', 'no', 'ayuda', 'parar', 'agua', 'Comida'],
        updatedAt: now,
      },
    ],
    activeVocabListId: null,
    vocabPlannerEnabled: false,
    updatedAt: now,
  });
}

export function createExpressEsPageSet(): PageSet {
  const now = Date.now();
  const elements: Record<string, AacElement> = {};
  const add = (spec: CellSpec) => {
    elements[spec.id] = makeElement(spec);
    return spec.id;
  };

  const phrases: CellSpec[] = [
    { id: 'exp-1', label: 'Hola, ¿cómo estás?', role: 'social', symbolId: 'hello', commands: [{ type: 'do_message', mode: 'speak_immediate' }] },
    { id: 'exp-2', label: 'Necesito ayuda por favor', role: 'negation', symbolId: 'help', commands: [{ type: 'do_message', mode: 'speak_immediate' }] },
    { id: 'exp-3', label: 'Quiero tomar agua', role: 'noun', symbolId: 'water', commands: [{ type: 'do_message', mode: 'speak_immediate' }] },
    { id: 'exp-4', label: 'Tengo hambre', role: 'noun', symbolId: 'eat', commands: [{ type: 'do_message', mode: 'speak_immediate' }] },
    { id: 'exp-5', label: 'Necesito ir al baño', role: 'noun', symbolId: 'bathroom', commands: [{ type: 'do_message', mode: 'speak_immediate' }] },
    { id: 'exp-6', label: 'Me siento bien', role: 'adjective', symbolId: 'happy', commands: [{ type: 'do_message', mode: 'speak_immediate' }] },
    { id: 'exp-7', label: 'Algo me duele', role: 'negation', symbolId: 'pain', commands: [{ type: 'do_message', mode: 'speak_immediate' }] },
    { id: 'exp-8', label: 'Estoy cansado', role: 'adjective', symbolId: 'sleep', commands: [{ type: 'do_message', mode: 'speak_immediate' }] },
    { id: 'exp-9', label: 'Sí, está bien', role: 'social', symbolId: 'yes', commands: [{ type: 'do_message', mode: 'speak_immediate' }] },
    { id: 'exp-10', label: 'No, gracias', role: 'negation', symbolId: 'no', commands: [{ type: 'do_message', mode: 'speak_immediate' }] },
    { id: 'exp-11', label: 'Espera un momento', role: 'social', symbolId: 'time', commands: [{ type: 'do_message', mode: 'speak_immediate' }] },
    { id: 'exp-12', label: 'Muchas gracias', role: 'social', symbolId: 'thanks', commands: [{ type: 'do_message', mode: 'speak_immediate' }] },
  ];

  const ids = phrases.map(add);
  const homePage: Page = {
    id: 'express-home',
    title: 'Comunicación Exprés',
    type: 'grid',
    locale: 'es',
    messageBarVisible: true,
    updatedAt: now,
    layouts: {
      '4x3': buildGridLayout(4, 3, ids),
      '3x4': buildGridLayout(3, 4, ids),
    },
  };

  return finalizePageSet({
    id: 'express-es',
    name: 'Pictágora Exprés (ES)',
    description: 'Frases completas listas para hablar al instante con mínima navegación.',
    kind: 'express',
    locale: 'es',
    homePageId: homePage.id,
    preferredGridDimensions: ['4x3', '3x4'],
    activeGridDimension: '4x3',
    pages: { [homePage.id]: homePage },
    elements,
    vocabLists: [],
    activeVocabListId: null,
    vocabPlannerEnabled: false,
    updatedAt: now,
  });
}

export function createTextEsPageSet(): PageSet {
  const now = Date.now();
  const elements: Record<string, AacElement> = {};
  const add = (spec: CellSpec) => {
    elements[spec.id] = makeElement(spec);
    return spec.id;
  };

  const phrases: CellSpec[] = [
    { id: 'txt-1', label: 'Dame un segundo, estoy escribiendo', role: 'social', commands: [{ type: 'do_message', mode: 'speak_immediate' }] },
    { id: 'txt-2', label: '¿Puedes repetir eso por favor?', role: 'question', commands: [{ type: 'do_message', mode: 'speak_immediate' }] },
    { id: 'txt-3', label: 'Sí, exactamente', role: 'social', commands: [{ type: 'do_message', mode: 'speak_immediate' }] },
    { id: 'txt-4', label: 'No, quise decir otra cosa', role: 'negation', commands: [{ type: 'do_message', mode: 'speak_immediate' }] },
    { id: 'txt-5', label: 'Necesito un descanso', role: 'social', commands: [{ type: 'do_message', mode: 'speak_immediate' }] },
    { id: 'txt-6', label: 'Gracias por tu paciencia', role: 'social', commands: [{ type: 'do_message', mode: 'speak_immediate' }] },
    { id: 'txt-7', label: '¿Podemos hablar más despacio?', role: 'question', commands: [{ type: 'do_message', mode: 'speak_immediate' }] },
    { id: 'txt-8', label: 'Abrir teclado', role: 'navigation', commands: [{ type: 'open_keyboard' }] },
  ];

  const ids = phrases.map(add);
  const homePage: Page = {
    id: 'text-home',
    title: 'Frases rápidas (Texto)',
    type: 'grid',
    locale: 'es',
    messageBarVisible: true,
    updatedAt: now,
    layouts: {
      '4x2': buildGridLayout(4, 2, ids),
    },
  };

  return finalizePageSet({
    id: 'text-es',
    name: 'Pictágora Texto (ES)',
    description: 'Orientado a personas alfabetizadas con teclado predictivo y frases rápidas sin pictogramas.',
    kind: 'text',
    locale: 'es',
    homePageId: homePage.id,
    preferredGridDimensions: ['4x2'],
    activeGridDimension: '4x2',
    pages: { [homePage.id]: homePage },
    elements,
    vocabLists: [],
    activeVocabListId: null,
    vocabPlannerEnabled: false,
    updatedAt: now,
  });
}

export function createAphasiaEsPageSet(): PageSet {
  const now = Date.now();
  const elements: Record<string, AacElement> = {};
  const add = (spec: CellSpec) => {
    elements[spec.id] = makeElement(spec);
    return spec.id;
  };

  const ids = [
    add({ id: 'aph-1', label: 'Tengo afasia, dame tiempo para responder', role: 'social', symbolId: 'chat', commands: [{ type: 'do_message', mode: 'speak_immediate' }] }),
    add({ id: 'aph-2', label: 'Sí', role: 'social', symbolId: 'yes', commands: [{ type: 'do_message', mode: 'speak_immediate' }] }),
    add({ id: 'aph-3', label: 'No', role: 'negation', symbolId: 'no', commands: [{ type: 'do_message', mode: 'speak_immediate' }] }),
    add({ id: 'aph-4', label: 'Abrir pizarra', role: 'navigation', symbolId: 'whiteboard', commands: [{ type: 'open_whiteboard' }] }),
    add({ id: 'aph-5', label: 'Me duele aquí', role: 'negation', symbolId: 'pain', commands: [{ type: 'do_message', mode: 'speak_immediate' }] }),
    add({ id: 'aph-6', label: 'Familia', role: 'pronoun', symbolId: 'family' }),
    add({ id: 'aph-7', label: 'Necesito agua', role: 'noun', symbolId: 'water', commands: [{ type: 'do_message', mode: 'speak_immediate' }] }),
    add({ id: 'aph-8', label: 'Temporizador / Agenda', role: 'navigation', symbolId: 'time', commands: [{ type: 'open_support', support: 'mini_schedule' }] }),
  ];

  const homePage: Page = {
    id: 'aphasia-home',
    title: 'Afasia — Inicio',
    type: 'grid',
    locale: 'es',
    messageBarVisible: true,
    updatedAt: now,
    layouts: {
      '4x2': buildGridLayout(4, 2, ids),
    },
  };

  return finalizePageSet({
    id: 'aphasia-es',
    name: 'Pictágora Afasia (ES)',
    description: 'Diseñado para adultos con afasia: guiones de apoyo, pizarra de dibujo y escalas.',
    kind: 'aphasia',
    locale: 'es',
    homePageId: homePage.id,
    preferredGridDimensions: ['4x2'],
    activeGridDimension: '4x2',
    pages: { [homePage.id]: homePage },
    elements,
    vocabLists: [],
    activeVocabListId: null,
    vocabPlannerEnabled: false,
    updatedAt: now,
  });
}

export function createStarterProfile(name = 'Comunicador principal', id = 'profile-default'): UserProfile {
  const now = Date.now();
  const core = createCoreEsPageSet();
  const express = createExpressEsPageSet();
  const text = createTextEsPageSet();
  const aphasia = createAphasiaEsPageSet();
  const settings = createDefaultSettings();
  const pageSets = {
    [core.id]: core,
    [express.id]: express,
    [text.id]: text,
    [aphasia.id]: aphasia,
  };
  const syncHash = computeSyncHash({ name, activePageSetId: core.id, pageSets, settings });
  return {
    id,
    name,
    activePageSetId: core.id,
    pageSets,
    settings,
    updatedAt: now,
    syncHash,
  };
}
