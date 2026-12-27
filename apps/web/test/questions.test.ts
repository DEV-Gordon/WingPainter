import { describe, expect, it } from 'vitest';
import { ES } from '../src/app/language/es';
import { QUESTIONS } from '../src/app/questions/questions';

const all = QUESTIONS.flatMap(({ questions }) => questions);

describe('AC-025-1 the ten questions', () => {
  it('each has its own address, that nobody has to write again', () => {
    expect(all.map(({ id }) => id)).toEqual(['folder', 'sent', 'bans', 'refused', 'install', 'not-in-game', 'others', 'kept', 'aircraft', 'tanks']);
  });
  it('every text has its Spanish', () => {
    const texts = [...QUESTIONS.map(({ name }) => name), ...all.flatMap(({ question, answer, link }) => [question, ...answer, ...(link ? [link.text] : [])])];
    expect(texts.filter((text) => !ES[text])).toEqual([]);
  });
});
