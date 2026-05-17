const { Markup } = require("telegraf");
const config = require("./config");
const db = require("./db");

exports.menu = async (ctx) => {
  let user = db.getUser(ctx.from.id);
  const today = new Date().toDateString();

  if (user.lastAdDate !== today) {
    user.dailyAds = 0;
    user.lastAdDate = today;
    db.updateUser(user);
  }

  if (user.dailyAds >= config.DAILY_AD_LIMIT) {
    return ctx.reply("❌ Daily 10 ads limit complete ho gayi.");
  }

  const startTime = Date.now();

  ctx.reply(
`📺 Ad open karo.
⚠️ Watch the ad for at least 20 seconds.

Reward: ${config.AD_REWARD} Points`,
    Markup.inlineKeyboard([
      [Markup.button.url("📺 Watch Ad", config.AD_LINK)],
      [Markup.button.callback(`✅ Claim ${config.AD_REWARD} Points`, `claim_ad_${startTime}`)]
    ])
  );
};

exports.claimAd = async (ctx) => {
  try {
    const user = db.getUser(ctx.from.id);

    if (!user) {
      return ctx.answerCbQuery("❌ Please /start first.", {
        show_alert: true
      });
    }

    const adId = ctx.match[1];

    if (!user.claimedAds) {
      user.claimedAds = [];
    }

    if (user.claimedAds.includes(adId)) {
      return ctx.answerCbQuery("❌ Reward already claimed.", {
        show_alert: true
      });
    }

    user.balance += config.AD_REWARD;
    user.dailyAds += 1;
    user.claimedAds.push(adId);

    db.updateUser(user);

    await ctx.answerCbQuery("✅ Reward added!");

    try {
      await ctx.deleteMessage();
    } catch (e) {}

    await ctx.reply(
      `✅ ${config.AD_REWARD} Points added!\n\n📺 Next ad dekhne ke liye "Watch Ads" button click karo.`
    );

  } catch (err) {
    console.log("Ad claim error:", err);
  }
};