const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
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

async function importDatabase() {
  await connectDB();
  const filePath = path.join(__dirname, '..', '..', 'database', 'private', 'orvba_db_export.json');
  if (!fs.existsSync(filePath)) {
    throw new Error(`Database export file not found: ${filePath}`);
  }
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const c = raw.collections || {};

  const pairs = [
    [Admin, c.admins],
    [User, c.users],
    [Mechanic, c.mechanics],
    [ServiceCategory, c.servicecategories],
    [Request, c.requests],
    [Message, c.messages],
    [Attachment, c.attachments],
    [Payment, c.payments],
    [Feedback, c.feedbacks],
    [RefreshToken, c.refreshtokens],
    [JobLog, c.joblogs]
  ];

  for (const [Model, docs] of pairs) {
    if (Array.isArray(docs) && docs.length > 0) {
      await Model.deleteMany({});
      await Model.insertMany(docs, { ordered: false });
    }
  }
  return 'Database import complete';
}

if (require.main === module) {
  importDatabase()
    .then((msg) => {
      console.log(msg);
      return mongoose.disconnect();
    })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Import failed:', err);
      process.exit(1);
    });
}

module.exports = { importDatabase };
