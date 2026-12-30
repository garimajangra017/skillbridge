# 🚀 SkillBridge – Connect, Collaborate & Grow Together

SkillBridge is a student-focused collaboration and networking platform designed to connect students, developers, and aspiring professionals in one place.

It provides an interactive environment where students can showcase their skills, share projects, discover talented individuals, build connections, and collaborate on innovative ideas.

## ✨ What You Can Do

- **Create an Account:** Register and securely log in to your SkillBridge account.
- **Personalize Your Profile:** Add your profile picture, bio, education details, skills, GitHub, and LinkedIn links.
- **Explore Students:** Discover and search for other students based on their profiles and skills.
- **Build Connections:** Follow other users and manage follow requests.
- **Real-Time Messaging:** Connect and communicate with other students.
- **Showcase Projects:** Create, edit, and delete projects with GitHub and live demo links.
- **Project Interaction:** Like, comment on, and bookmark projects.
- **Share Stories:** Share updates and stories that automatically expire after 24 hours.
- **Notifications:** Stay updated about activities and interactions.
- **Account Security:** Manage your account and access password recovery options.
- **Privacy Controls:** Manage profile visibility and connection requests.

## 🛠️ Technologies Used

- **Frontend:** React.js, JavaScript, HTML, CSS
- **Backend:** Node.js, Express.js
- **Database:** MongoDB
- **Authentication:** JWT-based authentication
- **Deployment:** Vercel (Frontend), Render (Backend)
- **Version Control:** Git and GitHub

## 🌐 Live Website

Visit SkillBridge:

https://skillbridge-garima.vercel.app/

## 📂 Project Structure

```text
skillbridge/
│
├── client/
│   ├── public/
│   └── src/
│       ├── components/
│       ├── pages/
│       ├── context/
│       ├── services/
│       ├── App.jsx
│       └── main.jsx
│
├── server/
│   ├── controllers/
│   ├── models/
│   ├── routes/
│   ├── middleware/
│   ├── config/
│   └── server.js
│
└── README.md
```

*Note: Adjust the folder structure above to match the actual repository.*

## 💻 Run Locally

### 1. Clone the repository

```bash
git clone https://github.com/garimajangra017/skillbridge.git
```

### 2. Open the project folder

```bash
cd skillbridge
```

### 3. Install frontend dependencies

```bash
cd client
npm install
```

### 4. Install backend dependencies

Open another terminal:

```bash
cd skillbridge/server
npm install
```

### 5. Configure environment variables

Create a `.env` file inside the `server` folder and configure your MongoDB connection and authentication settings.

```env
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_secret_key
CLIENT_URL=http://localhost:5173
PORT=5000
```

Use the actual variable names expected by your backend code.

### 6. Start the backend

```bash
cd server
npm run dev
```

### 7. Start the frontend

```bash
cd client
npm run dev
```

Open the local URL displayed in your terminal, usually:

http://localhost:5173

## 🚀 Deployment

SkillBridge uses:

- **Frontend:** Vercel
- **Backend:** Render
- **Database:** MongoDB Atlas

The frontend communicates with the deployed backend through the configured API URL.

## 🔮 Future Enhancements

- Advanced student recommendations
- Improved real-time collaboration
- More profile customization options
- Enhanced project discovery
- Better networking and community features

## 👩‍💻 Author

**Garima Jangra**

GitHub: https://github.com/garimajangra017

---

⭐ If you like SkillBridge, don't forget to star the repository!

**SkillBridge – Connect, Collaborate & Grow Together.**
