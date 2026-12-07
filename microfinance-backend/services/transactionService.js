const mongoose = require('mongoose');

async function runTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (error) {
    if (/Transaction numbers are only allowed|replica set|mongos/i.test(error.message)) {
      error.status = 503;
      error.message = 'MongoDB transactions require a replica set or mongos deployment.';
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

module.exports = { runTransaction };
