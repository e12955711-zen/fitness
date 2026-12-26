# IronLog — 專業個人健身與重訓紀錄 PWA (V2)

從單一 `index.html`（V16，已備存於 `legacy/v16-index.html`）全面重構升級的離線優先健身紀錄網頁應用。

## 主要功能

- **整場訓練（Active Workout）與課表模板（Routines）**：內建推／拉／腿範例課表，可自由編輯課表或開空白自由訓練；訓練途中自動持久化草稿至 IndexedDB，重整不遺失進度。
- **極簡高效率組數表格**：預設顯示「組序 / 上次紀錄 / 重量 / 次數 / 完成」，點擊組序可切換熱身組 `W`、遞減組 `D`、力竭組 `F`，進階選項（RPE、超級組 Superset、動作備註、動作替換）收折於動作右上角選單。完整支援重訓、有氧與計時／間歇三種訓練類型。
- **時間戳記組間休息計時器**：以系統時間戳記計算，切換分頁或手機鎖屏不漂移，支援倒數／正計時切換、`±15s` 微調與結束提示音／震動。
- **內建 75+ 繁中動作庫 + 空白自訂 + ★ 常用動作**：支援 11 大部位與器材分類篩選、一鍵釘選星號常用動作，以及隨時空白建立自訂動作。
- **完整數據分析與身體數據**：12 週訓練熱力圖、每週容量趨勢、肌群有效組數分佈、個人 PR 牆、單動作 PR／1RM 折線圖，以及體重／體脂／圍度記錄與趨勢追蹤。
- **離線優先 PWA & V16 無損遷移**：所有資料儲存於本機 IndexedDB（Dexie），首次開啟自動偵測舊版 `localStorage['fitnessLogs']` 提供一鍵遷移，設定頁同時支援匯入 V16 / V2 `.json` 與匯出 `.json` / `.csv`。

## 本地開發與測試

> Windows PowerShell 若受 ExecutionPolicy 限制，請改用 `npm.cmd`。

```powershell
npm.cmd install
npm.cmd run dev        # 啟動本地開發伺服器
npm.cmd run typecheck  # TypeScript 型別檢查
npm.cmd test -- --run  # 執行 Vitest 單元測試
npm.cmd run build      # 建置正式版 PWA（輸出至 dist/）
npm.cmd run preview    # 預覽正式建置結果
```

## 部署至 GitHub Pages

1. 將此專案推送至 `https://github.com/e12955711-zen/fitness` 的 `main` 分支。
2. 到 GitHub Repo 的 **Settings → Pages → Build and deployment → Source**，將來源切換為 **GitHub Actions**。
3. 專案內建的 `.github/workflows/deploy.yml` 會在每次推送時自動跑完型別檢查、測試、建置並發布至 `https://e12955711-zen.github.io/fitness/`。
