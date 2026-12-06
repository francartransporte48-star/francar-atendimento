const crypto = require('crypto');

const DEFAULT_CPF = '01543446647';
const DEFAULT_SALT = '846d5493d3d9e82972157ba36112d9be490817ad2d66b768eb274bfe48d8be02';
const DEFAULT_HASH = '9f54a528e6a5d7d8a07aeb1e6994d3ebcbd852d89764a36b38ecf5d7cea496fa2fde58b7462ba313d5fe13ccce148a9c7f6b2319af95b47c65656e766a86f095';
const DEFAULT_SECRET = '65da749ce8042e0995a8c2f66dc53233d4cc790c5736d4755fc8e6e24dc3cdb46a764fd05b2e256e14b307ad22da79eabe41ada0ae60280e7042c18def807338';

exports.handler = async (event) => {
  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  };
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ ok: false, message: 'Método não permitido.' }) };
  }

  const expectedCpf = String(process.env.FRANCAR_ADMIN_CPF || DEFAULT_CPF).replace(/\D/g, '');
  const expectedHash = String(process.env.FRANCAR_ADMIN_PASSWORD_HASH || DEFAULT_HASH);
  const salt = String(process.env.FRANCAR_ADMIN_PASSWORD_SALT || DEFAULT_SALT);
  const sessionSecret = String(process.env.FRANCAR_SESSION_SECRET || DEFAULT_SECRET);

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return { statusCode: 400, headers, body: JSON.stringify({ ok: false, message: 'Solicitação inválida.' }) };
  }

  const cpf = String(body.cpf || '').replace(/\D/g, '');
  const password = String(body.password || '');

  if (cpf.length !== 11 || !password || password.length > 200) {
    return { statusCode: 401, headers, body: JSON.stringify({ ok: false, message: 'CPF ou senha incorretos.' }) };
  }

  const suppliedHash = crypto.scryptSync(password, salt, 64).toString('hex');
  const a = Buffer.from(suppliedHash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  const hashMatches = a.length === b.length && crypto.timingSafeEqual(a, b);
  const cpfMatches = cpf === expectedCpf;

  if (!(cpfMatches && hashMatches)) {
    return { statusCode: 401, headers, body: JSON.stringify({ ok: false, message: 'CPF ou senha incorretos.' }) };
  }

  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({ sub: 'francar-admin', driver: 'Carlos Eduardo', iat: now, exp: now + 8 * 60 * 60 })).toString('base64url');
  const signature = crypto.createHmac('sha256', sessionSecret).update(payload).digest('base64url');

  return {
    statusCode: 200,
    headers,
    body: JSON.stringify({ ok: true, token: `${payload}.${signature}`, expiresIn: 28800 })
  };
};
