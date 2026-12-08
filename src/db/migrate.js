const { connectDB } = require('../config/db');
const Admin = require('../models/Admin');
const User = require('../models/User');
const Mechanic = require('../models/Mechanic');
const ServiceCategory = require('../models/ServiceCategory');
const Request = require('../models/Request');
const Message = require('../models/Message');
const Attachment = require('../models/Attachment');
const Payment = require('../models/Payment');
const Feedback = require('../models/Feedback');
const RefreshToken = require('../models/RefreshToken');
const JobLog = require('../models/JobLog');

async function runMigrations() {
  await connectDB();
  const models = [
    Admin,
    User,
    Mechanic,
    ServiceCategory,
    Request,
    Message,
    Attachment,
    Payment,
    Feedback,
    RefreshToken,
    JobLog
  ];
  for (const model of models) {
    await model.createCollection().catch(() => {});
    await model.syncIndexes();
  }
  await Request.updateMany(
    { expiresAt: { $exists: false } },
    { $set: { expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000) } }
  );
  return models.map((m) => m.modelName);
}

if (require.main === module) {
  runMigrations()
    .then((names) => {
      console.log('Migrations and index sync completed for:', names.join(', '));
      process.exit(0);
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}

module.exports = { runMigrations };
