const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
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
const { validateRuntimeConfig } = require('../config/runtime');

const SAMPLE_FILE = path.join(__dirname, '..', '..', 'database', 'orvba_web_database.json');
const COLLECTION_MODELS = [
  ['admins', Admin],
  ['users', User],
  ['mechanics', Mechanic],
  ['servicecategories', ServiceCategory],
  ['requests', Request],
  ['messages', Message],
  ['attachments', Attachment],
  ['payments', Payment],
  ['feedbacks', Feedback],
  ['refreshtokens', RefreshToken],
  ['joblogs', JobLog]
];

async function validateSampleImportTarget(env = process.env) {
  if (String(env.NODE_ENV).toLowerCase() === 'production') {
    throw new Error('Sample database import is disabled in production.');
  }
  await validateRuntimeConfig(env, { resolveMongoDns: false });

  let uri;
  try {
    uri = new URL(env.MONGO_URI);
  } catch (error) {
    throw new Error('Sample database import requires a local MongoDB URI.');
  }

  if (
    uri.protocol !== 'mongodb:' ||
    !['localhost', '127.0.0.1', '[::1]'].includes(uri.hostname) ||
    uri.pathname !== '/orvba_web_local'
  ) {
    throw new Error('Sample database import only accepts mongodb://localhost/orvba_web_local.');
  }

  return env.MONGO_URI;
}

async function importSampleDatabase() {
  const uri = await validateSampleImportTarget();
  const raw = JSON.parse(fs.readFileSync(SAMPLE_FILE, 'utf8'));
  const collections = raw.collections;

  if (
    raw.type !== 'synthetic-sample-dataset' ||
    raw.database !== 'orvba_web_local' ||
    raw.containsProductionData !== false ||
    raw.containsUsableCredentials !== false ||
    !collections ||
    COLLECTION_MODELS.some(([name]) => !Array.isArray(collections[name]))
  ) {
    throw new Error('Sample file must be marked synthetic and contain all 11 collection arrays.');
  }

  await mongoose.connect(uri);
  try {
    for (const [name, Model] of COLLECTION_MODELS) {
      if (await Model.countDocuments()) {
        throw new Error(`Refusing to import sample data: ${name} is not empty.`);
      }
    }

    for (const [name, Model] of COLLECTION_MODELS) {
      if (collections[name].length) {
        await Model.insertMany(collections[name], { ordered: true });
      }
    }
    return 'Synthetic sample database imported into orvba_web_local.';
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  importSampleDatabase()
    .then((message) => {
      console.log(message);
      process.exit(0);
    })
    .catch((error) => {
      console.error('Sample import failed:', error);
      process.exit(1);
    });
}

module.exports = { importSampleDatabase, validateSampleImportTarget };
