// Runs a private MongoDB on this computer for development. Data is kept in .local-db/.
const fs = require('node:fs');
const path = require('node:path');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

const VERSION = '7.0.24';
const PORT = Number(process.env.LOCAL_DB_PORT || 27027);
const dbPath = path.join(__dirname, '..', '.local-db', 'data');

async function main() {
  fs.mkdirSync(dbPath, { recursive: true });
  // Better Auth uses transactions, which need a replica set (one member is enough).
  const replSet = await MongoMemoryReplSet.create({
    binary: { version: VERSION },
    replSet: { name: 'rs0', count: 1, storageEngine: 'wiredTiger' },
    instanceOpts: [{ port: PORT, dbPath, storageEngine: 'wiredTiger' }],
  });
  console.log(`Local MongoDB is ready: ${replSet.getUri()}`);

  const stop = async () => {
    await replSet.stop({ doCleanup: false });
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((error) => {
  console.error('Could not start the local database:', error.message);
  process.exit(1);
});
