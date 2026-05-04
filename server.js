const { createApp } = require('./app');

const PORT = process.env.PORT || 3000;
const app = createApp();

app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║                                                            ║
║   💰 Finance Tracker 服务已启动                            ║
║                                                            ║
║   本地访问: http://localhost:${PORT}                         ║
║   API文档: http://localhost:${PORT}/api/health               ║
║                                                            ║
╚════════════════════════════════════════════════════════════╝
  `);
});
