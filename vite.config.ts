import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as { version: string };

function createLlmProxyPlugin(): Plugin {
  const attachMiddleware = (middlewares: { use: (path: string, handler: (req: any, res: any) => void) => void }) => {
    middlewares.use('/api/llm-proxy', (req, res) => {
      if (req.method !== 'POST') {
        res.statusCode = 405;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: 'Only POST is supported' }));
        return;
      }

      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', async () => {
        try {
          const payload = JSON.parse(Buffer.concat(chunks).toString('utf-8')) as {
            targetUrl?: string;
            method?: string;
            headers?: Record<string, string>;
            body?: string;
          };

          const rawUrl = payload.targetUrl ?? '';
          let parsed: URL;
          try {
            parsed = new URL(rawUrl);
          } catch {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: `无效的目标 URL: ${rawUrl}` }));
            return;
          }

          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: '仅支持 http/https 协议目标地址' }));
            return;
          }

          const upstreamHeaders: Record<string, string> = {};
          for (const [k, v] of Object.entries(payload.headers ?? {})) {
            if (typeof v === 'string' && k.toLowerCase() !== 'host') {
              upstreamHeaders[k] = v;
            }
          }

          const method = (payload.method || 'POST').toUpperCase();
          const canHaveBody = method !== 'GET' && method !== 'HEAD';
          const upstreamRes = await fetch(parsed.toString(), {
            method,
            headers: upstreamHeaders,
            body: canHaveBody ? payload.body : undefined,
          });
          const text = await upstreamRes.text();
          res.statusCode = upstreamRes.status;
          res.setHeader('Content-Type', upstreamRes.headers.get('content-type') || 'application/json; charset=utf-8');
          res.end(text);
        } catch (err) {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: `代理转发失败: ${err instanceof Error ? err.message : String(err)}` }));
        }
      });
    });
  };

  return {
    name: 'token-factory-llm-proxy',
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    },
  };
}

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version || '1.4.0'),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  plugins: [react(), tailwindcss(), createLlmProxyPlugin()],
  server: {
    port: 5173,
    host: true,
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('pptxgenjs') || id.includes('jszip')) return 'vendor-pptx';
            if (id.includes('xlsx')) return 'vendor-xlsx';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('react-dom') || id.includes('/react/')) return 'vendor-react';
          }
          return undefined;
        },
      },
    },
  },
});
