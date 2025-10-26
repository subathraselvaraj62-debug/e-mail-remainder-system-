const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');
const cron = require('node-cron');
const { sendReminderEmail } = require('./utils/emailService');
const { scheduleReminders } = require('./utils/scheduler');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = 'your-secret-key';

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// Data storage files
const USERS_FILE = './data/users.json';
const REMINDERS_FILE = './data/reminders.json';
const PREFERENCES_FILE = './data/preferences.json';

// Initialize data files
function initializeDataFiles() {
  const dataDir = './data';
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir);
  }

  const files = {
    [USERS_FILE]: [],
    [REMINDERS_FILE]: [],
    [PREFERENCES_FILE]: []
  };

  Object.entries(files).forEach(([file, defaultData]) => {
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, JSON.stringify(defaultData, null, 2));
    }
  });
}

// Read data from JSON files
function readData(file) {
  try {
    const data = fs.readFileSync(file, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    return [];
  }
}

// Write data to JSON files
function writeData(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

// Authentication middleware
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid token' });
    }
    req.user = user;
    next();
  });
}

// Routes

// Serve pages
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/login', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.get('/register', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'register.html'));
});

app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

// API Routes

// User Registration
app.post('/api/register', async (req, res) => {
  try {
    const { name, email, password, phone } = req.body;

    // Validation
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }

    const users = readData(USERS_FILE);
    
    // Check if user already exists
    if (users.find(user => user.email === email)) {
      return res.status(400).json({ error: 'User already exists' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create new user
    const newUser = {
      id: Date.now().toString(),
      name,
      email,
      password: hashedPassword,
      phone: phone || '',
      createdAt: new Date().toISOString()
    };

    users.push(newUser);
    writeData(USERS_FILE, users);

    // Create default preferences
    const preferences = readData(PREFERENCES_FILE);
    preferences.push({
      userId: newUser.id,
      emailNotifications: true,
      reminderTime: '09:00',
      timezone: 'UTC+5:30',
      dailySummary: false
    });
    writeData(PREFERENCES_FILE, preferences);

    res.status(201).json({ message: 'User registered successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// User Login
app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    const users = readData(USERS_FILE);
    const user = users.find(u => u.email === email);

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { userId: user.id, email: user.email },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email
      }
    });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create Reminder
app.post('/api/reminders', authenticateToken, (req, res) => {
  try {
    const { title, description, reminderDate, reminderTime, isRecurring, recurrenceType } = req.body;
    const userId = req.user.userId;

    if (!title || !reminderDate || !reminderTime) {
      return res.status(400).json({ error: 'Title, date, and time are required' });
    }

    const reminders = readData(REMINDERS_FILE);
    
    const newReminder = {
      id: Date.now().toString(),
      userId,
      title,
      description: description || '',
      reminderDate,
      reminderTime,
      isRecurring: isRecurring || false,
      recurrenceType: recurrenceType || 'none',
      isSent: false,
      createdAt: new Date().toISOString()
    };

    reminders.push(newReminder);
    writeData(REMINDERS_FILE, reminders);

    res.status(201).json({ message: 'Reminder created successfully', reminder: newReminder });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get User's Reminders
app.get('/api/reminders', authenticateToken, (req, res) => {
  try {
    const userId = req.user.userId;
    const reminders = readData(REMINDERS_FILE);
    const userReminders = reminders.filter(reminder => reminder.userId === userId);
    
    res.json(userReminders);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update Reminder
app.put('/api/reminders/:id', authenticateToken, (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;
    const userId = req.user.userId;

    const reminders = readData(REMINDERS_FILE);
    const reminderIndex = reminders.findIndex(r => r.id === id && r.userId === userId);

    if (reminderIndex === -1) {
      return res.status(404).json({ error: 'Reminder not found' });
    }

    reminders[reminderIndex] = { ...reminders[reminderIndex], ...updates };
    writeData(REMINDERS_FILE, reminders);

    res.json({ message: 'Reminder updated successfully', reminder: reminders[reminderIndex] });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete Reminder
app.delete('/api/reminders/:id', authenticateToken, (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.userId;

    const reminders = readData(REMINDERS_FILE);
    const filteredReminders = reminders.filter(r => !(r.id === id && r.userId === userId));

    if (filteredReminders.length === reminders.length) {
      return res.status(404).json({ error: 'Reminder not found' });
    }

    writeData(REMINDERS_FILE, filteredReminders);
    res.json({ message: 'Reminder deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get User Preferences
app.get('/api/preferences', authenticateToken, (req, res) => {
  try {
    const userId = req.user.userId;
    const preferences = readData(PREFERENCES_FILE);
    const userPreferences = preferences.find(pref => pref.userId === userId) || {};
    
    res.json(userPreferences);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update User Preferences
app.put('/api/preferences', authenticateToken, (req, res) => {
  try {
    const userId = req.user.userId;
    const updates = req.body;

    const preferences = readData(PREFERENCES_FILE);
    const prefIndex = preferences.findIndex(pref => pref.userId === userId);

    if (prefIndex === -1) {
      preferences.push({ userId, ...updates });
    } else {
      preferences[prefIndex] = { ...preferences[prefIndex], ...updates };
    }

    writeData(PREFERENCES_FILE, preferences);
    res.json({ message: 'Preferences updated successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Schedule email reminders every minute
cron.schedule('* * * * *', () => {
  scheduleReminders();
});

// Initialize and start server
initializeDataFiles();
app.listen(PORT, () => {
  console.log(`Email Reminder System running on http://localhost:${PORT}`);
});