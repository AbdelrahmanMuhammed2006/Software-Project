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

async function exportDatabase() {
  await connectDB();
  const payload = {
    exportedAt: new Date().toISOString(),
    database: mongoose.connection.name,
    collections: {
      admins: await Admin.find().lean(),
      users: await User.find().lean(),
      mechanics: await Mechanic.find().lean(),
      servicecategories: await ServiceCategory.find().lean(),
      requests: await Request.find().lean(),
      messages: await Message.find().lean(),
      attachments: await Attachment.find().lean(),
      payments: await Payment.find().lean(),
      feedbacks: await Feedback.find().lean(),
      refreshtokens: await RefreshToken.find().lean(),
      joblogs: await JobLog.find().lean()
    }
  };

  const outDir = path.join(__dirname, '..', '..', 'database', 'private');
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }
  const outPath = path.join(outDir, 'orvba_db_export.json');
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');
  return outPath;
}

if (require.main === module) {
  exportDatabase()
    .then((outPath) => {
      console.log('Database exported to:', outPath);
      return mongoose.disconnect();
    })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Export failed:', err);
      process.exit(1);
    });
}

module.exports = { exportDatabase };
