const sequelize = require('./config/database');
const User = require('./models/User');
const Task = require('./models/Task');
const Department = require('./models/department');

async function syncDatabase() {
    try {
        // First time - create fresh tables
        // await sequelize.sync({ force: true }); // Ye tables drop karke recreate karega
        await sequelize.sync({ alter: true }).then(() => {
            console.log('Database synced with force');
        }).catch(err => {
            console.error('Error syncing:', err);
        });


    }
    catch (err) {
        console.error('Error syncing database:', err);
    }
}

syncDatabase();
module.exports = syncDatabase;