const User = require('../models/User');

/**
 * Seeds a default static Super Admin account if it does not already exist.
 * Credentials can be overridden via ADMIN_EMAIL and ADMIN_PASSWORD env vars.
 */
const seedDefaultAdmin = async () => {
  try {
    const email = (process.env.ADMIN_EMAIL || 'admin@accubooks.com').toLowerCase();
    const password = process.env.ADMIN_PASSWORD || 'Admin@1234';

    const existing = await User.findOne({ email });
    if (existing) return;

    await User.create({
      name: 'System Administrator',
      email,
      phone: '+1234567890',
      password,
      role: 'super_admin',
      isActive: true,
      emailVerified: true,
    });

    console.log(`Default admin seeded (${email})`);
  } catch (error) {
    console.error('Failed to seed default admin:', error.message);
  }
};

module.exports = seedDefaultAdmin;

