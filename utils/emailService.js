const nodemailer = require('nodemailer');

// Configure your email service here
const Transport = nodemailer.createTransport({
  service: 'gmail', // You can use other services
  auth: {
    user: 'your-email@gmail.com', // Your email
    pass: 'your-app-password' // Your app password
  }
});

async function sendReminderEmail(userEmail, reminder) {
  try {
    const mailOptions = {
      from: 'your-email@gmail.com',
      to: userEmail,
      subject: `Reminder: ${reminder.title}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #333;">Reminder Notification</h2>
          <div style="background: #f5f5f5; padding: 20px; border-radius: 5px;">
            <h3>${reminder.title}</h3>
            <p>${reminder.description || 'No description provided'}</p>
            <p><strong>Scheduled for:</strong> ${reminder.reminderDate} at ${reminder.reminderTime}</p>
          </div>
          <p style="color: #666; font-size: 12px; margin-top: 20px;">
            This is an automated reminder from Email Reminder System.
          </p>
        </div>
      `
    };

    await Transport.sendMail(mailOptions);
    console.log(`Reminder email sent to ${userEmail}`);
    return true;
  } catch (error) {
    console.error('Error sending email:', error);
    return false;
  }
}

module.exports = { sendReminderEmail };