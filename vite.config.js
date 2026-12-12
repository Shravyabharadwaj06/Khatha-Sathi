import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {host: '0.0.0.0', port: 3000},
  preview: {host: '0.0.0.0', port: 3000},
  build: {
    // index.html is the shopkeeper app; ledger.html is the developer-only inspector.
    rollupOptions: {
      input: {
        main: 'index.html',
        ledger: 'ledger.html'
      }
    }
  }
});
