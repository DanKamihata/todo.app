# 今日のtodo

「今日やること」に集中するための、親子2階層 todo アプリ。React + TypeScript + Vite + Zustand。

## 開発

```bash
npm install
npm run dev
```

## ビルド

```bash
npm run build
npm run preview
```

## GitHub Pages へのデプロイ

このリポジトリには `.github/workflows/deploy.yml` が含まれており、`main` ブランチへの push で自動的に GitHub Pages にデプロイされます。

セットアップ:

1. GitHub リポジトリの Settings → Pages → Source を「GitHub Actions」に設定
2. `main` ブランチに push

ワークフローは `BASE=/<リポジトリ名>/` を環境変数として `vite build` に渡すので、リポジトリ名がそのまま base path になります(別途の設定不要)。

ローカルから手動デプロイしたい場合は:

```bash
BASE=/<リポジトリ名>/ npm run build
npx gh-pages -d dist
```

## 主な仕様

- 今日のtodo(read-only) / バックログ(編集) / 履歴 / 1日を終える の 4 画面
- 親子2階層、親と子の状態は invariant により常時同期
- バックログは ★ トグルで「今日やる/やらない」を選ぶ(チェックボックスは置かない)
- 1日を終える時に DailySnapshot を保存し、繰り返しタスクは `backlog` へ、単発タスクは `archivedAt` をセットしてアーカイブ
- データは LocalStorage に永続化(zustand persist)
- モバイルファースト、最小幅 360px で全機能が操作可能
