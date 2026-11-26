const mongoose = require('mongoose');
const seedDefaultAdmin = require('./seed');

const connectDB = async () => {
  // Skip connecting in test environment — tests manage their own connection
  // via mongodb-memory-server in beforeAll/afterAll hooks.
  if (process.env.NODE_ENV === 'test') return;

  if (!process.env.MONGO_URI) {
    console.error('MongoDB connection error: MONGO_URI is not defined in environment variables.');
    process.exit(1);
  }

  try {
    const conn = await mongoose.connect(process.env.MONGO_URI);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
    await seedDefaultAdmin();
  } catch (error) {
    console.error(`MongoDB connection error: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
