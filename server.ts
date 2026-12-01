import express from 'express';
import http from 'node:http';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { initDatabase } from './server/db';
import { DocketProvisioningService } from './server/services/DocketProvisioningService';
import { authRouter } from './server/routes/auth';
import { docketsRouter } from './server/routes/dockets';
import { projectsRouter } from './server/routes/projects';
import { metricsRouter } from './server/routes/metrics';
import { feedRouter } from './server/routes/feed';
import { decisionsRouter } from './server/routes/decisions';
import { budgetsRouter } from './server/routes/budgets';
import { inspectionsRouter } from './server/routes/inspections';
import { usersRouter } from './server/routes/users';
import { auditRouter } from './server/routes/audit';
import { operationsRouter } from './server/routes/operations';
import gisRouter from './server/routes/gis';
import { GisService } from './server/services/GisService';
import { financeRouter } from './server/routes/finance';
import { FinanceService } from './server/services/FinanceService';
import { hrRouter } from './server/routes/hr';
import { HrService } from './server/services/HrService';
import { citizenRouter } from './server/routes/citizen';
import { CitizenService } from './server/services/CitizenService';
import { aiRouter } from './server/routes/ai';
import { AiIntelligenceService } from './server/services/AiIntelligenceService';
import { securityRouter } from './server/routes/security';
import { BackupService } from './server/services/BackupService';
import { pilotRouter } from './server/routes/pilot';
import { PilotService } from './server/services/PilotService';
import { OperationalMonitoringService } from './server/services/OperationalMonitoringService';
import { monitoringRouter } from './server/routes/monitoring';
import { workflowsRouter } from './server/routes/workflows';
import { DigitalWorkflowService } from './server/services/DigitalWorkflowService';
import { performanceRouter } from './server/routes/performance';
import { PerformanceService } from './server/services/PerformanceService';
import { executiveRouter } from './server/routes/executive';
import { assetsRouter } from './server/routes/assets';
import { AssetService } from './server/services/AssetService';
import { emergenciesRouter } from './server/routes/emergencies';
import { EmergencyService } from './server/services/EmergencyService';
import { sectorIntelligenceRouter } from './server/routes/sectorIntelligence';
import { SectorIntelligenceService } from './server/services/SectorIntelligenceService';
import { interoperabilityRouter } from './server/routes/interoperability';
import { InteroperabilityService } from './server/services/InteroperabilityService';
import { FinanceAnalyticsService } from './server/services/FinanceAnalyticsService';
import { HealthOperationsService } from './server/services/HealthOperationsService';
import { healthOperationsRouter } from './server/routes/healthOperations';
import { DocketOperationsService } from './server/services/DocketOperationsService';
import { docketOperationsRouter } from './server/routes/docketOperations';
import { ServiceDeliveryEngine } from './server/services/ServiceDeliveryEngine';
import { serviceDeliveryRouter } from './server/routes/serviceDelivery';
import { cecmRouter } from './server/routes/cecm';
import { fieldGpsRouter } from './server/routes/fieldGps';
import { FieldGpsService } from './server/services/FieldGpsService';
import { pool } from './src/db/index.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize SQLite Persistent Database & seed schemas
initDatabase();
GisService.initGis();
FieldGpsService.initFieldGpsDatabase();
DocketProvisioningService.provisionAllInitialDockets();
FinanceService.initFinanceDatabase();
HrService.initHrDatabase();
CitizenService.initCitizenDatabase();
AiIntelligenceService.initAiDatabase();
BackupService.initBackupStorage();
PilotService.initPilotDatabase();
OperationalMonitoringService.initMonitoringDatabase();
DigitalWorkflowService.initWorkflowDatabase();
PerformanceService.initPerformanceDatabase();
AssetService.initAssetDatabase();
FinanceAnalyticsService.initRevenueDatabase();
EmergencyService.initEmergencyDatabase();
SectorIntelligenceService.initSectorDatabase();
InteroperabilityService.initInteroperabilityDatabase();
HealthOperationsService.init();
DocketOperationsService.init();
ServiceDeliveryEngine.init();

function getPort(): number {
  const portIdx = process.argv.indexOf('--port');
  if (portIdx !== -1 && process.argv[portIdx + 1]) {
    const parsed = parseInt(process.argv[portIdx + 1], 10);
    if (!isNaN(parsed)) return parsed;
  }
  const portEqArg = process.argv.find(arg => arg.startsWith('--port='));
  if (portEqArg) {
    const parsed = parseInt(portEqArg.split('=')[1], 10);
    if (!isNaN(parsed)) return parsed;
  }
  if (process.env.DEFAULT_APP_PORT) {
    const parsed = parseInt(process.env.DEFAULT_APP_PORT, 10);
    if (!isNaN(parsed)) return parsed;
  }
  if (process.env.PORT && process.env.PORT !== process.env.NGINX_PORT) {
    const parsed = parseInt(process.env.PORT, 10);
    if (!isNaN(parsed)) return parsed;
  }
  return 3000;
}

const app = express();
const PORT = getPort();

process.on('uncaughtException', (err) => {
  console.error('[EMC 360 UncaughtException]', err);
});
process.on('unhandledRejection', (reason) => {
  console.error('[EMC 360 UnhandledRejection]', reason);
});

app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// CORS and AI Studio IFrame Embedding Headers
app.use((req, res, next) => {
  const origin = req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Correlation-ID, X-Requested-With, Accept, Origin');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Max-Age', '86400');

  // Answer preflight OPTIONS requests immediately
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  // Security Headers compatible with AI Studio preview iframe
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=*');
  next();
});

// Operational Request Telemetry & Response Timing Middleware
app.use((req, res, next) => {
  const start = Date.now();
  const correlationId = (req.headers['x-correlation-id'] as string) || ('req-' + Math.random().toString(36).substring(2, 9));
  res.setHeader('X-Correlation-ID', correlationId);

  res.on('finish', () => {
    const durationMs = Date.now() - start;
    OperationalMonitoringService.recordRequestMetric({
      timestamp: Date.now(),
      method: req.method,
      route: req.baseUrl ? `${req.baseUrl}${req.path}` : req.path,
      statusCode: res.statusCode,
      durationMs,
      error: res.statusCode >= 400
    });

    if (res.statusCode >= 500) {
      OperationalMonitoringService.log(
        'ERROR',
        'HTTP_SERVER',
        `Server error ${res.statusCode} on ${req.method} ${req.originalUrl || req.url}`,
        { statusCode: res.statusCode, method: req.method, url: req.originalUrl || req.url, durationMs },
        { correlationId, ipAddress: req.ip }
      );
    } else if (res.statusCode >= 400 && req.path.startsWith('/api') && res.statusCode !== 404) {
      OperationalMonitoringService.log(
        'WARNING',
        'HTTP_CLIENT_ERROR',
        `Client request warning ${res.statusCode} on ${req.method} ${req.originalUrl || req.url}`,
        { statusCode: res.statusCode, method: req.method, url: req.originalUrl || req.url, durationMs },
        { correlationId, ipAddress: req.ip }
      );
    }
  });

  next();
});

// Backend API Routes
app.use('/api', authRouter);
app.use('/api', docketsRouter);
app.use('/api', projectsRouter);
app.use('/api', metricsRouter);
app.use('/api', feedRouter);
app.use('/api', decisionsRouter);
app.use('/api', budgetsRouter);
app.use('/api', inspectionsRouter);
app.use('/api', usersRouter);
app.use('/api', auditRouter);
app.use('/api', operationsRouter);
app.use('/api/gis', gisRouter);
app.use('/api', gisRouter);
app.use('/api', financeRouter);
app.use('/api', hrRouter);
app.use('/api', citizenRouter);
app.use('/api', aiRouter);
app.use('/api', securityRouter);
app.use('/api', pilotRouter);
app.use('/api', monitoringRouter);
app.use('/api', workflowsRouter);
app.use('/api', performanceRouter);
app.use('/api', executiveRouter);
app.use('/api', assetsRouter);
app.use('/api', emergenciesRouter);
app.use('/api', sectorIntelligenceRouter);
app.use('/api', interoperabilityRouter);
app.use('/api', healthOperationsRouter);
app.use('/api', docketOperationsRouter);
app.use('/api', serviceDeliveryRouter);
app.use('/api', cecmRouter);
app.use('/api', fieldGpsRouter);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    system: 'EMC 360 — Elgeyo-Marakwet County Government',
    version: '2.12.0-pg',
    database: {
      engine: 'PostgreSQL',
      version: '18.6',
      hosting: 'Google Cloud SQL (europe-west2)',
      architecture: 'Cloudflare Workers + Hyperdrive Ready',
      status: 'connected',
    },
    time: new Date().toISOString(),
  });
});

app.get('/api/health/database', async (req, res) => {
  try {
    const start = Date.now();
    const pgRes = await pool.query("SELECT version(), current_database(), current_user, (SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public') as table_count;");
    const latencyMs = Date.now() - start;
    const row = pgRes.rows[0];

    res.json({
      status: 'healthy',
      engine: 'PostgreSQL',
      version: row.version.split(' ')[0] + ' ' + row.version.split(' ')[1],
      database: row.current_database,
      user: row.current_user,
      tablesCount: parseInt(row.table_count, 10),
      hosting: 'Google Cloud SQL (europe-west2)',
      pooling: 'pg.Pool / Cloudflare Hyperdrive Ready',
      latencyMs,
      rollbackBackup: 'data/backups/emc360_pre_postgres_migration.db',
      time: new Date().toISOString(),
    });
  } catch (err: any) {
    res.status(500).json({
      status: 'unhealthy',
      engine: 'PostgreSQL',
      error: err.message,
      time: new Date().toISOString(),
    });
  }
});

async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';
  const httpServer = http.createServer(app);
  const hmrDisabled = process.env.DISABLE_HMR === 'true';

  await new Promise<void>(resolve => {
    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`EMC 360 server running on http://localhost:${PORT} and http://0.0.0.0:${PORT}`);
      resolve();
    });
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
        watch: hmrDisabled ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
