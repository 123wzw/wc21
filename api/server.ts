import app from './app.js';
import { initWebSocket } from './services/NotifyService.js';

const PORT = Number(process.env.PORT ?? 3002);

const server = app.listen(PORT, () => {
  console.log(`\n  Server ready on http://localhost:${PORT}  \n`);
});

initWebSocket(server);

process.on('SIGTERM', () => {
  console.log('SIGTERM signal received');
  server.close(() => { process.exit(0); });
});

process.on('SIGINT', () => {
  console.log('SIGINT signal received');
  server.close(() => { process.exit(0); });
});

export default app;
