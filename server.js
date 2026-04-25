require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const cron = require('node-cron');

const app = express();

// ─── Middleware ────────────────────────────────────────────────────────────────
const corsOptions = {
  origin: [
  'http://localhost:5173',
  'http://192.168.7.2:5173'
],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions)); 
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
// ─── Database Connection ───────────────────────────────────────────────────────
mongoose
  .connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/gymmanagement')
  .then(() => console.log('✅ MongoDB connected'))
  .catch(err => {
    console.error('❌ MongoDB connection error:', err);
    process.exit(1);
  });

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/auth', require('./routes/auth'));
app.use('/api/members', require('./routes/members'));
app.use('/api/admin', require('./routes/admin'));

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    service: `${process.env.GYM_NAME || 'FitZone Gym'} API`
  });
});

// ─── 404 Handler ──────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found.' });
});

// ─── Global Error Handler ─────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('Global error:', err);
  res.status(500).json({ success: false, message: 'Internal server error.' });
});

// ─── Cron Job: Daily Reminders at 9:00 AM IST ─────────────────────────────────
const { sendSubscriptionReminders } = require('./jobs/reminderJob');
cron.schedule('0 9 * * *', async () => {
  console.log(`\n⏰ [${new Date().toISOString()}] Running daily subscription reminder job...`);
  try {
    const result = await sendSubscriptionReminders();
    console.log(`✅ Reminders sent: ${result.sent} (1-day: ${result.expiring1}, 2-day: ${result.expiring2})`);
  } catch (error) {
    console.error('❌ Cron job error:', error.message);
  }
}, {
  timezone: 'Asia/Kolkata'
});

// ─── Start Server ─────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`\n🏋️  ${process.env.GYM_NAME || 'FitZone Gym'} Management System`);
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📅 Daily reminders scheduled at 9:00 AM IST`);
  console.log('─'.repeat(50));
});
