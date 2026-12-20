const STATE_KEY = 'study_glass_shared_state_v1';
const EMPTY_STATE = { users: {}, tasks: [], sessions: [] };

async function kvRequest(command, ...args) {
    const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
    if (!url || !token) return { missing: true };
    const resp = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify([command, ...args])
    });
    return resp.json();
}

export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'GET') {
        const data = await kvRequest('GET', STATE_KEY);
        if (data.missing) return res.status(503).json({ error: 'Connect Redis/KV' });
        return res.status(200).json(data.result ? JSON.parse(data.result) : EMPTY_STATE);
    }
    if (req.method === 'POST') {
        const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
        const saved = await kvRequest('SET', STATE_KEY, JSON.stringify(body));
        if (saved.missing) return res.status(503).json({ error: 'Connect Redis/KV' });
        return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: 'Method not allowed' });
}
