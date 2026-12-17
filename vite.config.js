import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  // Dev only: the lazily-loaded map page made Vite pre-bundle react-leaflet
  // with its own React copy → "Invalid hook call" on /geo. Force one React.
  resolve: { dedupe: ["react", "react-dom"] },
  optimizeDeps: { include: ["react-leaflet", "leaflet"] },
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: false, // registered in src/utils/appUpdate.js, which also decides when to reload

      includeAssets: ["favicon.svg"],

      manifest: {
        // Neutral name: the same installed app is used by vendors (phone) and admins/clients (desktop).
        name: "Graffiti Campaign",
        short_name: "Graffiti",
        description: "Wall-graffiti campaigns: vendor photo submissions, approvals and live maps",
        theme_color: "#0f172a",
        background_color: "#0f172a",
        display: "standalone",
        orientation: "portrait",
        start_url: "/",

        icons: [
          {
            src: "/pwa-192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/pwa-512.png",
            sizes: "512x512",
            type: "image/png",
          },
        ],
      },

      workbox: {
        // The SPA fallback answers every same-origin page navigation with the cached index.html.
        // On production the PHP API shares the origin (/API/...), so opening a report's Pdf_Url
        // (Report/download.php) showed a blank app page until a hard reload. Let those through.
        navigateFallbackDenylist: [/^\/API\//i, /\.php/i],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,

        runtimeCaching: [
          {
            urlPattern: ({ request }) =>
              request.destination === "image",
            handler: "CacheFirst",
            options: {
              cacheName: "images-cache",
              expiration: {
                maxEntries: 50,
              },
            },
          },
          {
            urlPattern: /\/Vendor\/dashboard\.php/,
            handler: "NetworkOnly",
          },
        ],
      },
    }),
  ],
});