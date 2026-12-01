import express from 'express';
import dotenv from 'dotenv';
import { initDatabase, DATA_DIR } from './db';
import { DocketProvisioningService } from './services/DocketProvisioningService';
import { authRouter } from './routes/auth';
import { docketsRouter } from './routes/dockets';
import { projectsRouter } from './routes/projects';
import { metricsRouter } from './routes/metrics';
import { feedRouter } from './routes/feed';
import { decisionsRouter } from './routes/decisions';
import { budgetsRouter } from './routes/budgets';
import { inspectionsRouter } from './routes/inspections';
import { usersRouter } from './routes/users';
import { auditRouter } from './routes/audit';
import { operationsRouter } from './routes/operations';
import gisRouter from './routes/gis';
import { GisService } from './services/GisService';
import { financeRouter } from './routes/finance';
import { FinanceService } from './services/FinanceService';
import { hrRouter } from './routes/hr';
import { HrService } from './services/HrService';
import { citizenRouter } from './routes/citizen';
import { CitizenService } from './services/CitizenService';
import { aiRouter } from './routes/ai';
import { AiIntelligenceService } from './services/AiIntelligenceService';
import { securityRouter } from './routes/security';
import { BackupService } from './services/BackupService';
import { pilotRouter } from './routes/pilot';
import { PilotService } from './services/PilotService';
import { OperationalMonitoringService } from './services/OperationalMonitoringService';
import { monitoringRouter } from './routes/monitoring';
import { workflowsRouter } from './routes/workflows';
import { DigitalWorkflowService } from './services/DigitalWorkflowService';
import { performanceRouter } from './routes/performance';
import { PerformanceService } from './services/PerformanceService';
import { executiveRouter } from './routes/executive';
import { assetsRouter } from './routes/assets';
import { AssetService } from './services/AssetService';
import { emergenciesRouter } from './routes/emergencies';
import { EmergencyService } from './services/EmergencyService';
import { sectorIntelligenceRouter } from './routes/sectorIntelligence';
import { SectorIntelligenceService } from './services/SectorIntelligenceService';
import { interoperabilityRouter } from './routes/interoperability';
import { InteroperabilityService } from './services/InteroperabilityService';
import { FinanceAnalyticsService } from './services/FinanceAnalyticsService';
import { HealthOperationsService } from './services/HealthOperationsService';
import { healthOperationsRouter } from './routes/healthOperations';
import { DocketOperationsService } from './services/DocketOperationsService';
import { docketOperationsRouter } from './routes/docketOperations';
import { ServiceDeliveryEngine } from './services/ServiceDeliveryEngine';
import { serviceDeliveryRouter } from './routes/serviceDelivery';
import { cecmRouter } from './routes/cecm';
import { fieldGpsRouter } from './routes/fieldGps';
import { FieldGpsService } from './services/FieldGpsService';
import { pool } from '../src/db/index';

dotenv.config();

let initialized = false;

export function ensureAppInitialized(): void {
  if (initialized) return;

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

  initialized = true;
}

export function createExpressApp(): express.Express {
  ensureAppInitialized();

  const app = express();

  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: true, limit: '15mb' }));

  // Normalize Netlify Function prefix when invoked via /.netlify/functions/api/*
  app.use((req, _res, next) => {
    if (req.url === '/.netlify/functions/api' || req.url.startsWith('/.netlify/functions/api/')) {
      const rest = req.url.slice('/.netlify/functions/api'.length);
      req.url = `/api${rest || '/'}`;
    } else if (req.url === '/.netlify/functions/api?' || req.url.startsWith('/.netlify/functions/api?')) {
      req.url = `/api${req.url.slice('/.netlify/functions/api'.length)}`;
    }
    next();
  });

  // CORS and Security Headers (strict origin allowlist; supports same-origin, Netlify, Cloud Run, and ALLOWED_ORIGINS)
  const explicitAllowedOrigins = new Set(
    [
      ...(process.env.ALLOWED_ORIGINS || '').split(','),
      process.env.APP_URL || '',
      process.env.URL || '',
      process.env.DEPLOY_PRIME_URL || '',
    ]
      .map(s => s.trim().replace(/\/+$/, ''))
      .filter(Boolean)
  );

  const isAllowedOrigin = (origin: string | undefined, requestHost: string | undefined): boolean => {
    if (!origin) return false;
    try {
      const parsed = new URL(origin);
      const normalized = `${parsed.protocol}//${parsed.host}`;
      if (explicitAllowedOrigins.has(normalized)) return true;
      if (requestHost && parsed.host.toLowerCase() === requestHost.toLowerCase()) return true;
      if (
        process.env.NODE_ENV !== 'production' &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
      ) {
        return true;
      }
      if (!process.env.ALLOWED_ORIGINS) {
        if (
          parsed.protocol === 'https:' &&
          (parsed.hostname.endsWith('.netlify.app') ||
            parsed.hostname.endsWith('.netlify.live') ||
            parsed.hostname.endsWith('.run.app'))
        ) {
          return true;
        }
      }
      return false;
    } catch {
      return false;
    }
  };

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const reqHost = (req.headers['x-forwarded-host'] as string) || req.headers.host;
    const allowed = isAllowedOrigin(origin, reqHost);

    res.setHeader('Vary', 'Origin');
    if (allowed && origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Correlation-ID, X-Requested-With, Accept, Origin'
      );
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Max-Age', '86400');
    }

    if (req.method === 'OPTIONS') {
      if (origin && !allowed) {
        return res.status(403).json({ error: 'Origin not permitted by CORS policy' });
      }
      return res.status(204).end();
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=*');
    next();
  });

  // Operational Request Telemetry & Response Timing Middleware
  app.use((req, res, next) => {
    const start = Date.now();
    const correlationId =
      (req.headers['x-correlation-id'] as string) ||
      'req-' + Math.random().toString(36).substring(2, 9);
    res.setHeader('X-Correlation-ID', correlationId);

    res.on('finish', () => {
      const durationMs = Date.now() - start;
      OperationalMonitoringService.recordRequestMetric({
        timestamp: Date.now(),
        method: req.method,
        route: req.baseUrl ? `${req.baseUrl}${req.path}` : req.path,
        statusCode: res.statusCode,
        durationMs,
        error: res.statusCode >= 400,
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
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'healthy',
      system: 'EMC 360 — Elgeyo-Marakwet County Government',
      version: '2.12.0-pg',
      runtime: process.env.NETLIFY ? 'netlify-functions' : 'node-express',
      dataDir: DATA_DIR,
      database: {
        engine: 'SQLite / PostgreSQL Ready',
        status: 'connected',
      },
      time: new Date().toISOString(),
    });
  });

  app.get('/api/health/database', async (_req, res) => {
    try {
      const start = Date.now();
      const pgRes = await pool.query(
        "SELECT version(), current_database(), current_user, (SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public') as table_count;"
      );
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

  return app;
}
