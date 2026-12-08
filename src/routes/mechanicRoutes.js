const express = require('express');
const { requireMechanic } = require('../middleware/auth');
const { authLimiter } = require('../middleware/security');
const mechanicController = require('../controllers/mechanicController');
const chatPaymentController = require('../controllers/chatPaymentController');

const router = express.Router();

router.post('/auth/register', authLimiter, mechanicController.register);
router.post('/auth/login', authLimiter, mechanicController.login);
router.post('/auth/refresh', authLimiter, mechanicController.refreshSession);
router.post('/auth/logout', mechanicController.logout);
router.post('/auth/forgot-password', authLimiter, mechanicController.forgotPassword);
router.post('/auth/reset-password', authLimiter, mechanicController.resetPassword);

router.get('/profile', requireMechanic, mechanicController.getProfile);
router.put('/profile', requireMechanic, mechanicController.updateProfile);
router.put('/password', requireMechanic, mechanicController.changePassword);
router.patch('/availability', requireMechanic, mechanicController.toggleAvailability);

router.get('/broadcasts', requireMechanic, mechanicController.getBroadcastFeed);
router.post('/broadcasts/:id/accept', requireMechanic, mechanicController.acceptBroadcastRequest);
router.post('/broadcasts/:id/dismiss', requireMechanic, mechanicController.dismissBroadcastRequest);

router.get('/requests', requireMechanic, mechanicController.getMyRequests);
router.patch('/requests/:id/status', requireMechanic, mechanicController.updateRequestStatus);
router.get('/requests/:id/messages', requireMechanic, chatPaymentController.getMessages);
router.post('/requests/:id/messages', requireMechanic, chatPaymentController.sendMessage);
router.post('/requests/:id/invoice', requireMechanic, chatPaymentController.createOrUpdateInvoice);

router.post('/feedback', requireMechanic, mechanicController.submitFeedback);

module.exports = router;
