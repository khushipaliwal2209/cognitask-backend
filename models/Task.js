const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');

const Task = sequelize.define('Task', {
    task_id: {
        type: DataTypes.STRING,
        primaryKey: true,
        allowNull: false,
    },
    task_name: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    assigned_to: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    start_time: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    due_time: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    planned_hours: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    task_description: {
        type: DataTypes.TEXT,
        allowNull: true,
    },
    final_work_status: {
        type: DataTypes.ENUM('DONE WITH IN TIME', 'DONE WITH DELAY', 'NOT DONE'),
        allowNull: false,
        defaultValue: 'NOT DONE', // Add default value
    },
    delayed_hours: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    task_status: {
        type: DataTypes.ENUM('DONE', 'NOT DONE'),
        allowNull: false,
        defaultValue: 'NOT DONE',
    },
    task_attachments: {
        type: DataTypes.JSON,
        allowNull: true,
        defaultValue: [],
    },
    final_remarks: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    userId: {
        type: DataTypes.STRING,
        allowNull: false,
        references: {
            model: User,
            key: 'id',
        },
    },
}, {
    timestamps: true,
});

User.hasMany(Task, { foreignKey: 'userId' });
Task.belongsTo(User, { foreignKey: 'userId' });

module.exports = Task;