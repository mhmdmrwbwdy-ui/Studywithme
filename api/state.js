const STATE_KEY = 'study_glass_shared_state_v1';
const EMPTY_STATE = { users: {}, tasks: [], sessions: [] };

async function redisCommand(command, ...args) {
    const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
    if (!url || !token) {
        return { error: 'Missing Redis REST credentials' };
    }
    const endpoint = `${url.replace(/\/$/, '')}/${command}/${args.map(a => encodeURIComponent(String(a))).join('/')}`;
    const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || data.error) {
        return { error: data.error || `Redis HTTP ${resp.status}` };
    }
    return data;
}

export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'GET') {
        const data = await redisCommand('GET', STATE_KEY);
        if (data.error) return res.status(503).json({ error: data.error });
        if (!data.result) return res.status(200).json(EMPTY_STATE);
        try {
            const parsed = typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
            return res.status(200).json(parsed);
        } catch (_) {
            return res.status(200).json(EMPTY_STATE);
        }
    }
    if (req.method === 'POST') {
        const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
        if (!body || typeof body !== 'object') return res.status(400).json({ error: 'Invalid payload' });
        const saved = await redisCommand('SET', STATE_KEY, JSON.stringify(body));
        if (saved.error) return res.status(503).json({ error: saved.error });
        return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: 'Method not allowed' });
}
