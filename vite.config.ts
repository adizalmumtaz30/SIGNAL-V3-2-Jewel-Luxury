import { defineConfig, type UserConfig } from 'vite';
import type { InlineConfig } from 'vitest/node';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/')) {
            return 'vendor-react';
          }
          if (id.includes('/framer-motion/') || id.includes('/lenis/')) {
            return 'vendor-motion';
          }
          if (id.includes('/lucide-react/')) {
            return 'vendor-icons';
          }
          if (id.includes('/jspdf') || id.includes('/canvg/') || id.includes('/rgbcolor/') || id.includes('/stackblur-canvas/')) {
            return 'vendor-pdf';
          }
          if (id.includes('/docx/') || id.includes('/mammoth/') || id.includes('/fflate/') || id.includes('/jszip/')) {
            return 'vendor-docs';
          }
          if (id.includes('/@tiptap/') || id.includes('/prosemirror')) {
            return 'vendor-editor';
          }
          if (id.includes('/recharts/') || id.includes('/d3-') || id.includes('/victory-vendor/') || id.includes('/react-smooth/')) {
            return 'vendor-charts';
          }
          if (id.includes('/@dnd-kit/') || id.includes('/@floating-ui/')) {
            return 'vendor-dnd';
          }
          if (id.includes('/html-to-image/') || id.includes('/qrcode') || id.includes('/dompurify/')) {
            return 'vendor-capture';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    hmr: false,
    allowedHosts: true,
  },
  test: {
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
  },
} as UserConfig & { test: InlineConfig });
