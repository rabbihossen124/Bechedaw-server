import { collections, connectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { hashPassword } from '../utils/password.js';

async function seedAdmin() {
  if (!env.adminEmail || !env.adminPassword) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be configured in .env');
  }

  const db = await connectDatabase();
  const usersCol = db.collection(collections.users);
  const accountsCol = db.collection('account');

  const email = env.adminEmail.trim().toLowerCase();
  const now = new Date();

  const existingUser = await usersCol.findOne({ email });

  if (existingUser) {
    await usersCol.updateOne(
      { _id: existingUser._id },
      {
        $set: {
          role: 'admin',
          isBanned: false,
          emailVerified: true,
          updatedAt: now,
        },
      },
    );

    const existingAccount = await accountsCol.findOne({
      userId: existingUser._id,
      providerId: 'credential',
    });

    if (!existingAccount) {
      const hashedPassword = await hashPassword(env.adminPassword);
      await accountsCol.insertOne({
        userId: existingUser._id,
        accountId: existingUser._id.toString(),
        providerId: 'credential',
        password: hashedPassword,
        createdAt: now,
        updatedAt: now,
      });
    }

    console.log(`Updated existing user (${email}) to admin role`);
    process.exit(0);
  }

  const userInsert = await usersCol.insertOne({
    name: env.adminName,
    email,
    emailVerified: true,
    profileImage: '',
    phone: '',
    address: '',
    role: 'admin',
    isBanned: false,
    wishlist: [],
    createdAt: now,
    updatedAt: now,
  });

  const hashedPassword = await hashPassword(env.adminPassword);

  await accountsCol.insertOne({
    userId: userInsert.insertedId,
    accountId: userInsert.insertedId.toString(),
    providerId: 'credential',
    password: hashedPassword,
    createdAt: now,
    updatedAt: now,
  });

  console.log(`Seeded admin account: ${email}`);
  process.exit(0);
}

seedAdmin().catch((err) => {
  console.error('Admin seed failed:', err);
  process.exit(1);
});
