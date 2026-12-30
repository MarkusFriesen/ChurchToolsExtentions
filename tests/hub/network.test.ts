import assert from 'node:assert/strict';
import { syncBuiltinESMExports } from 'node:module';
import os from 'node:os';
import { after, test } from 'node:test';
import { lanAddresses } from '../../src/lib/server/hub/network';

const original = os.networkInterfaces;
function connect(interfaces: Record<string, { address: string; internal?: boolean }[]>) {
  os.networkInterfaces = () => Object.fromEntries(Object.entries(interfaces).map(([adapter, list]) =>
    [adapter, list.map((a) => ({ family: 'IPv4', internal: false, ...a }) as os.NetworkInterfaceInfo)]));
  syncBuiltinESMExports();
}
after(() => {
  os.networkInterfaces = original;
  syncBuiltinESMExports();
});

test('the Wi-Fi that comes after the start of the hub is found', () => {
  connect({ Loopback: [{ address: '127.0.0.1', internal: true }] });
  assert.deepEqual(lanAddresses(), []);
  connect({
    'vEthernet (WSL)': [{ address: '172.27.80.1' }],
    Loopback: [{ address: '127.0.0.1', internal: true }],
    'Wi-Fi': [{ address: '192.168.1.20' }],
  });
  assert.deepEqual(lanAddresses().map(({ address }) => address), ['192.168.1.20', '172.27.80.1']);
});
