import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.resolve(__dirname, '../../prisma/schema.prisma');

function schemaMtime() {
  try {
    return fs.statSync(schemaPath).mtimeMs;
  } catch {
    return 0;
  }
}

function createClient() {
  return new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });
}

const mtime = schemaMtime();
if (!globalThis.__prisma || globalThis.__prismaSchemaMtime !== mtime) {
  if (globalThis.__prisma) {
    globalThis.__prisma.$disconnect().catch(() => {});
  }
  globalThis.__prisma = createClient();
  globalThis.__prismaSchemaMtime = mtime;
}

export default globalThis.__prisma;
