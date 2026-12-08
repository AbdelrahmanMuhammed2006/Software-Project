const express = require('express');
const { requireUser } = require('../middleware/auth');
const { authLimiter } = require('../middleware/security');
const userController = require('../controllers/userController');
const chatPaymentController = require('../controllers/chatPaymentController');

const router = express.Router();

router.post('/auth/register', authLimiter, userController.register);
router.post('/auth/login', authLimiter, userController.login);
router.post('/auth/refresh', authLimiter, userController.refreshSession);
router.post('/auth/logout', userController.logout);
router.post('/auth/forgot-password', authLimiter, userController.forgotPassword);
router.post('/auth/reset-password', authLimiter, userController.resetPassword);

router.get('/profile', requireUser, userController.getProfile);
router.put('/profile', requireUser, userController.updateProfile);
router.put('/password', requireUser, userController.changePassword);

router.get('/mechanics', requireUser, userController.getAvailableMechanics);
router.post('/requests/broadcast', requireUser, userController.createBroadcastRequest);
router.post('/requests/direct', requireUser, userController.createDirectRequest);
router.get('/requests', requireUser, userController.getMyRequests);
router.delete('/requests/:id', requireUser, userController.cancelRequest);
router.post('/requests/:id/rate', requireUser, userController.rateRequest);
router.get('/requests/:id/messages', requireUser, chatPaymentController.getMessages);
router.post('/requests/:id/messages', requireUser, chatPaymentController.sendMessage);

router.get('/payments', requireUser, chatPaymentController.getUserPayments);
router.post('/payments/:id/pay', requireUser, chatPaymentController.payInvoice);

router.post('/feedback', requireUser, userController.submitFeedback);

module.exports = router;
