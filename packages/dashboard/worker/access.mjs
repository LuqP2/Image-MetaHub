const decoder = new TextDecoder();
const keySets = new Map();

function bytes(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid token encoding');
  return Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
}

async function getKeys(issuer) {
  const cached = keySets.get(issuer);
  if (cached && Date.now() < cached.until) return cached.keys;
  const response = await fetch(issuer + '/cdn-cgi/access/certs');
  if (!response.ok) throw new Error('Access keys unavailable');
  const { keys } = await response.json();
  keySets.set(issuer, { keys, until: Date.now() + 300_000 });
  return keys;
}

export async function authorized(request, env) {
  const { ACCESS_ISSUER: issuer, ACCESS_AUDIENCE: audience, ACCESS_EMAIL: email } = env;
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!email || !audience || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer) || !token || token.length > 8192) return false;
  try {
    const [header, payload, signature, ...extra] = token.split('.');
    if (extra.length) return false;
    const { alg, kid } = JSON.parse(decoder.decode(bytes(header)));
    const claims = JSON.parse(decoder.decode(bytes(payload)));
    const now = Date.now() / 1000;
    if (alg !== 'RS256' || !kid || claims.iss !== issuer || !Array.isArray(claims.aud) ||
        !claims.aud.includes(audience) || !Number.isFinite(claims.exp) || claims.exp <= now ||
        (claims.nbf !== undefined && (!Number.isFinite(claims.nbf) || claims.nbf > now)) ||
        typeof claims.email !== 'string' || claims.email.toLowerCase() !== email.toLowerCase()) return false;
    const jwk = (await getKeys(issuer)).find(key => key.kid === kid && key.kty === 'RSA');
    if (!jwk) return false;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes(signature), new TextEncoder().encode(header + '.' + payload));
  } catch {
    return false;
  }
}
