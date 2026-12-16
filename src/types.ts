export type ShowType = 'kids' | 'bites';
export type DifficultyLevel = 'easy' | 'medium' | 'hard';

export interface EpisodeSummary {
  id: string;
  show: ShowType;
  date: string;
  title: string;
  duration_sec: number;
  audio_url: string;
  summary_zh: string;
  topics: string[];
  difficulty_raw: number;
  difficulty_level: DifficultyLevel;
}

export interface WordTimestamp {
  w: string;
  s: number;
  e: number;
}

export interface Sentence {
  id: number;
  start: number;
  end: number;
  text: string;
  zh: string;
  words: WordTimestamp[];
}

export interface VocabItem {
  word: string;
  phonetic: string;
  pos: string;
  zh: string;
  example: string;
}

export interface QuizItem {
  question: string;
  options: string[];
  answer_index: number;
  explanation_zh: string;
}

export interface EpisodeDetail {
  id: string;
  show: ShowType;
  sentences: Sentence[];
  vocab: VocabItem[];
  quiz: QuizItem[];
}
