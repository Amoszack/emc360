import { Router, Response } from 'express';
import { authenticate, AuthenticatedRequest, requireRole, logAudit } from '../auth';
import { SecurityAuditService } from '../services/SecurityAuditService';
import { BackupService } from '../services/BackupService';

export const securityRouter = Router();

// 1. Technical Audit & Security Posture Report
securityRouter.get(
  '/security/audit-report',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor'),
  (req: AuthenticatedRequest, res: Response) => {
  try {
    const report = SecurityAuditService.generateTechnicalAuditReport();
    res.json(report);
  } catch (err: any) {
    console.error('Error generating technical audit report:', err);
    res.status(500).json({ error: 'Failed to generate technical security audit report.' });
  }
});

// 2. Run Complete Automated Security & Regression Test Suite
securityRouter.post(
  '/security/run-tests',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const results = await SecurityAuditService.executeCompleteSecuritySuite(req.user!);
      res.json(results);
    } catch (err: any) {
      console.error('Error executing security test suite:', err);
      res.status(500).json({ error: 'Failed to execute automated security test suite.' });
    }
  }
);

// 3. List Past Test Runs
securityRouter.get(
  '/security/test-runs',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor'),
  (req: AuthenticatedRequest, res: Response) => {
  try {
    const runs = SecurityAuditService.listTestRuns();
    res.json(runs);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve security test run history.' });
  }
});

// 4. Kenyan Statutory & Legal Compliance Checklist
securityRouter.get(
  '/security/compliance-matrix',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor'),
  (req: AuthenticatedRequest, res: Response) => {
  try {
    const matrix = SecurityAuditService.getKenyanComplianceMatrix();
    res.json(matrix);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve compliance matrix.' });
  }
});

// 5. Database Backup Operations
securityRouter.post(
  '/system/backup',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const backup = await BackupService.createSnapshot(req.user!);
      res.status(201).json(backup);
    } catch (err: any) {
      console.error('Database backup error:', err);
      res.status(500).json({ error: err.message || 'Failed to create database snapshot.' });
    }
  }
);

securityRouter.get(
  '/system/backups',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const backups = BackupService.listSnapshots();
      res.json(backups);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to list backup archives.' });
    }
  }
);

// 6. Live Database Integrity Check
securityRouter.post(
  '/system/verify-integrity',
  authenticate,
  requireRole('sys_admin', 'governor', 'auditor'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const integrity = BackupService.verifyLiveDatabaseIntegrity();
      logAudit({
        userId: req.user!.id,
        userName: req.user!.full_name,
        userRole: req.user!.role,
        action: 'DATABASE_INTEGRITY_VERIFIED',
        resourceType: 'DISASTER_RECOVERY',
        details: integrity,
      });
      res.json(integrity);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to verify database integrity.' });
    }
  }
);

// 7. Simulated Snapshot Restoration Test
securityRouter.post(
  '/system/restore-test/:id',
  authenticate,
  requireRole('sys_admin', 'governor'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = BackupService.testRestoration(req.params.id, req.user!);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Restoration test failed.' });
    }
  }
);
