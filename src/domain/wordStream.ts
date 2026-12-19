import type { AccentMode } from '../types';
import { charsMatch } from './orthography';
import type { WordBank, WordBankProgress } from './wordBank';
import type { WordTarget, WordTargetInputResult } from './wordTarget';

export const VISIBLE_LINE_COUNT = 3;
export const MAX_LINE_CHARS = 34;

export interface WordStreamWordSnapshot {
  readonly word: string;
  readonly isCompleted: boolean;
  readonly isActive: boolean;
  readonly cursorIndex: number;
  readonly isAtWordEnd: boolean;
}

export interface WordStreamLineSnapshot {
  readonly words: readonly WordStreamWordSnapshot[];
}

export interface WordStreamSnapshot {
  readonly lines: readonly WordStreamLineSnapshot[];
  readonly activeLineIndex: number;
  readonly activeWordIndex: number;
  readonly scrollCount: number;
}

export interface WordStream {
  getSnapshot(): WordStreamSnapshot;
  getActiveTarget(): WordTarget;
  reset(progress?: WordBankProgress): void;
}

export function createWordStream(
  wordBank: WordBank,
  getProgress: () => WordBankProgress = () => ({ elapsedMs: 0, wordsCompleted: 0 }),
): WordStream {
  let lines: string[][] = [];
  let pendingWord: string | null = null;
  let activeLineIndex = 0;
  let activeWordIndex = 0;
  let cursorIndex = 0;
  let hadMistakeOnWord = false;
  let scrollCount = 0;
  let targetIdSeq = 1;
  let currentTargetId = `stream-word-${targetIdSeq}`;

  const generateLine = (progress: WordBankProgress): string[] => {
    const words: string[] = [];
    let length = 0;
    while (words.length === 0 || length < MAX_LINE_CHARS) {
      const next = pendingWord ?? wordBank.nextWord(progress);
      pendingWord = null;
      const addedLength = words.length === 0 ? next.length : next.length + 1;
      if (words.length > 0 && length + addedLength > MAX_LINE_CHARS) {
        pendingWord = next;
        break;
      }
      words.push(next);
      length += addedLength;
    }
    return words;
  };

  const reset = (progress: WordBankProgress = { elapsedMs: 0, wordsCompleted: 0 }): void => {
    pendingWord = null;
    lines = [];
    for (let i = 0; i < VISIBLE_LINE_COUNT; i++) {
      lines.push(generateLine(progress));
    }
    activeLineIndex = 0;
    activeWordIndex = 0;
    cursorIndex = 0;
    hadMistakeOnWord = false;
    scrollCount = 0;
    targetIdSeq++;
    currentTargetId = `stream-word-${targetIdSeq}`;
  };

  const advanceWord = (): void => {
    activeWordIndex++;
    cursorIndex = 0;
    hadMistakeOnWord = false;
    targetIdSeq++;
    currentTargetId = `stream-word-${targetIdSeq}`;

    const activeLine = lines[activeLineIndex];
    if (activeWordIndex >= activeLine.length) {
      activeWordIndex = 0;
      if (activeLineIndex === 0) {
        // Move from top line down to the middle visible line.
        activeLineIndex = 1;
      } else {
        // Completed the middle visible line: scroll the stream upward by one line.
        lines.shift();
        lines.push(generateLine(getProgress()));
        activeLineIndex = 1;
        scrollCount++;
      }
    }
  };

  reset();

  const activeTarget: WordTarget = {
    get id() {
      return currentTargetId;
    },
    kind: 'stream',
    get word() {
      return lines[activeLineIndex]?.[activeWordIndex] ?? '';
    },
    get cursorIndex() {
      return cursorIndex;
    },
    get isAtWordEnd() {
      return cursorIndex >= this.word.length;
    },
    get expectedChar() {
      return this.isAtWordEnd ? ' ' : this.word[cursorIndex];
    },
    get hadMistake() {
      return hadMistakeOnWord;
    },
    handleInput(input: string, accentMode: AccentMode): WordTargetInputResult {
      const currentWord = lines[activeLineIndex]?.[activeWordIndex];
      if (!currentWord) {
        return { kind: 'ignored' };
      }

      if (cursorIndex >= currentWord.length) {
        if (input === ' ') {
          const flawless = !hadMistakeOnWord;
          advanceWord();
          return { kind: 'wordComplete', word: currentWord, flawless };
        }
        hadMistakeOnWord = true;
        return { kind: 'mistake', atEndOfWord: true };
      }

      const expected = currentWord[cursorIndex];
      if (charsMatch(expected, input, accentMode)) {
        cursorIndex++;
        return { kind: 'charMatch' };
      }

      hadMistakeOnWord = true;
      return { kind: 'mistake', atEndOfWord: false };
    },
  };

  return {
    getSnapshot(): WordStreamSnapshot {
      return {
        lines: lines.map((line, lineIdx) => ({
          words: line.map((word, wordIdx) => {
            const isCompleted =
              lineIdx < activeLineIndex ||
              (lineIdx === activeLineIndex && wordIdx < activeWordIndex);
            const isActive = lineIdx === activeLineIndex && wordIdx === activeWordIndex;
            return {
              word,
              isCompleted,
              isActive,
              cursorIndex: isActive ? cursorIndex : isCompleted ? word.length : 0,
              isAtWordEnd: isActive && cursorIndex >= word.length,
            };
          }),
        })),
        activeLineIndex,
        activeWordIndex,
        scrollCount,
      };
    },
    getActiveTarget: () => activeTarget,
    reset,
  };
}
