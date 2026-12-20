# DriftChat

A complete folder for your random 1-on-1 stranger text chat website.

## Files Included
- `index.html` — Frontend UI (dark-mode, interest tags, typing indicator, report button). Works standalone in demo mode OR connects automatically to `server.js` for real strangers.
- `server.js` — Node.js + Express + Socket.IO matchmaking and live chat server.
- `package.json` — Dependencies list (`express` and `socket.io`).

## 1. Quick Test (Demo Mode Only)
Double-click `index.html` (or open it in Chrome). It will run immediately in local demo mode.

## 2. Run Live Locally (Real Chat Between Tabs/Devices)
1. Install Node.js if you don't have it.
2. Open a terminal inside the `driftchat` folder and run:
   ```bash
   npm install
   npm start
   ```
3. Open `http://localhost:3000` in two browser tabs and click **Start Chatting** in both.

## 3. Put It Online
- **Frontend only (Demo mode):** Drag and drop the `driftchat` folder onto [Netlify Drop](https://app.netlify.com/drop).
- **Live real-time chat (Strangers online):** Push this folder to GitHub and deploy it as a **Web Service** on **Render** or **Railway** with build command `npm install` and start command `npm start`.
