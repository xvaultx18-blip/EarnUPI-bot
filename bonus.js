const config = require("./config");
const db = require("./db");

exports.claim = async (ctx) => {
  const user = db.getUser(ctx.from.id);

  if (!user) {
    return ctx.reply("❌ Please /start first.");
  }

  const now = Date.now();
  const cooldown = 24 * 60 * 60 * 1000;

  if (!user.lastBonusTime) {
    user.lastBonusTime = 0;
  }

  const diff = now - user.lastBonusTime;

  if (diff < cooldown) {
    const remaining = cooldown - diff;

    const hours = Math.floor(remaining / (1000 * 60 * 60));
    const minutes = Math.floor(
      (remaining % (1000 * 60 * 60)) / (1000 * 60)
    );

    return ctx.reply(
`⏳ Daily bonus already claimed.

Try again after:
${hours}h ${minutes}m`
    );
  }

  user.balance += config.DAILY_BONUS;
  user.lastBonusTime = now;

  db.updateUser(user);

  ctx.reply(
`🎁 Daily Bonus Claimed!

✅ ${config.DAILY_BONUS} Points added.

💰 New Balance: ${user.balance} Points`
  );
};