const { Markup } = require("telegraf");
const config = require("./config");
const db = require("./db");

const withdrawState = {};

function pointsToRupees(points) {
  return points / 10; // 100 Points = ₹10
}

function isValidUpi(upi) {
  if (/^\d+$/.test(upi)) {
    return false;
  }

  return /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/.test(upi);
}

exports.menu = async (ctx) => {
  const user = db.getUser(ctx.from.id);

  if (!user) {
    return ctx.reply("❌ Please /start first.");
  }

  if (user.balance < config.MIN_WITHDRAW) {
    return ctx.reply(
`❌ Balance kam hai.

💰 Your Balance: ${user.balance} Points
🏦 Minimum Withdraw: ${config.MIN_WITHDRAW} Points

${config.POINT_VALUE_TEXT}`
    );
  }

  withdrawState[ctx.from.id] = {
    step: "enter_points"
  };

  ctx.reply(
`🏦 Withdraw

💰 Your Balance: ${user.balance} Points
🏦 Minimum Withdraw: ${config.MIN_WITHDRAW} Points

${config.POINT_VALUE_TEXT}

Kitne points withdraw karne hai?

Example:
100`
  );
};

exports.requestWithdraw = async (ctx) => {
  const userId = ctx.from.id;
  const user = db.getUser(userId);
  const text = ctx.message.text.trim();

  if (!user) {
    return ctx.reply("❌ Please /start first.");
  }

  const state = withdrawState[userId];

  if (!state) return;

  // Step 1: Enter points
  if (state.step === "enter_points") {
    const points = Number(text);

    if (!points || points <= 0) {
      return ctx.reply("❌ Valid points enter karo. Example: 100");
    }

    if (points < config.MIN_WITHDRAW) {
      return ctx.reply(
`❌ Minimum withdraw ${config.MIN_WITHDRAW} Points hai.

${config.POINT_VALUE_TEXT}`
      );
    }

    if (points > user.balance) {
      return ctx.reply(
`❌ Balance kam hai.

💰 Your Balance: ${user.balance} Points
Aap ${points} Points withdraw nahi kar sakte.`
      );
    }

    const rupees = pointsToRupees(points);

    withdrawState[userId] = {
      step: "confirm",
      points,
      rupees
    };

    return ctx.reply(
`🏦 Confirm Withdrawal

💰 Points: ${points}
💵 Amount: ₹${rupees}

Kya aap confirm karna chahte ho?`,
      Markup.inlineKeyboard([
        [
          Markup.button.callback("✅ Confirm", "withdraw_confirm"),
          Markup.button.callback("❌ Cancel", "withdraw_cancel")
        ]
      ])
    );
  }

  // Step 3: Enter UPI
  if (state.step === "enter_upi") {
    const upi = text;

    if (!isValidUpi(upi)) {
      return ctx.reply(
`❌ Valid UPI ID enter karo.

Sirf number valid UPI ID nahi hota.

Example:
yourname@upi
9876543210@ybl`
      );
    }

    if (user.balance < state.points) {
      delete withdrawState[userId];

      return ctx.reply(
`❌ Balance kam hai.

💰 Your Balance: ${user.balance} Points`
      );
    }

    user.balance -= state.points;
    db.updateUser(user);

    const withdraws = db.getWithdraws();
    const requestId = Date.now();

    withdraws.push({
      id: requestId,
      userId,
      name: ctx.from.first_name || "",
      username: ctx.from.username || "NoUsername",
      upi,
      points: state.points,
      rupees: state.rupees,
      status: "pending",
      date: new Date().toLocaleString()
    });

    db.saveWithdraws(withdraws);

    await ctx.telegram.sendMessage(
      config.ADMIN_ID,
`💸 New Withdrawal Request

👤 User: ${ctx.from.first_name || ""}
🆔 User ID: ${userId}
🔗 Username: @${ctx.from.username || "NoUsername"}

💰 Points: ${state.points}
💵 Amount: ₹${state.rupees}

🏦 UPI ID:
\`${upi}\`

⚡ Action Required:
Approve or Decline this withdrawal request.`,
      {
        parse_mode: "Markdown",
        ...Markup.inlineKeyboard([
          [
            Markup.button.callback("✅ Approve", `approve_${requestId}`),
            Markup.button.callback("❌ Decline", `decline_${requestId}`)
          ]
        ])
      }
    );

    ctx.reply(
`✅ Withdrawal Request Sent

Your request for ₹${state.rupees} has been sent to admin.

UPI ID: ${upi}`
    );

    delete withdrawState[userId];
  }
};

exports.confirmWithdraw = async (ctx) => {
  const userId = ctx.from.id;
  const state = withdrawState[userId];

  if (!state || state.step !== "confirm") {
    return ctx.answerCbQuery("No withdraw request found");
  }

  withdrawState[userId].step = "enter_upi";

  await ctx.answerCbQuery("Confirmed");

  ctx.reply(
`✅ Confirmed

Ab apni UPI ID send karo.

Example:
yourname@upi`
  );
};

exports.cancelWithdraw = async (ctx) => {
  delete withdrawState[ctx.from.id];

  await ctx.answerCbQuery("Cancelled");

  ctx.reply("❌ Withdrawal cancelled.");
};