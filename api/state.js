// api/state.js (Vercel Serverless Function - Node.js)
const DEFAULT_STATE = {
  users: {},
  tasks: [],
  sessions: [],
  invites: [],
  peerReviews: [],
  warnings: [],
  rooms: {},
  dailyPlans: {},
  updatedAt: 0
};

let memoryState = structuredClone(DEFAULT_STATE);

function normalizeState(raw) {
  const src = raw && typeof raw === 'object' ? (raw.data && typeof raw.data === 'object' ? raw.data : raw) : {};
  return {
    users: src.users && typeof src.users === 'object' ? src.users : {},
    tasks: Array.isArray(src.tasks) ? src.tasks : [],
    sessions: Array.isArray(src.sessions) ? src.sessions : [],
    invites: Array.isArray(src.invites) ? src.invites : [],
    peerReviews: Array.isArray(src.peerReviews) ? src.peerReviews : [],
    warnings: Array.isArray(src.warnings) ? src.warnings : [],
    rooms: src.rooms && typeof src.rooms === 'object' ? src.rooms : {},
    dailyPlans: src.dailyPlans && typeof src.dailyPlans === 'object' ? src.dailyPlans : {},
    updatedAt: Number(src.updatedAt) || Date.now()
  };
}

function mergeById(prevList = [], nextList = [], limit = 200) {
  const map = new Map();
  for (const item of prevList) {
    if (item && item.id) map.set(item.id, item);
  }
  for (const item of nextList) {
    if (!item || !item.id) continue;
    const prev = map.get(item.id);
    if (!prev) {
      map.set(item.id, item);
    } else {
      const prevTs = Number(prev.respondedAt || prev.updatedAt || prev.createdAt || 0);
      const nextTs = Number(item.respondedAt || item.updatedAt || item.createdAt || 0);
      map.set(item.id, nextTs >= prevTs ? Object.assign({}, prev, item) : Object.assign({}, item, prev));
    }
  }
  return Array.from(map.values()).slice(-limit);
}

function mergeState(prev, incoming) {
  const p = normalizeState(prev);
  const n = normalizeState(incoming);

  const users = Object.assign({}, p.users);
  for (const [k, u] of Object.entries(n.users)) {
    const old = users[k] || {};
    users[k] = Object.assign({}, old, u, {
      lastSeen: Math.max(Number(old.lastSeen || 0), Number(u.lastSeen || 0)),
      avatarUrl: u.avatarUrl || old.avatarUrl || '',
      bannerUrl: u.bannerUrl || old.bannerUrl || ''
    });
  }

  const dailyPlans = Object.assign({}, p.dailyPlans);
  for (const [k, plan] of Object.entries(n.dailyPlans)) {
    const old = dailyPlans[k];
    if (!old || Number(plan.setAt || 0) >= Number(old.setAt || 0)) {
      dailyPlans[k] = Object.assign({}, old || {}, plan);
    }
  }

  return {
    users,
    tasks: mergeById(p.tasks, n.tasks, 200),
    sessions: mergeById(p.sessions, n.sessions, 1000),
    invites: mergeById(p.invites, n.invites, 120),
    peerReviews: mergeById(p.peerReviews, n.peerReviews, 400),
    warnings: mergeById(p.warnings, n.warnings, 300),
    rooms: Object.assign({}, p.rooms, n.rooms),
    dailyPlans,
    updatedAt: Date.now()
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    return res.status(200).json({ ok: true, data: memoryState });
  }

  if (req.method === 'POST') {
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch (_) { return res.status(400).json({ ok: false, error: 'Invalid JSON' }); }
    }
    memoryState = mergeState(memoryState, body);
    return res.status(200).json({ ok: true, data: memoryState });
  }

  return res.status(405).json({ ok: false, error: 'Method not allowed' });
}
