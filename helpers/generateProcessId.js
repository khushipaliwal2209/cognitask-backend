const Process = require('../models/Process');

async function generateCustomProcessId() {
    const lastProcess = await Process.findOne({
        order: [['createdAt', 'DESC']],
    });

    let nextNumber = 0;
    if (lastProcess && lastProcess.process_id.startsWith('pr-')) {
        const number = parseInt(lastProcess.process_id.split('-')[1]);
        nextNumber = Math.floor(Math.random() * 10000);
    }

    return `pr-${nextNumber.toString().padStart(4, '0')}`;
}

module.exports = { generateCustomProcessId };