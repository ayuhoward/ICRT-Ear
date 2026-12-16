# Earbud 小耳朵 (ICRT-Ear)

ICRT News for Kids（國小）與 News Bites（國中）每日英文新聞 PWA 學習網頁。

## 快速開始（本機測試）

```bash
npm install
npm run dev
```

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
