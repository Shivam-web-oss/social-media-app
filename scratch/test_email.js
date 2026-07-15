const { PrismaClient } = require('@prisma/client');
const { Resend } = require('resend');

const prisma = new PrismaClient();

async function main() {
  // 1. Fetch last registered user
  const lastUser = await prisma.user.findFirst({
    orderBy: { createdAt: 'desc' },
  });

  if (!lastUser) {
    console.log('No users found in the database.');
    return;
  }

  console.log('Last registered user:', {
    id: lastUser.id,
    email: lastUser.email,
    emailVerified: lastUser.emailVerified,
    createdAt: lastUser.createdAt,
  });

  // 2. Test sending email via Resend using env keys
  const apiKey = process.env.RESEND_API_KEY || "re_LEXDSExX_NVf5aFmGKfGzsHvgcCoTkhpy";
  const emailFrom = process.env.EMAIL_FROM || "onboarding@resend.dev";
  const emailTo = lastUser.email;

  if (!emailTo) {
    console.log('User has no email address.');
    return;
  }

  console.log(`Attempting to send verification email from ${emailFrom} to ${emailTo}...`);

  const resend = new Resend(apiKey);
  try {
    const response = await resend.emails.send({
      from: emailFrom,
      to: emailTo,
      subject: 'Test Verification Email',
      html: '<p>This is a test email to verify Resend delivery.</p>',
    });

    console.log('Resend Response:', response);
  } catch (error) {
    console.error('Error occurred while sending email:', error);
  } finally {
    await prisma.$disconnect();
  }
}

main();
