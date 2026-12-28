import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // GitHub Pages는 /larva-hq/ 아래에서 열리므로 자산을 상대 경로로 찾는다
  base: './',
  plugins: [react(), tailwindcss()],
  test: { include: ['src/**/*.test.ts', 'supabase/**/*.test.ts'] },
})
