const config = require("./config");
const db = require("./db");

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

function getRefId(ctx) {
  const parts = ctx.message.text.split(" ");
  let refId = parts[1];

  if (!refId) return null;

  if (refId.startsWith("Bot")) {
    refId = refId.replace("Bot", "");
  }

  refId = Number(refId);

  if (!refId) return null;

  return refId;
}

exports.start = async (ctx) => {
  const id = ctx.from.id;
  const name = ctx.from.first_name || "";
  const username = ctx.from.username || "No username";
  const refId = getRefId(ctx);
  
  let user = db.getUser(id);
  
  if (!user) {
    user = {
      telegramId: id,
      name,
      username,
      balance: 0,
      referredBy: refId || null,
      referralRewardGiven: false,
      totalReferrals: 0,
      lastBonusTime: 0,
      dailyAds: 0,
      lastAdDate: "",
      blocked: false
    };

    db.createUser(user);
  } else {
    user.name = name;
    user.username = username;

    if (!user.referredBy && refId && refId !== id) {
      user.referredBy = refId;
    }

    db.updateUser(user);
  }

  await safeReply(ctx, "✅ Welcome to Earning Bot");
};

exports.giveReferralRewardAfterJoin = async (ctx) => {
  const user = db.getUser(ctx.from.id);

  if (!user) return;

  if (user.referralRewardGiven) return;

  if (!user.referredBy) return;

  if (Number(user.referredBy) === ctx.from.id) return;

  const refUser = db.getUser(Number(user.referredBy));

  if (!refUser) return;

  refUser.balance += config.REFERRAL_REWARD;
  refUser.totalReferrals += 1;
  db.updateUser(refUser);

  user.referralRewardGiven = true;
  db.updateUser(user);

  try {
    await ctx.telegram.sendMessage(
      refUser.telegramId,
`🎉 New Referral Joined!

👤 User: ${user.name}
✅ You received ${config.REFERRAL_REWARD} Points`
    );
  } catch (e) {}
};

exports.menu = async (ctx) => {
  const id = ctx.from.id;

  await safeReply(
    ctx,
`👥 Your Referral Link:

https://t.me/${config.BOT_USERNAME}?start=Bot${id}

🎁 Per Referral Reward:
${config.REFERRAL_REWARD} Points`
  );
};

exports.balance = async (ctx) => {
  const user = db.getUser(ctx.from.id);

  if (!user) {
    return safeReply(ctx, "❌ Please /start first.");
  }

  await safeReply(
    ctx,
`💰 Balance: ${user.balance} Points

👥 Total Referrals: ${user.totalReferrals}
📺 Today Ads: ${user.dailyAds}/${config.DAILY_AD_LIMIT}

${config.POINT_VALUE_TEXT}`
  );
};