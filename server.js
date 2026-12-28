import express from 'express';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export function createApp(provider = process.env.API_URL || 'http://127.0.0.1:3001') {
  const app = express();
  const origin = new URL(provider).origin;
  app.disable('x-powered-by');
  app.get('/fonts/inter.woff2', (req, res) => {
    res.sendFile(fileURLToPath(import.meta.resolve('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')));
  });
  app.use(express.static(join(import.meta.dirname, 'public')));
  app.get('/management', (req, res) => res.redirect(origin));

  // Relay only known routes. The management API owns all validation and persistence.
  app.use('/api', express.raw({ type: 'application/json', limit: '16kb' }));
  app.route('/api/equipment').get(forward).post(forward);
  app.route(/^\/api\/equipment\/\d+$/).get(forward).patch(forward).delete(forward);
  app.route('/api/maintenance').get(forward).post(forward);
  app.route(/^\/api\/maintenance\/\d+$/).patch(forward).delete(forward);
  app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown dashboard endpoint.' }));
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.status === 413 ? 'Request exceeds 16 KB.' : 'Request failed.' });
  });

  async function forward(req, res) {
    const url = new URL(req.path, origin);
    if (req.path === '/api/maintenance' && req.query.equipmentId !== undefined) {
      url.searchParams.set('equipmentId', req.query.equipmentId);
    }
    res.set('Cache-Control', 'no-store');
    try {
      const response = await fetch(url, {
        method: req.method,
        headers: req.is('application/json') ? { 'Content-Type': 'application/json' } : {},
        body: ['POST', 'PATCH'].includes(req.method) ? req.body : undefined,
        signal: AbortSignal.timeout(5000),
        redirect: 'error'
      });
      if (response.status === 204 || req.method === 'HEAD') return res.sendStatus(response.status);
      const data = await response.json();
      res.status(response.status).json(data);
    } catch (error) {
      if (error.name === 'TimeoutError') {
        return res.status(504).json({ error: 'The management API took too long to respond. Please try again.' });
      }
      res.status(502).json({ error: 'Cannot reach the management API. Check that Equipment Management is running.' });
    }
  }
  return app;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';
  const server = createApp().listen(port, host, error => {
    if (error) {
      console.error('Could not start equipment dashboard:', error.message);
      process.exitCode = 1;
      return;
    }
    console.log(`Equipment dashboard running at http://${host}:${server.address().port}`);
  });
}
