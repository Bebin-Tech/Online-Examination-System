import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        '/api/v1': { target: env.API_PROXY_TARGET || 'http://127.0.0.1:8000', changeOrigin: true },
      },
    },
    build: {
      sourcemap: false,
      rollupOptions: {
        output: {
          // Keep chart math independently cacheable without raising the warning threshold.
          manualChunks(id) {
            const normalized = id.replaceAll('\\', '/');
            if (/\/node_modules\/(d3-[^/]+|victory-vendor)\//.test(normalized)) return 'chart-math';
          },
        },
      },
    },
    test: {
      include: ['src/**/*.test.{js,jsx}'],
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.js'],
      restoreMocks: true,
    },
  };
});
