const oracle = require('oracledb');
const sql = require('mssql');
const { readFile, appendFile, mkdir } = require('node:fs/promises');
const { join } = require('node:path');

const day = '2026-11-30';
const orders = [
  { orderId: 1041, day, amount: 248900 },
  { orderId: 1042, day, amount: 137500 },
  { orderId: 1043, day, amount: 32900 },
  { orderId: 1044, day, amount: 45100 },
  { orderId: 1045, day, amount: 62200 },
  { orderId: 1046, day, amount: 18500 },
];
const payments = [
  { orderId: 1041, amount: 248900 },
  { orderId: 1042, amount: 130000 },
  { orderId: 1044, amount: 45100 },
  { orderId: 1045, amount: 30000 },
  { orderId: 1045, amount: 32200 },
];

function demoSource() {
  const dir = join(__dirname, '../.data');
  const log = join(dir, 'runs.jsonl');
  return {
    mode: 'demo',
    async read(from, to) {
      return [orders.filter((order) => order.day >= from && order.day <= to), payments];
    },
    async save(result) {
      await mkdir(dir, { recursive: true });
      await appendFile(log, JSON.stringify(result) + '\n');
    },
    async history() {
      const content = await readFile(log, 'utf8').catch((error) => {
        if (error.code === 'ENOENT') return '';
        throw error;
      });
      return content.trim().split('\n').filter(Boolean).slice(-10).reverse()
        .map((line) => {
          const { rows, ...entry } = JSON.parse(line);
          return entry;
        });
    },
  };
}

async function databaseSource(env) {
  for (const key of ['ORACLE_USER', 'ORACLE_PASSWORD', 'ORACLE_CONNECT_STRING',
    'SQL_SERVER', 'SQL_DATABASE', 'SQL_USER', 'SQL_PASSWORD']) {
    if (!env[key]) throw new Error('Configure ' + key + ' para usar os bancos.');
  }
  const oraclePool = await oracle.createPool({
    user: env.ORACLE_USER,
    password: env.ORACLE_PASSWORD,
    connectString: env.ORACLE_CONNECT_STRING,
    poolMin: 1,
    poolMax: 4,
  });
  const sqlPool = new sql.ConnectionPool({
    server: env.SQL_SERVER,
    port: Number(env.SQL_PORT || 1433),
    database: env.SQL_DATABASE,
    user: env.SQL_USER,
    password: env.SQL_PASSWORD,
    options: { encrypt: true, trustServerCertificate: env.SQL_TRUST_SERVER_CERTIFICATE === 'true' },
  });
  try {
    await sqlPool.connect();
  } catch (error) {
    await oraclePool.close();
    throw error;
  }
  return {
    mode: 'database',
    async read(from, to) {
      const connection = await oraclePool.getConnection();
      let orderRows;
      try {
        const result = await connection.execute(
          `SELECT order_id "orderId", TO_CHAR(order_date, 'YYYY-MM-DD') "day",
                  amount_cents "amount"
             FROM reconciliation_orders
            WHERE order_date >= TO_DATE(:from_day, 'YYYY-MM-DD')
              AND order_date < TO_DATE(:to_day, 'YYYY-MM-DD') + 1
            ORDER BY order_id`,
          { from_day: from, to_day: to },
          { outFormat: oracle.OUT_FORMAT_OBJECT },
        );
        orderRows = result.rows;
      } finally {
        await connection.close();
      }
      if (orderRows.length === 0) return [[], []];

      const request = sqlPool.request();
      request.input('orderIds', sql.NVarChar(sql.MAX), JSON.stringify(orderRows.map((row) => row.orderId)));
      const result = await request.query(`
        SELECT p.order_id AS orderId, p.amount_cents AS amount
          FROM dbo.reconciliation_payments p
          JOIN OPENJSON(@orderIds) WITH (order_id int '$') ids ON ids.order_id = p.order_id
      `);
      return [orderRows, result.recordset];
    },
    async save(result) {
      const request = sqlPool.request();
      request.input('id', sql.UniqueIdentifier, result.id);
      request.input('ranAt', sql.DateTime2, new Date(result.ranAt));
      request.input('from', sql.Date, result.from);
      request.input('to', sql.Date, result.to);
      request.input('matched', sql.Int, result.summary.matched);
      request.input('missing', sql.Int, result.summary.missing);
      request.input('divergent', sql.Int, result.summary.divergent);
      request.input('details', sql.NVarChar(sql.MAX), JSON.stringify(result.rows));
      await request.query(`
        INSERT INTO dbo.reconciliation_runs
          (id, ran_at, date_from, date_to, matched, missing, divergent, details)
        VALUES (@id, @ranAt, @from, @to, @matched, @missing, @divergent, @details)
      `);
    },
    async history() {
      const result = await sqlPool.request().query(`
        SELECT TOP (10) id, ran_at, date_from, date_to, matched, missing, divergent
          FROM dbo.reconciliation_runs ORDER BY ran_at DESC, id DESC
      `);
      return result.recordset.map((row) => ({
        id: row.id.toLowerCase(),
        ranAt: row.ran_at.toISOString(),
        from: row.date_from.toISOString().slice(0, 10),
        to: row.date_to.toISOString().slice(0, 10),
        summary: { matched: row.matched, missing: row.missing, divergent: row.divergent },
      }));
    },
    async close() {
      await Promise.all([oraclePool.close(5), sqlPool.close()]);
    },
  };
}

module.exports = { demoSource, databaseSource };
