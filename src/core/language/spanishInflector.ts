export interface LanguageInflector {
  locale: string;
  inflect(word: string, tag: string, originalBase?: string): string;
}

interface VerbForms {
  VIP1S: string;
  VIP2S: string;
  VIP3S: string;
  VIP1P: string;
  VIP3P: string;
  VIS1S: string;
  VIS2S: string;
  VIS3S: string;
  VIS1P: string;
  VIS3P: string;
  VIF1S: string;
  VIF2S: string;
  VIF3S: string;
  VIF1P: string;
  VIF3P: string;
  VG: string;
  VPMS: string;
}

const IRREGULAR_VERBS: Record<string, VerbForms> = {
  querer: {
    VIP1S: 'quiero', VIP2S: 'quieres', VIP3S: 'quiere', VIP1P: 'queremos', VIP3P: 'quieren',
    VIS1S: 'quise', VIS2S: 'quisiste', VIS3S: 'quiso', VIS1P: 'quisimos', VIS3P: 'quisieron',
    VIF1S: 'querré', VIF2S: 'querrás', VIF3S: 'querrá', VIF1P: 'querremos', VIF3P: 'querrán',
    VG: 'queriendo', VPMS: 'querido',
  },
  ir: {
    VIP1S: 'voy', VIP2S: 'vas', VIP3S: 'va', VIP1P: 'vamos', VIP3P: 'van',
    VIS1S: 'fui', VIS2S: 'fuiste', VIS3S: 'fue', VIS1P: 'fuimos', VIS3P: 'fueron',
    VIF1S: 'iré', VIF2S: 'irás', VIF3S: 'irá', VIF1P: 'iremos', VIF3P: 'irán',
    VG: 'yendo', VPMS: 'ido',
  },
  tener: {
    VIP1S: 'tengo', VIP2S: 'tienes', VIP3S: 'tiene', VIP1P: 'tenemos', VIP3P: 'tienen',
    VIS1S: 'tuve', VIS2S: 'tuviste', VIS3S: 'tuvo', VIS1P: 'tuvimos', VIS3P: 'tuvieron',
    VIF1S: 'tendré', VIF2S: 'tendrás', VIF3S: 'tendrá', VIF1P: 'tendremos', VIF3P: 'tendrán',
    VG: 'teniendo', VPMS: 'tenido',
  },
  hacer: {
    VIP1S: 'hago', VIP2S: 'haces', VIP3S: 'hace', VIP1P: 'hacemos', VIP3P: 'hacen',
    VIS1S: 'hice', VIS2S: 'hiciste', VIS3S: 'hizo', VIS1P: 'hicimos', VIS3P: 'hicieron',
    VIF1S: 'haré', VIF2S: 'harás', VIF3S: 'hará', VIF1P: 'haremos', VIF3P: 'harán',
    VG: 'haciendo', VPMS: 'hecho',
  },
  poder: {
    VIP1S: 'puedo', VIP2S: 'puedes', VIP3S: 'puede', VIP1P: 'podemos', VIP3P: 'pueden',
    VIS1S: 'pude', VIS2S: 'pudiste', VIS3S: 'pudo', VIS1P: 'pudimos', VIS3P: 'pudieron',
    VIF1S: 'podré', VIF2S: 'podrás', VIF3S: 'podrá', VIF1P: 'podremos', VIF3P: 'podrán',
    VG: 'pudiendo', VPMS: 'podido',
  },
  ser: {
    VIP1S: 'soy', VIP2S: 'eres', VIP3S: 'es', VIP1P: 'somos', VIP3P: 'son',
    VIS1S: 'fui', VIS2S: 'fuiste', VIS3S: 'fue', VIS1P: 'fuimos', VIS3P: 'fueron',
    VIF1S: 'seré', VIF2S: 'serás', VIF3S: 'será', VIF1P: 'seremos', VIF3P: 'serán',
    VG: 'siendo', VPMS: 'sido',
  },
  estar: {
    VIP1S: 'estoy', VIP2S: 'estás', VIP3S: 'está', VIP1P: 'estamos', VIP3P: 'están',
    VIS1S: 'estuve', VIS2S: 'estuviste', VIS3S: 'estuvo', VIS1P: 'estuvimos', VIS3P: 'estuvieron',
    VIF1S: 'estaré', VIF2S: 'estarás', VIF3S: 'estará', VIF1P: 'estaremos', VIF3P: 'estarán',
    VG: 'estando', VPMS: 'estado',
  },
  dar: {
    VIP1S: 'doy', VIP2S: 'das', VIP3S: 'da', VIP1P: 'damos', VIP3P: 'dan',
    VIS1S: 'di', VIS2S: 'diste', VIS3S: 'dio', VIS1P: 'dimos', VIS3P: 'dieron',
    VIF1S: 'daré', VIF2S: 'darás', VIF3S: 'dará', VIF1P: 'daremos', VIF3P: 'darán',
    VG: 'dando', VPMS: 'dado',
  },
  decir: {
    VIP1S: 'digo', VIP2S: 'dices', VIP3S: 'dice', VIP1P: 'decimos', VIP3P: 'dicen',
    VIS1S: 'dije', VIS2S: 'dijiste', VIS3S: 'dijo', VIS1P: 'dijimos', VIS3P: 'dijeron',
    VIF1S: 'diré', VIF2S: 'dirás', VIF3S: 'dirá', VIF1P: 'diremos', VIF3P: 'dirán',
    VG: 'diciendo', VPMS: 'dicho',
  },
  ver: {
    VIP1S: 'veo', VIP2S: 'ves', VIP3S: 've', VIP1P: 'vemos', VIP3P: 'ven',
    VIS1S: 'vi', VIS2S: 'viste', VIS3S: 'vio', VIS1P: 'vimos', VIS3P: 'vieron',
    VIF1S: 'veré', VIF2S: 'verás', VIF3S: 'verá', VIF1P: 'veremos', VIF3P: 'verán',
    VG: 'viendo', VPMS: 'visto',
  },
  venir: {
    VIP1S: 'vengo', VIP2S: 'vienes', VIP3S: 'viene', VIP1P: 'venimos', VIP3P: 'vienen',
    VIS1S: 'vine', VIS2S: 'viniste', VIS3S: 'vino', VIS1P: 'vinimos', VIS3P: 'vinieron',
    VIF1S: 'vendré', VIF2S: 'vendrás', VIF3S: 'vendrá', VIF1P: 'vendremos', VIF3P: 'vendrán',
    VG: 'viniendo', VPMS: 'venido',
  },
  dormir: {
    VIP1S: 'duermo', VIP2S: 'duermes', VIP3S: 'duerme', VIP1P: 'dormimos', VIP3P: 'duermen',
    VIS1S: 'dormí', VIS2S: 'dormiste', VIS3S: 'durmió', VIS1P: 'dormimos', VIS3P: 'durmieron',
    VIF1S: 'dormiré', VIF2S: 'dormirás', VIF3S: 'dormirá', VIF1P: 'dormiremos', VIF3P: 'dormirán',
    VG: 'durmiendo', VPMS: 'dormido',
  },
  jugar: {
    VIP1S: 'juego', VIP2S: 'juegas', VIP3S: 'juega', VIP1P: 'jugamos', VIP3P: 'juegan',
    VIS1S: 'jugué', VIS2S: 'jugaste', VIS3S: 'jugó', VIS1P: 'jugamos', VIS3P: 'jugaron',
    VIF1S: 'jugaré', VIF2S: 'jugarás', VIF3S: 'jugará', VIF1P: 'jugaremos', VIF3P: 'jugarán',
    VG: 'jugando', VPMS: 'jugado',
  },
  sentir: {
    VIP1S: 'siento', VIP2S: 'sientes', VIP3S: 'siente', VIP1P: 'sentimos', VIP3P: 'sienten',
    VIS1S: 'sentí', VIS2S: 'sentiste', VIS3S: 'sintió', VIS1P: 'sentimos', VIS3P: 'sintieron',
    VIF1S: 'sentiré', VIF2S: 'sentirás', VIF3S: 'sentirá', VIF1P: 'sentiremos', VIF3P: 'sentirán',
    VG: 'sintiendo', VPMS: 'sentido',
  },
};

function conjugateRegularSpanish(infinitive: string, code: keyof VerbForms): string | null {
  const lower = infinitive.toLowerCase();
  if (lower.length < 3) return null;
  const ending = lower.slice(-2);
  const stem = lower.slice(0, -2);

  if (ending === 'ar') {
    const map: VerbForms = {
      VIP1S: `${stem}o`, VIP2S: `${stem}as`, VIP3S: `${stem}a`, VIP1P: `${stem}amos`, VIP3P: `${stem}an`,
      VIS1S: `${stem}é`, VIS2S: `${stem}aste`, VIS3S: `${stem}ó`, VIS1P: `${stem}amos`, VIS3P: `${stem}aron`,
      VIF1S: `${lower}é`, VIF2S: `${lower}ás`, VIF3S: `${lower}á`, VIF1P: `${lower}emos`, VIF3P: `${lower}án`,
      VG: `${stem}ando`, VPMS: `${stem}ado`,
    };
    return map[code];
  }

  if (ending === 'er') {
    const map: VerbForms = {
      VIP1S: `${stem}o`, VIP2S: `${stem}es`, VIP3S: `${stem}e`, VIP1P: `${stem}emos`, VIP3P: `${stem}en`,
      VIS1S: `${stem}í`, VIS2S: `${stem}iste`, VIS3S: `${stem}ió`, VIS1P: `${stem}imos`, VIS3P: `${stem}ieron`,
      VIF1S: `${lower}é`, VIF2S: `${lower}ás`, VIF3S: `${lower}á`, VIF1P: `${lower}emos`, VIF3P: `${lower}án`,
      VG: `${stem}iendo`, VPMS: `${stem}ido`,
    };
    return map[code];
  }

  if (ending === 'ir') {
    const map: VerbForms = {
      VIP1S: `${stem}o`, VIP2S: `${stem}es`, VIP3S: `${stem}e`, VIP1P: `${stem}imos`, VIP3P: `${stem}en`,
      VIS1S: `${stem}í`, VIS2S: `${stem}iste`, VIS3S: `${stem}ió`, VIS1P: `${stem}imos`, VIS3P: `${stem}ieron`,
      VIF1S: `${lower}é`, VIF2S: `${lower}ás`, VIF3S: `${lower}á`, VIF1P: `${lower}emos`, VIF3P: `${lower}án`,
      VG: `${stem}iendo`, VPMS: `${stem}ido`,
    };
    return map[code];
  }

  return null;
}

function preserveCase(source: string, target: string): string {
  if (!source) return target;
  if (source === source.toUpperCase() && source.length > 1) return target.toUpperCase();
  if (source[0] === source[0].toUpperCase()) {
    return target.charAt(0).toUpperCase() + target.slice(1);
  }
  return target;
}

function pluralizeSpanish(word: string): string {
  const lower = word.toLowerCase();
  if (lower === 'el') return 'los';
  if (lower === 'la') return 'las';
  if (lower === 'él') return 'ellos';
  if (lower === 'ella') return 'ellas';
  if (lower.endsWith('z')) return `${lower.slice(0, -1)}ces`;
  if (/[aeiouáéíóú]$/.test(lower)) return `${lower}s`;
  return `${lower}es`;
}

function singularizeSpanish(word: string): string {
  const lower = word.toLowerCase();
  if (lower === 'los') return 'el';
  if (lower === 'las') return 'la';
  if (lower === 'ellos') return 'él';
  if (lower === 'ellas') return 'ella';
  if (lower.endsWith('ces') && lower.length > 4) return `${lower.slice(0, -3)}z`;
  if (lower.endsWith('es') && lower.length > 4 && !/[aeiou]es$/.test(lower)) {
    return lower.slice(0, -2);
  }
  if (lower.endsWith('s') && lower.length > 2) return lower.slice(0, -1);
  return lower;
}

function toFeminineSpanish(word: string): string {
  const lower = word.toLowerCase();
  if (lower === 'el') return 'la';
  if (lower === 'los') return 'las';
  if (lower === 'él') return 'ella';
  if (lower === 'ellos') return 'ellas';
  if (lower.endsWith('o')) return `${lower.slice(0, -1)}a`;
  if (lower.endsWith('os')) return `${lower.slice(0, -2)}as`;
  return lower;
}

function toMasculineSpanish(word: string): string {
  const lower = word.toLowerCase();
  if (lower === 'la') return 'el';
  if (lower === 'las') return 'los';
  if (lower === 'ella') return 'él';
  if (lower === 'ellas') return 'ellos';
  if (lower.endsWith('a')) return `${lower.slice(0, -1)}o`;
  if (lower.endsWith('as')) return `${lower.slice(0, -2)}os`;
  return lower;
}

export const spanishInflector: LanguageInflector = {
  locale: 'es',
  inflect(word: string, tag: string, originalBase?: string): string {
    const clean = word.trim();
    if (!clean) return word;
    const base = (originalBase ?? clean).trim();
    const lowerBase = base.toLowerCase();

    if (tag === 'RESET:ResetInflector' || tag === 'VERB:VR') {
      return preserveCase(clean, lowerBase);
    }

    if (tag.startsWith('VERB:')) {
      const code = tag.slice(5) as keyof VerbForms;
      const irregular = IRREGULAR_VERBS[lowerBase];
      if (irregular && code in irregular) {
        return preserveCase(clean, irregular[code]);
      }
      const regular = conjugateRegularSpanish(lowerBase, code);
      if (regular) {
        return preserveCase(clean, regular);
      }
      return clean;
    }

    switch (tag) {
      case 'SPECIAL:PLU':
        return preserveCase(clean, pluralizeSpanish(clean));
      case 'SPECIAL:SNG':
        return preserveCase(clean, singularizeSpanish(clean));
      case 'SPECIAL:FEM':
        return preserveCase(clean, toFeminineSpanish(clean));
      case 'SPECIAL:MASC':
        return preserveCase(clean, toMasculineSpanish(clean));
      case 'SPECIAL:DIM': {
        const lower = clean.toLowerCase();
        if (lower.endsWith('a')) return preserveCase(clean, `${lower.slice(0, -1)}ita`);
        if (lower.endsWith('o')) return preserveCase(clean, `${lower.slice(0, -1)}ito`);
        return preserveCase(clean, `${lower}ito`);
      }
      case 'SPECIAL:SUP': {
        const lower = clean.toLowerCase();
        const stem = /[ao]$/.test(lower) ? lower.slice(0, -1) : lower;
        return preserveCase(clean, `${stem}ísimo`);
      }
      case 'SPECIAL:MENTE': {
        const fem = toFeminineSpanish(clean);
        return preserveCase(clean, `${fem}mente`);
      }
      default:
        return clean;
    }
  },
};

const inflectorRegistry = new Map<string, LanguageInflector>([['es', spanishInflector]]);

export function registerInflector(inflector: LanguageInflector): void {
  inflectorRegistry.set(inflector.locale.toLowerCase(), inflector);
}

export function getInflector(locale: string): LanguageInflector {
  const short = locale.toLowerCase().split(/[-_]/)[0];
  return inflectorRegistry.get(short) ?? spanishInflector;
}
