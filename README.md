# 📚 Librarium - Library Management System

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![React](https://img.shields.io/badge/React-19-blue)
![Node.js](https://img.shields.io/badge/Node.js-Express-green)
![MySQL](https://img.shields.io/badge/Database-MySQL-orange)

A modern Full Stack Library Management System built using the **MERN-inspired stack (React + Node.js + Express + MySQL)**. Librarium helps libraries efficiently manage books, members, borrowings, and reports through an intuitive and responsive dashboard.

---

## 🚀 Features

### 📖 Authentication
- Secure Admin Login
- JWT Authentication
- Protected Routes

### 📚 Books Management
- Add New Books
- Edit Book Details
- Delete Books
- Upload Book Cover Images
- Search Books
- Track Available Copies

### 👥 Members Management
- Add Members
- Edit Member Details
- Delete Members
- Membership Types
- Search Members

### 🔄 Borrowing System
- Issue Books
- Return Books
- Automatic Available Book Update
- Borrowing History
- Due Date Management
- Borrowing Status Tracking

### 📊 Dashboard
- Total Books
- Total Members
- Issued Books
- Overdue Books
- Recent Books
- Recent Members
- Recent Borrowings

### 📄 Reports
- Books Report
- Members Report
- Borrowings Report
- Export PDF
- Export Excel

### 🎨 UI Features
- Dark Theme
- Responsive Design
- SweetAlert2 Confirmations
- Toast Notifications
- Image Upload
- Modern Dashboard

---

# 🛠 Tech Stack

## Frontend
- React.js
- React Router DOM
- Axios
- Tailwind CSS
- React Toastify
- SweetAlert2

## Backend
- Node.js
- Express.js
- JWT Authentication
- Multer
- MySQL2

## Database
- MySQL

## Report Generation
- jsPDF
- jsPDF AutoTable
- XLSX
- FileSaver

---

# 📂 Project Structure

```
Librarium/
│
├── client/
│   ├── src/
│   │   ├── components/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── assets/
│   │   └── App.jsx
│   │
│   └── package.json
│
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── uploads/
│   │   └── db.js
│   │
│   └── server.js
│
└── README.md
```

---

# ⚙ Installation

## Clone Repository

```bash
git clone https://github.com/yourusername/librarium.git
```

```
cd librarium
```

---

## Install Backend

```
cd server
npm install
```

---

## Install Frontend

```
cd ../client
npm install
```

---

## Environment Variables

Create a `.env` file inside the **server** folder.

```
PORT=5000

DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=librarium

JWT_SECRET=your_secret_key
```

---

# ▶ Running the Project

## Backend

```
cd server
npm run dev
```

Backend runs on:

```
http://localhost:5000
```

---

## Frontend

```
cd client
npm run dev
```

Frontend runs on:

```
http://localhost:5173
```

---

# 📸 Screenshots

## Dashboard

(Add Screenshot Here)

---

## Books Module

(Add Screenshot Here)

---

## Members Module

(Add Screenshot Here)

---

## Borrowings Module

(Add Screenshot Here)

---

## Reports Module

(Add Screenshot Here)

---

# 🗄 Database Tables

- users
- books
- members
- borrowings

---

# 📌 API Endpoints

## Authentication

```
POST /api/auth/login
```

---

## Books

```
GET    /api/books
POST   /api/books
PUT    /api/books/:id
DELETE /api/books/:id
```

---

## Members

```
GET    /api/members
POST   /api/members
PUT    /api/members/:id
DELETE /api/members/:id
```

---

## Borrowings

```
GET    /api/borrowings
POST   /api/borrowings/issue
PUT    /api/borrowings/return/:id
```

---

## Reports

```
GET /api/reports/books
GET /api/reports/members
GET /api/reports/borrowings
```

---

# 💡 Future Improvements

- QR Code for Books
- Barcode Scanner
- Email Notifications
- Fine Calculation
- Role Based Authentication
- AI Book Recommendation
- Book Reservation System
- Online Catalog
- Analytics Dashboard
- Multi-Library Support

---

# 🤝 Contributing

Contributions are welcome.

1. Fork the project
2. Create your feature branch

```
git checkout -b feature/NewFeature
```

3. Commit changes

```
git commit -m "Added new feature"
```

4. Push

```
git push origin feature/NewFeature
```

5. Open a Pull Request

---

# 📜 License

This project is licensed under the MIT License.

---

# 👨‍💻 Developer

**Chinmoy Kalita**

- 🌐 GitHub: https://github.com/chinmoykk3
- 📧 Email: your-chinmoykk3@gmail.com
- 📍 Assam, India

---

## ⭐ Support

If you found this project helpful, please consider giving it a ⭐ on GitHub.

It motivates me to build more open-source projects.

---

### ❤️ Thank you for visiting Librarium!
