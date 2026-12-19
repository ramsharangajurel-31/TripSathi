# TripSathi – client (website)

React 19 + Vite + plain CSS. All setup instructions, accounts, settings and the
feature list are in the **main README** one folder up: [`../README.md`](../README.md).

Quick start (start the server first, see the main README):

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build in dist/
npm run lint
```

`/api` requests go to the server through the Vite proxy (`vite.config.js`).

```
src/
  components/   common/, ui/, home/, dashboard/, trip/, admin/
  context/      AuthContext (sign-in state)
  data/         site settings, trip ideas, festivals, options
  hooks/        data and form hooks
  layouts/      MainLayout, PanelLayout (dashboard and admin)
  pages/        public and traveler pages; pages/admin/
  routes/       AppRoutes (all routes, lazy loaded)
  services/     Axios calls to the server
  styles/       tokens, global, components and per-area stylesheets, dark mode
  utils/        formatting, validation, CSV, theme, helpers
```
