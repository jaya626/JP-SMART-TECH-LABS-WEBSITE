// Run by .github/workflows/site-monitor.yml. Only reads from the backend and
// the database; the one thing it sends is the alert email.

const ATTEMPTS = 3;
const RETRY_DELAY_MS = 30_000;
// A sleeping Render server can take about a minute to wake up.
const TIMEOUT_MS = 90_000;

const env = process.env;
const missing = [
    "BACKEND_HEALTH_URL", "EMAIL_FROM", "SUPABASE_URL",
    "SUPABASE_ANON_KEY", "RESEND_API_KEY", "SELLER_ALERT_EMAIL"
].filter((name) => !env[name]?.trim());

if (missing.length) {
    console.error(`::error::Missing settings: ${missing.join(", ")}`);
    process.exit(1);
}

const services = [
    {
        id: "backend",
        name: "Website backend",
        url: env.BACKEND_HEALTH_URL.trim(),
        headers: {},
        help: "Customers may not be able to log in, browse products or order. Open https://dashboard.render.com and check the backend service and its logs."
    },
    {
        id: "supabase",
        name: "Supabase database",
        url: `${env.SUPABASE_URL.trim().replace(/\/+$/, "")}/rest/v1/categories?select=id&limit=1`,
        headers: { apikey: env.SUPABASE_ANON_KEY.trim() },
        help: "The project may be paused. Open https://supabase.com/dashboard and, if it says paused, press Restore project."
    }
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Returns null when the service answers, otherwise the reason it did not.
const findProblem = async ({ name, url, headers }) => {
    let problem;
    for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
        if (attempt > 1) await sleep(RETRY_DELAY_MS);
        try {
            const response = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
            await response.arrayBuffer();
            if (response.ok) return null;
            problem = `it answered with error ${response.status}`;
        } catch (error) {
            problem = error.name === "TimeoutError" ? "it did not answer in time" : "it could not be reached";
        }
        console.log(`${name}, try ${attempt} of ${ATTEMPTS}: ${problem}`);
    }
    return problem;
};

const sendEmail = async ({ subject, text, idempotencyKey }) => {
    const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY.trim()}`,
            "Content-Type": "application/json",
            ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {})
        },
        body: JSON.stringify({
            from: env.EMAIL_FROM,
            to: env.SELLER_ALERT_EMAIL.split(",").map((address) => address.trim()).filter(Boolean),
            subject,
            text
        }),
        signal: AbortSignal.timeout(30_000)
    });
    // 409: this key was already used, so today's alert has gone out.
    if (response.status === 409 && idempotencyKey) return;
    if (!response.ok) throw new Error(`Resend answered ${response.status}`);
};

const results = await Promise.all(
    services.map(async (service) => ({ ...service, problem: await findProblem(service) }))
);
const down = results.filter(({ problem }) => problem);

for (const { name, problem } of results) {
    console.log(problem ? `::warning::${name} is down: ${problem}` : `${name} is working.`);
}

try {
    if (env.SEND_TEST === "true") {
        await sendEmail({
            subject: "Test: website alerts are working",
            text: "This is a test. You will get an email like this if the website backend or the Supabase database stops working."
        });
        console.log("Test email sent.");
    }

    if (down.length) {
        // One email a day (UTC) for the same problem, not one every 30 minutes.
        const day = new Date().toISOString().slice(0, 10);
        await sendEmail({
            subject: `Website alert: ${down.map(({ name }) => name).join(" and ")} not working`,
            text: [
                ...down.map(({ name, problem, help }) => `${name} is not working: ${problem}.\n${help}`),
                "This was checked several times before sending. If it is not fixed, you will get another email tomorrow."
            ].join("\n\n"),
            idempotencyKey: `site-down-${down.map(({ id }) => id).join("-")}-${day}`
        });
        console.log("The seller has been emailed about this today.");
    }
} catch (error) {
    // Failing the run makes GitHub send its own email as a backup.
    console.error(`::error::The email could not be sent: ${error.message}`);
    process.exit(1);
}
