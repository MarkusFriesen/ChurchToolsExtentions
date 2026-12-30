// Runs inside each server, before it (node --import): ends the server when the launcher says so or is gone. Windows has
// no signals for that, and a server left behind would keep its port.
const GRACE_MS = 1500;

process.on('disconnect', () => process.exit(0));
process.on('message', (message) => {
  if (message !== 'stop') return;
  // Next.js closes its server on SIGTERM, but waits for open connections, such as the page sync of the devices
  setTimeout(() => process.exit(0), GRACE_MS).unref();
  if (!process.emit('SIGTERM', 'SIGTERM')) process.exit(0);
});
// the messages alone must not keep a server alive that has ended
process.channel?.unref();
