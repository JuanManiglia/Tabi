import { defineConfig, configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    globals: true,
    // mobile/ es la app Expo (proyecto aparte, con su propio node_modules).
    exclude: [...configDefaults.exclude, 'mobile/**'],
  },
  resolve: {
    alias: { '@': resolve(process.cwd(), '.') },
  },
})
