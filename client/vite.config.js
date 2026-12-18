import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // In development, forward /api/* to the Express server so the browser
    // sees one origin and we avoid CORS issues while coding.
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
})
