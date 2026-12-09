const express = require('express');
const ServiceCategory = require('../models/ServiceCategory');
const { requireUserOrMechanic, requireAnyRole } = require('../middleware/auth');
const { uploadMiddleware } = require('../middleware/upload');
const chatPaymentController = require('../controllers/chatPaymentController');

const router = express.Router();

router.get('/categories', async (req, res) => {
  try {
    const categories = await ServiceCategory.find({ isActive: true }).sort({ name: 1 }).lean();
    return res.json({
      categories: categories.map((c) => ({
        id: String(c._id),
        name: c.name,
        slug: c.slug,
        description: c.description,
        baseEstimate: c.baseEstimate,
        icon: c.icon
      }))
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load service categories.' });
  }
});

router.post(
  '/uploads',
  requireUserOrMechanic,
  uploadMiddleware.single('file'),
  chatPaymentController.uploadAttachment
);

router.get(
  '/attachments/:id/file',
  requireAnyRole,
  chatPaymentController.getAttachmentFile
);

module.exports = router;
