const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const User = require('../models/User');
const Mechanic = require('../models/Mechanic');
const ServiceCategory = require('../models/ServiceCategory');
const Request = require('../models/Request');
const Message = require('../models/Message');
const Payment = require('../models/Payment');
const Feedback = require('../models/Feedback');
const JobLog = require('../models/JobLog');

async function runSeed(reset = false) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Demo data seeding is disabled in production.');
  }
  const userPasswordValue = process.env.DEMO_USER_PASSWORD;
  const mechanicPasswordValue = process.env.DEMO_MECHANIC_PASSWORD;
  if (!userPasswordValue || userPasswordValue.length < 12 || !mechanicPasswordValue || mechanicPasswordValue.length < 12) {
    throw new Error('Set DEMO_USER_PASSWORD and DEMO_MECHANIC_PASSWORD to values of at least 12 characters before seeding.');
  }

  await connectDB();

  if (reset) {
    await Promise.all([
      User.deleteMany({}),
      Mechanic.deleteMany({}),
      Request.deleteMany({}),
      Message.deleteMany({}),
      Payment.deleteMany({}),
      Feedback.deleteMany({}),
      JobLog.deleteMany({})
    ]);
  }

  const categories = await ServiceCategory.find({ isActive: true }).lean();
  const catIds = categories.map((c) => c._id);

  const userPassword = await bcrypt.hash(userPasswordValue, 10);
  const mechPassword = await bcrypt.hash(mechanicPasswordValue, 10);

  const user1 = await User.findOneAndUpdate(
    { email: 'user1@orvba.com' },
    {
      $setOnInsert: {
        name: 'Ahmed Driver',
        email: 'user1@orvba.com',
        phone: '01010001000',
        password: userPassword,
        vehicleInfo: 'Hyundai Tucson 2022'
      }
    },
    { upsert: true, new: true }
  );

  const user2 = await User.findOneAndUpdate(
    { email: 'user2@orvba.com' },
    {
      $setOnInsert: {
        name: 'Sara Motorist',
        email: 'user2@orvba.com',
        phone: '01010002000',
        password: userPassword,
        vehicleInfo: 'Toyota Corolla 2021'
      }
    },
    { upsert: true, new: true }
  );

  const user3 = await User.findOneAndUpdate(
    { email: 'user3@orvba.com' },
    {
      $setOnInsert: {
        name: 'Omar Fleet',
        email: 'user3@orvba.com',
        phone: '01010003000',
        password: userPassword,
        vehicleInfo: 'Kia Sportage 2023'
      }
    },
    { upsert: true, new: true }
  );

  const mech1 = await Mechanic.findOneAndUpdate(
    { email: 'mech1@orvba.com' },
    {
      $setOnInsert: {
        name: 'Turbo Nasr City',
        email: 'mech1@orvba.com',
        phone: '01020002000',
        password: mechPassword,
        location: 'Nasr City, Cairo',
        coordinates: { lat: 30.0561, lng: 31.3301 },
        specialty: 'Engine & Battery',
        categories: catIds.slice(0, 3),
        status: 'Allowed',
        isAvailable: true,
        averageRating: 4.8,
        ratingCount: 2,
        completedJobs: 2
      }
    },
    { upsert: true, new: true }
  );

  const mech2 = await Mechanic.findOneAndUpdate(
    { email: 'mech2@orvba.com' },
    {
      $setOnInsert: {
        name: 'Rescue Nasr City',
        email: 'mech2@orvba.com',
        phone: '01030003000',
        password: mechPassword,
        location: 'Nasr City, Cairo',
        coordinates: { lat: 30.0602, lng: 31.3405 },
        specialty: 'Tires & Rescue',
        categories: catIds.slice(1, 5),
        status: 'Allowed',
        isAvailable: true,
        averageRating: 4.5,
        ratingCount: 1,
        completedJobs: 1
      }
    },
    { upsert: true, new: true }
  );

  const mech4 = await Mechanic.findOneAndUpdate(
    { email: 'mech4@orvba.com' },
    {
      $setOnInsert: {
        name: 'Heliopolis Quick Fix',
        email: 'mech4@orvba.com',
        phone: '01050005000',
        password: mechPassword,
        location: 'Heliopolis, Cairo',
        coordinates: { lat: 30.0875, lng: 31.3242 },
        specialty: 'Towing & Lockout',
        categories: catIds.slice(2, 5),
        status: 'Allowed',
        isAvailable: true,
        averageRating: 4.9,
        ratingCount: 1,
        completedJobs: 1
      }
    },
    { upsert: true, new: true }
  );

  await Mechanic.findOneAndUpdate(
    { email: 'mech3@orvba.com' },
    {
      $setOnInsert: {
        name: 'Maadi Auto Care',
        email: 'mech3@orvba.com',
        phone: '01040004000',
        password: mechPassword,
        location: 'Maadi, Cairo',
        coordinates: { lat: 29.9602, lng: 31.2569 },
        specialty: 'Brakes & Suspension',
        categories: catIds.slice(0, 2),
        status: 'Pending',
        isAvailable: true
      }
    },
    { upsert: true, new: true }
  );

  const existingReqCount = await Request.countDocuments();
  if (existingReqCount === 0) {
    const activeBroadcast = await Request.create({
      requestType: 'broadcast',
      userId: user1._id,
      mechanicId: mech1._id,
      categoryId: catIds[0] || null,
      targetMechanicIds: [mech1._id, mech2._id, mech4._id],
      issueDescription: 'Dead battery on highway',
      vehicleInfo: 'Hyundai Tucson 2022',
      urgency: 'High',
      location: 'Nasr City, Abbas El Akkad',
      coordinates: { lat: 30.058, lng: 31.335 },
      estimatedCost: 45,
      status: 'Accepted',
      acceptedAt: new Date(Date.now() - 18 * 60 * 1000)
    });

    await Request.create({
      requestType: 'broadcast',
      userId: user2._id,
      mechanicId: null,
      categoryId: catIds[1] || null,
      targetMechanicIds: [mech1._id, mech2._id, mech4._id],
      issueDescription: 'Rear tire blowout near Ring Road',
      vehicleInfo: 'Toyota Corolla 2021',
      urgency: 'Emergency',
      location: 'Nasr City, Cairo',
      coordinates: { lat: 30.057, lng: 31.337 },
      status: 'Pending'
    });

    const inProgressDirect = await Request.create({
      requestType: 'direct',
      userId: user3._id,
      mechanicId: mech2._id,
      categoryId: catIds[2] || null,
      targetMechanicIds: [mech2._id],
      issueDescription: 'Engine overheating at traffic intersection',
      vehicleInfo: 'Kia Sportage 2023',
      urgency: 'High',
      location: 'Heliopolis, Cairo',
      estimatedCost: 60,
      status: 'In Progress',
      acceptedAt: new Date(Date.now() - 40 * 60 * 1000)
    });

    const completedPaidReq = await Request.create({
      requestType: 'broadcast',
      userId: user1._id,
      mechanicId: mech1._id,
      categoryId: catIds[0] || null,
      targetMechanicIds: [mech1._id, mech2._id],
      issueDescription: 'Alternator voltage drop and starter issue',
      vehicleInfo: 'Hyundai Tucson 2022',
      urgency: 'Normal',
      location: 'Nasr City, Cairo',
      estimatedCost: 85,
      status: 'Completed',
      rating: 5,
      review: 'Arrived in 10 minutes and fixed it cleanly!',
      acceptedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      completedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000 + 35 * 60 * 1000)
    });

    const completedPendingPayReq = await Request.create({
      requestType: 'direct',
      userId: user2._id,
      mechanicId: mech4._id,
      categoryId: catIds[3] || null,
      targetMechanicIds: [mech4._id],
      issueDescription: 'Towing recovery from underground garage',
      vehicleInfo: 'Toyota Corolla 2021',
      urgency: 'Normal',
      location: 'Heliopolis, Cairo',
      estimatedCost: 70,
      status: 'Completed',
      rating: 5,
      review: 'Very careful flatbed recovery.',
      acceptedAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
      completedAt: new Date(Date.now() - 23 * 60 * 60 * 1000)
    });

    await Request.create({
      requestType: 'broadcast',
      userId: user3._id,
      mechanicId: null,
      categoryId: catIds[4] || null,
      targetMechanicIds: [mech1._id],
      issueDescription: 'Out of fuel near airport road',
      vehicleInfo: 'Kia Sportage 2023',
      urgency: 'Normal',
      location: 'Heliopolis, Cairo',
      status: 'Cancelled'
    });

    await Message.insertMany([
      {
        requestId: activeBroadcast._id,
        senderId: user1._id,
        senderRole: 'user',
        senderName: user1.name,
        body: 'I am parked right beside the Total gas station on Abbas El Akkad.'
      },
      {
        requestId: activeBroadcast._id,
        senderId: mech1._id,
        senderRole: 'mechanic',
        senderName: mech1.name,
        body: 'Got it! Bringing a portable jump-starter and multimeter. ETA 7 mins.'
      }
    ]);

    await Payment.insertMany([
      {
        requestId: completedPaidReq._id,
        userId: user1._id,
        mechanicId: mech1._id,
        amount: 85,
        currency: 'USD',
        method: 'card',
        status: 'Paid',
        transactionRef: 'TXN-DEMO-8492',
        notes: 'Alternator repair & roadside diagnostic',
        paidAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000 + 40 * 60 * 1000)
      },
      {
        requestId: activeBroadcast._id,
        userId: user1._id,
        mechanicId: mech1._id,
        amount: 45,
        currency: 'USD',
        method: 'card',
        status: 'Pending',
        notes: 'Battery boost & terminal replacement'
      },
      {
        requestId: completedPendingPayReq._id,
        userId: user2._id,
        mechanicId: mech4._id,
        amount: 70,
        currency: 'USD',
        method: 'card',
        status: 'Paid',
        transactionRef: 'TXN-DEMO-9104',
        notes: 'Flatbed garage extraction',
        paidAt: new Date(Date.now() - 22 * 60 * 60 * 1000)
      },
      {
        requestId: inProgressDirect._id,
        userId: user3._id,
        mechanicId: mech2._id,
        amount: 60,
        currency: 'USD',
        method: 'card',
        status: 'Pending',
        notes: 'Coolant flush & thermostat inspection'
      }
    ]);
  }

  const fbCount = await Feedback.countDocuments();
  if (fbCount === 0) {
    await Feedback.insertMany([
      {
        senderId: user1._id,
        senderRole: 'user',
        senderName: user1.name,
        category: 'Service Quality',
        message: 'Broadcast mode found a mechanic in under 2 minutes!'
      },
      {
        senderId: mech1._id,
        senderRole: 'mechanic',
        senderName: mech1.name,
        category: 'Suggestion',
        message: 'Live request chat and instant invoice status make coordination effortless.'
      }
    ]);
  }

  const jobCount = await JobLog.countDocuments();
  if (jobCount === 0) {
    await JobLog.create({
      jobType: 'analytics_snapshot',
      status: 'completed',
      processedCount: await Request.countDocuments(),
      summary: 'Initial capstone demo snapshot generated.',
      payload: { seeded: true },
      ranAt: new Date()
    });
  }

  return {
    userCount: await User.countDocuments(),
    mechanicCount: await Mechanic.countDocuments(),
    requestCount: await Request.countDocuments(),
    paymentCount: await Payment.countDocuments()
  };
}

if (require.main === module) {
  const reset = process.argv.includes('--reset');
  runSeed(reset)
    .then((summary) => {
      console.log('Database seeded:', summary);
      return mongoose.disconnect();
    })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = { runSeed };
