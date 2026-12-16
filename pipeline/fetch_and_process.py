import json
import os
import re
import tempfile
from datetime import datetime
from pathlib import Path

import feedparser
import requests
import textstat
from faster_whisper import WhisperModel
from google import genai
from pydantic import BaseModel, Field

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "public" / "data"
EPISODES_DIR = DATA_DIR / "episodes"
INDEX_PATH = DATA_DIR / "index.json"

SHOWS = {
    "kids": {"itunes_id": "1582114406", "name": "News for Kids"},
    "bites": {"itunes_id": "1582110922", "name": "News Bites"},
}

TOPICS_16 = [
    "動物", "太空", "科學", "科技", "環境天氣", "健康", "運動", "食物",
    "學校", "節日文化", "藝術娛樂", "交通旅遊", "錢與工作", "安全", "國際", "人物"
]

MAX_NEW_PER_RUN = int(os.getenv("MAX_NEW_PER_RUN", "2"))


class VocabSchema(BaseModel):
    word: str
    phonetic: str = Field(description="KK 或 IPA 音標，例如 /ˈɡloʊ.ɪŋ/")
    pos: str = Field(description="詞性縮寫，例如 n., v., adj.")
    zh: str = Field(description="繁體中文解釋")
    example: str = Field(description="適合國小或國中生的簡短英文例句")


class QuizSchema(BaseModel):
    question: str = Field(description="英文題目")
    options: list[str] = Field(description="剛好 3 個英文選項")
    answer_index: int = Field(description="正確選項索引 0, 1 或 2")
    explanation_zh: str = Field(description="繁體中文解析")


class EnrichResult(BaseModel):
    summary_zh: str = Field(description="35 字以內的繁體中文新聞摘要")
    topics: list[str] = Field(description=f"從這 16 個主題中選 1 到 2 個：{TOPICS_16}")
    sentence_translations: list[str] = Field(
        description="依照輸入句子順序，逐句產出繁體中文翻譯，陣列長度必須與輸入句子完全一致"
    )
    vocab: list[VocabSchema] = Field(description="挑選 4 個最值得學習的單字")
    quiz: list[QuizSchema] = Field(description="設計 3 題閱讀聽力理解選擇題")


def get_rss_url(itunes_id: str) -> str:
    resp = requests.get(
        f"https://itunes.apple.com/lookup?id={itunes_id}", timeout=20
    )
    resp.raise_for_status()
    results = resp.json().get("results", [])
    if not results or "feedUrl" not in results[0]:
        raise RuntimeError(f"找不到 iTunes ID {itunes_id} 的 RSS Feed")
    return results[0]["feedUrl"]


def parse_date(entry) -> str:
    if hasattr(entry, "published_parsed") and entry.published_parsed:
        return datetime(*entry.published_parsed[:3]).strftime("%Y-%m-%d")
    return datetime.now().strftime("%Y-%m-%d")


def get_audio_url(entry) -> str:
    for enc in entry.get("enclosures", []):
        if "audio" in enc.get("type", "") or enc.get("href", "").endswith(".mp3"):
            return enc["href"]
    for link in entry.get("links", []):
        if "audio" in link.get("type", ""):
            return link["href"]
    return ""


def transcribe_with_words(model: WhisperModel, audio_url: str):
    resp = requests.get(audio_url, stream=True, timeout=60)
    resp.raise_for_status()

    with tempfile.NamedTemporaryFile(suffix=".mp3", delete=True) as tmp:
        for chunk in resp.iter_content(chunk_size=8192):
            tmp.write(chunk)
        tmp.flush()

        segments, info = model.transcribe(
            tmp.name,
            language="en",
            word_timestamps=True,
            vad_filter=True,
        )

        sentences = []
        for idx, seg in enumerate(segments):
            text = seg.text.strip()
            if not text:
                continue
            words = []
            for w in seg.words or []:
                w_text = w.word.strip()
                if w_text:
                    words.append({
                        "w": w_text,
                        "s": round(w.start, 2),
                        "e": round(w.end, 2),
                    })
            sentences.append({
                "id": idx,
                "start": round(seg.start, 2),
                "end": round(seg.end, 2),
                "text": text,
                "zh": "",
                "words": words,
            })

        return sentences, int(round(info.duration))


def enrich_with_gemini(client: genai.Client, show: str, title: str, sentences: list[dict]) -> EnrichResult:
    level_hint = "台灣國小生（淺顯易懂）" if show == "kids" else "台灣國中生"
    numbered_lines = "\n".join([f"{i}. {s['text']}" for i, s in enumerate(sentences)])

    prompt = f"""你是台灣兒童與青少年英文教材編輯，對象是{level_hint}。
以下是 ICRT 節目《{SHOWS[show]['name']}》單集「{title}」的逐句英文稿（共 {len(sentences)} 句）：

{numbered_lines}

請以繁體中文（台灣用語）輸出 JSON：
1. summary_zh：35 字以內簡短中文摘要。
2. topics：嚴格從以下 16 個主題中選 1～2 個：{", ".join(TOPICS_16)}。
3. sentence_translations：嚴格按照 0 到 {len(sentences)-1} 的順序逐句翻譯，長度必須剛好是 {len(sentences)}。
4. vocab：挑選 4 個核心單字，附上音標、詞性、中文解釋、英文例句。
5. quiz：出 3 題選擇題（每題 3 個英文選項）與中文解析。
"""

    response = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=prompt,
        config={
            "response_mime_type": "application/json",
            "response_schema": EnrichResult,
            "temperature": 0.2,
        },
    )
    return EnrichResult.model_validate_json(response.text)


def recalculate_relative_difficulty(index_list: list[dict]):
    for show_key in ("kids", "bites"):
        group = [ep for ep in index_list if ep["show"] == show_key]
        if not group:
            continue
        sorted_scores = sorted(ep["difficulty_raw"] for ep in group)
        n = len(sorted_scores)
        t1 = sorted_scores[int(n * 0.33)]
        t2 = sorted_scores[int(n * 0.66)]

        for ep in group:
            score = ep["difficulty_raw"]
            if n < 3:
                ep["difficulty_level"] = "medium"
            elif score <= t1:
                ep["difficulty_level"] = "easy"
            elif score <= t2:
                ep["difficulty_level"] = "medium"
            else:
                ep["difficulty_level"] = "hard"


def main():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    EPISODES_DIR.mkdir(parents=True, exist_ok=True)

    index_list: list[dict] = []
    if INDEX_PATH.exists():
        index_list = json.loads(INDEX_PATH.read_text(encoding="utf-8"))

    existing_ids = {ep["id"] for ep in index_list}
    gemini_client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])

    whisper_model = None
    processed_count = 0

    for show_key, meta in SHOWS.items():
        rss_url = get_rss_url(meta["itunes_id"])
        feed = feedparser.parse(rss_url)
        show_added = 0

        for entry in feed.entries:
            if show_added >= MAX_NEW_PER_RUN:
                break

            date_str = parse_date(entry)
            if date_str < "2025-09-01":
                continue

            ep_id = f"{show_key}-{date_str.replace('-', '')}"
            if ep_id in existing_ids:
                continue

            audio_url = get_audio_url(entry)
            if not audio_url:
                continue

            title = re.sub(r"^\d+\s*[-–:]\s*", "", entry.get("title", "Untitled")).strip()
            print(f"[處理中] {ep_id} | {title}")

            if whisper_model is None:
                whisper_model = WhisperModel("base.en", device="cpu", compute_type="int8")

            sentences, duration_sec = transcribe_with_words(whisper_model, audio_url)
            if not sentences:
                continue

            enriched = enrich_with_gemini(gemini_client, show_key, title, sentences)

            for i, s in enumerate(sentences):
                if i < len(enriched.sentence_translations):
                    s["zh"] = enriched.sentence_translations[i]

            valid_topics = [t for t in enriched.topics if t in TOPICS_16] or ["國際"]

            full_text = " ".join(s["text"] for s in sentences)
            diff_raw = round(float(textstat.flesch_kincaid_grade(full_text)), 2)

            detail_payload = {
                "id": ep_id,
                "show": show_key,
                "sentences": sentences,
                "vocab": [v.model_dump() for v in enriched.vocab],
                "quiz": [q.model_dump() for q in enriched.quiz],
            }
            (EPISODES_DIR / f"{ep_id}.json").write_text(
                json.dumps(detail_payload, ensure_ascii=False, indent=2),
                encoding="utf-8",
            )

            index_list.append({
                "id": ep_id,
                "show": show_key,
                "date": date_str,
                "title": title,
                "duration_sec": duration_sec,
                "audio_url": audio_url,
                "summary_zh": enriched.summary_zh,
                "topics": valid_topics,
                "difficulty_raw": diff_raw,
                "difficulty_level": "medium",
            })

            existing_ids.add(ep_id)
            show_added += 1
            processed_count += 1

    if processed_count > 0:
        recalculate_relative_difficulty(index_list)
        index_list.sort(key=lambda x: (x["date"], x["show"]), reverse=True)
        INDEX_PATH.write_text(
            json.dumps(index_list, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        print(f"完成！本次共新增 {processed_count} 集。")
    else:
        print("目前沒有新的集數需要更新。")


if __name__ == "__main__":
    main()
