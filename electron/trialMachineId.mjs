import { createHmac } from 'node:crypto';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';

const execute = promisify(execFile);
const options = { timeout: 5000, windowsHide: true, maxBuffer: 256 * 1024 };

export async function deriveTrialMachineHash({ platform = process.platform, run = execute, read = readFile } = {}) {
  let nativeId;
  if (platform === 'win32') {
    const { stdout } = await run('reg.exe', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid', '/reg:64'], options);
    nativeId = stdout.match(/^\s*MachineGuid[ \t]+REG_SZ[ \t]+(\S+)\s*$/im)?.[1];
  } else if (platform === 'darwin') {
    const { stdout } = await run('/usr/sbin/ioreg', ['-rd1', '-c', 'IOPlatformExpertDevice'], options);
    nativeId = stdout.match(/"IOPlatformUUID"\s*=\s*"([^"]+)"/)?.[1];
  } else if (platform === 'linux') {
    nativeId = await read('/etc/machine-id', 'utf8');
  }
  const value = nativeId?.trim().toLowerCase();
  const format = platform === 'linux' ? /^[a-f0-9]{32}$/ : /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
  if (!value || !format.test(value) || /^(0{32}|f{32})$/.test(value.replaceAll('-', ''))) {
    throw new Error('A machine identifier could not be read.');
  }
  return createHmac('sha256', 'Image MetaHub trial machine identity v1')
    .update(platform + ':' + value.replaceAll('-', '')).digest('hex');
}
