# Bistro 360 - Order Management System 🍽️

Hello! 👋 I'm a 2nd-year B.Tech Information Technology student. This is my full-stack Restaurant POS and Order Management System, designed to streamline and manage cafe/bistro operations from taking orders to printing bills.

## 📌 Topic & Problem Statement
**Topic:** Full-Stack Restaurant Management & Automated Menu Digitization  
**Problem Statement:** Small restaurants and cafes struggle with managing physical menus and tracking orders efficiently. The main challenges are:
1. Manually entering a huge physical menu into a POS system is incredibly time-consuming.
2. Tracking which table ordered what, and the current status of that order (Preparing -> Served -> Paid) gets chaotic during rush hours.
3. Generating automated bills with GST and allowing PDF downloads for customers.

This project solves this by providing a unified digital dashboard for staff, and it even uses **Optical Character Recognition (OCR) AI** to automatically scan a photo of a menu and extract the items and prices instantly!

## 💡 Key Features
- **OCR Menu Import:** Upload an image of a physical menu, a PDF, or an Excel sheet, and the backend uses Tesseract.js (OCR) to automatically read and add the items to your digital database!
- **Real-Time Order Tracking:** Move orders through "Preparing", "Served", and "Completed" stages seamlessly.
- **Dynamic Billing:** Automatically calculates 5% GST and Subtotals. Generates a beautiful digital receipt that can be downloaded as a PDF.
- **Admin Dashboard:** Track daily revenue, GST collected, and total completed orders at a glance. Includes Light/Dark mode toggling.

## 🛠️ Tech Stack & Architecture

### 1. Frontend (User Interface)
- **Technologies:** HTML5, CSS3, Vanilla JavaScript (ES6+).
- **Why I used them:** I wanted a lightning-fast, single-page application (SPA) feel without the heavy bundle size of React/Angular. Vanilla JS DOM manipulation handles the state of the shopping cart and order boards perfectly, styled with modern CSS Grid/Flexbox and a sleek Dark Theme.

### 2. Backend (Server & API)
- **Technologies:** Node.js, Express.js.
- **Why I used them:** Node.js is perfect for handling asynchronous I/O operations, which is crucial for processing heavy image files for OCR scanning. Express makes setting up RESTful API endpoints for the menu and orders extremely clean. Includes `multer` for file uploads and `sharp` for image optimization.

### 3. Database
- **Technologies:** SQLite (`better-sqlite3`).
- **Why I used them:** SQLite is a fast, lightweight, serverless SQL database. It is incredibly easy to set up and perfect for a local POS system that needs reliable transactional storage without requiring a massive distributed cloud database.

## 🚀 Complete Walkthrough & How to Run

### Prerequisites
- Node.js (v16+) installed on your system.

### Setup Instructions
1. **Clone the repository** and open the project folder in your terminal.
2. **Navigate to the backend folder & Install Dependencies:**
   ```powershell
   cd backend
   npm install
   ```
3. **Run the Backend Server:**
   ```powershell
   npm start
   ```
   The server will start on `http://localhost:5000` and automatically create the SQLite database (`restaurant.db`).
4. **Open the App:**
   Simply open `frontend/index.html` in your web browser, or use the "Live Server" extension in VS Code.



---
*Developed as part of my B.Tech IT sophomore year curriculum to showcase full-stack development and AI integration.*
