import mongoose from 'mongoose';

// Opens the single Mongoose connection the whole app shares.
// Mongoose keeps a connection pool internally, so we connect once at startup.
export async function connectDB(uri) {
  mongoose.connection.on('disconnected', () => console.warn('MongoDB disconnected'));
  mongoose.connection.on('reconnected', () => console.log('MongoDB reconnected'));

  const conn = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000, // fail fast if the cluster is unreachable
  });
  console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  return conn;
}

export async function disconnectDB() {
  await mongoose.connection.close();
}
