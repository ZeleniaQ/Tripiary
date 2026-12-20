import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { outDir: 'demo-dist' },
  server: { host: 'localhost', port: 5173 },
})
