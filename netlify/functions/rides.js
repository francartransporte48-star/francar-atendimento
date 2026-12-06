const crypto = require('crypto');
const { neon } = require('@neondatabase/serverless');

const DEFAULT_SECRET = '65da749ce8042e0995a8c2f66dc53233d4cc790c5736d4755fc8e6e24dc3cdb46a764fd05b2e256e14b307ad22da79eabe41ada0ae60280e7042c18def807338';

function verifyToken(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sig] = parts;
  const secret = String(process.env.FRANCAR_SESSION_SECRET || DEFAULT_SECRET);
  const expectedSig = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
  if (sig.length !== expectedSig.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return false;
  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    return payload.exp && payload.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

exports.handler = async (event) => {
  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store'
  };

  const dbUrl = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL;
  if (!dbUrl) {
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true, rides: [], offlineMode: true }) };
  }

  const sql = neon(dbUrl);

  try {
    await sql`
      CREATE TABLE IF NOT EXISTS rides (
        id SERIAL PRIMARY KEY,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        passenger_name VARCHAR(120) NOT NULL,
        passenger_phone VARCHAR(30) NOT NULL,
        recipient_name VARCHAR(120),
        modality VARCHAR(40) NOT NULL,
        trip_type VARCHAR(40),
        origin TEXT NOT NULL,
        destination TEXT NOT NULL,
        additional_stop TEXT,
        scheduled_for VARCHAR(60),
        distance_km NUMERIC(10, 2) NOT NULL DEFAULT 0,
        duration_min INTEGER NOT NULL DEFAULT 0,
        estimated_price NUMERIC(10, 2) NOT NULL DEFAULT 0,
        notes TEXT,
        status VARCHAR(30) NOT NULL DEFAULT 'pendente'
      )
    `;

    if (event.httpMethod === 'GET') {
      if (!verifyToken(event.headers.authorization || event.headers.Authorization)) {
        return { statusCode: 401, headers, body: JSON.stringify({ ok: false, message: 'Não autorizado.' }) };
      }
      const rows = await sql`SELECT * FROM rides ORDER BY created_at DESC LIMIT 100`;
      return { statusCode: 200, headers, body: JSON.stringify({ ok: true, rides: rows }) };
    }

    if (event.httpMethod === 'POST') {
      const data = JSON.parse(event.body || '{}');
      const inserted = await sql`
        INSERT INTO rides (
          passenger_name, passenger_phone, recipient_name, modality, trip_type,
          origin, destination, additional_stop, scheduled_for,
          distance_km, duration_min, estimated_price, notes, status
        ) VALUES (
          ${String(data.passenger_name || '').slice(0, 120)},
          ${String(data.passenger_phone || '').slice(0, 30)},
          ${data.recipient_name ? String(data.recipient_name).slice(0, 120) : null},
          ${String(data.modality || 'Corrida').slice(0, 40)},
          ${data.trip_type ? String(data.trip_type).slice(0, 40) : null},
          ${String(data.origin || '')},
          ${String(data.destination || '')},
          ${data.additional_stop ? String(data.additional_stop) : null},
          ${data.scheduled_for ? String(data.scheduled_for).slice(0, 60) : null},
          ${Number(data.distance_km) || 0},
          ${Math.round(Number(data.duration_min) || 0)},
          ${Number(data.estimated_price) || 0},
          ${data.notes ? String(data.notes) : null},
          'pendente'
        )
        RETURNING id, created_at
      `;
      return { statusCode: 201, headers, body: JSON.stringify({ ok: true, ride: inserted[0] }) };
    }

    if (event.httpMethod === 'PATCH') {
      if (!verifyToken(event.headers.authorization || event.headers.Authorization)) {
        return { statusCode: 401, headers, body: JSON.stringify({ ok: false, message: 'Não autorizado.' }) };
      }
      const data = JSON.parse(event.body || '{}');
      const id = Number(data.id);
      const status = String(data.status || 'concluida').slice(0, 30);
      await sql`UPDATE rides SET status = ${status} WHERE id = ${id}`;
      return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
    }

    return { statusCode: 405, headers, body: JSON.stringify({ ok: false, message: 'Método não permitido.' }) };
  } catch (err) {
    return { statusCode: 500, headers, body: JSON.stringify({ ok: false, message: 'Erro interno.', detail: err.message }) };
  }
};
