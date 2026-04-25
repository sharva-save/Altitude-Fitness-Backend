const Member = require('../models/Member');
const User = require('../models/User');
const {
  sendExpiryReminderMember,
  sendExpiryReminderAdmin
} = require('../utils/email');
const { differenceInDays, startOfDay } = require('date-fns');

/**
 * sendSubscriptionReminders
 * Called daily at 9:00 AM IST.
 * - Sends 1-day and 2-day expiry reminders to members
 * - Sends consolidated summary to all admins
 * - Resets reminder flags once subscription is renewed (daysLeft > 3)
 */
exports.sendSubscriptionReminders = async () => {
  const today = startOfDay(new Date());
  const members = await Member.find({ isActive: true });
  const admins = await User.find({ role: 'admin' });
  const adminEmails = admins.map(a => a.email);

  const expiring1 = []; // 1 day left
  const expiring2 = []; // 2 days left
  let sent = 0;

  for (const member of members) {
    if (!member.nextDueDate) continue;

    const days = differenceInDays(startOfDay(new Date(member.nextDueDate)), today);

    // Reset flags when subscription is well ahead
    if (days > 3) {
      if (member.reminder1Sent || member.reminder2Sent) {
        member.reminder1Sent = false;
        member.reminder2Sent = false;
        await member.save();
      }
      continue;
    }

    // 1-day reminder (hasn't been sent yet)
    if (days === 1 && !member.reminder2Sent) {
      expiring1.push(member);
      try {
        await sendExpiryReminderMember(member.email, member.name, 1, member.nextDueDate);
        sent++;
      } catch (e) {
        console.error(`1-day reminder failed for ${member.email}:`, e.message);
      }
      member.reminder2Sent = true;
      await member.save();
    }

    // 2-day reminder (hasn't been sent yet)
    else if (days === 2 && !member.reminder1Sent) {
      expiring2.push(member);
      try {
        await sendExpiryReminderMember(member.email, member.name, 2, member.nextDueDate);
        sent++;
      } catch (e) {
        console.error(`2-day reminder failed for ${member.email}:`, e.message);
      }
      member.reminder1Sent = true;
      await member.save();
    }
  }

  // Admin summaries
  if (adminEmails.length > 0) {
    if (expiring1.length > 0) {
      for (const adminEmail of adminEmails) {
        try {
          await sendExpiryReminderAdmin(adminEmail, expiring1, 1);
        } catch (e) {
          console.error(`Admin 1-day summary failed for ${adminEmail}:`, e.message);
        }
      }
    }

    if (expiring2.length > 0) {
      for (const adminEmail of adminEmails) {
        try {
          await sendExpiryReminderAdmin(adminEmail, expiring2, 2);
        } catch (e) {
          console.error(`Admin 2-day summary failed for ${adminEmail}:`, e.message);
        }
      }
    }
  }

  return {
    sent,
    expiring1: expiring1.length,
    expiring2: expiring2.length
  };
};
