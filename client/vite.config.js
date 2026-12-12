import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The browser talks to /api on the SAME address as the page (5173), and Vite
// forwards it to the Express server. Same origin means the httpOnly login
// cookies work without any CORS or SameSite trouble. In production, the web
// server should do the same forwarding.
// Change the port here if PORT in server/.env is not 5000.
const API_TARGET = 'http://localhost:5000'

const proxy = {
  '/api': { target: API_TARGET, changeOrigin: false },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true, proxy },
  preview: { port: 4173, strictPort: true, proxy },
})