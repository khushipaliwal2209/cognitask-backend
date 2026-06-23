const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../middleware/auth');
const { updateProcessController, getAllProcessesController, getProcessByIdController } = require('../controllers/processController');

router.patch('/update/:process_id', authMiddleware, updateProcessController);
router.get('/all', authMiddleware, getAllProcessesController);
router.get('/:process_id', authMiddleware, getProcessByIdController);

module.exports = router;