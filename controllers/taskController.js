const { Op, Sequelize } = require('sequelize');
const Task = require('../models/Task');
const User = require('../models/User');
const { generateCustomTaskId } = require('../helpers/geenrateTaskId');
const nodemailer = require('nodemailer');
const path = require('path');
const multer = require('multer');
const { sendTaskAssignedMail } = require('../utils/mail');


// Configure multer for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'uploads/'); // Ensure this directory exists
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
        cb(null, `${uniqueSuffix}-${file.originalname}`);
    }
});

const fileFilter = (req, file, cb) => {
    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg'];
    if (allowedTypes.includes(file.mimetype)) {
        cb(null, true);
    } else {
        cb(new Error('Only PNG and JPG files are allowed'), false);
    }
};

const upload = multer({
    storage,
    fileFilter,
    limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
}).array('task_attachments', 5); // Allow up to 5 files

const transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: process.env.EMAIL_PORT || 465,
    secure: true,
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
    },
});

const createTaskController = async (req, res) => {
    const {
        task_name,
        assigned_to,
        start_time,
        due_time,
        planned_hours,
        task_description,
        final_work_status,
        delayed_hours,
        task_status,
        task_attachments,
        final_remarks
    } = req.body;

    const userId = req.user.id;

    // Required fields validation
    if (!task_name || !assigned_to || !start_time || !due_time || !planned_hours || !task_description) {
        return res.status(400).json({
            message: 'Required fields: task_name, assigned_to, start_time, due_time, planned_hours, task_description'
        });
    }

    try {
        // Validate creator user
        const user = await User.findByPk(userId);
        if (!user) {
            return res.status(400).json({ message: 'Invalid user ID. User does not exist.' });
        }

        // Validate assigned user by username
        const assignedUser = await User.findOne({ where: { username: assigned_to } });
        if (!assignedUser) {
            return res.status(400).json({ message: 'Invalid assigned_to username. User does not exist.' });
        }

        // Generate custom task ID
        const task_id = await generateCustomTaskId();

        // Create task with all required fields
        const task = await Task.create({
            task_id,
            task_name,
            assigned_to: assignedUser.username, // Store username as per model
            start_time,
            due_time,
            planned_hours,
            task_description,
            final_work_status: final_work_status || 'NOT DONE', // Valid ENUM value
            delayed_hours: delayed_hours || '0',
            task_status: task_status || 'NOT DONE',
            task_attachments: task_attachments || [],
            final_remarks: final_remarks || null,
            userId,
        });



        // try {
        //     await transporter.sendMail(mailOptions);
        //     console.log(`Email sent successfully to ${assignedUser.email}`);
        // } catch (emailError) {
        //     console.error('Error sending email:', emailError);
        //     // Don't fail task creation if email fails
        // }

        // Return success response
        res.status(201).json({
            message: 'Task created successfully',
            task: {
                task_id: task.task_id,
                task_name: task.task_name,
                assigned_to: task.assigned_to,
                start_time: task.start_time,
                due_time: task.due_time,
                planned_hours: task.planned_hours,
                task_description: task.task_description,
                final_work_status: task.final_work_status,
                delayed_hours: task.delayed_hours,
                task_status: task.task_status,
                task_attachments: task.task_attachments,
                final_remarks: task.final_remarks,
                userId: task.userId,
                createdAt: task.createdAt,
                updatedAt: task.updatedAt
            },
        });
        try {
            await sendTaskAssignedMail({
                to: assignedUser.email,
                username: assignedUser.username,
                taskName: task.task_name,
                startTime: task.start_time,
                dueTime: task.due_time,
                task_status: task.task_status,
                info: "http://4.213.193.91:2298/dashboard",
                userId: task.userId,
            });
        } catch (err) {
            console.error("Email error:", err.message);
        }

    } catch (err) {
        console.error('Error in createTaskController:', err);

        if (err.name === 'SequelizeForeignKeyConstraintError') {
            return res.status(400).json({ message: 'Invalid user ID. User does not exist.' });
        }
        if (err.name === 'SequelizeValidationError') {
            return res.status(400).json({
                message: 'Validation error',
                details: err.errors.map(e => e.message)
            });
        }

        res.status(500).json({ message: 'Server error', error: err.message });
    }
};

const getAllTasksController = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({ message: 'Access denied: User not authenticated' });
        }
        const tasks = await Task.findAll({
            include: [{ model: User, attributes: ['username'] }],
            order: [['createdAt', 'DESC']]
        });
        res.json(tasks);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Server error' });
    }
};

// const getAllOwnTasksController = async (req, res) => {
//     try {
//         if (!req.user) {
//             return res.status(401).json({ message: 'Access denied: User not authenticated' });
//         }
//         let where = {};
//         if (req.user.role === 'user') {
//             where = {
//                 [Op.or]: [
//                     { userId: req.user.id },
//                     { assigned_to: req.user.username }
//                 ]
//             };
//         } // super_admin ko koi where nahi, sabhi tasks milega
//         const tasks = await Task.findAll({
//             where,
//             include: [{ model: User, attributes: ['username'] }],
//         });
//         res.json(tasks);
//     } catch (err) {
//         console.error(err);
//         res.status(500).json({ message: 'Server error' });
//     }
// };

const getAllOwnTasksController = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({ message: 'Access denied: User not authenticated' });
        }

        let where = {};

        // ✅ Same filter for both "user" and "super_admin"
        if (req.user.role === 'user' || req.user.role === 'super_admin') {
            where = {
                [Op.or]: [
                    { userId: req.user.id },
                    { assigned_to: req.user.username }
                ]
            };
        }

        const tasks = await Task.findAll({
            where,
            include: [{ model: User, attributes: ['username'] }],
        });

        res.json(tasks);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Server error' });
    }
};


const getSingleTaskController = async (req, res) => {
    const { task_id } = req.params;

    try {
        const task = await Task.findByPk(task_id, {
            include: [{ model: User, attributes: ['username'] }],
        });

        if (!task) {
            return res.status(404).json({ message: 'Task not found' });
        }

        // if (req.user.role !== 'super_admin' && task.userId !== req.user.id && task.assigned_to !== req.user.username) {
        //     return res.status(403).json({ message: 'Access denied' });
        // }

        res.json(task);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Server error' });
    }
};

// const editTaskController = async (req, res) => {
//     const { task_id } = req.params;
//     const { task_name, assigned_to, due_time, task_description, review_status, task_status, additional_comment, task_type, task_frequency, final_remarks } = req.body;

//     if (!task_name || !assigned_to || !due_time || !review_status || !task_status || !additional_comment || !task_type || !task_frequency) {
//         return res.status(400).json({ message: 'All required fields must be provided' });
//     }

//     try {
//         const task = await Task.findByPk(task_id);
//         if (!task) {
//             return res.status(404).json({ message: 'Task not found' });
//         }

//         if (req.user.role !== 'super_admin' && task.userId !== req.user.id) {
//             return res.status(403).json({ message: 'Access denied' });
//         }

//         await task.update({
//             task_name,
//             assigned_to,
//             due_time,
//             task_description,
//             review_status,
//             task_status,
//             additional_comment,
//             task_type,
//             task_frequency,
//             final_remarks,
//         });
//         res.json({ message: 'Task updated successfully' });
//     } catch (err) {
//         console.error(err);
//         res.status(500).json({ message: 'Server error' });
//     }
// };

// const editTaskController = async (req, res) => {
//     const { task_id } = req.params;
//     const { task_name, assigned_to, due_time, task_description, review_status, task_status, additional_comment, task_type, task_frequency, final_remarks } = req.body;

//     if (!task_name || !assigned_to || !due_time || !review_status || !task_status || !additional_comment || !task_type || !task_frequency) {
//         return res.status(400).json({ message: 'All required fields must be provided' });
//     }

//     try {
//         const task = await Task.findByPk(task_id);
//         if (!task) {
//             return res.status(404).json({ message: 'Task not found' });
//         }

//         // Check if user is authorized to edit the task
//         // if (req.user.role !== 'super_admin' || task.assigned_to !== req.user.username) {
//         //     return res.status(403).json({ message: 'Access denied' });
//         // }

//         await task.update({
//             task_name,
//             assigned_to,
//             due_time,
//             task_description,
//             review_status,
//             task_status,
//             additional_comment,
//             task_type,
//             task_frequency,
//             final_remarks,
//         });
//         res.json({ message: 'Task updated successfully' });
//     } catch (err) {
//         console.error(err);
//         res.status(500).json({ message: 'Server error' });
//     }
// };

const editTaskController = async (req, res) => {
    const { task_id } = req.params;
    console.log("req.body ->", req.body);
    console.log("req.files ->", req.files);
    const {
        task_name,
        assigned_to,
        due_time,
        task_description,
        planned_hours,
        final_work_status,
        task_status,
        final_remarks,
        delayed_hours
    } = req.body;

    // Validate required fields
    if (!task_name || !assigned_to || !due_time || !task_status || !final_work_status) {
        return res.status(400).json({ message: 'All required fields must be provided' });
    }

    try {
        const task = await Task.findByPk(task_id);
        if (!task) {
            return res.status(404).json({ message: 'Task not found' });
        }

        // Handle file uploads
        let task_attachments = task.task_attachments || [];
        if (req.files && req.files.length > 0) {
            const newFiles = req.files.map(file => file.path);
            task_attachments = [...task_attachments, ...newFiles]; // Append new files
        }

        await task.update({
            task_name,
            assigned_to,
            due_time,
            task_description,
            planned_hours: planned_hours ? parseFloat(planned_hours) : null,
            final_work_status,
            task_status,
            final_remarks,
            delayed_hours,
            // task_attachments: JSON.stringify(task_attachments) 
            task_attachments: task_attachments
        });

        res.json({ message: 'Task updated successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Server error' });
    }
};

// const editTaskController = async (req, res) => {
//     const { task_id } = req.params;
//     const {
//         task_name,
//         assigned_to,
//         due_time,
//         task_description,
//         planned_hours,
//         final_work_status,
//         task_status,
//         final_remarks,
//         delayed_hours
//     } = req.body;

//     // Validate required fields
//     if (!task_name || !assigned_to || !due_time || !task_status || !final_work_status) {
//         return res.status(400).json({ message: 'All required fields must be provided' });
//     }

//     try {
//         const task = await Task.findByPk(task_id);
//         if (!task) {
//             return res.status(404).json({ message: 'Task not found' });
//         }

//         // Debug: Log received files
//         console.log('Received files:', req.files);

//         // Handle file uploads
//         let task_attachments = task.task_attachments ? JSON.parse(task.task_attachments) : [];
//         console.log('Existing task_attachments:', task_attachments);
//         if (req.files && req.files.length > 0) {
//             const newFiles = req.files.map(file => file.path);
//             console.log('New file paths:', newFiles);
//             task_attachments = [...task_attachments, ...newFiles]; // Append new files
//         }
//         console.log('Updated task_attachments:', task_attachments);

//         await task.update({
//             task_name,
//             assigned_to,
//             due_time,
//             task_description,
//             planned_hours: planned_hours ? parseFloat(planned_hours) : null,
//             final_work_status,
//             task_status,
//             final_remarks,
//             delayed_hours,
//             task_attachments: JSON.stringify(task_attachments) // Store as JSON string
//         });

//         // Return the updated task
//         const updatedTask = await Task.findByPk(task_id);
//         console.log('Updated task from DB:', updatedTask);
//         res.json({ message: 'Task updated successfully', task: updatedTask });
//     } catch (err) {
//         console.error('Error in editTaskController:', err);
//         res.status(500).json({ message: 'Server error', error: err.message });
//     }
// };

const deleteTaskController = async (req, res) => {
    const { task_id } = req.params;

    try {
        const task = await Task.findByPk(task_id);
        if (!task) {
            return res.status(404).json({ message: 'Task not found' });
        }

        if (req.user.role !== 'super_admin' && task.userId !== req.user.id) {
            return res.status(403).json({ message: 'Access denied' });
        }

        await task.destroy();
        res.json({ message: 'Task deleted successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Server error' });
    }
};

const getAllUsersController = async (req, res) => {
    try {
        if (req.user.role !== 'super_admin') {
            return res.status(403).json({ message: 'Access denied' });
        }
        const users = await User.findAll({
            attributes: ['id', 'username', 'email'],
        });
        res.json(users);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Server error' });
    }
};

// const getDashboardController = async (req, res) => {
//     try {
//         console.log('Entering getDashboardController'); // Confirm entry
//         console.log('User in dashboard:', req.user); // Debug user
//         if (!req.user) {
//             return res.status(401).json({ message: 'Access denied: User not authenticated' });
//         }

//         let where = {};
//         if (req.user.role === 'user') {
//             where = {
//                 [Op.or]: [
//                     { userId: req.user.id },
//                     { assigned_to: req.user.username }
//                 ]
//             };
//         }

//         // Total tasks
//         const totalTasks = await Task.count({ where });
//         console.log('Total tasks:', totalTasks);

//         // Due tasks (due_time > current date and task_status != 'DONE')
//         const dueTasks = await Task.count({
//             where: {
//                 ...where,
//                 due_time: { [Op.gt]: new Date() },
//                 task_status: { [Op.ne]: 'DONE' }
//             }
//         });
//         console.log('Due tasks:', dueTasks);

//         // Complete tasks (task_status = 'DONE')
//         const completeTasks = await Task.count({
//             where: {
//                 ...where,
//                 task_status: 'DONE'
//             }
//         });
//         console.log('Complete tasks:', completeTasks);

//         // Complete on time tasks (task_status = 'DONE' and completed before due_time)
//         const completeOnTimeTasks = await Task.count({
//             where: {
//                 ...where,
//                 task_status: 'DONE',
//                 updatedAt: { [Op.lte]: Sequelize.col('due_time') } // Assuming updatedAt reflects completion
//             }
//         });
//         console.log('Complete on time tasks:', completeOnTimeTasks);

//         // Completion percentage
//         const completionPercentage = totalTasks > 0 ? Math.round((completeTasks / totalTasks) * 100) : 0;
//         console.log('Completion percentage:', completionPercentage);

//         // Overall ranking (simple ranking based on complete tasks count)
//         const allUsersTasks = await Task.findAll({
//             attributes: [
//                 'userId',
//                 [Sequelize.fn('COUNT', Sequelize.col('task_id')), 'taskCount'],
//                 [Sequelize.fn('SUM', Sequelize.literal('CASE WHEN task_status = \'DONE\' THEN 1 ELSE 0 END')), 'completedCount']
//             ],
//             include: [{ model: User, attributes: ['username'] }],
//             group: ['userId', 'User.id'],
//             order: [[Sequelize.literal('completedCount'), 'DESC']]
//         });
//         console.log('All users tasks data:', allUsersTasks);

//         let userRanking = 0;
//         allUsersTasks.forEach((userData, index) => {
//             if (userData.userId === req.user.id) {
//                 userRanking = index + 1;
//             }
//         });
//         console.log('User ranking:', userRanking);

//         res.json({
//             totalTasks,
//             dueTasks,
//             completeTasks,
//             completeOnTimeTasks,
//             completionPercentage,
//             userRanking
//         });
//     } catch (err) {
//         console.error('Dashboard error:', err);
//         res.status(500).json({ message: 'Server error' });
//     }
// };

// const getDashboardController = async (req, res) => {
//     try {
//         console.log('Entering getDashboardController');
//         console.log('User in dashboard:', req.user);

//         if (!req.user) {
//             return res.status(401).json({ message: 'Access denied: User not authenticated' });
//         }

//         let where = {};


//         if (req.user.role === 'user' || req.user.role === 'super_admin') {
//             where = {
//                 [Op.or]: [
//                     { userId: req.user.id },
//                     { assigned_to: req.user.username }
//                 ]
//             };
//         }

//         // Total tasks
//         const totalTasks = await Task.count({ where });

//         // Due tasks
//         const dueTasks = await Task.count({
//             where: {
//                 ...where,
//                 due_time: { [Op.gt]: new Date() },
//                 task_status: { [Op.ne]: 'DONE' }
//             }
//         });

//         // Completed tasks
//         const completeTasks = await Task.count({
//             where: {
//                 ...where,
//                 task_status: 'DONE'
//             }
//         });

//         // Completed on time tasks
//         const completeOnTimeTasks = await Task.count({
//             where: {
//                 ...where,
//                 task_status: 'DONE',
//                 updatedAt: { [Op.lte]: Sequelize.col('due_time') } // assuming updatedAt = completion time
//             }
//         });

//         // Completion percentage
//         const completionPercentage = totalTasks > 0
//             ? Math.round((completeTasks / totalTasks) * 100)
//             : 0;

//         // User ranking → abhi bhi sabhi ke hisaab se nikal raha hai
//         // Agar tumhe chahiye ki ranking me super_admin include NA ho
//         // to yaha bhi filter karna hoga
//         const allUsersTasks = await Task.findAll({
//             attributes: [
//                 'userId',
//                 [Sequelize.fn('COUNT', Sequelize.col('task_id')), 'taskCount'],
//                 [Sequelize.fn('SUM', Sequelize.literal(
//                     "CASE WHEN task_status = 'DONE' THEN 1 ELSE 0 END"
//                 )), 'completedCount']
//             ],
//             include: [{ model: User, attributes: ['username'] }],
//             group: ['userId', 'User.id'],
//             order: [[Sequelize.literal('completedCount'), 'DESC']]
//         });

//         let userRanking = 0;
//         allUsersTasks.forEach((userData, index) => {
//             if (userData.userId === req.user.id) {
//                 userRanking = index + 1;
//             }
//         });

//         res.json({
//             totalTasks,
//             dueTasks,
//             completeTasks,
//             completeOnTimeTasks,
//             completionPercentage,
//             userRanking
//         });

//     } catch (err) {
//         console.error('Dashboard error:', err);
//         res.status(500).json({ message: 'Server error' });
//     }
// };

const getDashboardController = async (req, res) => {
    try {
        console.log('Entering getDashboardController');
        console.log('User in dashboard:', req.user);

        if (!req.user) {
            return res.status(401).json({ message: 'Access denied: User not authenticated' });
        }

        let where = {};

        if (req.user.role === 'user' || req.user.role === 'super_admin') {
            where = {
                [Op.or]: [
                    { userId: req.user.id },
                    { assigned_to: req.user.username }
                ]
            };
        }

        // Total tasks
        const totalTasks = await Task.count({ where });

        // Due tasks
        const dueTasks = await Task.count({
            where: {
                ...where,
                due_time: { [Op.gt]: new Date() },
                task_status: { [Op.ne]: 'DONE' }
            }
        });

        // Completed tasks
        const completeTasks = await Task.count({
            where: {
                ...where,
                task_status: 'DONE'
            }
        });

        // Completed on time tasks
        const completeOnTimeTasks = await Task.count({
            where: {
                ...where,
                task_status: 'DONE',
                updatedAt: { [Op.lte]: Sequelize.col('due_time') } // assuming updatedAt = completion time
            }
        });

        // Completion percentage
        const completionPercentage = totalTasks > 0
            ? Math.round((completeTasks / totalTasks) * 100)
            : 0;

        // Completion on time percentage
        const completeOnTimeTasksPercentage = totalTasks > 0
            ? Math.round((completeOnTimeTasks / totalTasks) * 100)
            : 0;

        // User ranking
        const allUsersTasks = await Task.findAll({
            attributes: [
                'userId',
                [Sequelize.fn('COUNT', Sequelize.col('task_id')), 'taskCount'],
                [Sequelize.fn('SUM', Sequelize.literal(
                    "CASE WHEN task_status = 'DONE' THEN 1 ELSE 0 END"
                )), 'completedCount']
            ],
            include: [{ model: User, attributes: ['username'] }],
            group: ['userId', 'User.id'],
            order: [[Sequelize.literal('completedCount'), 'DESC']]
        });

        let userRanking = 0;
        allUsersTasks.forEach((userData, index) => {
            if (userData.userId === req.user.id) {
                userRanking = index + 1;
            }
        });

        res.json({
            totalTasks,
            dueTasks,
            completeTasks,
            completeOnTimeTasks,
            completionPercentage,
            completeOnTimeTasksPercentage,
            userRanking
        });

    } catch (err) {
        console.error('Dashboard error:', err);
        res.status(500).json({ message: 'Server error' });
    }
};



module.exports = {
    upload,
    createTaskController,
    getAllTasksController,
    getAllOwnTasksController,
    getSingleTaskController,
    editTaskController,
    deleteTaskController,
    getAllUsersController,
    getDashboardController
};