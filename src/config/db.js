require('dotenv').config();
const Admin = require('../models/Admin');
const bcrypt = require('bcryptjs');
const ServiceCategory = require('../models/ServiceCategory');
const { validateRuntimeConfig } = require('./runtime');
const { DatabaseManager } = require('../patterns/DatabaseManager');

const DEFAULT_CATEGORIES = [
  {
    name: 'Battery & Electrical',
    slug: 'battery-electrical',
    description: 'Jump-starts, alternator checks, and battery replacement.',
    baseEstimate: 30,
    icon: 'fa-car-battery'
  },
  {
    name: 'Tire & Wheel Rescue',
    slug: 'tire-wheel',
    description: 'Flat tire change, puncture plug, and wheel torque check.',
    baseEstimate: 25,
    icon: 'fa-circle-dot'
  },
  {
    name: 'Engine & Diagnostics',
    slug: 'engine-diagnostics',
    description: 'OBD scanning, overheating, belt and starter repairs.',
    baseEstimate: 45,
    icon: 'fa-gears'
  },
  {
    name: 'Towing & Recovery',
    slug: 'towing-recovery',
    description: 'Flatbed towing and roadside vehicle extraction.',
    baseEstimate: 65,
    icon: 'fa-truck-pickup'
  },
  {
    name: 'Fuel & Lockout',
    slug: 'fuel-lockout',
    description: 'Emergency fuel delivery and non-destructive door unlock.',
    baseEstimate: 20,
    icon: 'fa-gas-pump'
  }
];

function getMongoUri() {
  return process.env.MONGO_URI;
}

async function ensureCoreSeeds() {
  const adminCount = await Admin.countDocuments();
  if (adminCount === 0) {
    const username = process.env.ADMIN_USERNAME;
    const password = process.env.ADMIN_PASSWORD;
    if (!username || !password || password.length < 12) {
      throw new Error('Set ADMIN_USERNAME and an ADMIN_PASSWORD of at least 12 characters before initializing the database.');
    }
    const hashedPassword = await bcrypt.hash(password, 10);
    await Admin.create({
      username,
      password: hashedPassword,
      name: 'Administrator'
    });
  }

  for (const cat of DEFAULT_CATEGORIES) {
    await ServiceCategory.updateOne(
      { slug: cat.slug },
      { $setOnInsert: cat },
      { upsert: true }
    );
  }
}

async function connectDB() {
  return DatabaseManager.getInstance().connect(ensureCoreSeeds);
}

module.exports = {
  DatabaseManager,
  connectDB,
  validateRuntimeConfig,
  getMongoUri,
  ensureCoreSeeds,
  DEFAULT_CATEGORIES
};
