// Usage: npm run make-admin -- person@example.com
const { connect } = require('../src/db');

async function main() {
  const email = process.argv[2];
  if (!email) throw new Error('Give the email address of an existing account.');
  const { client, db } = connect(process.env.MONGO_URI, process.env.DB_NAME);
  try {
    const { matchedCount } = await db.collection('user').updateOne({ email: email.toLowerCase() }, { $set: { role: 'admin' } });
    if (!matchedCount) throw new Error('No account uses this email address.');
    console.log(`${email} is now an admin.`);
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
