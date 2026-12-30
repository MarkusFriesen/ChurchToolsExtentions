// Log files of a limited size: name.log and the older name.1.log, name.2.log.
import fs from 'node:fs';
import path from 'node:path';

const MAX_BYTES = 2_000_000;
const OLDER_FILES = 2;

export class LogFile {
  /** @param {string} folder @param {string} name @param {number} maxBytes */
  constructor(folder, name, maxBytes = MAX_BYTES) {
    fs.mkdirSync(folder, { recursive: true });
    this.folder = folder;
    this.name = name;
    this.maxBytes = maxBytes;
    this.size = fs.statSync(this.path(0), { throwIfNoEntry: false })?.size ?? 0;
  }

  /** @param {number} age 0 is the current file */
  path(age) {
    return path.join(this.folder, age ? `${this.name}.${age}.log` : `${this.name}.log`);
  }

  /** @param {string | Buffer} data */
  write(data) {
    try {
      if (this.size > 0 && this.size + data.length > this.maxBytes) this.rotate();
      fs.appendFileSync(this.path(0), data);
      this.size += data.length;
    } catch {
      // a full disk or a locked file must not stop the service
    }
  }

  /** One line with the time. @param {string} text */
  line(text) {
    this.write(`${new Date().toISOString()} ${text}\n`);
  }

  rotate() {
    for (let age = OLDER_FILES; age > 0; age--) {
      if (fs.existsSync(this.path(age - 1))) fs.renameSync(this.path(age - 1), this.path(age));
    }
    this.size = 0;
  }
}
