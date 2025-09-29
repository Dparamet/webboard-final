const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const path = require('path');

const dbFile = path.join(__dirname, 'database.db');
const db = new sqlite3.Database(dbFile, (err) => {
    if (err) console.error('Failed to open database:', err);
    else console.log('Using DB file:', dbFile);
});

function createTables(cb) {
    db.serialize(() => {
        db.run(`CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE,
            password TEXT,
            bio TEXT,
            role TEXT NOT NULL DEFAULT 'user'
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS posts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT,
            content TEXT,
            user_id INTEGER,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS comments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            content TEXT NOT NULL,
            post_id INTEGER,
            user_id INTEGER,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS reports (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            post_id INTEGER,
            user_id INTEGER,
            reason TEXT,
            status TEXT NOT NULL DEFAULT 'open',
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
        )`);

        // ensure all table creation statements have been queued
        if (cb) cb();
    });
}

// Seed an admin user if not exists. Use sync hash to avoid callback ordering issues.
function seedAdmin(cb) {
    const adminUser = process.env.ADMIN_USER || 'admin';
    const adminPass = process.env.ADMIN_PASS || 'adminpass';
    const hashed = bcrypt.hashSync(adminPass, 10);

    db.get('SELECT id FROM users WHERE username = ?', [adminUser], (err, row) => {
        if (err) {
            console.error('Error checking admin user:', err);
            if (cb) cb(err);
            return;
        }
        if (!row) {
            db.run('INSERT INTO users (username, password, role) VALUES (?, ?, ?)', [adminUser, hashed, 'admin'], function(err) {
                if (err) {
                    console.error('Failed to create admin user:', err);
                    if (cb) cb(err);
                    return;
                }
                console.log('Seeded admin user:', adminUser);
                if (cb) cb(null);
            });
        } else {
            console.log('Admin user already exists');
            if (cb) cb(null);
        }
    });
}

createTables(() => {
    seedAdmin((err) => {
        if (err) console.error('Seeding finished with errors');
        // close DB only after seeding/check complete
        db.close((cerr) => {
            if (cerr) console.error('Error closing DB:', cerr);
            else console.log('Database initialization complete and closed.');
        });
    });
});
