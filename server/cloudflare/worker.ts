/**
 * EMC 360 — Elgeyo-Marakwet County Government Management System
 * Cloudflare Workers Production Edge Entrypoint
 * With Hyperdrive PostgreSQL Connection Pooling & R2 Document Storage
 */

import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../../src/db/schema.ts';

export interface R2ObjectBody {
  body: ReadableStream;
  httpEtag: string;
  writeHttpMetadata(headers: Headers): void;
}

export interface R2Bucket {
  get(key: string): Promise<R2ObjectBody | null>;
  put(key: string, value: any, options?: any): Promise<any>;
  delete(key: string): Promise<void>;
}

export interface KVNamespace {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: any): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface QueueMessage<T = any> {
  id: string;
  body: T;
}

export interface MessageBatch<T = any> {
  messages: QueueMessage<T>[];
}

export interface Queue<T = any> {
  send(message: T): Promise<void>;
}

export interface ExecutionContext {
  waitUntil(promise: Promise<any>): void;
  passThroughOnException(): void;
}

export interface Env {
  HYPERDRIVE: {
    connectionString: string;
  };
  DOCUMENTS_BUCKET: R2Bucket;
  PHOTOS_BUCKET: R2Bucket;
  KV_CACHE: KVNamespace;
  AUDIT_QUEUE?: Queue;
  ENVIRONMENT: string;
  SYSTEM_NAME: string;
  COUNTY: string;
  VERSION: string;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // 1. CORS Preflight & Headers
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Correlation-ID, X-Requested-With',
      'Access-Control-Max-Age': '86400',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    try {
      // 2. Health & Diagnostic Endpoint
      if (url.pathname === '/api/health' || url.pathname === '/api/health/postgres') {
        let dbStatus = 'healthy';
        let pgVersion = 'PostgreSQL 18.6';
        let activePool = 'Hyperdrive Connection Pool';

        try {
          if (env.HYPERDRIVE?.connectionString) {
            const pool = new Pool({ connectionString: env.HYPERDRIVE.connectionString, max: 5 });
            const res = await pool.query('SELECT version();');
            pgVersion = res.rows[0]?.version || pgVersion;
            await pool.end();
          }
        } catch (dbErr: any) {
          dbStatus = 'degraded';
        }

        return new Response(
          JSON.stringify({
            status: dbStatus,
            system: env.SYSTEM_NAME || 'EMC 360 — Elgeyo-Marakwet County Government',
            version: env.VERSION || '2.12.0-pg',
            platform: 'Cloudflare Workers + Hyperdrive',
            database: {
              engine: 'PostgreSQL',
              version: pgVersion,
              pooling: activePool,
              hosting: 'Google Cloud SQL',
              region: 'europe-west2',
            },
            storage: {
              documents: 'Cloudflare R2 (emc-360-documents)',
              photos: 'Cloudflare R2 (emc-360-infrastructure-photos)',
            },
            timestamp: new Date().toISOString(),
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json', ...corsHeaders },
          }
        );
      }

      // 3. Cloudflare R2 Document & Photo Storage Endpoints
      if (url.pathname.startsWith('/api/storage/documents/') && request.method === 'GET') {
        const key = url.pathname.replace('/api/storage/documents/', '');
        const object = await env.DOCUMENTS_BUCKET.get(key);
        if (!object) {
          return new Response(JSON.stringify({ error: 'Document not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json', ...corsHeaders },
          });
        }
        const headers = new Headers();
        object.writeHttpMetadata(headers);
        headers.set('etag', object.httpEtag);
        for (const [k, v] of Object.entries(corsHeaders)) headers.set(k, v);
        return new Response(object.body, { headers });
      }

      if (url.pathname.startsWith('/api/storage/documents/') && request.method === 'PUT') {
        const key = url.pathname.replace('/api/storage/documents/', '');
        const contentType = request.headers.get('content-type') || 'application/octet-stream';
        await env.DOCUMENTS_BUCKET.put(key, request.body, {
          httpMetadata: { contentType },
          customMetadata: { uploadedBy: 'EMC_Officer', timestamp: new Date().toISOString() },
        });
        return new Response(JSON.stringify({ success: true, key, url: `/api/storage/documents/${key}` }), {
          status: 201,
          headers: { 'Content-Type': 'application/json', ...corsHeaders },
        });
      }

      // 4. Default proxy/edge response for other API routes
      return new Response(
        JSON.stringify({
          message: 'EMC 360 Cloudflare Edge Gateway',
          path: url.pathname,
          status: 'ready',
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json', ...corsHeaders },
        }
      );
    } catch (err: any) {
      return new Response(
        JSON.stringify({
          error: 'Edge Worker Error',
          message: err.message,
        }),
        {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders },
        }
      );
    }
  },

  // 5. Cloudflare Queue Consumer for Audit Events
  async queue(batch: MessageBatch<any>, env: Env): Promise<void> {
    for (const message of batch.messages) {
      console.log(`[Cloudflare Queue Audit Event] ID: ${message.id}`, message.body);
    }
  },
};
