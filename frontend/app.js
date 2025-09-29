// frontend/app.js (Latest Complete Version)

const API_URL = 'http://localhost:3000/api';

document.addEventListener('DOMContentLoaded', () => {
    if (document.location.pathname.includes('login.html') || document.location.pathname.includes('register.html')) {
        setupLoginPage();
    } else if (document.location.pathname.includes('post.html')) {
        setupPostDetailPage();
    } else if (document.location.pathname.includes('profile.html')) {
        setupProfilePage();
    } else if (document.location.pathname.includes('admin.html')) {
        setupAdminPage();
    } else {
        setupIndexPage();
    }
});

// --- LOGIC FOR LOGIN PAGE ---
function setupLoginPage() {
    document.getElementById('login-btn').addEventListener('click', handleLogin);
    document.getElementById('register-btn').addEventListener('click', handleRegister);
}

async function handleLogin() {
    const username = document.getElementById('login-username').value;
    const password = document.getElementById('login-password').value;
    const res = await fetch(`${API_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (res.ok) {
        localStorage.setItem('token', data.token);
        window.location.href = 'index.html';
    } else {
        document.getElementById('message').innerText = data.message;
    }
}

async function handleRegister() {
    const username = document.getElementById('register-username').value;
    const password = document.getElementById('register-password').value;
    const res = await fetch(`${API_URL}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    document.getElementById('message').innerText = data.message;
}

// --- LOGIC FOR MAIN PAGE ---
function setupIndexPage() {
    const token = localStorage.getItem('token');
    if (!token) {
        window.location.href = 'login.html';
        return;
    }

    const decodedToken = JSON.parse(atob(token.split('.')[1]));
    loadPosts(decodedToken.id);

    if (decodedToken.role === 'admin') {
        document.getElementById('admin-panel-btn').style.display = 'inline-block';
    }

    document.getElementById('logout-btn').addEventListener('click', () => {
        localStorage.removeItem('token');
        window.location.href = 'login.html';
    });
    document.getElementById('submit-post-btn').addEventListener('click', createPost);
    document.getElementById('search-btn').addEventListener('click', () => handleSearch(decodedToken.id));
    document.getElementById('search-input').addEventListener('keyup', (event) => {
        if (event.key === 'Enter') handleSearch(decodedToken.id);
    });
}

async function loadPosts(currentUserId) {
    const res = await fetch(`${API_URL}/posts`);
    const posts = await res.json();
    const container = document.getElementById('posts-container');
    displayPosts(posts, container, currentUserId);
}

async function createPost() {
    const title = document.getElementById('post-title').value;
    const content = document.getElementById('post-content').value;
    const token = localStorage.getItem('token');
    const res = await fetch(`${API_URL}/posts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ title, content })
    });
    if (res.ok) location.reload();
    else alert('Failed to create post.');
}

// --- LOGIC FOR POST DETAIL PAGE ---
function setupPostDetailPage() {
    const token = localStorage.getItem('token');
    const urlParams = new URLSearchParams(window.location.search);
    const postId = urlParams.get('id');
    if (!postId) return window.location.href = 'index.html';
    
    let currentUserId = null;
    if (token) {
        currentUserId = JSON.parse(atob(token.split('.')[1])).id;
    }
    
    fetchPostDetails(postId);
    loadComments(postId, currentUserId);
    document.getElementById('submit-comment-btn').addEventListener('click', () => handlePostComment(postId, currentUserId));
}

async function fetchPostDetails(postId) {
    const res = await fetch(`${API_URL}/posts/${postId}`);
    if (!res.ok) return document.getElementById('post-title').innerText = 'Post not found.';
    
    const post = await res.json();
    document.getElementById('post-title').innerText = post.title;
    document.getElementById('post-meta').innerHTML = `Posted by <a href="profile.html?user=${post.username}">${post.username}</a> on ${new Date(post.timestamp).toLocaleString()}`;
    document.getElementById('post-content').innerText = post.content;
}

// --- LOGIC FOR PROFILE PAGE ---
function setupProfilePage() {
    const username = new URLSearchParams(window.location.search).get('user');
    if (!username) return window.location.href = 'index.html';
    loadProfileData(username);
}

async function loadProfileData(username) {
    const res = await fetch(`${API_URL}/profile/${username}`);
    if (!res.ok) return document.getElementById('profile-username').innerText = "User not found";
    
    const data = await res.json();
    document.getElementById('profile-username').innerText = data.user.username;
    document.getElementById('profile-bio').innerText = data.user.bio || 'This user has no bio yet.';
    
    const token = localStorage.getItem('token');
    let currentUserId = null;
    if (token) currentUserId = JSON.parse(atob(token.split('.')[1])).id;
    
    const postsContainer = document.getElementById('user-posts-container');
    displayPosts(data.posts, postsContainer, currentUserId);

    if (data.user.id === currentUserId) {
        const editBioBtn = document.getElementById('edit-bio-btn');
        editBioBtn.style.display = 'inline-block';
        editBioBtn.addEventListener('click', handleUpdateBio);
    }
}

async function handleUpdateBio() {
    const currentBio = document.getElementById('profile-bio').innerText;
    const newBio = prompt("Enter your new bio:", currentBio.includes('no bio yet') ? '' : currentBio);
    if (newBio === null) return;
    const token = localStorage.getItem('token');
    const res = await fetch(`${API_URL}/profile/me`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ bio: newBio })
    });
    if (res.ok) location.reload();
    else alert("Failed to update bio.");
}

// --- LOGIC FOR ADMIN PAGE ---
function setupAdminPage() {
    const token = localStorage.getItem('token');
    if (!token) return window.location.href = 'login.html';

    const decodedToken = JSON.parse(atob(token.split('.')[1]));
    if (decodedToken.role !== 'admin') {
        alert("Access Denied");
        return window.location.href = 'index.html';
    }
    loadAllUsers();
    loadReports();
}

async function loadAllUsers() {
    const token = localStorage.getItem('token');
    const res = await fetch(`${API_URL}/admin/users`, {
        headers: { 'Authorization': `Bearer ${token}` }
    });
    if (!res.ok) return alert("Failed to load users.");

    const users = await res.json();
    const list = document.getElementById('users-list');
    list.innerHTML = '';
    for (const user of users) {
        const item = document.createElement('li');
        item.className = 'list-group-item d-flex justify-content-between align-items-center';
        item.innerHTML = `
            <div>
                <strong>${user.username}</strong>
                <span class="badge bg-secondary">${user.role}</span>
                <p class="mb-0 text-muted">${user.bio || ''}</p>
            </div>
            ${user.role !== 'admin' ? `<button class="btn btn-sm btn-danger" onclick="handleDeleteUser(${user.id})">Delete</button>` : ''}
        `;
        list.appendChild(item);
    }
}

// --- ADMIN ACTIONS ---
async function handleDeleteUser(userId) {
    if (!confirm('Are you sure you want to permanently delete this user and all their posts/comments?')) {
        return;
    }
    const token = localStorage.getItem('token');
    const res = await fetch(`${API_URL}/admin/users/${userId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
    });
    if (res.ok) {
        alert('User deleted successfully.');
        loadAllUsers();
    } else {
        const data = await res.json();
        alert(`Error: ${data.message}`);
    }
}

// New: load reports into admin page
async function loadReports() {
    const token = localStorage.getItem('token');
    const res = await fetch(`${API_URL}/admin/reports`, { headers: { 'Authorization': `Bearer ${token}` } });
    if (!res.ok) return document.getElementById('reports-list').innerHTML = '<li class="list-group-item">Failed to load reports.</li>';
    const reports = await res.json();
    const list = document.getElementById('reports-list');
    list.innerHTML = '';
    for (const r of reports) {
        const item = document.createElement('li');
        item.className = 'list-group-item';
        item.innerHTML = `
            <div>
                <strong>Post:</strong> <a href="post.html?id=${r.post_id}">${r.post_title || 'Unknown'}</a>
                <div><strong>Reporter:</strong> ${r.reporter || 'Unknown'} | <strong>Status:</strong> ${r.status}</div>
                <p class="mb-0">${r.reason}</p>
                <small class="text-muted">${new Date(r.timestamp).toLocaleString()}</small>
            </div>
            ${r.status === 'open' ? `<div class="mt-2"><button class="btn btn-sm btn-success" onclick="closeReport(${r.id})">Close</button></div>` : ''}
        `;
        list.appendChild(item);
    }
}

async function closeReport(reportId) {
    const token = localStorage.getItem('token');
    const res = await fetch(`${API_URL}/admin/reports/${reportId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ status: 'closed' })
    });
    if (res.ok) loadReports();
    else alert('Failed to update report.');
}

// --- SHARED AND UTILITY FUNCTIONS ---
function displayPosts(posts, container, currentUserId) {
    container.innerHTML = '';
    if (posts.length === 0) return container.innerHTML = '<p>No posts found.</p>';
    
    const currentUserRole = localStorage.getItem('token') ? JSON.parse(atob(localStorage.getItem('token').split('.')[1])).role : 'user';

    for (const post of posts) {
        const postElement = document.createElement('div');
        postElement.className = 'card mb-3';
        
        let buttons = '';
        const isOwner = post.user_id === currentUserId;
        const isAdmin = currentUserRole === 'admin';

        if (isOwner || isAdmin) {
            buttons = `<div class="mt-2">`;
            if (isOwner) {
                buttons += `<button class="btn btn-sm btn-warning me-2" onclick="handleEdit(${post.id})">Edit</button>`;
            }
            buttons += `<button class="btn btn-sm btn-danger" onclick="handleDelete(${post.id})">Delete</button>`;
            buttons += `</div>`;
        }

        // Add report button for authenticated users (not owner)
        const token = localStorage.getItem('token');
        if (token && !isOwner) {
            const reportBtn = `<button class="btn btn-sm btn-outline-danger ms-2" onclick="openReportPrompt(${post.id})">Report</button>`;
            if (!buttons) buttons = `<div class="mt-2">${reportBtn}</div>`;
            else buttons = buttons.replace('</div>', `${reportBtn}</div>`);
        }

        postElement.innerHTML = `
            <div class="card-body">
                <h5 class="card-title"><a href="post.html?id=${post.id}">${post.title}</a></h5>
                <p class="card-text">${post.content.substring(0, 100)}...</p>
                <p class="card-subtitle text-muted">by <a href="profile.html?user=${post.username}">${post.username}</a> on ${new Date(post.timestamp).toLocaleString()}</p>
                ${buttons}
            </div>
        `;
        container.appendChild(postElement);
    }
}

// New: open a prompt to report a post
function openReportPrompt(postId) {
    const reason = prompt('Please provide a reason for reporting this post:');
    if (reason === null || reason.trim() === '') return alert('Report cancelled or empty reason.');
    submitReport(postId, reason.trim());
}

async function submitReport(postId, reason) {
    const token = localStorage.getItem('token');
    if (!token) return alert('You must be logged in to report.');
    const res = await fetch(`${API_URL}/posts/${postId}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ reason })
    });
    if (res.ok) alert('Report submitted. Admin will review it.');
    else alert('Failed to submit report.');
}

async function loadComments(postId, currentUserId) {
    const res = await fetch(`${API_URL}/posts/${postId}/comments`);
    const comments = await res.json();
    const container = document.getElementById('comments-container');
    container.innerHTML = '';
    if (comments.length === 0) return container.innerHTML = '<p>No comments yet.</p>';
    
    for (const comment of comments) {
        const commentElement = document.createElement('div');
        commentElement.className = 'card card-body bg-light mb-2';
        
        let buttons = '';
        if (comment.user_id === currentUserId) {
            buttons = `
                <div class="mt-1">
                    <button class="btn btn-sm btn-link p-0 me-2" onclick="handleEditComment(${comment.id}, ${postId})">Edit</button>
                    <button class="btn btn-sm btn-link p-0 text-danger" onclick="handleDeleteComment(${comment.id}, ${postId})">Delete</button>
                </div>
            `;
        }

        commentElement.innerHTML = `
            <p class="mb-0">${comment.content}</p>
            <small class="text-muted">by <a href="profile.html?user=${comment.username}">${comment.username}</a> on ${new Date(comment.timestamp).toLocaleString()}</small>
            ${buttons}
        `;
        container.appendChild(commentElement);
    }
}

async function handlePostComment(postId, currentUserId) {
    const content = document.getElementById('comment-content').value;
    if (!content) return alert('Comment cannot be empty!');
    const token = localStorage.getItem('token');
    if (!token) return alert('You must be logged in to comment.');

    const res = await fetch(`${API_URL}/posts/${postId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ content })
    });

    if (res.ok) {
        document.getElementById('comment-content').value = '';
        loadComments(postId, currentUserId);
    } else {
        alert('Failed to post comment.');
    }
}

async function handleEdit(postId) {
    const newTitle = prompt("Enter new title:", "");
    const newContent = prompt("Enter new content:", "");
    if (newTitle === null || newContent === null) return;
    const token = localStorage.getItem('token');
    const res = await fetch(`${API_URL}/posts/${postId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ title: newTitle, content: newContent })
    });
    if (res.ok) location.reload();
    else alert(`Error: ${(await res.json()).message}`);
}

async function handleDelete(postId) {
    if (!confirm('Are you sure you want to delete this post?')) return;
    const token = localStorage.getItem('token');
    const res = await fetch(`${API_URL}/posts/${postId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
    });
    if (res.ok) location.reload();
    else alert(`Error: ${(await res.json()).message}`);
}

async function handleSearch(currentUserId) {
    const query = document.getElementById('search-input').value;
    if (!query) return loadPosts(currentUserId);
    const res = await fetch(`${API_URL}/search?q=${encodeURIComponent(query)}`);
    const posts = await res.json();
    const container = document.getElementById('posts-container');
    displayPosts(posts, container, currentUserId);
}

// --- COMMENT ACTIONS ---
async function handleDeleteComment(commentId, postId) {
    if (!confirm('Are you sure you want to delete this comment?')) return;
    const token = localStorage.getItem('token');
    const res = await fetch(`${API_URL}/comments/${commentId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
    });
    if (res.ok) {
        const currentUserId = JSON.parse(atob(token.split('.')[1])).id;
        loadComments(postId, currentUserId);
    } else {
        const data = await res.json();
        alert(`Error: ${data.message}`);
    }
}

async function handleEditComment(commentId, postId) {
    const newContent = prompt("Enter new content for your comment:");
    if (newContent === null) return;
    const token = localStorage.getItem('token');
    const res = await fetch(`${API_URL}/comments/${commentId}`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ content: newContent })
    });
    if (res.ok) {
        const currentUserId = JSON.parse(atob(token.split('.')[1])).id;
        loadComments(postId, currentUserId);

    } else {
        const data = await res.json();
        alert(`Error: ${data.message}`);
    }
}