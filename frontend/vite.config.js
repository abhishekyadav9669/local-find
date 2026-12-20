import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), {
    name: 'dashboard-offline-assets',
    generateBundle(_options, bundle) {
      const assets = Object.keys(bundle)
        .filter(name => /\.(js|css)$/.test(name))
        .map(name => '/' + name);
      this.emitFile({type: 'asset', fileName: 'pwa-assets.json', source: JSON.stringify(assets)});
    },
  }],
})
