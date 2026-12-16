import { defineConfig } from 'vite-plus'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './',
  plugins: [react()],
  fmt: { semi: false, singleQuote: true, printWidth: 105 },
})
