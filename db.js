const fs = require("fs");
const config = require("./config");

const USERS_FILE = "./users.json";
const WITHDRAW_FILE = "./withdraws.json";
const SETTINGS_FILE = "./settings.json";

let botInstance = null;

function setBot(bot) {
  botInstance = bot;
}

function read(file, defaultData) {
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, JSON.stringify(defaultData, null, 2));
  }

  return JSON.parse(fs.readFileSync(file));
}

function write(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function formatUserData(user) {
  return `📌 USER DATA

👤 Name: ${user.name}
🔗 Username: @${user.username || "No username"}
🆔 Telegram ID: ${user.telegramId}

💰 Balance: ${user.balance} Points
👥 Total Referrals: ${user.totalReferrals}
🎁 Last Bonus Time: ${user.lastBonusTime}
📺 Daily Ads: ${user.dailyAds}
📅 Last Ad Date: ${user.lastAdDate}

🚫 Blocked: ${user.blocked ? "Yes" : "No"}
👤 Referred By: ${user.referredBy || "None"}
✅ Referral Reward Given: ${user.referralRewardGiven ? "Yes" : "No"}`;
}

async function syncUserToChannel(user) {
  if (!botInstance || !config.DATA_CHANNEL_ID) return;

  try {
    const text = formatUserData(user);

    if (user.dataMessageId) {
      await botInstance.telegram.editMessageText(
        config.DATA_CHANNEL_ID,
        user.dataMessageId,
        null,
        text
      );
    } else {
      const msg = await botInstance.telegram.sendMessage(
        config.DATA_CHANNEL_ID,
        text
      );

      const users = getUsers();
      const index = users.findIndex(u => u.telegramId == user.telegramId);

      if (index !== -1) {
        users[index].dataMessageId = msg.message_id;
        saveUsers(users);
      }
    }
  } catch (err) {
    console.log("Channel data sync error:", err.message);
  }
}

function getUsers() {
  return read(USERS_FILE, []);
}

function saveUsers(users) {
  write(USERS_FILE, users);
}

function getUser(id) {
  return getUsers().find(u => u.telegramId == id);
}

function createUser(data) {
  const users = getUsers();
  users.push(data);
  saveUsers(users);

  syncUserToChannel(data);

  return data;
}

function updateUser(user) {
  const users = getUsers();
  const index = users.findIndex(u => u.telegramId == user.telegramId);

  if (index !== -1) {
    users[index] = user;
    saveUsers(users);

    syncUserToChannel(user);
  }
}

function getWithdraws() {
  return read(WITHDRAW_FILE, []);
}

function saveWithdraws(data) {
  write(WITHDRAW_FILE, data);
}

function getSettings() {
  return read(SETTINGS_FILE, { botStatus: "on" });
}

function saveSettings(data) {
  write(SETTINGS_FILE, data);
}

async function deleteUser(id) {
  const users = getUsers();
  const user = users.find(u => u.telegramId == id);

  if (user && user.dataMessageId && botInstance && config.DATA_CHANNEL_ID) {
    try {
      await botInstance.telegram.deleteMessage(
        config.DATA_CHANNEL_ID,
        user.dataMessageId
      );
    } catch (err) {
      console.log("Channel message delete error:", err.message);
    }
  }

  const newUsers = users.filter(u => u.telegramId != id);
  saveUsers(newUsers);

  return true;
}


module.exports = {
  setBot,
  getUsers,
  saveUsers,
  getUser,
  createUser,
  updateUser,
  getWithdraws,
  saveWithdraws,
  getSettings,
  saveSettings,
  deleteUser
};