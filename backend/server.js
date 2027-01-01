
const env = require("./src/config/env");
const app = require("./src/app");

const PORT = env.PORT;

const server = app.listen(PORT, "0.0.0.0", () => {
    console.log("---------------------------------------");
    console.log("JP SMART TECH LABS");
    console.log("Backend server started successfully");
    console.log(`Port: ${PORT}`);
    console.log(`Environment: ${env.NODE_ENV}`);
    console.log(`API Version: ${env.API_VERSION}`);
    console.log(`Health: /api/${env.API_VERSION}/health`);
    console.log("---------------------------------------");
});

// Render's proxy reuses connections to this server. Closing an idle one after
// Node's short default could cut off a request that was just being sent.
server.keepAliveTimeout = 120 * 1000;
server.headersTimeout = 125 * 1000;

// Render sends SIGTERM on every deploy: finish requests in progress (an order
// being placed, for example) before stopping.
process.on("SIGTERM", () => {
    server.close(() => process.exit(0));
    server.closeIdleConnections();
    setTimeout(() => process.exit(0), 25000).unref();
});

module.exports = server;
