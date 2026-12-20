const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// Serve static files from the project folder
app.use(express.static(path.join(__dirname)));

let waitingQueue = []; // { id, interests }
const partners = new Map(); // socketId -> partnerSocketId

function broadcastOnlineCount() {
  io.emit("onlineCount", io.engine.clientsCount);
}

function removeFromQueue(socketId) {
  waitingQueue = waitingQueue.filter((u) => u.id !== socketId);
}

function disconnectPartner(socketId, notify = true) {
  const partnerId = partners.get(socketId);
  if (!partnerId) return;
  partners.delete(socketId);
  partners.delete(partnerId);
  if (notify) {
    io.to(partnerId).emit("partnerLeft");
  }
}

async function getCountryInfo(socket) {
  try {
    const rawIp =
      socket.handshake.headers["x-forwarded-for"]?.split(",")[0].trim() ||
      socket.handshake.address ||
      "";
    const ip = rawIp.replace("::ffff:", "");
    if (!ip || ip === "127.0.0.1" || ip === "::1") {
      return { country: "Unknown", code: "" };
    }
    const res = await fetch(`https://ipwho.is/${ip}`);
    const data = await res.json();
    if (data && data.success) {
      return {
        country: data.country || "Unknown",
        code: data.country_code || ""
      };
    }
  } catch (err) {
    // Fallback silently if lookup fails
  }
  return { country: "Unknown", code: "" };
}

io.on("connection", (socket) => {
  broadcastOnlineCount();

  // Detect approximate country only (IP is never shared with strangers)
  socket.data.country = { country: "Unknown", code: "" };
  getCountryInfo(socket).then((info) => {
    socket.data.country = info;
  });

  socket.on("findMatch", ({ interests = [] } = {}) => {
    disconnectPartner(socket.id, true);
    removeFromQueue(socket.id);

    const cleanInterests = Array.isArray(interests)
      ? interests.map((s) => String(s).trim().toLowerCase()).filter(Boolean).slice(0, 8)
      : [];

    // Try to match by shared interest first, otherwise pair with the oldest waiting user
    let matchIndex = -1;
    let commonInterests = [];

    if (cleanInterests.length > 0) {
      for (let i = 0; i < waitingQueue.length; i++) {
        const candidate = waitingQueue[i];
        const shared = candidate.interests.filter((t) => cleanInterests.includes(t));
        if (shared.length > 0) {
          matchIndex = i;
          commonInterests = shared;
          break;
        }
      }
    }

    if (matchIndex === -1 && waitingQueue.length > 0) {
      matchIndex = 0;
    }

    if (matchIndex !== -1) {
      const [match] = waitingQueue.splice(matchIndex, 1);
      partners.set(socket.id, match.id);
      partners.set(match.id, socket.id);

      const myCountry = socket.data.country || { country: "Unknown", code: "" };
      const matchSocket = io.sockets.sockets.get(match.id);
      const partnerCountry = matchSocket?.data?.country || { country: "Unknown", code: "" };

      io.to(socket.id).emit("matched", {
        commonInterests,
        partnerCountry: partnerCountry.country,
        partnerCode: partnerCountry.code,
        initiator: true
      });
      io.to(match.id).emit("matched", {
        commonInterests,
        partnerCountry: myCountry.country,
        partnerCode: myCountry.code,
        initiator: false
      });
    } else {
      waitingQueue.push({ id: socket.id, interests: cleanInterests });
      socket.emit("waiting");
    }
  });

  // Text Chat
  socket.on("message", ({ text } = {}) => {
    const partnerId = partners.get(socket.id);
    if (!partnerId || typeof text !== "string") return;
    const cleaned = text.trim().slice(0, 1000);
    if (!cleaned) return;
    io.to(partnerId).emit("message", { text: cleaned });
  });

  socket.on("typing", (isTyping) => {
    const partnerId = partners.get(socket.id);
    if (!partnerId) return;
    io.to(partnerId).emit("typing", Boolean(isTyping));
  });

  // WebRTC Video Signaling
  socket.on("webrtc-offer", (data) => {
    const partnerId = partners.get(socket.id);
    if (!partnerId) return;
    io.to(partnerId).emit("webrtc-offer", data);
  });

  socket.on("webrtc-answer", (data) => {
    const partnerId = partners.get(socket.id);
    if (!partnerId) return;
    io.to(partnerId).emit("webrtc-answer", data);
  });

  socket.on("webrtc-ice-candidate", (data) => {
    const partnerId = partners.get(socket.id);
    if (!partnerId) return;
    io.to(partnerId).emit("webrtc-ice-candidate", data);
  });

  socket.on("webrtc-end-call", () => {
    const partnerId = partners.get(socket.id);
    if (!partnerId) return;
    io.to(partnerId).emit("webrtc-end-call");
  });

  socket.on("leaveQueue", () => removeFromQueue(socket.id));

  socket.on("stopChat", () => {
    removeFromQueue(socket.id);
    disconnectPartner(socket.id, true);
  });

  socket.on("reportPartner", () => {
    const partnerId = partners.get(socket.id);
    if (partnerId) {
      console.log(`[REPORT] User ${socket.id} reported ${partnerId}`);
    }
    removeFromQueue(socket.id);
    disconnectPartner(socket.id, true);
  });

  socket.on("disconnect", () => {
    removeFromQueue(socket.id);
    disconnectPartner(socket.id, true);
    broadcastOnlineCount();
  });
});

server.listen(PORT, () => {
  console.log(`DriftChat server running at http://localhost:${PORT}`);
});
