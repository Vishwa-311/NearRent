import { Router } from 'express';
import mongoose from 'mongoose';

const router = Router();

// GET /api/health - lets the frontend (and deploy platforms) check the API is up
// and whether it can reach the database.
const DB_STATES = ['disconnected', 'connected', 'connecting', 'disconnecting'];

router.get('/', (req, res) => {
  res.json({
    success: true,
    data: {
      status: 'ok',
      database: DB_STATES[mongoose.connection.readyState] || 'unknown',
      uptimeSeconds: Math.round(process.uptime()),
    },
  });
});

export default router;
