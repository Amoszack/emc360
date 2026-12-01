import crypto from 'node:crypto';
import { getDb } from '../db';
import { logAudit, type UserSession } from '../auth';

const CONNECTOR_SPECS = [
  {
    id: 'conn-ifmis',
    system_code: 'IFMIS',
    system_name: 'National Treasury IFMIS (Integrated Financial Management)',
    agency: 'The National Treasury & Economic Planning',
    category: 'pfm_treasury',
    protocol: 'REST / ISO 20022 XML over Mutual TLS',
    auth_method: 'OAuth 2.0 Client Credentials + Government VPN Certificate',
    endpoint_spec_url: 'https://ifmis.treasury.go.ke/api/v2/county-vouchers',
    env_var: 'EMC_IFMIS_API_KEY',
    required_env_vars: ['EMC_IFMIS_BASE_URL', 'EMC_IFMIS_API_KEY', 'EMC_IFMIS_COUNTY_CODE', 'EMC_IFMIS_CERT_PEM'],
    supported_payload_schema: {
      entity: 'expenditure_voucher',
      requiredFields: ['expenditure_ref', 'vote_head_code', 'amount', 'supplier_pin_reg', 'financial_year'],
      currency: 'KES',
    },
  },
  {
    id: 'conn-egp',
    system_code: 'E-GP',
    system_name: 'Electronic Government Procurement (e-GP Kenya)',
    agency: 'Public Procurement Regulatory Authority (PPRA)',
    category: 'procurement',
    protocol: 'REST / Open Contracting Data Standard (OCDS)',
    auth_method: 'HMAC-SHA256 Signed Bearer Token',
    endpoint_spec_url: 'https://egpkenya.go.ke/ocds/v1/tenders',
    env_var: 'EMC_EGP_CLIENT_SECRET',
    required_env_vars: ['EMC_EGP_ENDPOINT', 'EMC_EGP_CLIENT_ID', 'EMC_EGP_CLIENT_SECRET'],
    supported_payload_schema: {
      entity: 'procurement_plan_ocds',
      requiredFields: ['procurement_ref', 'tender_reference', 'estimated_budget', 'procurement_method', 'agpo_target'],
      standard: 'OCDS 1.1',
    },
  },
  {
    id: 'conn-ippd',
    system_code: 'IPPD',
    system_name: 'Integrated Personnel & Payroll Database (IPPD / GHRIS)',
    agency: 'Ministry of Public Service & Human Capital Development',
    category: 'payroll_hr',
    protocol: 'SFTP / Secure Batch REST API',
    auth_method: 'RSA Keypair + GHRIS Agency Token',
    endpoint_spec_url: 'https://ghris.go.ke/api/v1/county-payroll-sync',
    env_var: 'EMC_IPPD_AGENCY_TOKEN',
    required_env_vars: ['EMC_IPPD_ENDPOINT', 'EMC_IPPD_AGENCY_TOKEN', 'EMC_IPPD_SIGNING_KEY'],
    supported_payload_schema: {
      entity: 'payroll_reconciliation_batch',
      requiredFields: ['staff_number', 'job_group', 'basic_salary', 'net_salary', 'payroll_period'],
    },
  },
  {
    id: 'conn-kra-itax',
    system_code: 'KRA_ITAX',
    system_name: 'KRA iTax PIN & Tax Compliance Verification Gateway',
    agency: 'Kenya Revenue Authority (KRA)',
    category: 'revenue_tax',
    protocol: 'REST / JSON (GavaConnect)',
    auth_method: 'OAuth 2.0 API Key + Consumer Secret',
    endpoint_spec_url: 'https://sbx.kra.go.ke/checker/v1/pinbypin',
    env_var: 'EMC_KRA_API_KEY',
    required_env_vars: ['EMC_KRA_API_URL', 'EMC_KRA_API_KEY', 'EMC_KRA_API_SECRET'],
    supported_payload_schema: {
      entity: 'supplier_tax_compliance',
      requiredFields: ['kra_pin', 'company_name'],
      pinPattern: '^[AP]\\d{9}[A-Z]$',
    },
  },
  {
    id: 'conn-mpesa',
    system_code: 'MPESA_PAYBILL',
    system_name: 'Safaricom M-Pesa Daraja C2B / County Paybill Webhook',
    agency: 'Safaricom PLC / County Revenue Board',
    category: 'payments',
    protocol: 'REST Webhook (C2B Validation & Confirmation)',
    auth_method: 'Daraja OAuth Token + Webhook Callback Signature',
    endpoint_spec_url: 'https://api.safaricom.co.ke/mpesa/c2b/v1/registerurl',
    env_var: 'EMC_MPESA_CONSUMER_SECRET',
    required_env_vars: ['EMC_MPESA_SHORTCODE', 'EMC_MPESA_CONSUMER_KEY', 'EMC_MPESA_CONSUMER_SECRET', 'EMC_MPESA_WEBHOOK_SECRET'],
    supported_payload_schema: {
      entity: 'osr_c2b_receipt',
      requiredFields: ['revenue_ref', 'collected_amount', 'mpesa_or_receipt_ref', 'revenue_stream'],
    },
  },
  {
    id: 'conn-ntsa-ardhisasa',
    system_code: 'NTSA_LANDS',
    system_name: 'NTSA Fleet Registry & Ardhisasa Land Title Verification',
    agency: 'NTSA / Ministry of Lands',
    category: 'land_transport',
    protocol: 'REST / JSON (eCitizen Interoperability Bus)',
    auth_method: 'X-Road / eCitizen Institutional JWT',
    endpoint_spec_url: 'https://xroad.ecitizen.go.ke/r1/KE/GOV/NTSA/vehicleStatus',
    env_var: 'EMC_ECITIZEN_BUS_TOKEN',
    required_env_vars: ['EMC_XROAD_GATEWAY_URL', 'EMC_ECITIZEN_BUS_TOKEN'],
    supported_payload_schema: {
      entity: 'county_asset_verification',
      requiredFields: ['asset_code', 'asset_class', 'serial_or_reg_no'],
    },
  },
];

export class InteroperabilityService {
  public static initInteroperabilityDatabase(): void {
    const db = getDb();
    db.exec(`
      CREATE TABLE IF NOT EXISTS interoperability_connectors (
        id TEXT PRIMARY KEY,
        system_code TEXT UNIQUE NOT NULL,
        system_name TEXT NOT NULL,
        agency TEXT NOT NULL,
        category TEXT NOT NULL,
        protocol TEXT NOT NULL,
        auth_method TEXT NOT NULL,
        endpoint_spec_url TEXT NOT NULL,
        integration_status TEXT NOT NULL DEFAULT 'not_connected', -- always 'not_connected' unless live credentials configured
        last_verified_at TEXT,
        required_env_vars_json TEXT NOT NULL DEFAULT '[]',
        supported_payload_schema_json TEXT NOT NULL DEFAULT '{}',
        is_enabled INTEGER NOT NULL DEFAULT 0,
        updated_by TEXT,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS interoperability_sync_logs (
        id TEXT PRIMARY KEY,
        connector_id TEXT NOT NULL,
        direction TEXT NOT NULL DEFAULT 'outbound',
        payload_type TEXT NOT NULL,
        record_count INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL, -- schema_validated, rejected, awaiting_credentials
        correlation_id TEXT NOT NULL,
        error_summary TEXT,
        initiated_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (connector_id) REFERENCES interoperability_connectors(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_interop_logs_conn ON interoperability_sync_logs(connector_id);
    `);

    const upsert = db.prepare(`
      INSERT INTO interoperability_connectors (
        id, system_code, system_name, agency, category, protocol, auth_method,
        endpoint_spec_url, integration_status, required_env_vars_json,
        supported_payload_schema_json, is_enabled
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
      ON CONFLICT(system_code) DO UPDATE SET
        system_name = excluded.system_name,
        agency = excluded.agency,
        protocol = excluded.protocol,
        auth_method = excluded.auth_method,
        endpoint_spec_url = excluded.endpoint_spec_url,
        required_env_vars_json = excluded.required_env_vars_json,
        supported_payload_schema_json = excluded.supported_payload_schema_json
    `);

    for (const spec of CONNECTOR_SPECS) {
      // Truthful readiness check: only connected if real env credentials exist
      const hasLiveEnv = Boolean(process.env[spec.env_var] && process.env[spec.env_var]!.trim().length > 0);
      const status = hasLiveEnv ? 'credentials_present_untested' : 'not_connected';
      upsert.run(
        spec.id,
        spec.system_code,
        spec.system_name,
        spec.agency,
        spec.category,
        spec.protocol,
        spec.auth_method,
        spec.endpoint_spec_url,
        status,
        JSON.stringify(spec.required_env_vars),
        JSON.stringify(spec.supported_payload_schema)
      );
    }
  }

  public static listConnectors() {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM interoperability_connectors ORDER BY system_code ASC').all() as any[];
    return rows.map(r => {
      const spec = CONNECTOR_SPECS.find(s => s.system_code === r.system_code);
      const envConfigured = Boolean(spec && process.env[spec.env_var] && process.env[spec.env_var]!.trim().length > 0);
      return {
        ...r,
        integration_status: envConfigured ? r.integration_status : 'not_connected',
        credentials_configured: envConfigured,
        required_env_vars: JSON.parse(r.required_env_vars_json || '[]'),
        supported_payload_schema: JSON.parse(r.supported_payload_schema_json || '{}'),
      };
    });
  }

  public static listSyncLogs(connectorId?: string) {
    const db = getDb();
    let sql = `
      SELECT l.*, c.system_code, c.system_name
      FROM interoperability_sync_logs l
      JOIN interoperability_connectors c ON l.connector_id = c.id
    `;
    const params: any[] = [];
    if (connectorId) {
      sql += ' WHERE l.connector_id = ?';
      params.push(connectorId);
    }
    sql += ' ORDER BY l.created_at DESC LIMIT 100';
    return db.prepare(sql).all(...params);
  }

  public static updateConnector(id: string, data: { isEnabled?: boolean; endpointSpecUrl?: string }, user: UserSession) {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM interoperability_connectors WHERE id = ?').get(id) as any;
    if (!existing) throw new Error('Connector specification not found.');

    const spec = CONNECTOR_SPECS.find(s => s.system_code === existing.system_code);
    const hasCreds = Boolean(spec && process.env[spec.env_var] && process.env[spec.env_var]!.trim().length > 0);

    if (data.isEnabled && !hasCreds) {
      throw new Error(`Cannot enable live transport for ${existing.system_code}: Required environment credentials (${spec?.required_env_vars.join(', ')}) are not configured.`);
    }

    db.prepare(`
      UPDATE interoperability_connectors
      SET is_enabled = COALESCE(?, is_enabled),
          endpoint_spec_url = COALESCE(?, endpoint_spec_url),
          updated_by = ?,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(
      data.isEnabled !== undefined ? (data.isEnabled ? 1 : 0) : null,
      data.endpointSpecUrl?.trim() || null,
      user.full_name,
      id
    );

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'INTEROPERABILITY_CONNECTOR_UPDATED',
      resourceType: 'INTEROP_CONNECTOR',
      resourceId: id,
      details: data,
    });

    return this.listConnectors().find(c => c.id === id);
  }

  /**
   * Locally validates EMC 360 records against the external system's documented schema.
   * Never simulates or fakes external API responses.
   */
  public static validatePayloadSchema(connectorId: string, user: UserSession) {
    const db = getDb();
    const connector = db.prepare('SELECT * FROM interoperability_connectors WHERE id = ?').get(connectorId) as any;
    if (!connector) throw new Error('Connector not found.');

    const schema = JSON.parse(connector.supported_payload_schema_json || '{}');
    const requiredFields: string[] = schema.requiredFields || [];
    let records: any[] = [];

    if (connector.system_code === 'IFMIS') {
      records = db.prepare(`
        SELECT e.expenditure_ref, a.vote_head_code, e.amount, e.supplier_pin_reg, e.financial_year
        FROM expenditures e
        LEFT JOIN budget_allocations a ON e.allocation_id = a.id
        LIMIT 50
      `).all();
    } else if (connector.system_code === 'E-GP') {
      records = db.prepare(`
        SELECT procurement_ref, tender_reference, estimated_budget, procurement_method, agpo_target
        FROM procurement_plans LIMIT 50
      `).all();
    } else if (connector.system_code === 'IPPD') {
      records = db.prepare(`
        SELECT staff_number, job_group, basic_salary, net_salary, 'CURRENT' as payroll_period
        FROM staff_records WHERE is_archived = 0 LIMIT 50
      `).all();
    } else if (connector.system_code === 'KRA_ITAX') {
      records = db.prepare('SELECT kra_pin, company_name FROM suppliers LIMIT 50').all();
    } else if (connector.system_code === 'MPESA_PAYBILL') {
      records = db.prepare(`
        SELECT revenue_ref, collected_amount, mpesa_or_receipt_ref, revenue_stream
        FROM revenue_records WHERE payment_channel = 'MPesa_Paybill' LIMIT 50
      `).all();
    } else if (connector.system_code === 'NTSA_LANDS') {
      records = db.prepare('SELECT asset_code, asset_class, serial_or_reg_no FROM service_infrastructure_assets LIMIT 50').all();
    }

    const errors: string[] = [];
    let validCount = 0;
    for (const rec of records) {
      const missing = requiredFields.filter(f => rec[f] === undefined || rec[f] === null || String(rec[f]).trim() === '');
      if (missing.length > 0) {
        errors.push(`Record missing [${missing.join(', ')}]`);
      } else {
        if (schema.pinPattern && rec.kra_pin && !new RegExp(schema.pinPattern).test(String(rec.kra_pin).toUpperCase())) {
          errors.push(`Invalid KRA PIN format: ${rec.kra_pin}`);
        } else {
          validCount++;
        }
      }
    }

    const spec = CONNECTOR_SPECS.find(s => s.system_code === connector.system_code);
    const hasLiveEnv = Boolean(spec && process.env[spec.env_var] && process.env[spec.env_var]!.trim().length > 0);

    const status = errors.length > 0 ? 'rejected' : hasLiveEnv ? 'schema_validated' : 'awaiting_credentials';
    const correlationId = `sync-${crypto.randomUUID().slice(0, 8)}`;
    const errorSummary = errors.length > 0
      ? errors.slice(0, 5).join('; ')
      : hasLiveEnv
      ? null
      : `Schema valid (${validCount}/${records.length} records). External transmission disabled: configure ${spec?.required_env_vars.join(', ')} to activate gateway.`;

    db.prepare(`
      INSERT INTO interoperability_sync_logs (
        id, connector_id, direction, payload_type, record_count, status, correlation_id, error_summary, initiated_by
      ) VALUES (?, ?, 'outbound_validation', ?, ?, ?, ?, ?, ?)
    `).run(
      `slog-${crypto.randomUUID().slice(0, 8)}`,
      connectorId,
      schema.entity || 'payload',
      records.length,
      status,
      correlationId,
      errorSummary,
      user.full_name
    );

    return {
      connectorCode: connector.system_code,
      integrationStatus: hasLiveEnv ? connector.integration_status : 'not_connected',
      validationStatus: status,
      recordsInspected: records.length,
      validRecords: validCount,
      validationErrorsCount: errors.length,
      note: errorSummary,
      correlationId,
      externalTransmissionAttempted: false,
    };
  }
}
