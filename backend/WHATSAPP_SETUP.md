# WhatsApp alerts for the seller

The store sends these through Meta's official WhatsApp Cloud API. Until the
steps below are done, website and email notifications work and WhatsApp is
skipped. Meta charges a small amount for each delivered alert.

1. Open https://developers.facebook.com/apps and create an app of type
   **Business**, then add the **WhatsApp** product to it.
2. In WhatsApp > API Setup, add the phone number that will SEND the alerts.
   Use a number that is not registered in the normal WhatsApp app, and not the
   number that receives the alerts. Copy its **Phone number ID** (not the
   number itself).
3. In WhatsApp Manager > Message templates, create this template and wait until
   Meta approves it:
   - Name: `seller_alert`
   - Category: **Utility**
   - Language: **English** (code `en`; if you pick English (US), set
     `WHATSAPP_TEMPLATE_LANGUAGE=en_US`)
   - Body:

     ```
     JP Smart Tech Labs store alert: {{1}}

     Details: {{2}}

     Open your seller panel to see more.
     ```

   - Samples: `New order JP270101-48213` and
     `Total: Rs. 499.00, Payment: Cash on Delivery`
4. In Business settings > System users, add a system user, give it the app and
   the WhatsApp account, and generate a token that never expires with the
   permission `whatsapp_business_messaging`. Keep it secret.
5. Add a payment method in WhatsApp Manager > Billing.
6. In Render > your backend > Environment, add:
   - `WHATSAPP_ACCESS_TOKEN` = the token from step 4
   - `WHATSAPP_PHONE_NUMBER_ID` = the ID from step 2
7. After Render restarts, open Seller > Account Settings > Notifications, save
   the number that should receive alerts, and press **Send test**.

Optional: `WHATSAPP_TEMPLATE`, `WHATSAPP_TEMPLATE_LANGUAGE` and
`WHATSAPP_API_VERSION` change the defaults (`seller_alert`, `en`, `v26.0`).
