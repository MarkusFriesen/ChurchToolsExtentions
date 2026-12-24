// Reading requests and sending answers.

export function sendJson(res, status, body, headers = {}) {
  const buf = Buffer.from(JSON.stringify(body), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': buf.length,
    ...headers,
  });
  res.end(buf);
}

export const unauthorized = (res) => sendJson(res, 401, { message: 'Session expired!' });

/** The body of a request; null: larger than `max`, or the request broke off. */
export function readBody(req, max) {
  return new Promise((resolve) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > max) req.destroy();
      else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', () => resolve(null));
  });
}

/** A JSON body; null: unreadable. */
export async function readJson(req) {
  const body = await readBody(req, 1_000_000);
  try {
    return body && JSON.parse(body.toString('utf8') || '{}');
  } catch {
    return null;
  }
}

export const redirect = (res, location) => {
  res.writeHead(302, { Location: location });
  res.end();
};

export const sleep = (ms) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());
