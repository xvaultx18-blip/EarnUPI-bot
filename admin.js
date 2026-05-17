const { Markup } = require("telegraf");
const config = require("./config");
const db = require("./db");

const adminState = {};

function isAdmin(ctx) {
  return ctx.from.id === config.ADMIN_ID;
}

async function safeSend(ctx, userId, text) {
  try {
    return await ctx.telegram.sendMessage(userId, text);
  } catch (err) {
    if (err.response && err.response.error_code === 403) {
      console.log("User blocked the bot:", userId);
      return;
    }
    console.log("Send message error:", err.message);
  }
}

exports.menu = async (ctx) => {
  if (!isAdmin(ctx)) return;

  const settings = db.getSettings();

  ctx.reply(
`👑 Admin Panel

Bot Status: ${settings.botStatus === "on" ? "🟢 ON" : "🔴 OFF"}`,
    Markup.inlineKeyboard([
      [Markup.button.callback("👥 Users List", "admin_users")],
      [Markup.button.callback("📊 Stats", "admin_stats")],
      [Markup.button.callback("📢 Promote / Broadcast", "admin_broadcast")],
      [
        Markup.button.callback("🟢 Bot ON", "bot_on"),
        Markup.button.callback("🔴 Bot OFF", "bot_off")
      ]
    ])
  );
};

exports.showUsers = async (ctx) => {
  if (!isAdmin(ctx)) return;

  const users = db.getUsers();

  if (users.length === 0) {
    return ctx.reply("No users found.");
  }

  const buttons = users.map(user => [
    Markup.button.callback(
      `${user.name} | @${user.username || "No username"} | ${user.balance} Points`,
      `user_${user.telegramId}`
    )
  ]);

  ctx.reply("👥 All Users:", Markup.inlineKeyboard(buttons));
};

exports.userSettings = async (ctx) => {
  if (!isAdmin(ctx)) return;

  const userId = Number(ctx.match[1]);
  const user = db.getUser(userId);

  if (!user) return ctx.answerCbQuery("User not found");

  ctx.reply(
`👤 User Details

Name: ${user.name}
Username: @${user.username || "No username"}
User ID: ${user.telegramId}
Balance: ${user.balance} Points
Blocked: ${user.blocked ? "Yes" : "No"}
Referrals: ${user.totalReferrals}
Today Ads: ${user.dailyAds}`,
    Markup.inlineKeyboard([
      [Markup.button.callback("➕ Add Balance", `addbal_${user.telegramId}`)],
      [Markup.button.callback("🚫 Block", `block_${user.telegramId}`)],
      [Markup.button.callback("✅ Unblock", `unblock_${user.telegramId}`)],
      [Markup.button.callback("🗑 Delete User", `delete_${user.telegramId}`)]
    ])
  );
};

exports.askAddBalance = async (ctx) => {
  if (!isAdmin(ctx)) return;

  const userId = Number(ctx.match[1]);

  adminState[ctx.from.id] = {
    action: "add_balance",
    userId
  };

  ctx.answerCbQuery();
  ctx.reply("Kitne points add karne hai? Example: 50");
};

exports.handleAdminText = async (ctx) => {
  if (!isAdmin(ctx)) return false;

  const state = adminState[ctx.from.id];

  if (!state) return false;

  if (state.action === "add_balance") {
    const points = Number(ctx.message.text);

    if (!points || points <= 0) {
      return ctx.reply("❌ Valid points send karo. Example: 50");
    }

    const user = db.getUser(state.userId);

    if (!user) {
      delete adminState[ctx.from.id];
      return ctx.reply("❌ User not found.");
    }

    user.balance += points;
    db.updateUser(user);

    delete adminState[ctx.from.id];

    ctx.reply(`✅ ${points} Points added to ${user.name}`);
    await safeSend(
      ctx,
      user.telegramId,
      `✅ Admin ne aapke balance me ${points} Points add kiye.`
    );

    return true;
  }

  if (state.action === "broadcast") {
    const message = ctx.message.text;

    const users = db.getUsers();
    let sent = 0;

    for (const user of users) {
      if (user.blocked) continue;

      try {
        await ctx.telegram.sendMessage(user.telegramId, message);
        sent++;
      } catch (e) {}
    }

    delete adminState[ctx.from.id];

    ctx.reply(`📢 Message sent to ${sent} users`);
    return true;
  }

  return false;
};

exports.blockUser = async (ctx) => {
  if (!isAdmin(ctx)) return;

  const userId = Number(ctx.match[1]);
  const user = db.getUser(userId);

  if (!user) return ctx.answerCbQuery("User not found");

  user.blocked = true;
  db.updateUser(user);

  ctx.answerCbQuery("User blocked");
  ctx.reply("🚫 User blocked successfully");
};

exports.unblockUser = async (ctx) => {
  if (!isAdmin(ctx)) return;

  const userId = Number(ctx.match[1]);
  const user = db.getUser(userId);

  if (!user) return ctx.answerCbQuery("User not found");

  user.blocked = false;
  db.updateUser(user);

  ctx.answerCbQuery("User unblocked");
  ctx.reply("✅ User unblocked successfully");
};

exports.botOn = async (ctx) => {
  if (!isAdmin(ctx)) return;

  const settings = db.getSettings();
  settings.botStatus = "on";
  db.saveSettings(settings);

  ctx.answerCbQuery("Bot ON");
  ctx.reply("🟢 Bot ON kar diya.");
};

exports.botOff = async (ctx) => {
  if (!isAdmin(ctx)) return;

  const settings = db.getSettings();
  settings.botStatus = "off";
  db.saveSettings(settings);

  ctx.answerCbQuery("Bot OFF");
  ctx.reply("🔴 Bot OFF kar diya. Admin panel fir bhi work karega.");
};

exports.askBroadcast = async (ctx) => {
  if (!isAdmin(ctx)) return;

  adminState[ctx.from.id] = {
    action: "broadcast"
  };

  ctx.answerCbQuery();
  ctx.reply("📢 Jo ad/message sabhi users ko bhejna hai, wo send karo.");
};

exports.broadcastCommand = async (ctx) => {
  if (!isAdmin(ctx)) return;

  const message = ctx.message.text.replace("/broadcast", "").trim();

  if (!message) {
    return ctx.reply("Use: /broadcast your message");
  }

  const users = db.getUsers();
  let sent = 0;

  for (const user of users) {
    if (user.blocked) continue;

    try {
      await ctx.telegram.sendMessage(user.telegramId, message);
      sent++;
    } catch (e) {}
  }

  ctx.reply(`📢 Broadcast sent to ${sent} users`);
};

exports.users = async (ctx) => {
  if (!isAdmin(ctx)) return;
  return exports.showUsers(ctx);
};

exports.stats = async (ctx) => {
  if (!isAdmin(ctx)) return;

  const users = db.getUsers();
  const withdraws = db.getWithdraws();

  const totalBalance = users.reduce((sum, u) => sum + u.balance, 0);
  const totalRefs = users.reduce((sum, u) => sum + u.totalReferrals, 0);
  const pendingWithdraws = withdraws.filter(w => w.status === "pending").length;

  ctx.reply(
`📊 Bot Stats

👥 Total Users: ${users.length}
💰 Total Points: ${totalBalance}
👥 Total Referrals: ${totalRefs}
🏦 Pending Withdraws: ${pendingWithdraws}`
  );
};

exports.addBalanceCommand = async (ctx) => {
  if (!isAdmin(ctx)) return;

  const args = ctx.message.text.split(" ");

  const userId = Number(args[1]);
  const amount = Number(args[2]);

  if (!userId || !amount) {
    return ctx.reply("Use: /addbalance userId points");
  }

  const user = db.getUser(userId);

  if (!user) {
    return ctx.reply("❌ User not found");
  }

  user.balance += amount;
  db.updateUser(user);

  ctx.reply(`✅ ${amount} Points added to ${user.name}`);
};

exports.approveWithdraw = async (ctx) => {
  if (!isAdmin(ctx)) return;

  const requestId = Number(ctx.match[1]);
  const withdraws = db.getWithdraws();

  const req = withdraws.find(w => w.id === requestId);

  if (!req || req.status !== "pending") {
    return ctx.answerCbQuery("Request not found");
  }

  req.status = "approved";
  db.saveWithdraws(withdraws);

  await ctx.answerCbQuery("Approved");

  await ctx.editMessageText(
`✅ Withdrawal Approved

👤 User: ${req.name}
💵 Amount: ₹${req.rupees}
🏦 UPI: ${req.upi}`
  );

  await safeSend(
    ctx,
    req.userId,
`✅ Withdrawal Request Approved

Your request for ₹${req.rupees} has been approved by admin.

UPI ID: ${req.upi}`
  );
};

exports.declineWithdraw = async (ctx) => {
  if (!isAdmin(ctx)) return;

  const requestId = Number(ctx.match[1]);
  const withdraws = db.getWithdraws();

  const req = withdraws.find(w => w.id === requestId);

  if (!req || req.status !== "pending") {
    return ctx.answerCbQuery("Request not found");
  }

  const user = db.getUser(req.userId);

  if (user) {
    user.balance += req.points;
    db.updateUser(user);
  }

  req.status = "declined";
  db.saveWithdraws(withdraws);

  await ctx.answerCbQuery("Declined");
  await ctx.editMessageText("❌ Withdraw declined. Points returned.");

  await safeSend(
    ctx,
    req.userId,
    `❌ Your withdraw request declined ho gayi.\n${req.points} Points aapke balance me wapas add ho gaye.`
  );
};

exports.deleteUser = async (ctx) => {
  if (!isAdmin(ctx)) return;

  const userId = Number(ctx.match[1]);
  const user = db.getUser(userId);

  if (!user) {
    return ctx.answerCbQuery("User not found");
  }

  if (user.dataMessageId && config.DATA_CHANNEL_ID) {
    try {
      await ctx.telegram.deleteMessage(
        config.DATA_CHANNEL_ID,
        user.dataMessageId
      );
    } catch (e) {
      console.log("Channel delete error:", e.message);
    }
  }

  const users = db.getUsers().filter(
    u => u.telegramId !== userId
  );

  db.saveUsers(users);

  await ctx.answerCbQuery("User deleted");

  await ctx.reply(
`🗑 User Deleted Successfully

👤 Name: ${user.name}
🆔 User ID: ${user.telegramId}

✅ Balance removed
✅ Referral data removed
✅ Channel data removed`
  );
};