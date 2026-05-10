import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages にデプロイする際は、リポジトリ名を base に設定する。
// 環境変数 VITE_BASE か、ビルド時の引数で上書きできる。
// 例: BASE=/today-todo/ npm run build
const base = process.env.BASE ?? '/';

export default defineConfig({
  plugins: [react()],
  base,
});
