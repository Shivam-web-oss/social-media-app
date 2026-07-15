const jwt = require("jsonwebtoken");
const token = jwt.sign({ userId: 1, role: "USER", isEmailVerified: true, isPhoneVerified: true, profileCompleted: true, onboardingCompleted: true }, "cf64e792102d1545668394b11909ec576ea55acdff133b3b5c8c3e136b5b5ab9");
fetch("http://localhost:3000/api/settings", {
  headers: {
    "Cookie": `access_token=${token}`
  }
}).then(r => r.text()).then(console.log);
