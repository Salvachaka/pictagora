import { describe, expect, it } from 'vitest';
import { getAllTranslationKeys, registerLocale, setLocale, t } from '../../src/core/i18n';
import {
  appendFreeText,
  appendToken,
  backspaceToken,
  clearMessage,
  createMessageWindowState,
  redoMessage,
  replaceLastTokenText,
  toSpokenSentence,
  undoMessage,
} from '../../src/core/language/messageWindow';
import { LocalPredictor } from '../../src/core/language/predictor';
import { spanishInflector } from '../../src/core/language/spanishInflector';
import { es } from '../../src/locales/es';

describe('i18n, MessageWindow, Spanish Inflector & Predictor', () => {
  it('verifies complete Spanish dictionary and supports dynamic locale registration', async () => {
    const keys = getAllTranslationKeys();
    expect(keys.length).toBeGreaterThan(80);
    expect(t('app.name')).toBe('Pictagora');
    expect(t('supports.whiteboardSpeakScale', { level: 3 })).toBe('Nivel 3 de 5');

    registerLocale('es-test', 'Test', async () => ({
      ...es,
      app: { ...es.app, name: 'Pictagora Test' },
    }));
    await setLocale('es-test');
    expect(t('app.name')).toBe('Pictagora Test');
    await setLocale('es');
    expect(t('app.name')).toBe('Pictagora');
  });

  it('handles MessageWindow tokens, undo/redo and last-word replacement', () => {
    let state = createMessageWindowState();
    state = appendToken(state, {
      id: '1',
      text: 'yo',
      baseText: 'yo',
      vocalization: 'yo',
      role: 'pronoun',
    });
    state = appendToken(state, {
      id: '2',
      text: 'querer',
      baseText: 'querer',
      vocalization: 'querer',
      role: 'verb',
    });
    state = replaceLastTokenText(state, 'quiero');
    expect(toSpokenSentence(state.tokens)).toBe('yo quiero');

    state = appendFreeText(state, 'agua fría');
    expect(toSpokenSentence(state.tokens)).toBe('yo quiero agua fría');

    state = backspaceToken(state);
    expect(toSpokenSentence(state.tokens)).toBe('yo quiero agua');

    state = undoMessage(state);
    expect(toSpokenSentence(state.tokens)).toBe('yo quiero agua fría');

    state = redoMessage(state);
    expect(toSpokenSentence(state.tokens)).toBe('yo quiero agua');

    state = clearMessage(state);
    expect(state.tokens).toHaveLength(0);
  });

  it('conjugates irregular and regular Spanish verbs and nominal inflections', () => {
    expect(spanishInflector.inflect('querer', 'VERB:VIP1S')).toBe('quiero');
    expect(spanishInflector.inflect('ir', 'VERB:VIS1S')).toBe('fui');
    expect(spanishInflector.inflect('hacer', 'VERB:VIF1S')).toBe('haré');
    expect(spanishInflector.inflect('comer', 'VERB:VIP3S')).toBe('come');
    expect(spanishInflector.inflect('hablar', 'VERB:VG')).toBe('hablando');
    expect(spanishInflector.inflect('quiero', 'RESET:ResetInflector', 'querer')).toBe('querer');

    expect(spanishInflector.inflect('amigo', 'SPECIAL:PLU')).toBe('amigos');
    expect(spanishInflector.inflect('luz', 'SPECIAL:PLU')).toBe('luces');
    expect(spanishInflector.inflect('amigo', 'SPECIAL:FEM')).toBe('amiga');
    expect(spanishInflector.inflect('rápido', 'SPECIAL:MENTE')).toBe('rápidamente');
  });

  it('predicts Spanish words using bigrams and learns from user sentences', () => {
    const predictor = new LocalPredictor();
    const initial = predictor.predict(['yo'], '', 5).map((p) => p.word);
    expect(initial).toContain('quiero');

    predictor.learnSentence('quiero helado');
    predictor.learnSentence('quiero helado');
    const afterLearning = predictor.predict(['quiero'], '', 5).map((p) => p.word);
    expect(afterLearning[0]).toBe('helado');
  });
});
