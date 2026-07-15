const jwt = require("jsonwebtoken");
const token = jwt.sign({ userId: 1, role: "USER", isEmailVerified: true, isPhoneVerified: true, profileCompleted: true, onboardingCompleted: true }, process.env.JWT_ACCESS_SECRET || "b03f0b094595e6f6630f40d04c0d0a79eb81c1c9c7f66e336d35368a44b1c7c1");
const http = require('http');

const req = http.request({
  hostname: 'localhost',
  port: 3000,
  path: '/api/settings',
  method: 'GET',
  headers: {
    'Cookie': `access_token=${token}`
  }
}, res => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => console.log('Response:', data));
});
req.on('error', e => console.error(e));
req.end();
