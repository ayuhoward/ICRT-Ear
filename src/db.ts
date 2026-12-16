import Dexie, { type EntityTable } from 'dexie';

export interface PlaybackProgress {
  episodeId: string;
  lastTimeSec: number;
  completed: boolean;
  updatedAt: number;
}

export interface SavedVocab {
  word: string;
  phonetic: string;
  pos: string;
  zh: string;
  example: string;
  sourceEpisodeId: string;
  addedAt: number;
  nextReviewAt: number;
  intervalDays: number;
}

export interface QuizRecord {
  episodeId: string;
  score: number;
  total: number;
  completedAt: number;
}

const db = new Dexie('ICRTEarbudDB') as Dexie & {
  playback_progress: EntityTable<PlaybackProgress, 'episodeId'>;
  vocab_book: EntityTable<SavedVocab, 'word'>;
  quiz_records: EntityTable<QuizRecord, 'episodeId'>;
};

db.version(1).stores({
  playback_progress: 'episodeId, updatedAt',
  vocab_book: 'word, addedAt, nextReviewAt',
  quiz_records: 'episodeId, completedAt',
});

export { db };
