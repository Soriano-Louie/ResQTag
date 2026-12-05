import mysql from 'mysql2/promise';
import { config } from './env.js';

let pool;

function resolveUriSslConfig(databaseUrl) {
  let hasSslParam = false;
  let hostname = '';
  try {
    const parsed = new URL(databaseUrl);
    hasSslParam = parsed.searchParams.has('ssl');
    hostname = parsed.hostname.toLowerCase();
  } catch {
    // Fall back to substring checks if the URI is non-standard
  }

  // Let mysql2 use the URI's ?ssl={...} JSON option when explicitly provided.
  if (hasSslParam) {
    return undefined;
  }

  // TiDB Cloud Serverless requires TLS 1.2+ and trusts Node's built-in root CAs.
  if (hostname.endsWith('.tidbcloud.com') || databaseUrl.includes('tidbcloud.com')) {
    return { minVersion: 'TLSv1.2', rejectUnauthorized: true };
  }

  const isSslNeeded =
    databaseUrl.includes('ssl-mode=REQUIRED') ||
    databaseUrl.includes('aivencloud.com') ||
    Boolean(config.db.ssl);

  return isSslNeeded ? { rejectUnauthorized: false } : undefined;
}

if (config.databaseUrl) {
  // Parsing URI string (e.g. Aiven / TiDB Cloud / Cloud MySQL URI)
  const sslConfig = resolveUriSslConfig(config.databaseUrl);

  pool = mysql.createPool({
    uri: config.databaseUrl,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
    ssl: sslConfig
  });
} else {
  // Discrete connection parameters (Local / standard VPS)
  pool = mysql.createPool({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: config.db.database,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
    ssl: config.db.ssl || undefined
  });
}

// Health check / initial test helper
export async function testDbConnection() {
  try {
    const connection = await pool.getConnection();
    console.log('✅ MySQL Database connected successfully.');
    connection.release();
    return true;
  } catch (error) {
    console.error('❌ MySQL Database connection failed:', error.message);
    return false;
  }
}

export default pool;
