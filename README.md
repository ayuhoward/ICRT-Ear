# Earbud 小耳朵 (ICRT-Ear)

ICRT News for Kids（國小）與 News Bites（國中）每日英文新聞 PWA 學習網頁。

## 快速開始（本機測試）

```bash
npm install
npm run dev
```

逐句字稿中點選非精選單字時，會使用免 API Key 的 Free Dictionary API 查詢詞性、音標與例句，並使用 MyMemory 翻譯 API 查詢繁體中文意思。若字典沒有例句，會以該單字所在的新聞原句代替；查詢需要網路連線。

播放器可調整 0.5x、0.75x、1x、1.25x、1.5x 或 2x 語速；播放時字稿會自動捲動至目前句子。

## 推送到 GitHub 並自動部署

```bash
git init
git branch -M main
git add .
git commit -m "feat: init ICRT-Ear PWA and daily pipeline"
git remote add origin https://github.com/ayuhoward/ICRT-Ear.git
git push -u origin main
```

推送完成後，請到 GitHub Repository：
1. **Settings → Pages → Build and deployment → Source** 改選 **GitHub Actions**。
2. **Settings → Secrets and variables → Actions → New repository secret** 新增 `GEMINI_API_KEY`。
3. 到 **Actions** 分頁 → 點選 **Daily Fetch ICRT News** → 按 **Run workflow** 即可開始抓取真實 ICRT 集數。
