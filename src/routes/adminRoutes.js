const express = require('express');
const { requireAdmin } = require('../middleware/auth');
const { authLimiter } = require('../middleware/security');
const adminController = require('../controllers/adminController');

const router = express.Router();

router.post('/auth/login', authLimiter, adminController.login);
router.post('/auth/refresh', authLimiter, adminController.refreshSession);
router.post('/auth/logout', adminController.logout);

router.put('/password', requireAdmin, adminController.changePassword);
router.get('/overview', requireAdmin, adminController.getOverview);
router.get('/mechanics', requireAdmin, adminController.getMechanics);
router.patch('/mechanics/:id/status', requireAdmin, adminController.updateMechanicStatus);
router.get('/users', requireAdmin, adminController.getUsers);
router.get('/requests', requireAdmin, adminController.getRequests);
router.get('/feedback', requireAdmin, adminController.getFeedbacks);
router.delete('/feedback/:id', requireAdmin, adminController.deleteFeedback);
router.get('/categories', requireAdmin, adminController.getCategories);
router.post('/categories', requireAdmin, adminController.createCategory);
router.get('/payments', requireAdmin, adminController.getPayments);
router.get('/jobs', requireAdmin, adminController.getJobs);
router.post('/jobs/run', requireAdmin, adminController.runBackgroundJob);

module.exports = router;
