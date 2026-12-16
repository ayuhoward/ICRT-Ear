import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  Headphones,
  Layers,
  Pause,
  Play,
  Plus,
  Trash2,
  Volume2,
} from 'lucide-react';
import { db, type SavedVocab } from './db';
import type { EpisodeDetail, EpisodeSummary, ShowType, VocabItem } from './types';

const BASE = import.meta.env.BASE_URL;

const DIFFICULTY_LABEL = {
  easy: { text: '簡單', cls: 'bg-emerald-100 text-emerald-700' },
  medium: { text: '中等', cls: 'bg-amber-100 text-amber-700' },
  hard: { text: '較難', cls: 'bg-rose-100 text-rose-700' },
};

interface DictionaryData {
  phonetic: string;
  pos: string;
  example: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

async function fetchDictionaryData(word: string): Promise<DictionaryData> {
  const response = await fetch(
    `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`
  );
  if (response.status === 404) {
    return { phonetic: '', pos: '', example: '' };
  }
  if (!response.ok) {
    throw new Error('Dictionary lookup failed');
  }

  const data: unknown = await response.json();
  if (!Array.isArray(data)) {
    return { phonetic: '', pos: '', example: '' };
  }

  let phonetic = '';
  let pos = '';
  let example = '';
  for (const entry of data) {
    if (!isRecord(entry)) continue;
    if (!phonetic && typeof entry.phonetic === 'string') {
      phonetic = entry.phonetic;
    }
    if (!phonetic && Array.isArray(entry.phonetics)) {
      const pronunciation = entry.phonetics.find(
        (item): item is { text: string } =>
          isRecord(item) && typeof item.text === 'string' && item.text.length > 0
      );
      if (pronunciation) phonetic = pronunciation.text;
    }

    if (!Array.isArray(entry.meanings)) continue;
    for (const meaning of entry.meanings) {
      if (!isRecord(meaning)) continue;
      if (!pos && typeof meaning.partOfSpeech === 'string') {
        pos = meaning.partOfSpeech;
      }
      if (!Array.isArray(meaning.definitions)) continue;
      for (const definition of meaning.definitions) {
        if (!isRecord(definition)) continue;
        if (!example && typeof definition.example === 'string') {
          example = definition.example;
        }
      }
    }
  }

  return { phonetic, pos, example };
}

async function fetchChineseTranslation(word: string): Promise<string> {
  const params = new URLSearchParams({ q: word, langpair: 'en|zh-TW' });
  const response = await fetch(
    `https://api.mymemory.translated.net/get?${params.toString()}`
  );
  if (!response.ok) {
    throw new Error('Translation lookup failed');
  }

  const data: unknown = await response.json();
  if (
    !isRecord(data) ||
    (data.responseStatus !== undefined && String(data.responseStatus) !== '200') ||
    !isRecord(data.responseData) ||
    typeof data.responseData.translatedText !== 'string' ||
    !data.responseData.translatedText.trim()
  ) {
    throw new Error('Translation was not available');
  }
  return data.responseData.translatedText;
}

export default function App() {
  const [tab, setTab] = useState<'home' | 'vocab' | 'cards'>('home');
  const [showFilter, setShowFilter] = useState<'all' | ShowType>('all');
  const [episodes, setEpisodes] = useState<EpisodeSummary[]>([]);
  const [activeEp, setActiveEp] = useState<EpisodeSummary | null>(null);
  const [detail, setDetail] = useState<EpisodeDetail | null>(null);
  const [vocabBook, setVocabBook] = useState<SavedVocab[]>([]);

  useEffect(() => {
    fetch(`${BASE}data/index.json`)
      .then((r) => r.json())
      .then(setEpisodes)
      .catch(console.error);
    refreshVocab();
  }, []);

  const refreshVocab = async () => {
    const list = await db.vocab_book.orderBy('addedAt').reverse().toArray();
    setVocabBook(list);
  };

  const openEpisode = async (ep: EpisodeSummary) => {
    setActiveEp(ep);
    setDetail(null);
    try {
      const res = await fetch(`${BASE}data/episodes/${ep.id}.json`);
      if (res.ok) {
        setDetail(await res.json());
      }
    } catch (e) {
      console.error(e);
    }
  };

  if (activeEp) {
    return (
      <EpisodePlayer
        summary={activeEp}
        detail={detail}
        onBack={() => setActiveEp(null)}
        onVocabSaved={refreshVocab}
      />
    );
  }

  const filtered = episodes.filter((e) =>
    showFilter === 'all' ? true : e.show === showFilter
  );

  return (
    <div className="min-h-screen bg-slate-50 pb-20 text-slate-800">
      <header className="sticky top-0 z-10 bg-blue-600 px-4 py-4 text-white shadow">
        <h1 className="text-lg font-bold">Earbud 小耳朵</h1>
        <p className="text-xs text-blue-100">ICRT 兒童與青少年英文新聞</p>
      </header>

      <main className="mx-auto max-w-xl p-4">
        {tab === 'home' && (
          <>
            <div className="mb-4 flex gap-2">
              {(
                [
                  ['all', '全部節目'],
                  ['kids', 'News for Kids (國小)'],
                  ['bites', 'News Bites (國中)'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setShowFilter(key)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                    showFilter === key
                      ? 'bg-blue-600 text-white'
                      : 'bg-white text-slate-600 ring-1 ring-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              {filtered.map((ep) => {
                const diff = DIFFICULTY_LABEL[ep.difficulty_level];
                return (
                  <button
                    key={ep.id}
                    onClick={() => openEpisode(ep)}
                    className="w-full rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-200 transition active:scale-[0.99]"
                  >
                    <div className="mb-1.5 flex items-center gap-2 text-xs">
                      <span className="rounded bg-blue-50 px-2 py-0.5 font-semibold text-blue-700">
                        {ep.show === 'kids' ? 'News for Kids' : 'News Bites'}
                      </span>
                      <span className={`rounded px-2 py-0.5 font-medium ${diff.cls}`}>
                        {diff.text}
                      </span>
                      <span className="ml-auto text-slate-400">{ep.date}</span>
                    </div>
                    <h2 className="font-bold text-slate-900">{ep.title}</h2>
                    <p className="mt-1 text-xs text-slate-500">{ep.summary_zh}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {ep.topics.map((t) => (
                        <span
                          key={t}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {tab === 'vocab' && (
          <VocabBookView list={vocabBook} onChanged={refreshVocab} />
        )}

        {tab === 'cards' && <FlashcardsView list={vocabBook} />}
      </main>

      <nav className="fixed bottom-0 left-0 right-0 flex border-t border-slate-200 bg-white">
        <NavBtn
          active={tab === 'home'}
          icon={<Headphones size={20} />}
          label="每日新聞"
          onClick={() => setTab('home')}
        />
        <NavBtn
          active={tab === 'vocab'}
          icon={<BookOpen size={20} />}
          label={`生字本 (${vocabBook.length})`}
          onClick={() => setTab('vocab')}
        />
        <NavBtn
          active={tab === 'cards'}
          icon={<Layers size={20} />}
          label="單字卡"
          onClick={() => setTab('cards')}
        />
      </nav>
    </div>
  );
}

function NavBtn({
  active,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-1 flex-col items-center py-2.5 text-xs ${
        active ? 'font-bold text-blue-600' : 'text-slate-400'
      }`}
    >
      {icon}
      <span className="mt-1">{label}</span>
    </button>
  );
}

function EpisodePlayer({
  summary,
  detail,
  onBack,
  onVocabSaved,
}: {
  summary: EpisodeSummary;
  detail: EpisodeDetail | null;
  onBack: () => void;
  onVocabSaved: () => void;
}) {
  const [subTab, setSubTab] = useState<'transcript' | 'quiz'>('transcript');
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showZh, setShowZh] = useState(true);
  const [lookupWord, setLookupWord] = useState<VocabItem | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeSentenceRef = useRef<HTMLDivElement | null>(null);
  const lookupRequestRef = useRef(0);

  useEffect(() => {
    db.playback_progress.get(summary.id).then((rec) => {
      if (rec) setCurrentTime(rec.lastTimeSec);
    });
  }, [summary.id]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    if (!playing) return;
    if (summary.audio_url && audioRef.current) {
      audioRef.current.play();
      return;
    }
    const timer = setInterval(() => {
      setCurrentTime((t) => {
        const next = t + 0.1 * playbackRate;
        if (next >= summary.duration_sec) {
          setPlaying(false);
          return 0;
        }
        return next;
      });
    }, 100);
    return () => clearInterval(timer);
  }, [playing, playbackRate, summary.audio_url, summary.duration_sec]);

  useEffect(() => {
    const saveTimer = setTimeout(() => {
      db.playback_progress.put({
        episodeId: summary.id,
        lastTimeSec: currentTime,
        completed: currentTime >= summary.duration_sec - 1,
        updatedAt: Date.now(),
      });
    }, 800);
    return () => clearTimeout(saveTimer);
  }, [currentTime, summary.id, summary.duration_sec]);

  const activeSentenceId = detail?.sentences.find(
    (sentence) => currentTime >= sentence.start && currentTime <= sentence.end
  )?.id;

  useEffect(() => {
    if (subTab === 'transcript' && activeSentenceId !== undefined) {
      activeSentenceRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeSentenceId, subTab]);

  const handleWordClick = async (rawWord: string, sourceSentence: string) => {
    const clean = rawWord.replace(/[^a-zA-Z'-]/g, '').toLowerCase();
    if (!clean) return;

    const requestId = ++lookupRequestRef.current;
    const matched = detail?.vocab.find((v) => v.word.toLowerCase() === clean);
    setLookupError('');
    if (matched) {
      setLookupLoading(false);
      setLookupWord(matched);
      return;
    }

    setLookupLoading(true);
    setLookupWord({
      word: clean,
      phonetic: '',
      pos: '',
      zh: '',
      example: sourceSentence,
    });

    const [dictionaryResult, translationResult] = await Promise.allSettled([
      fetchDictionaryData(clean),
      fetchChineseTranslation(clean),
    ]);
    if (requestId !== lookupRequestRef.current) return;

    const dictionary =
      dictionaryResult.status === 'fulfilled'
        ? dictionaryResult.value
        : { phonetic: '', pos: '', example: '' };
    const zh =
      translationResult.status === 'fulfilled' ? translationResult.value : '';
    const errors: string[] = [];
    if (dictionaryResult.status === 'rejected') errors.push('字典資料暫時無法取得');
    if (translationResult.status === 'rejected') errors.push('中文翻譯暫時無法取得');

    setLookupWord({
      word: clean,
      phonetic: dictionary.phonetic,
      pos: dictionary.pos,
      zh,
      example: dictionary.example || sourceSentence,
    });
    setLookupError(errors.join('；'));
    setLookupLoading(false);
  };

  const closeLookup = () => {
    lookupRequestRef.current += 1;
    setLookupWord(null);
    setLookupLoading(false);
    setLookupError('');
  };

  const speakWord = (text: string) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      window.speechSynthesis.speak(u);
    }
  };

  const saveToBook = async (item: VocabItem) => {
    await db.vocab_book.put({
      ...item,
      sourceEpisodeId: summary.id,
      addedAt: Date.now(),
      nextReviewAt: Date.now() + 86400000,
      intervalDays: 1,
    });
    onVocabSaved();
    setLookupWord(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-28 text-slate-800">
      <header className="sticky top-0 z-10 flex items-center gap-2 bg-white px-3 py-3 shadow-sm">
        <button onClick={onBack} className="rounded-full p-1.5 hover:bg-slate-100">
          <ChevronLeft />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-bold">{summary.title}</h2>
          <p className="text-[11px] text-slate-400">{summary.date}</p>
        </div>
        <button
          onClick={() => setShowZh((v) => !v)}
          className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600"
        >
          {showZh ? '隱藏中文' : '顯示中文'}
        </button>
      </header>

      <div className="mx-auto max-w-xl p-4">
        <div className="mb-4 flex rounded-xl bg-slate-200 p-1 text-xs font-semibold">
          <button
            onClick={() => setSubTab('transcript')}
            className={`flex-1 rounded-lg py-2 ${
              subTab === 'transcript' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600'
            }`}
          >
            逐句字稿與查字
          </button>
          <button
            onClick={() => setSubTab('quiz')}
            className={`flex-1 rounded-lg py-2 ${
              subTab === 'quiz' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600'
            }`}
          >
            隨堂小測驗
          </button>
        </div>

        {!detail ? (
          <p className="py-12 text-center text-sm text-slate-400">
            此集尚無範例字稿（請點選 2026-12-16 News for Kids 測試）
          </p>
        ) : subTab === 'transcript' ? (
          <div className="space-y-4">
            {detail.sentences.map((s) => {
              const activeSentence = currentTime >= s.start && currentTime <= s.end;
              return (
                <div
                  key={s.id}
                  ref={activeSentenceId === s.id ? activeSentenceRef : undefined}
                  className={`rounded-2xl p-4 transition ${
                    activeSentence
                      ? 'bg-blue-50 ring-2 ring-blue-300'
                      : 'bg-white ring-1 ring-slate-200'
                  }`}
                >
                  <p className="leading-relaxed text-slate-900">
                    {s.words.map((wd, idx) => {
                      const activeWord = currentTime >= wd.s && currentTime <= wd.e;
                      return (
                        <span
                          key={idx}
                          onClick={() => handleWordClick(wd.w, s.text)}
                          className={`mr-1.5 inline-block cursor-pointer rounded px-0.5 transition ${
                            activeWord
                              ? 'bg-yellow-300 font-bold text-slate-900'
                              : 'hover:bg-blue-100'
                          }`}
                        >
                          {wd.w}
                        </span>
                      );
                    })}
                  </p>
                  {showZh && <p className="mt-2 text-xs text-slate-500">{s.zh}</p>}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-4">
            {detail.quiz.map((q, qi) => {
              const picked = answers[qi];
              return (
                <div key={qi} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
                  <p className="mb-3 text-sm font-bold">
                    Q{qi + 1}. {q.question}
                  </p>
                  <div className="space-y-2">
                    {q.options.map((opt, oi) => {
                      const isPicked = picked === oi;
                      const isRight = oi === q.answer_index;
                      let cls = 'bg-slate-50 ring-1 ring-slate-200';
                      if (picked !== undefined) {
                        if (isRight) cls = 'bg-emerald-100 text-emerald-900 ring-emerald-400';
                        else if (isPicked) cls = 'bg-rose-100 text-rose-900 ring-rose-400';
                      }
                      return (
                        <button
                          key={oi}
                          onClick={() => setAnswers((a) => ({ ...a, [qi]: oi }))}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm ${cls}`}
                        >
                          <span>{opt}</span>
                          {picked !== undefined && isRight && <CheckCircle2 size={16} />}
                        </button>
                      );
                    })}
                  </div>
                  {picked !== undefined && (
                    <p className="mt-3 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">
                      {q.explanation_zh}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {lookupWord && (
        <div
          className="fixed inset-0 z-30 flex items-end bg-black/40 p-4"
          onClick={closeLookup}
        >
          <div
            className="mx-auto w-full max-w-xl rounded-2xl bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-slate-900">{lookupWord.word}</h3>
                {(lookupWord.pos || lookupWord.phonetic) && (
                  <p className="text-xs text-slate-500">
                    {[lookupWord.pos, lookupWord.phonetic].filter(Boolean).join(' ')}
                  </p>
                )}
              </div>
              <button
                onClick={() => speakWord(lookupWord.word)}
                className="rounded-full bg-blue-50 p-2.5 text-blue-600"
              >
                <Volume2 size={20} />
              </button>
            </div>
            <p className="mt-3 text-sm text-slate-700">
              {lookupLoading
                ? '正在查詢單字資料…'
                : lookupWord.zh || '目前沒有可顯示的中文意思。'}
            </p>
            {lookupError && (
              <p role="alert" className="mt-2 text-xs text-rose-600">
                {lookupError}，請稍後再試。
              </p>
            )}
            {lookupWord.example && (
              <p className="mt-2 rounded-lg bg-slate-50 p-2.5 text-xs italic text-slate-500">
                {lookupWord.example}
              </p>
            )}
            <button
              onClick={() => saveToBook(lookupWord)}
              disabled={lookupLoading || !lookupWord.zh}
              className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus size={16} /> 加入生字本
            </button>
          </div>
        </div>
      )}

      <div className="fixed bottom-0 left-0 right-0 border-t border-slate-200 bg-white px-4 py-3">
        {summary.audio_url && (
          <audio
            ref={audioRef}
            src={summary.audio_url}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onEnded={() => setPlaying(false)}
          />
        )}
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <button
            onClick={() => {
              if (playing && audioRef.current) audioRef.current.pause();
              setPlaying((p) => !p);
            }}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-600 text-white shadow"
          >
            {playing ? <Pause size={20} /> : <Play size={20} />}
          </button>
          <div className="flex-1">
            <input
              type="range"
              min={0}
              max={summary.duration_sec}
              step={0.1}
              value={currentTime}
              onChange={(e) => {
                const v = Number(e.target.value);
                setCurrentTime(v);
                if (audioRef.current) audioRef.current.currentTime = v;
              }}
              className="w-full accent-blue-600"
            />
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>{currentTime.toFixed(1)}s</span>
              <label className="flex items-center gap-1">
                <span>語速</span>
                <select
                  aria-label="播放語速"
                  value={playbackRate}
                  onChange={(e) => setPlaybackRate(Number(e.target.value))}
                  className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600"
                >
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => (
                    <option key={rate} value={rate}>
                      {rate}x
                    </option>
                  ))}
                </select>
              </label>
              <span>{summary.duration_sec}s</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function VocabBookView({
  list,
  onChanged,
}: {
  list: SavedVocab[];
  onChanged: () => void;
}) {
  if (list.length === 0) {
    return (
      <p className="py-16 text-center text-sm text-slate-400">
        生字本還是空的，去新聞字稿點選單字加入吧！
      </p>
    );
  }
  return (
    <div className="space-y-2.5">
      {list.map((v) => (
        <div
          key={v.word}
          className="flex items-center justify-between rounded-2xl bg-white p-4 ring-1 ring-slate-200"
        >
          <div>
            <p className="font-bold text-slate-900">
              {v.word}{' '}
              <span className="text-xs font-normal text-slate-400">{v.phonetic}</span>
            </p>
            <p className="mt-0.5 text-xs text-slate-600">{v.zh}</p>
          </div>
          <button
            onClick={async () => {
              await db.vocab_book.delete(v.word);
              onChanged();
            }}
            className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-500"
          >
            <Trash2 size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}

function FlashcardsView({ list }: { list: SavedVocab[] }) {
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  if (list.length === 0) {
    return (
      <p className="py-16 text-center text-sm text-slate-400">
        先收藏幾個單字，就能在這裡用單字卡複習。
      </p>
    );
  }

  const card = list[idx % list.length];
  return (
    <div className="space-y-4">
      <div
        onClick={() => setFlipped((f) => !f)}
        className="flex min-h-60 cursor-pointer flex-col items-center justify-center rounded-3xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200"
      >
        {!flipped ? (
          <>
            <p className="text-3xl font-bold text-slate-900">{card.word}</p>
            <p className="mt-2 text-sm text-slate-400">{card.phonetic}</p>
            <p className="mt-6 text-xs text-blue-500">點擊翻面看解釋</p>
          </>
        ) : (
          <>
            <p className="text-xl font-bold text-blue-700">{card.zh}</p>
            {card.example && (
              <p className="mt-3 text-sm italic text-slate-500">{card.example}</p>
            )}
          </>
        )}
      </div>
      <div className="flex justify-between">
        <button
          onClick={() => {
            setFlipped(false);
            setIdx((i) => (i - 1 + list.length) % list.length);
          }}
          className="rounded-xl bg-white px-5 py-2.5 text-sm font-medium ring-1 ring-slate-200"
        >
          上一張
        </button>
        <span className="self-center text-xs text-slate-400">
          {(idx % list.length) + 1} / {list.length}
        </span>
        <button
          onClick={() => {
            setFlipped(false);
            setIdx((i) => (i + 1) % list.length);
          }}
          className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-medium text-white"
        >
          下一張
        </button>
      </div>
    </div>
  );
}
