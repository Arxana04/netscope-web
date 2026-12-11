import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    build: { rolldownOptions: { output: { codeSplitting: { groups: [
      { name: 'react', test: /node_modules[\/](?:react|react-dom|react-is|scheduler)[\/]/ },
      { name: 'charts', test: /node_modules[\/](?:recharts|victory-vendor|d3-[^\/]+)[\/]/ },
      { name: 'schema', test: /node_modules[\/]zod[\/]/ },
    ] } } } },
    server: {
      host: '127.0.0.1',
      port: 5173,
      proxy: { '/api': env.NETSCOPE_API_TARGET || 'http://127.0.0.1:4310' },
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/data/**', '**/*.{pcap,pcapng}'] },
    },
  };
});
