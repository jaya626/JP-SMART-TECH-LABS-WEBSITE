# Telegram alerts for the seller

Free, and takes a few minutes. Until it is done, website and email
notifications work and Telegram is skipped.

1. In Telegram, open **@BotFather** (the one with the blue tick) and send
   `/newbot`.
2. Give the bot a name, for example `JP Store Alerts`, and a username that
   ends in `bot`.
3. BotFather replies with a token. Keep it secret: anyone who has it can
   control the bot. Use this bot only for the store.
4. In Render > your backend > Environment, add `TELEGRAM_BOT_TOKEN` with that
   token and save. Render restarts the backend.
5. Open Seller > Account Settings > Notifications. Under **Telegram**, press
   **Open the bot**, press **Start** in Telegram, come back and press
   **Finish connecting**.
6. Press **Send test Telegram**.

If the token is ever shown to someone, send `/revoke` to @BotFather and put the
new token in Render.
