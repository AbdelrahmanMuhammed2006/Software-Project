require('dotenv').config();
const fs = require('fs');
const http = require('http');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const mongoose = require('mongoose');
const swaggerUi = require('swagger-ui-express');
const { connectDB } = require('./src/config/db');
const {
  sanitizeInput,
  createCorsMiddleware,
  apiLimiter
} = require('./src/middleware/security');
const { notFoundHandler, globalErrorHandler } = require('./src/middleware/errorHandler');
const realtime = require('./src/services/realtime');
const jobQueue = require('./src/services/jobQueue');
const userRoutes = require('./src/routes/userRoutes');
const mechanicRoutes = require('./src/routes/mechanicRoutes');
const adminRoutes = require('./src/routes/adminRoutes');
const eventRoutes = require('./src/routes/eventRoutes');
const publicRoutes = require('./src/routes/publicRoutes');
const openApiSpec = require('./src/docs/openapi.json');

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 3000;
const distDir = path.join(__dirname, 'dist');
const publicDir = path.join(__dirname, 'public');

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false
  })
);
app.use(createCorsMiddleware());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(sanitizeInput);

// Private diagnostic attachments in uploads/ are served exclusively via authorized /api/v1/attachments/:id/file
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
}
app.use(express.static(publicDir));

const healthHandler = (req, res) => {
  res.json({
    status: 'ok',
    service: 'orvba-fullstack-capstone',
    version: '3.0.0',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString()
  });
};

app.get('/api/health', healthHandler);
app.get('/api/v1/health', healthHandler);

app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
app.use('/api/v1/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
app.get('/api/v1/openapi.json', (req, res) => res.json(openApiSpec));

app.use('/api', apiLimiter);

app.use('/api/v1', publicRoutes);
app.use('/api/v1/user', userRoutes);
app.use('/api/v1/mechanic', mechanicRoutes);
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/events', eventRoutes);

app.use('/api/user', userRoutes);
app.use('/api/mechanic', mechanicRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/events', eventRoutes);

app.use('/api', notFoundHandler);

app.get('*', (req, res) => {
  const spaEntry = path.join(distDir, 'index.html');
  if (fs.existsSync(spaEntry)) {
    return res.sendFile(spaEntry);
  }
  return res.sendFile(path.join(publicDir, 'index.html'));
});

app.use(globalErrorHandler);

async function startServer(port = PORT) {
  await connectDB();
  const httpServer = http.createServer(app);
  realtime.initSocketServer(httpServer);
  if (process.env.NODE_ENV !== 'test') {
    jobQueue.startWorker(60000);
  }
  return new Promise((resolve) => {
    httpServer.listen(port, () => {
      resolve(httpServer);
    });
  });
}

if (require.main === module) {
  startServer(PORT)
    .then(() => {
      console.log(`ORVBA server running at http://localhost:${PORT}`);
    })
    .catch((err) => {
      console.error('Failed to start server:', err);
      process.exit(1);
    });
}

module.exports = { app, startServer };
