export interface WordPrediction {
  word: string;
  symbolId?: string;
}

const SPANISH_CORE_WORDS: WordPrediction[] = [
  { word: 'quiero', symbolId: 'want' },
  { word: 'necesito', symbolId: 'help' },
  { word: 'agua', symbolId: 'water' },
  { word: 'comer', symbolId: 'eat' },
  { word: 'baño', symbolId: 'bathroom' },
  { word: 'ayuda', symbolId: 'help' },
  { word: 'más', symbolId: 'more' },
  { word: 'no', symbolId: 'no' },
  { word: 'sí', symbolId: 'yes' },
  { word: 'gracias', symbolId: 'thanks' },
  { word: 'por favor', symbolId: 'please' },
  { word: 'hola', symbolId: 'hello' },
  { word: 'adiós', symbolId: 'goodbye' },
  { word: 'feliz', symbolId: 'happy' },
  { word: 'triste', symbolId: 'sad' },
  { word: 'dolor', symbolId: 'pain' },
  { word: 'casa', symbolId: 'home' },
  { word: 'jugar', symbolId: 'play' },
  { word: 'dormir', symbolId: 'sleep' },
  { word: 'mamá', symbolId: 'family' },
  { word: 'papá', symbolId: 'family' },
  { word: 'escuela', symbolId: 'school' },
  { word: 'música', symbolId: 'music' },
  { word: 'espera', symbolId: 'stop' },
];

const SPANISH_BIGRAMS: Record<string, string[]> = {
  yo: ['quiero', 'necesito', 'estoy', 'tengo', 'voy'],
  quiero: ['agua', 'comer', 'ir', 'jugar', 'dormir', 'más'],
  necesito: ['ayuda', 'baño', 'agua', 'descansar', 'tiempo'],
  estoy: ['feliz', 'triste', 'cansado', 'enojado', 'bien'],
  tengo: ['hambre', 'sed', 'dolor', 'frío', 'calor'],
  me: ['gusta', 'duele', 'siento', 'ayudas'],
  por: ['favor'],
  buenos: ['días'],
  buenas: ['tardes', 'noches'],
  vamos: ['a', 'casa', 'jugar', 'comer'],
  no: ['quiero', 'me', 'puedo', 'entiendo'],
};

export class LocalPredictor {
  private readonly userBigrams = new Map<string, Map<string, number>>();

  learnSentence(sentence: string): void {
    const words = sentence
      .toLowerCase()
      .split(/\s+/)
      .map((w) => w.replace(/[.,!?¿¡]/g, ''))
      .filter(Boolean);

    for (let i = 0; i < words.length - 1; i++) {
      const prev = words[i];
      const next = words[i + 1];
      let counts = this.userBigrams.get(prev);
      if (!counts) {
        counts = new Map();
        this.userBigrams.set(prev, counts);
      }
      counts.set(next, (counts.get(next) ?? 0) + 1);
    }
  }

  predict(previousWords: string[], currentPrefix = '', limit = 5): WordPrediction[] {
    const prefix = currentPrefix.trim().toLowerCase();
    const lastWord = previousWords[previousWords.length - 1]?.toLowerCase() ?? '';
    const seen = new Set<string>();
    const results: WordPrediction[] = [];

    const pushWord = (word: string) => {
      const lower = word.toLowerCase();
      if (seen.has(lower)) return;
      if (prefix && !lower.startsWith(prefix)) return;
      seen.add(lower);
      const match = SPANISH_CORE_WORDS.find((c) => c.word === lower);
      results.push({ word, symbolId: match?.symbolId });
    };

    // 1. User-learned bigrams first
    if (lastWord && this.userBigrams.has(lastWord)) {
      const learned = Array.from(this.userBigrams.get(lastWord)!.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([w]) => w);
      for (const w of learned) {
        pushWord(w);
        if (results.length >= limit) return results;
      }
    }

    // 2. Built-in Spanish AAC bigrams
    if (lastWord && SPANISH_BIGRAMS[lastWord]) {
      for (const w of SPANISH_BIGRAMS[lastWord]) {
        pushWord(w);
        if (results.length >= limit) return results;
      }
    }

    // 3. Prefix/core frequency fallback
    for (const entry of SPANISH_CORE_WORDS) {
      pushWord(entry.word);
      if (results.length >= limit) break;
    }

    return results;
  }
}

export const localPredictor = new LocalPredictor();
