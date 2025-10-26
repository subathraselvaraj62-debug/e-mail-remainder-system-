const { sendReminderEmail } = require('./emailService');
const fs = require('fs');

const USERS_FILE = './data/users.json';
const REMINDERS_FILE = './data/reminders.json';

function readData(file) {
  try {
    const data = fs.readFileSync(file, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    return [];
  }
}

function writeData(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function scheduleReminders() {
  const now = new Date();
  const currentDate = now.toISOString().split('T')[0];
  const currentTime = now.toTimeString().split(' ')[0].substring(0, 5);

  const reminders = readData(REMINDERS_FILE);
  const users = readData(USERS_FILE);

  let updated = false;

  reminders.forEach((reminder, index) => {
    if (!reminder.isSent && 
        reminder.reminderDate === currentDate && 
        reminder.reminderTime === currentTime) {
      
      const user = users.find(u => u.id === reminder.userId);
      if (user) {
        sendReminderEmail(user.email, reminder);
        
        // Mark as sent or handle recurrence
        if (reminder.isRecurring) {
          // Calculate next occurrence (simplified)
          const nextDate = new Date(reminder.reminderDate);
          switch (reminder.recurrenceType) {
            case 'daily':
              nextDate.setDate(nextDate.getDate() + 1);
              break;
            case 'weekly':
              nextDate.setDate(nextDate.getDate() + 7);
              break;
            case 'monthly':
              nextDate.setMonth(nextDate.getMonth() + 1);
              break;
          }
          reminders[index].reminderDate = nextDate.toISOString().split('T')[0];
        } else {
          reminders[index].isSent = true;
        }
        updated = true;
      }
    }
  });

  if (updated) {
    writeData(REMINDERS_FILE, reminders);
  }
}

module.exports = { scheduleReminders };