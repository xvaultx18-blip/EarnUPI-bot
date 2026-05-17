const { Telegraf, Markup } = require("telegraf");
const config = require("./config");
const db = require("./db");

const referral = require("./referral");
const withdraw = require("./withdraw");
const ads = require("./ads");
const admin = require("./admin");
const bonus = require("./bonus");
const bot = new Telegraf(config.BOT_TOKEN);
db.setBot(bot);
bot.action(/delete_(.+)/, admin.deleteUser);



async function safeReply(ctx, text, options = {}) {
  try {
    return await ctx.reply(text, options);
  } catch (err) {
    if (err.response && err.response.error_code === 403) {
      console.log("User blocked the bot:", ctx.chat?.id);
      return;
    }
    console.log("Reply error:", err.message);
  }
}

function mainKeyboard(userId) {

  // Admin Keyboard
  if (userId === config.ADMIN_ID) {

    return Markup.keyboard([
      ["👥 Referral", "📺 Watch Ads"],
      ["💰 Balance", "🏦 Withdraw"],
      ["🎁 Daily Bonus", "👑 Admin"]
    ]).resize();

  }

  // User Keyboard
  return Markup.keyboard([
    ["👥 Referral", "📺 Watch Ads"],
    ["💰 Balance", "🏦 Withdraw"],
    ["🎁 Daily Bonus"]
  ]).resize();
}

async function isJoined(userId) {
  try {
    const member = await bot.telegram.getChatMember(
      config.FORCE_CHANNEL,
      userId
    );

    return ["creator", "administrator", "member"].includes(member.status);
  } catch (e) {
    return false;
  }
}

async function sendJoinMessage(ctx) {
  return safeReply(
    ctx,
    "🚫 Bot use karne ke liye pehle channel join karo.",
    Markup.inlineKeyboard([
      [
        Markup.button.url(
          "📢 Join Channel",
          `https://t.me/${config.FORCE_CHANNEL.replace("@", "")}`
        )
      ],
      [Markup.button.callback("✅ Joined", "check_join")]
    ])
  );
}

// Force Join + Maintenance + Block Check
bot.use(async (ctx, next) => {
  if (!ctx.from) return next();

  // Admin ko direct access
  if (ctx.from.id === config.ADMIN_ID) return next();

  // /start ko allow karo taaki referral ID save ho sake
  if (
    ctx.message &&
    ctx.message.text &&
    ctx.message.text.startsWith("/start")
  ) {
    return next();
  }

  // check_join button ko allow karo
  if (
    ctx.callbackQuery &&
    ctx.callbackQuery.data === "check_join"
  ) {
    return next();
  }

  // Channel join check
  const joined = await isJoined(ctx.from.id);

  if (!joined) {
    return sendJoinMessage(ctx);
  }

  // Bot ON/OFF check
  const settings = db.getSettings();

  if (settings.botStatus === "off") {
    return safeReply(ctx, "🔴 Bot abhi OFF hai. Please later try karo.");
  }

  // Block check
  const user = db.getUser(ctx.from.id);

  if (user && user.blocked) {
    return safeReply(ctx, "🚫 Aap blocked ho.");
  }

  return next();
});

// Start
bot.start(async (ctx) => {
  await referral.start(ctx);

  if (ctx.from.id !== config.ADMIN_ID) {
    const joined = await isJoined(ctx.from.id);

    if (!joined) {
      return sendJoinMessage(ctx);
    }

    await referral.giveReferralRewardAfterJoin(ctx);
  }

  await safeReply(
    ctx,
    "👇 Menu select karo:",
    mainKeyboard(ctx.from.id)
  );
});

// Join verify button
bot.action("check_join", async (ctx) => {
  const joined = await isJoined(ctx.from.id);

  if (!joined) {
    return ctx.answerCbQuery(
      "❌ Pehle channel join karo.",
      { show_alert: true }
    );
  }

  await referral.giveReferralRewardAfterJoin(ctx);

  await ctx.answerCbQuery("✅ Verification successful");

  await safeReply(
    ctx,
    "✅ Aap successfully verified ho gaye.\n\n👇 Menu select karo:",
    mainKeyboard(ctx.from.id)
  );
});

// User buttons
bot.hears("👥 Referral", referral.menu);
bot.hears("📺 Watch Ads", ads.menu);
bot.hears("💰 Balance", referral.balance);
bot.hears("🏦 Withdraw", withdraw.menu);
bot.hears("🎁 Daily Bonus", bonus.claim);

// Admin button
bot.hears("👑 Admin", async (ctx) => {
  if (ctx.from.id !== config.ADMIN_ID) return;
  await admin.menu(ctx);
});

// Admin commands
bot.command("users", admin.users);
bot.command("stats", admin.stats);
bot.command("addbalance", admin.addBalanceCommand);
bot.command("broadcast", admin.broadcastCommand);

// Admin actions
bot.action("admin_users", admin.showUsers);
bot.action("admin_stats", admin.stats);
bot.action("admin_broadcast", admin.askBroadcast);
bot.action("bot_on", admin.botOn);
bot.action("bot_off", admin.botOff);

bot.action(/user_(.+)/, admin.userSettings);
bot.action(/addbal_(.+)/, admin.askAddBalance);
bot.action(/block_(.+)/, admin.blockUser);
bot.action(/unblock_(.+)/, admin.unblockUser);

// Ads claim
bot.action(/claim_ad_(.+)/, ads.claimAd);

// Withdraw approve / decline
bot.action(/approve_(.+)/, admin.approveWithdraw);
bot.action(/decline_(.+)/, admin.declineWithdraw);
bot.action("withdraw_confirm", withdraw.confirmWithdraw);
bot.action("withdraw_cancel", withdraw.cancelWithdraw);

// Text handler
bot.on("text", async (ctx) => {
  const text = ctx.message.text;

 const buttons = [
  "👥 Referral",
  "📺 Watch Ads",
  "💰 Balance",
  "🏦 Withdraw",
  "🎁 Daily Bonus",
  "👑 Admin"
];

  if (buttons.includes(text)) return;

  if (ctx.from.id === config.ADMIN_ID) {
    const handled = await admin.handleAdminText(ctx);
    if (handled) return;
  }

  await withdraw.requestWithdraw(ctx);
});

bot.catch((err) => {
  console.log("Bot error:", err);
});

bot.launch();
console.log("Bot started");

const express = require("express");
const app = express();

app.get("/", (req, res) => {
  res.send("Bot is running!");
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});