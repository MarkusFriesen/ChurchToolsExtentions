import net from 'node:net';

/** Whether somebody answers there. @param {string} host @param {number} port */
function answers(host, port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    /** @param {boolean} result */
    const done = (result) => { socket.destroy(); resolve(result); };
    socket.setTimeout(500, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

/** Whether the port can be opened. @param {string} host @param {number} port */
function opens(host, port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.listen({ host, port, exclusive: true }, () => server.close(() => resolve(true)));
  });
}

/**
 * Whether another program has the port. Windows lets two programs open the same port on different addresses, so it is
 * not enough to try to open it.
 * @param {string} host @param {number} port
 */
export async function isPortTaken(host, port) {
  if (await answers('127.0.0.1', port) || await answers('::1', port)) return true;
  return !(await opens(host, port));
}
