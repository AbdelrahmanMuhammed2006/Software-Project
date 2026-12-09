const Request = require('../models/Request');
const Payment = require('../models/Payment');
const JobLog = require('../models/JobLog');
const realtime = require('./realtime');

let workerTimer = null;

async function expireStaleBroadcasts() {
  const now = new Date();
  const stale = await Request.find({
    requestType: 'broadcast',
    status: 'Pending',
    mechanicId: null,
    expiresAt: { $lte: now }
  }).lean();

  if (stale.length > 0) {
    const ids = stale.map((r) => r._id);
    await Request.updateMany(
      { _id: { $in: ids }, status: 'Pending' },
      { $set: { status: 'Cancelled' } }
    );
    for (const r of stale) {
      if (Array.isArray(r.targetMechanicIds) && r.targetMechanicIds.length > 0) {
        realtime.emitToMechanics(r.targetMechanicIds, 'broadcast:removed', {
          requestId: String(r._id),
          reason: 'expired'
        });
      }
      realtime.emitToUser(r.userId, 'request:updated', {
        requestId: String(r._id),
        status: 'Cancelled'
      });
    }
    realtime.emitToAdmins('admin:refresh', { type: 'stale_broadcasts_expired' });
  }

  return JobLog.create({
    jobType: 'expire_stale_broadcasts',
    status: 'completed',
    processedCount: stale.length,
    summary: `Expired ${stale.length} unclaimed broadcast request(s).`,
    ranAt: now
  });
}

async function generateAnalyticsSnapshot() {
  const [totalRequests, completedRequests, paidStats] = await Promise.all([
    Request.countDocuments(),
    Request.countDocuments({ status: 'Completed' }),
    Payment.aggregate([
      { $match: { status: 'Paid' } },
      { $group: { _id: null, totalRevenue: { $sum: '$amount' }, count: { $sum: 1 } } }
    ])
  ]);

  const revenue = paidStats.length > 0 ? paidStats[0].totalRevenue : 0;
  const paidCount = paidStats.length > 0 ? paidStats[0].count : 0;

  return JobLog.create({
    jobType: 'analytics_snapshot',
    status: 'completed',
    processedCount: totalRequests,
    summary: `Snapshot: ${totalRequests} requests, ${completedRequests} completed, $${revenue} revenue (${paidCount} paid).`,
    payload: { totalRequests, completedRequests, revenue, paidCount },
    ranAt: new Date()
  });
}

async function enqueueJob(jobType, payload = {}) {
  if (jobType === 'expire_stale_broadcasts') {
    return expireStaleBroadcasts();
  }
  if (jobType === 'analytics_snapshot') {
    return generateAnalyticsSnapshot();
  }
  return JobLog.create({
    jobType: 'notification_dispatch',
    status: 'completed',
    processedCount: 1,
    summary: payload.summary || 'Notification job processed.',
    payload,
    ranAt: new Date()
  });
}

function startWorker(intervalMs = 60000) {
  if (workerTimer) return;
  workerTimer = setInterval(() => {
    expireStaleBroadcasts().catch(() => {});
  }, intervalMs);
  if (workerTimer.unref) {
    workerTimer.unref();
  }
}

function stopWorker() {
  if (workerTimer) {
    clearInterval(workerTimer);
    workerTimer = null;
  }
}

module.exports = {
  enqueueJob,
  expireStaleBroadcasts,
  generateAnalyticsSnapshot,
  startWorker,
  stopWorker
};
