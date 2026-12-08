// A minimal stand-in for the Supabase query builder. Every chained call
// (select, eq, gte, order, limit...) returns the same builder, and awaiting
// it resolves to the next queued result for that table.
const createFakeSupabase = (results = {}) => {
    const queues = Object.fromEntries(
        Object.entries(results).map(([table, value]) => [table, Array.isArray(value) ? [...value] : [value]])
    );
    const calls = [];

    const from = (table) => {
        const queue = queues[table] || [];
        const result = queue.length > 1 ? queue.shift() : queue[0] || { data: [], error: null };
        const call = { table, steps: [] };
        calls.push(call);

        const builder = new Proxy(
            {},
            {
                get(_target, prop) {
                    if (prop === "then") {
                        return (resolve, reject) => Promise.resolve(result).then(resolve, reject);
                    }
                    return (...args) => {
                        call.steps.push([prop, ...args]);
                        return builder;
                    };
                }
            }
        );

        return builder;
    };

    return { from, calls };
};

module.exports = { createFakeSupabase };
