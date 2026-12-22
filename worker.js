// server/worker.js
import { DurableObject } from "cloudflare:workers";

// src/protocol.js
var ACTIONS = ["끄덕이기", "고개 젓기", "부르르", "날개 인사", "깡충"];
var SCARVES = [
  ["살구", 15102295],
  ["바다", 3837372],
  ["민트", 4369542],
  ["유자", 15971900],
  ["장미", 14574232],
  ["하늘", 5617115],
  ["포도", 9003220],
  ["단풍", 11878716],
  ["나뭇잎", 8823616],
  ["복숭아", 16227742],
  ["쑥", 3639170],
  ["남빛", 5400240]
];
var ROOM_KEY = /^[0-9a-f]{32}$/;
var API = "/__kyoto/v1";
var JOIN = 0;
var MOVE = 1;
var ACT = 2;
var LEFT = 3;
var FULL = 4;
var PING = 5;
var JUMP = 6;
var WATCH = 7;
var REST = 8;
var WISH = 9;
var SHOW_MS = 6e4;
var WEAR = 14;
var TASTE = 15;
var isCue = (n) => Number.isInteger(n) && n >= 0 && n <= SHOW_MS;
var showCue = (start, now = Date.now()) => ((now - start) % SHOW_MS + SHOW_MS) % SHOW_MS + 1;
var isSlot = (id) => Number.isInteger(id) && id >= 0 && id < SCARVES.length;
var isEmote = (v) => Number.isInteger(v) && v >= 0 && v < ACTIONS.length;
var isPose = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isInteger) && v[0] >= -936e3 && v[0] <= 288e3 && v[1] >= -492e3 && v[1] <= 42e4 && v[2] >= 0 && v[2] < 3600;
function poseValues([x, z, yaw2]) {
  return { x: x / 100, z: z / 100, yaw: yaw2 * Math.PI / 1800 };
}
function roomURL(path) {
  const prefix = API + "/room/";
  const id = path.slice(prefix.length);
  return path.startsWith(prefix) && ROOM_KEY.test(id) ? id : "";
}

// src/bag-store.js
var CHANCES = [30, 24, 18, 15, 10, 3];
var SNACKS = [
  ...Array.from({ length: 10 }, (_, i) => ({
    type: "yatai",
    variant: i,
    place: "야사카 여름 노점",
    name: i % 2 ? ["딸기", "유자", "멜론", "포도", "소다"][i % 5] + " 빙수" : "초코바나나"
  })),
  { type: "matcha", variant: 4, name: "말차 소프트", place: "교토타워 건너편" },
  { type: "tenkaippin", variant: 2, name: "고테리 라멘", place: "텐카잇핀 하치조구치점" },
  { type: "parfait", variant: 1, name: "말차 파르페", place: "우지 말차 정원" },
  { type: "coffee", variant: 0, name: "아이스 라테", place: "산조대교 카페" },
  { type: "cake", variant: 0, name: "런던야키", place: "신쿄고쿠 상점가" }
];
var isSnack = (n) => Number.isInteger(n) && n >= 0 && n < SNACKS.length;
var isOrnament = (n) => Number.isInteger(n) && n >= 0 && n <= CHANCES.length;

// src/tribute-state.js
var OFFER = 17;
var BOW_MS = 6900;
var KEEP_MS = 8 * 60 * 1e3;
var FADE_MS = 90 * 1e3;
var STONES = { x: -850.55, z: -3354.62, yaw: 0.276, offset: 1.743, turn: 0.053 };
var yaw = STONES.yaw - STONES.turn;
var c = Math.cos(yaw);
var s = Math.sin(yaw);
var POEM = {
  x: STONES.x - Math.cos(STONES.yaw) * STONES.offset,
  z: STONES.z - Math.sin(STONES.yaw) * STONES.offset,
  yaw
};
function inCourtyard(p) {
  const dx = p.x - POEM.x, dz = p.z - POEM.z;
  const u = dx * c + dz * s, v = dz * c - dx * s;
  return Math.abs(u) <= 2.6 && v >= 1.13 && v <= 6.45;
}
function canOffer(pose) {
  return pose && inCourtyard({ x: pose[0] / 100, z: pose[1] / 100 });
}
var places = [0, 0.714, -0.714, 0.238, 0.952, -0.952, -0.238, 0.476, -0.476];
var CAPACITY = 2 * places.length;
var fresh = (rows, now) => rows.filter(([, at]) => now - at < KEEP_MS);
function spare(rows, now) {
  const occupied = new Set(rows.filter(([, at]) => now - at < BOW_MS - 700).map(([slot]) => slot % 3));
  const filled = new Set(rows.map(([k]) => k));
  for (let k = 0; k < CAPACITY; k++) if (!filled.has(k) && !occupied.has(k % 3)) return k;
  if (filled.size === CAPACITY) return rows.find(([k]) => !occupied.has(k % 3))?.[0] ?? -1;
  return -1;
}
var flowersFor = (rows, now) => rows.map(([k, at, actor]) => [k, Math.max(0, Math.round(now - at)), now - at < BOW_MS ? actor : -1]);

// src/swim-state.js
var SWIM = 16;
var profile = [
  [-891, 151.13, 186.58],
  [-858.5, 151.48, 187.05],
  [-787.5, 149.41, 187.4],
  [-747.5, 148.24, 186.71],
  [-657.5, 145.55, 182.28],
  [-579.5, 141.41, 175.89],
  [-554.5, 138.37, 173.84],
  [-444, 124.95, 164.03],
  [-405, 118.98, 157.94],
  [-385.5, 114.73, 152.95],
  [-336.5, 104.03, 138.93],
  [-335.5, 103.7, 138.58],
  [-325.5, 100.33, 132.58],
  [-313.5, 96.3, 130.22],
  [-303, 92.76, 126.44],
  [-298, 90.74, 124.69],
  [-296.5, 90.14, 124.6],
  [-294.5, 89.33, 125.42],
  [-294, 89.13, 125.39],
  [-270.5, 79.65, 116.66],
  [-262, 76.22, 112.94]
];
function shores(z) {
  if (!(z >= -891 && z <= -444 || z >= -405 && z <= -262)) return null;
  let i = 1;
  while (z > profile[i][0]) i++;
  const [s2, l, r] = profile[i - 1], [end, ll, rr] = profile[i];
  const u = (z - s2) / (end - s2);
  return { left: l + u * (ll - l), right: r + u * (rr - r) };
}
function inWater(x, z, margin = 0) {
  if (x < 75 || x > 189 || z < -891 || z > -262) return false;
  const b = shores(z);
  return !!b && x >= b.left + margin && x <= b.right - margin;
}
var isStroke = (n) => n === 0 || n === 1 || n === 2;
function validSwimmer(pose, stroke) {
  return isStroke(stroke) && !!pose && (!stroke || inWater(pose[0] / 100, pose[1] / 100, -0.022));
}

// src/trip-state.js
var VISIT = 10;
var CHIME = 11;
var TRIPS = ["", "kurama", "bath", "uji", "ogura", "mina", "tower"];
var stations = {
  demachi: [28100, -336580, 5e3],
  kyoto: [-97936, 147140, 5e3],
  capsule: [-9100, -87305, 1580],
  matcha: [-101120, 141133, 1480]
};
var departures = [null, "demachi", "demachi", "kyoto", "kyoto", "capsule", "matcha"];
var RIDE_MS = 31500;
var flag = (v) => v === 0 || v === 1;
var isChime = (v) => Number.isInteger(v) && v >= 0 && v < 6;
function isVisit(v) {
  if (!Array.isArray(v) || !v.every(Number.isInteger)) return false;
  const [code, x, z, yaw2, seat] = v;
  if (code === 0) return v.length === 1;
  if (code === 1) return v.length === 3 && x >= 0 && x <= RIDE_MS && flag(z);
  return v.length === 5 && code >= 2 && code < TRIPS.length && Math.abs(x) <= 700 && Math.abs(z) <= 800 && yaw2 >= 0 && yaw2 < 3600 && (seat === 0 || code === 2 && seat === 1);
}
function atDeparture(pose, code) {
  if (!pose || !Number.isInteger(code) || code <= 0 || code >= departures.length) return false;
  const [x, z, radius] = stations[departures[code]];
  return Math.hypot(pose[0] - x, pose[1] - z) < radius;
}
function advancedVisit(visit, age) {
  if (visit[0] !== 1 || visit[2]) return visit;
  const elapsed = Math.min(RIDE_MS, visit[1] + Math.max(0, Math.round(age)));
  return [1, elapsed, Number(elapsed === RIDE_MS)];
}

// src/blanket.js
var MAT = 12;
var FLARE = 13;
var FLARE_MS = 7500;
var isHeading = (n) => Number.isInteger(n) && n >= 0 && n < 3600;
var isMat = (data) => Array.isArray(data) && data.length === 4 && isPose(data.slice(0, 3)) && Math.abs(data[3]) === 1 && Number.isInteger(data[3]);
var matKey = (data) => data.slice(0, 3).join(",");
function unpackMat(data) {
  const { x: cx, z: cz, yaw: yaw2 } = poseValues(data);
  const side = data[3];
  return {
    cx,
    cz,
    side,
    yaw: yaw2,
    group: Math.abs((data[0] + data[1]) % 6),
    x: cx + Math.cos(yaw2) * side * 0.415,
    z: cz + Math.sin(yaw2) * side * 0.415
  };
}
function seatsConflict(a, b) {
  if (matKey(a) === matKey(b)) return a[3] === b[3];
  const first = unpackMat(a), second = unpackMat(b);
  const dx = first.cx - second.cx, dz = first.cz - second.cz;
  const delta = first.yaw - second.yaw;
  const along = Math.abs(Math.cos(delta)), across = Math.abs(Math.sin(delta));
  const width = 1.264 * (1 + along) + 0.826 * across, height = 0.826 * (1 + along) + 1.264 * across;
  for (const { yaw: yaw2 } of [first, second]) {
    const co = Math.cos(yaw2), sn = Math.sin(yaw2);
    if (Math.abs(dx * co + dz * sn) >= width || Math.abs(-dx * sn + dz * co) >= height) return false;
  }
  return true;
}
function occupies(pose, data) {
  if (!isPose(pose) || !isMat(data)) return false;
  const s2 = unpackMat(data);
  return Math.hypot(pose[0] - s2.x * 100, pose[1] - s2.z * 100) < 3;
}

// src/star-seat.js
var SKY_YAW = -50 * Math.PI / 180;
var WISH_MS = 8400;
var clearings = [
  [171.1, -494.4],
  [170.53, -487.95],
  [171.38, -497.55],
  [170.25, -484.77],
  [171.66, -500.74],
  [169.97, -481.6]
];
var orchard = [
  [-746.84, -3131.42],
  [-747.22, -3136.25],
  [-746.49, -3126.72],
  [-747.38, -3141.02],
  [-746.24, -3122.07],
  [-745.92, -3117.26]
];
var atOrchard = (z) => z < -3100 && z > -3170;
function matSeat(id = 0, picnic = false) {
  const group = id >> 1;
  const [cx, cz] = (picnic ? orchard : clearings)[group];
  const side = id % 2 ? 1 : -1;
  const x = cx + Math.cos(SKY_YAW) * side * 0.415;
  const z = cz + Math.sin(SKY_YAW) * side * 0.415;
  return { x, z, cx, cz, side, group, yaw: SKY_YAW };
}
function atMat(pose, id) {
  const s2 = matSeat(id, atOrchard(pose?.[1] / 100));
  return !!pose && Math.abs(pose[0] - Math.round(s2.x * 100)) <= 2 && Math.abs(pose[1] - Math.round(s2.z * 100)) <= 2;
}

// server/room.js
var Room = class {
  members = /* @__PURE__ */ new Map();
  blooms = [];
  restore(ws, member) {
    if (!isSlot(member?.id)) return;
    this.members.set(ws, member);
    if (member.blooms?.length && member.blooms.at(-1)[1] > (this.blooms.at(-1)?.[1] ?? -Infinity))
      this.blooms = member.blooms;
  }
  save(ws, member) {
    if (this.blooms.length) member.blooms = this.blooms;
    else delete member.blooms;
    ws.serializeAttachment?.(member);
  }
  join(ws, now = Date.now()) {
    const ids = /* @__PURE__ */ new Set(), poses = [], watchers = [], seated = [], visitors = [], mats = [], flares = [], ornaments = [], swimmers = [];
    for (const [other, m2] of this.members) {
      if (other.readyState !== 1) {
        this.leave(other);
        continue;
      }
      ids.add(m2.id);
      if (m2.pose) poses.push([m2.id, ...m2.pose]);
      if (m2.swim && validSwimmer(m2.pose, m2.swim)) swimmers.push([m2.id, m2.swim]);
      if (m2.pose && m2.worn && isOrnament(m2.worn)) ornaments.push([m2.id, m2.worn]);
      if (m2.pose && Number.isFinite(m2.since)) watchers.push([m2.id, showCue(m2.since, now)]);
      if (m2.resting && atMat(m2.pose, m2.id)) seated.push(m2.id);
      if (m2.mat && occupies(m2.pose, m2.mat)) mats.push([m2.id, ...m2.mat]);
      if (m2.flare && now >= m2.firedAt && now - m2.firedAt < FLARE_MS)
        flares.push([m2.id, ...m2.flare, Math.round(now - m2.firedAt)]);
      if (m2.visit && atDeparture(m2.pose, m2.visit[0]))
        visitors.push([m2.id, ...advancedVisit(m2.visit, now - m2.visitAt)]);
    }
    const id = SCARVES.findIndex((_, i) => !ids.has(i));
    if (id < 0) {
      ws.send(JSON.stringify([FULL]));
      ws.close(4001, "Room full");
      return;
    }
    this.blooms = fresh(this.blooms, now);
    const m = { id, pose: null, budget: 22, at: now, lastAct: 0 };
    this.members.set(ws, m);
    this.save(ws, m);
    const greeting = [JOIN, id, poses];
    const extras = [
      watchers,
      seated,
      visitors,
      mats,
      flares,
      ornaments,
      swimmers,
      flowersFor(this.blooms, now)
    ];
    while (extras.length && !extras.at(-1).length) extras.pop();
    ws.send(JSON.stringify(greeting.concat(extras)));
  }
  multicast(sender, packet, garden = null) {
    const data = JSON.stringify(packet);
    const local = [ACT, JUMP, CHIME, TASTE].includes(packet[0]);
    const area = this.members.get(sender)?.visit?.[0];
    for (const [other, peer] of this.members) {
      if (other === sender || other.readyState !== 1) continue;
      if (local && peer.visit?.[0] !== area) continue;
      if (garden !== null && garden !== atOrchard(peer.pose?.[1] / 100)) continue;
      try {
        if (other.bufferedAmount > 65536) other.close(4002, "Slow client");
        else other.send(data);
      } catch {
        this.leave(other);
      }
    }
  }
  leave(ws) {
    const m = this.members.get(ws);
    if (!m) return;
    this.members.delete(ws);
    if (!this.members.size) this.blooms = [];
    else if (this.blooms.some((row) => row[2] === m.id)) {
      for (const row of this.blooms) if (row[2] === m.id) row[2] = -1;
      for (const [other, peer] of this.members) this.save(other, peer);
    }
    if (m.pose) this.multicast(ws, [LEFT, m.id]);
  }
  receive(ws, raw, now = Date.now()) {
    const m = this.members.get(ws);
    if (!m) return;
    const reject = () => {
      this.leave(ws);
      ws.close(4003, "Invalid packet");
    };
    m.budget = Math.min(22, m.budget + Math.max(0, now - m.at) * 0.016) - 1;
    m.at = now;
    if (m.budget < 0 || typeof raw !== "string" || raw.length > 80) return reject();
    if (raw === "[" + PING + "]") {
      ws.send(raw);
      return;
    }
    let packet;
    try {
      packet = JSON.parse(raw);
    } catch {
      return reject();
    }
    if (!Array.isArray(packet)) return reject();
    const [op, ...data] = packet;
    if (this.blooms.length && now - this.blooms[0][1] >= KEEP_MS) this.blooms = fresh(this.blooms, now);
    if (op === OFFER && data.length === 0) {
      const blocked = !canOffer(m.pose) || m.swim || m.visit || m.mat || m.resting || Number.isFinite(m.since) || now - (m.lastOffer ?? -Infinity) < BOW_MS - 170;
      const k = blocked ? -1 : spare(this.blooms, now);
      if (k < 0) {
        ws.send(JSON.stringify([OFFER, m.id]));
        return;
      }
      m.lastOffer = now;
      this.blooms = this.blooms.filter(([slot]) => slot !== k);
      for (const row of this.blooms) if (now - row[1] >= BOW_MS) row[2] = -1;
      this.blooms.push([k, now, m.id]);
      for (const [other, peer] of this.members) this.save(other, peer);
      this.multicast(null, [OFFER, m.id, k]);
      return;
    }
    if (op === MOVE && isPose(data)) {
      m.pose = data;
      if (m.swim && !validSwimmer(data, m.swim)) {
        m.swim = 0;
        this.multicast(ws, [SWIM, m.id, 0]);
      }
      if (m.mat && !occupies(data, m.mat)) {
        m.mat = null;
        this.multicast(ws, [MAT, m.id, 0]);
      }
      if (m.visit && !atDeparture(m.pose, m.visit[0])) {
        m.visit = null;
        this.multicast(ws, [VISIT, m.id, 0]);
      }
      if (m.resting && !atMat(data, m.id)) {
        m.resting = false;
        this.multicast(ws, [REST, m.id, 0]);
      }
    } else if (op === MAT && m.pose && (data.length === 1 && data[0] === 0 || isMat(data))) {
      if (data.length === 1) {
        if (!m.mat) return;
        m.mat = null;
      } else {
        if (m.visit || m.resting || m.swim || !occupies(m.pose, data)) return;
        if (m.mat && m.mat.every((v, i) => v === data[i])) return;
        for (const other of this.members.values()) {
          if (other !== m && other.mat && seatsConflict(other.mat, data)) {
            ws.send(JSON.stringify([MAT, m.id, 0]));
            return;
          }
        }
        m.mat = data;
      }
    } else if (op === FLARE && m.pose && data.length === 1 && isHeading(data[0])) {
      if (m.visit || m.resting || Number.isFinite(m.since)) return;
      const [x, z] = m.pose;
      for (const other of this.members.values()) {
        if (!other.flare) continue;
        if ((other === m || Math.hypot(other.flare[0] - x, other.flare[1] - z) < 24e3) && now - other.firedAt < FLARE_MS) {
          ws.send(JSON.stringify([FLARE, m.id, Math.max(1, Math.round(FLARE_MS - now + other.firedAt))]));
          return;
        }
      }
      const colour = (m.flare ? m.flare[3] + 1 : m.id) % 4;
      m.firedAt = now;
      m.flare = [x, z, data[0], colour];
      this.save(ws, m);
      const flash = [FLARE, m.id, ...m.flare, 0];
      ws.send(JSON.stringify(flash));
      this.multicast(ws, flash);
      return;
    } else if (op === VISIT && m.pose && isVisit(data)) {
      if (data[0]) {
        if (m.mat || m.resting || Number.isFinite(m.since) || !atDeparture(m.pose, data[0])) return;
        m.visit = data;
        m.visitAt = now;
      } else {
        if (!m.visit) return;
        m.visit = null;
      }
    } else if (op === CHIME && m.pose && data.length === 1 && isChime(data[0])) {
      if (m.visit?.[0] !== 4 || now - (m.lastChime ?? -Infinity) < 400) return;
      m.lastChime = now;
    } else if (op === REST && m.pose && data.length === 1 && (data[0] === 0 || data[0] === 1)) {
      if (Boolean(m.resting) === Boolean(data[0])) return;
      if (data[0] && (m.mat || m.visit || !atMat(m.pose, m.id))) return;
      m.resting = !!data[0];
    } else if (op === WISH && data.length === 0) {
      if (!m.resting || !atMat(m.pose, m.id)) return;
      const garden = atOrchard(m.pose[1] / 100);
      const field = garden ? "lastPetals" : "lastWish";
      for (const peer of this.members.values()) if (now - (peer[field] ?? -Infinity) < WISH_MS - 100) return;
      m[field] = now;
      this.save(ws, m);
      this.multicast(ws, [WISH, m.id], garden);
      return;
    } else if (op === SWIM && m.pose && data.length === 1 && isStroke(data[0])) {
      if ((m.swim || 0) === data[0] || !validSwimmer(m.pose, data[0])) return;
      if (data[0] && (m.mat || m.visit || m.resting)) return;
      m.swim = data[0];
    } else if (op === WEAR && m.pose && data.length === 1 && isOrnament(data[0])) {
      if ((m.worn || 0) === data[0]) return;
      m.worn = data[0];
    } else if (op === TASTE && m.pose && data.length === 1 && isSnack(data[0])) {
      if (now - (m.lastTaste ?? -Infinity) < 550) return;
      m.lastTaste = now;
    } else if (op === ACT && m.pose && data.length === 1 && isEmote(data[0])) {
      if (now - m.lastAct < 375) return;
      m.lastAct = now;
    } else if (op === JUMP && m.pose && data.length === 0) {
      if (now - (m.lastJump ?? -Infinity) < 620) return;
      m.lastJump = now;
    } else if (op === WATCH && m.pose && data.length === 1 && isCue(data[0])) {
      if (m.visit || Boolean(data[0]) === Number.isFinite(m.since)) return;
      m.since = data[0] ? now - (data[0] - 1) : null;
    } else return reject();
    this.save(ws, m);
    this.multicast(ws, [op, m.id, ...data]);
  }
};

// server/worker.js
var WalkRoom = class extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.room = new Room();
    for (const ws of ctx.getWebSockets()) this.room.restore(ws, ws.deserializeAttachment());
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("[5]", "[5]"));
  }
  fetch() {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    this.room.join(server);
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage(ws, message) {
    this.room.receive(ws, message);
  }
  webSocketClose(ws) {
    this.room.leave(ws);
    if (ws.readyState < 3) ws.close(1e3, "Goodbye");
  }
  webSocketError(ws) {
    this.room.leave(ws);
    if (ws.readyState < 2) ws.close(4e3, "Connection lost");
  }
};
var worker_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== "GET") return new Response(null, { status: 405 });
    if (url.pathname === API) {
      return Response.json({ kyoto: 1 }, { headers: { "Cache-Control": "no-store" } });
    }
    const id = roomURL(url.pathname);
    if (!id) return new Response(null, { status: 404 });
    if (request.headers.get("Origin") !== url.origin) return new Response(null, { status: 403 });
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket")
      return new Response(null, { status: 426 });
    const stub = env.WALK_ROOMS.get(env.WALK_ROOMS.idFromName(id));
    return stub.fetch(request);
  }
};
export {
  WalkRoom,
  worker_default as default
};
