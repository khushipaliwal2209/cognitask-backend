const express = require('express');
const router = express.Router();
const {
    register,
    login,
    getUsers,
    getDashboard,
    updateProfile,
    getSuperAdminDashboard,
    getSuperAdminProcessesDashboard,
    getUserProcessesDashboard,
    getSuperAdminProcessesDashboardAll
} = require('../controllers/authController');
const { authMiddleware, restrictTo } = require('../middleware/auth');

router.post('/register', register);
router.post('/login', login);
router.get('/users', authMiddleware, restrictTo('super_admin'), getUsers);
router.get('/super-admin-dashboard', authMiddleware, restrictTo('super_admin'), getSuperAdminDashboard);
router.get('/super-admin-dashboard-process', authMiddleware, restrictTo('super_admin'), getSuperAdminProcessesDashboard);
router.get('/super-admin-dashboard-process-updated', authMiddleware, restrictTo('super_admin'), getUserProcessesDashboard);
router.get('/super-admin-processes-dashboard-all', authMiddleware, getSuperAdminProcessesDashboardAll);
router.get('/dashboard', authMiddleware, getDashboard);
router.patch('/profile', authMiddleware, updateProfile);

module.exports = router;