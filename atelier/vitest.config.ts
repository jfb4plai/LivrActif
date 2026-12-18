import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// main/ : Node (disque, Handy) ; renderer/ : jsdom (interface). Le cœur partagé vit dans ../src/core.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'node',
    environmentMatchGlobs: [['renderer/**', 'jsdom']],
    setupFiles: ['renderer/test-setup.ts'],
    css: false,
  },
})
