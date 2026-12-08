const express = require('express');
const { requireUser, requireMechanic, requireAdmin } = require('../middleware/auth');
const realtime = require('../services/realtime');

const router = express.Router();

router.get('/user', requireUser, (req, res) => {
  realtime.addClient('user', req.auth.id, req, res);
});

router.get('/mechanic', requireMechanic, (req, res) => {
  realtime.addClient('mechanic', req.auth.id, req, res);
});

router.get('/admin', requireAdmin, (req, res) => {
  realtime.addClient('admin', req.auth.id, req, res);
});

module.exports = router;
