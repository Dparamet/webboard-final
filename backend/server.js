const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const app = express();
app.use(express.json());
app.use(cors());
app.use(helmet());

// Basic rate limiting (5 requests per second by IP)
app.use(rateLimit({ windowMs: 1000, max: 5 }));

const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-key';

const dbFile = path.join(__dirname, 'database.db');
const db = new sqlite3.Database(dbFile, (err) => {
    if (err) console.error(err.message);
    else console.log('Connected to the SQLite database.');
});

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
    // reports table: user can report a post to admin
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
});

// --- MIDDLEWARE ---
function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (token == null) return res.sendStatus(401);

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.sendStatus(403);
        req.user = user;
        next();
    });
}

function authenticateAdmin(req, res, next) {
    const user = req.user;
    if (user && user.role === 'admin') {
        next();
    } else {
        res.status(403).json({ message: "Forbidden: Admins only" });
    }
}


// --- API FOR AUTH ---
app.post('/api/register', async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ message: 'Username and password are required' });
    
    const hashedPassword = await bcrypt.hash(password, 10);
    const role = (username === 'admin') ? 'admin' : 'user';

    const sql = 'INSERT INTO users (username, password, role) VALUES (?, ?, ?)';
    db.run(sql, [username, hashedPassword, role], function(err) {
        if (err) return res.status(400).json({ message: 'Username already exists' });
        res.status(201).json({ message: 'User created successfully', userId: this.lastID });
    });
});

app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    const sql = 'SELECT * FROM users WHERE username = ?';
    db.get(sql, [username], async (err, user) => {
        if (err || !user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }
        const token = jwt.sign({ id: user.id, username: user.username, role: user.role }, JWT_SECRET, { expiresIn: '1h' });
        res.json({ message: 'Login successful', token });
    });
});

    // --- API FOR REPORTS ---
    // User reports a post
    app.post('/api/posts/:id/report', authenticateToken, (req, res) => {
        const postId = req.params.id;
        const userId = req.user.id;
        const { reason } = req.body;
        if (!reason) return res.status(400).json({ message: 'Reason is required' });
        const sql = 'INSERT INTO reports (post_id, user_id, reason) VALUES (?, ?, ?)';
        db.run(sql, [postId, userId, reason], function(err) {
            if (err) return res.status(500).json({ message: 'Error creating report' });
            res.status(201).json({ message: 'Report submitted', reportId: this.lastID });
        });
    });

    // Admin: list reports
    app.get('/api/admin/reports', authenticateToken, authenticateAdmin, (req, res) => {
        const sql = `SELECT r.id, r.post_id, r.user_id, r.reason, r.status, r.timestamp, p.title AS post_title, u.username AS reporter FROM reports r LEFT JOIN posts p ON r.post_id = p.id LEFT JOIN users u ON r.user_id = u.id ORDER BY r.timestamp DESC`;
        db.all(sql, [], (err, rows) => {
            if (err) return res.status(500).json({ message: 'Database error' });
            res.json(rows);
        });
    });

    // Admin: update report status
    app.put('/api/admin/reports/:id', authenticateToken, authenticateAdmin, (req, res) => {
        const reportId = req.params.id;
        const { status } = req.body;
        if (!['open', 'closed'].includes(status)) return res.status(400).json({ message: 'Invalid status' });
        const sql = 'UPDATE reports SET status = ? WHERE id = ?';
        db.run(sql, [status, reportId], function(err) {
            if (err) return res.status(500).json({ message: 'Database error' });
            res.json({ message: 'Report updated' });
        });
    });

// --- API FOR POSTS ---
app.get('/api/posts', (req, res) => {
    const sql = `SELECT posts.id, posts.title, posts.content, posts.user_id, users.username, posts.timestamp FROM posts JOIN users ON posts.user_id = users.id ORDER BY posts.timestamp DESC`;
    db.all(sql, [], (err, rows) => {
        if (err) return res.status(500).json({ message: 'Error fetching posts' });
        res.json(rows);
    });
});

app.post('/api/posts', authenticateToken, (req, res) => {
    const { title, content } = req.body;
    const userId = req.user.id;
    if (!title || !content) return res.status(400).json({ message: 'Title and content are required' });
    const sql = 'INSERT INTO posts (title, content, user_id) VALUES (?, ?, ?)';
    db.run(sql, [title, content, userId], function(err) {
        if (err) return res.status(500).json({ message: 'Error creating post' });
        res.status(201).json({ message: 'Post created successfully', postId: this.lastID });
    });
});

app.get('/api/posts/:id', (req, res) => {
    const postId = req.params.id;
    const sql = `SELECT posts.id, posts.title, posts.content, users.username, posts.timestamp FROM posts JOIN users ON posts.user_id = users.id WHERE posts.id = ?`;
    db.get(sql, [postId], (err, row) => {
        if (err) return res.status(500).json({ message: 'Error fetching post' });
        if (!row) return res.status(404).json({ message: 'Post not found' });
        res.json(row);
    });
});

app.delete('/api/posts/:id', authenticateToken, (req, res) => {
    const postId = req.params.id;
    const userId = req.user.id;
    const findSql = 'SELECT user_id FROM posts WHERE id = ?';
    db.get(findSql, [postId], (err, post) => {
        if (err) return res.status(500).json({ message: "Database error" });
        if (!post) return res.status(404).json({ message: "Post not found" });
        if (post.user_id !== userId && req.user.role !== 'admin') {
             return res.status(403).json({ message: "Forbidden: You are not the owner or an admin" });
        }
        const deleteSql = 'DELETE FROM posts WHERE id = ?';
        db.run(deleteSql, [postId], function(err) {
            if (err) return res.status(500).json({ message: "Error deleting post" });
            res.json({ message: 'Post deleted successfully' });
        });
    });
});

app.put('/api/posts/:id', authenticateToken, (req, res) => {
    const postId = req.params.id;
    const userId = req.user.id;
    const { title, content } = req.body;
    const findSql = 'SELECT user_id FROM posts WHERE id = ?';
    db.get(findSql, [postId], (err, post) => {
        if (err) return res.status(500).json({ message: "Database error" });
        if (!post) return res.status(404).json({ message: "Post not found" });
        if (post.user_id !== userId) return res.status(403).json({ message: "Forbidden: You are not the owner of this post" });
        const updateSql = 'UPDATE posts SET title = ?, content = ? WHERE id = ?';
        db.run(updateSql, [title, content, postId], function(err) {
            if (err) return res.status(500).json({ message: "Error updating post" });
            res.json({ message: 'Post updated successfully' });
        });
    });
});


// --- API FOR COMMENTS ---
app.get('/api/posts/:id/comments', (req, res) => {
    const postId = req.params.id;
    const sql = `SELECT c.id, c.content, u.username, c.timestamp, c.user_id FROM comments c JOIN users u ON c.user_id = u.id WHERE c.post_id = ? ORDER BY c.timestamp ASC`;
    db.all(sql, [postId], (err, rows) => {
        if (err) return res.status(500).json({ message: 'Error fetching comments' });
        res.json(rows);
    });
});

app.post('/api/posts/:id/comments', authenticateToken, (req, res) => {
    const postId = req.params.id;
    const userId = req.user.id;
    const { content } = req.body;
    if (!content) return res.status(400).json({ message: 'Comment content cannot be empty' });
    const sql = 'INSERT INTO comments (content, post_id, user_id) VALUES (?, ?, ?)';
    db.run(sql, [content, postId, userId], function(err) {
        if (err) return res.status(500).json({ message: 'Error creating comment' });
        res.status(201).json({ message: 'Comment created successfully', commentId: this.lastID });
    });
});

app.delete('/api/comments/:id', authenticateToken, (req, res) => {
    const commentId = req.params.id;
    const userId = req.user.id;
    const findSql = 'SELECT user_id FROM comments WHERE id = ?';
    db.get(findSql, [commentId], (err, comment) => {
        if (err || !comment) return res.status(404).json({ message: "Comment not found" });
        if (comment.user_id !== userId && req.user.role !== 'admin') {
            return res.status(403).json({ message: "Forbidden: You are not the owner or an admin" });
        }
        const deleteSql = 'DELETE FROM comments WHERE id = ?';
        db.run(deleteSql, [commentId], function(err) {
            if (err) return res.status(500).json({ message: "Error deleting comment" });
            res.json({ message: 'Comment deleted successfully' });
        });
    });
});

app.put('/api/comments/:id', authenticateToken, (req, res) => {
    const commentId = req.params.id;
    const userId = req.user.id;
    const { content } = req.body;
    const findSql = 'SELECT user_id FROM comments WHERE id = ?';
    db.get(findSql, [commentId], (err, comment) => {
        if (err || !comment) return res.status(404).json({ message: "Comment not found" });
        if (comment.user_id !== userId) {
            return res.status(403).json({ message: "Forbidden: You are not the owner of this comment" });
        }
        const updateSql = 'UPDATE comments SET content = ? WHERE id = ?';
        db.run(updateSql, [content, commentId], function(err) {
            if (err) return res.status(500).json({ message: "Error updating comment" });
            res.json({ message: 'Comment updated successfully' });
        });
    });
});

// --- API FOR SEARCH ---
app.get('/api/search', (req, res) => {
    const query = req.query.q;
    if (!query) return res.status(400).json({ message: "Search query is required" });
    const searchTerm = `%${query}%`;
    const sql = `SELECT posts.id, posts.title, posts.content, posts.user_id, users.username, posts.timestamp FROM posts JOIN users ON posts.user_id = users.id WHERE posts.title LIKE ? OR posts.content LIKE ? ORDER BY posts.timestamp DESC`;
    db.all(sql, [searchTerm, searchTerm], (err, rows) => {
        if (err) return res.status(500).json({ message: "Error searching posts" });
        res.json(rows);
    });
});

// --- API FOR PROFILES ---
app.get('/api/profile/:username', (req, res) => {
    const username = req.params.username;
    const userSql = 'SELECT id, username, bio FROM users WHERE username = ?';
    db.get(userSql, [username], (err, user) => {
        if (err || !user) return res.status(404).json({ message: "User not found" });
        const postsSql = `SELECT posts.id, posts.title, posts.content, posts.user_id, users.username, posts.timestamp FROM posts JOIN users ON posts.user_id = users.id WHERE posts.user_id = ? ORDER BY posts.timestamp DESC`;
        db.all(postsSql, [user.id], (err, posts) => {
            if (err) return res.status(500).json({ message: "Error fetching user posts" });
            res.json({ user, posts });
        });
    });
});

app.put('/api/profile/me', authenticateToken, (req, res) => {
    const userId = req.user.id;
    const { bio } = req.body;
    const sql = 'UPDATE users SET bio = ? WHERE id = ?';
    db.run(sql, [bio, userId], function(err) {
        if (err) return res.status(500).json({ message: "Error updating bio" });
        res.json({ message: 'Profile updated successfully' });
    });
});

// --- API FOR ADMIN ---
app.get('/api/admin/users', authenticateToken, authenticateAdmin, (req, res) => {
    const sql = 'SELECT id, username, role, bio FROM users';
    db.all(sql, [], (err, users) => {
        if (err) return res.status(500).json({ message: 'Database error' });
        res.json(users);
    });
});

app.delete('/api/admin/users/:id', authenticateToken, authenticateAdmin, (req, res) => {
    const userIdToDelete = req.params.id;
    if (req.user.id == userIdToDelete) {
        return res.status(400).json({ message: "Admin cannot delete themselves." });
    }
    const sql = 'DELETE FROM users WHERE id = ?';
    db.run(sql, [userIdToDelete], function(err) {
        if (err) return res.status(500).json({ message: "Database error" });
        res.json({ message: 'User and all their content deleted successfully' });
    });
});


const PORT = 3000;
app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});