const config = {
  frontendUrls: (process.env.FRONTEND_URLS || process.env.FRONTEND_URL || 'http://localhost:3000').split(',').map(s => s.trim())
};
console.log(config.frontendUrls);
