const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_APP_PASSWORD
  }
});

const GYM_NAME = process.env.GYM_NAME || 'Altitude Fitness';
const GYM_ADDRESS = process.env.GYM_ADDRESS || '';

// ─── Base Email Wrapper ───────────────────────────────────────────────────────
const baseEmailWrapper = (title, bodyHtml) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    body { margin: 0; padding: 0; background: #0a0a0a; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
    .wrapper { max-width: 600px; margin: 40px auto; background: #111; border-radius: 16px; overflow: hidden; border: 1px solid #1e1e1e; }
    .header { background: linear-gradient(135deg, #00ff87 0%, #00b4d8 100%); padding: 32px; text-align: center; }
    .header h1 { margin: 0; color: #000; font-size: 28px; font-weight: 900; letter-spacing: 2px; }
    .header p { margin: 8px 0 0; color: #000; opacity: 0.7; font-size: 13px; }
    .body { padding: 32px; color: #e0e0e0; line-height: 1.6; }
    .body h2 { color: #fff; margin-top: 0; }
    .btn { display: inline-block; padding: 14px 32px; background: linear-gradient(135deg, #00ff87, #00b4d8); color: #000; text-decoration: none; border-radius: 8px; font-weight: 700; font-size: 15px; margin: 16px 0; }
    .info-box { background: #1a1a1a; border: 1px solid #2a2a2a; border-radius: 10px; padding: 20px; margin: 20px 0; }
    .info-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #2a2a2a; font-size: 14px; }
    .info-row:last-child { border-bottom: none; }
    .info-label { color: #888; }
    .info-value { color: #fff; font-weight: 600; }
    .warning { background: #1a1200; border-left: 4px solid #f59e0b; padding: 16px; border-radius: 0 8px 8px 0; margin: 16px 0; }
    .warning-red { background: #1a0000; border-left: 4px solid #ef4444; }
    .footer { padding: 24px; text-align: center; color: #555; font-size: 12px; border-top: 1px solid #1e1e1e; }
    .member-row { background: #1a1a1a; border: 1px solid #2a2a2a; border-radius: 8px; padding: 12px 16px; margin: 8px 0; display: flex; justify-content: space-between; align-items: center; }
    .badge { padding: 3px 10px; border-radius: 99px; font-size: 11px; font-weight: 700; }
    .badge-red { background: #3f0000; color: #ef4444; }
    .badge-yellow { background: #2a1a00; color: #f59e0b; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <h1>💪 ${GYM_NAME.toUpperCase()}</h1>
      <p>${GYM_ADDRESS}</p>
    </div>
    <div class="body">
      ${bodyHtml}
    </div>
    <div class="footer">
      <p>© ${new Date().getFullYear()} ${GYM_NAME} · All rights reserved</p>
      <p>This is an automated message, please do not reply.</p>
    </div>
  </div>
</body>
</html>
`;

// ─── Send helper ─────────────────────────────────────────────────────────────
const sendEmail = async (to, subject, html) => {
  const info = await transporter.sendMail({
    from: `"${GYM_NAME}" <${process.env.GMAIL_USER}>`,
    to,
    subject,
    html
  });
  console.log(`📧 Email sent to ${to}: ${info.messageId}`);
  return info;
};

// ─── 1. Email Verification ────────────────────────────────────────────────────
exports.sendVerificationEmail = async (email, name, verifyUrl) => {
  const html = baseEmailWrapper('Verify Your Email', `
    <h2>Welcome to ${GYM_NAME}! 🎉</h2>
    <p>Hi <strong>${name}</strong>,</p>
    <p>Thanks for registering! Please verify your email address to activate your account.</p>
    <div style="text-align:center; margin: 24px 0;">
      <a href="${verifyUrl}" class="btn">✅ Verify Email Address</a>
    </div>
    <p style="color:#888; font-size:13px;">This link expires in <strong>24 hours</strong>. If you didn't register, ignore this email.</p>
    <p style="color:#555; font-size:12px; word-break:break-all;">Or copy: ${verifyUrl}</p>
  `);
  return sendEmail(email, `Verify your email – ${GYM_NAME}`, html);
};

// ─── 2. Welcome Email (after verification) ───────────────────────────────────
exports.sendWelcomeEmail = async (email, name) => {
  const html = baseEmailWrapper('Welcome!', `
    <h2>You're all set, ${name}! 💪</h2>
    <p>Your email has been verified and your account is now active.</p>
    <p>You can now log in to the member portal to track your membership, view fee history, and update your fitness progress.</p>
    <div class="info-box">
      <p style="margin:0; color:#888; font-size:13px;">Need help? Contact us at <strong>${process.env.GMAIL_USER}</strong></p>
    </div>
  `);
  return sendEmail(email, `Welcome to ${GYM_NAME}! 🎉`, html);
};

// ─── 3. Renewal Confirmation — Member ────────────────────────────────────────
exports.sendRenewalEmail = async (memberEmail, memberName, nextDueDate, subscriptionMonths, paymentType, amount) => {
  const dueDateStr = new Date(nextDueDate).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'long', year: 'numeric'
  });
  const html = baseEmailWrapper('Subscription Renewed', `
    <h2>Subscription Renewed! 🎉</h2>
    <p>Hi <strong>${memberName}</strong>, your gym membership has been successfully renewed.</p>
    <div class="info-box">
      <div class="info-row">
        <span class="info-label">Subscription Plan</span>
        <span class="info-value">${subscriptionMonths} Month${subscriptionMonths > 1 ? 's' : ''}</span>
      </div>
      <div class="info-row">
        <span class="info-label">Amount Paid</span>
        <span class="info-value">₹${amount}</span>
      </div>
      <div class="info-row">
        <span class="info-label">Payment Method</span>
        <span class="info-value">${paymentType}</span>
      </div>
      <div class="info-row">
        <span class="info-label">Next Due Date</span>
        <span class="info-value">${dueDateStr}</span>
      </div>
    </div>
    <p>Keep up the great work and stay consistent! 💪</p>
  `);
  return sendEmail(memberEmail, `Membership Renewed – ${GYM_NAME}`, html);
};

// ─── 4. Renewal Notification — Admin ─────────────────────────────────────────
exports.sendAdminRenewalNotification = async (adminEmails, memberData) => {
  const { name, email, subscriptionMonths, paymentType, feeAmount, nextDueDate } = memberData;
  const dueDateStr = new Date(nextDueDate).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'long', year: 'numeric'
  });
  const html = baseEmailWrapper('Member Renewed', `
    <h2>Membership Renewed 💳</h2>
    <p>A member has just renewed their subscription.</p>
    <div class="info-box">
      <div class="info-row"><span class="info-label">Member</span><span class="info-value">${name}</span></div>
      <div class="info-row"><span class="info-label">Email</span><span class="info-value">${email}</span></div>
      <div class="info-row"><span class="info-label">Plan</span><span class="info-value">${subscriptionMonths} Month${subscriptionMonths > 1 ? 's' : ''}</span></div>
      <div class="info-row"><span class="info-label">Amount</span><span class="info-value">₹${feeAmount}</span></div>
      <div class="info-row"><span class="info-label">Payment</span><span class="info-value">${paymentType}</span></div>
      <div class="info-row"><span class="info-label">Next Due</span><span class="info-value">${dueDateStr}</span></div>
    </div>
  `);
  const emailList = Array.isArray(adminEmails) ? adminEmails : [adminEmails];
  for (const adminEmail of emailList) {
    await sendEmail(adminEmail, `Member Renewed: ${name} – ${GYM_NAME}`, html);
  }
};

// ─── 5. Expiry Reminder — Member ─────────────────────────────────────────────
exports.sendExpiryReminderMember = async (email, name, daysLeft, nextDueDate) => {
  const dueDateStr = new Date(nextDueDate).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'long', year: 'numeric'
  });
  const urgencyClass = daysLeft <= 1 ? 'warning warning-red' : 'warning';
  const html = baseEmailWrapper('Subscription Expiring Soon', `
    <h2>⚠️ Subscription Expiring ${daysLeft === 1 ? 'Tomorrow!' : `in ${daysLeft} Days`}</h2>
    <p>Hi <strong>${name}</strong>,</p>
    <div class="${urgencyClass}">
      <strong>Your membership expires on ${dueDateStr}</strong> — that's only ${daysLeft} day${daysLeft > 1 ? 's' : ''} away!
    </div>
    <p>Renew now to avoid interruption to your fitness journey. Contact the gym admin or visit the gym to renew your subscription.</p>
    <div class="info-box">
      <div class="info-row">
        <span class="info-label">Expiry Date</span>
        <span class="info-value">${dueDateStr}</span>
      </div>
      <div class="info-row">
        <span class="info-label">Days Remaining</span>
        <span class="info-value">${daysLeft} day${daysLeft > 1 ? 's' : ''}</span>
      </div>
    </div>
    <p style="color:#888; font-size:13px;">Keep going, you're doing great! 💪</p>
  `);
  return sendEmail(email, `⚠️ Your ${GYM_NAME} membership expires in ${daysLeft} day${daysLeft > 1 ? 's' : ''}!`, html);
};

// ─── 6. Expiry Reminder — Admin (bulk summary) ───────────────────────────────
exports.sendExpiryReminderAdmin = async (adminEmail, members, daysLeft) => {
  const memberRows = members.map(m => {
    const due = new Date(m.nextDueDate).toLocaleDateString('en-IN', {
      day: 'numeric', month: 'short', year: 'numeric'
    });
    return `
      <div class="member-row">
        <div>
          <strong style="color:#fff;">${m.name}</strong>
          <div style="color:#888; font-size:12px;">${m.email}</div>
        </div>
        <span class="badge ${daysLeft <= 1 ? 'badge-red' : 'badge-yellow'}">${daysLeft}d · ${due}</span>
      </div>
    `;
  }).join('');

  const html = baseEmailWrapper('Members Expiring Soon', `
    <h2>⚠️ ${members.length} Member${members.length > 1 ? 's' : ''} Expiring in ${daysLeft} Day${daysLeft > 1 ? 's' : ''}</h2>
    <p>The following members have subscriptions expiring ${daysLeft === 1 ? 'tomorrow' : `in ${daysLeft} days`}:</p>
    ${memberRows}
    <p style="margin-top:20px; color:#888; font-size:13px;">Please follow up with these members to collect fees on time.</p>
  `);
  return sendEmail(adminEmail, `⚠️ ${members.length} member(s) expiring in ${daysLeft} day${daysLeft > 1 ? 's' : ''} – ${GYM_NAME}`, html);
};

// ─── 7. New Member Welcome (created by admin) ────────────────────────────────
exports.sendNewMemberEmail = async (email, name, joiningDate, subscriptionMonths, nextDueDate) => {
  const joinStr = new Date(joiningDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const dueStr = new Date(nextDueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const html = baseEmailWrapper('Welcome to the Gym!', `
    <h2>Welcome to ${GYM_NAME}! 🎉</h2>
    <p>Hi <strong>${name}</strong>, you've been registered as a member. Here are your details:</p>
    <div class="info-box">
      <div class="info-row"><span class="info-label">Joining Date</span><span class="info-value">${joinStr}</span></div>
      <div class="info-row"><span class="info-label">Subscription</span><span class="info-value">${subscriptionMonths} Month${subscriptionMonths > 1 ? 's' : ''}</span></div>
      <div class="info-row"><span class="info-label">Next Due Date</span><span class="info-value">${dueStr}</span></div>
    </div>
    <p>Log in to the member portal to track your progress and view your membership details.</p>
    <p>Welcome aboard and let's achieve your fitness goals together! 💪</p>
  `);
  return sendEmail(email, `Welcome to ${GYM_NAME}! 🎉`, html);
};
