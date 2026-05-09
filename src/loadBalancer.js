
// initial Nodes
const nodes = [
  { id: "Node-A", weight: 3, healthy: true },
  { id: "Node-B", weight: 2, healthy: true },
  { id: "Node-C", weight: 1, healthy: true },
];

// Metrics
const metrics = {
  totalRequests: 0,
  routingLog: [],
  nodeCounts: {},   
  nodeRateLimits: {}, 
};

nodes.forEach((n) => (metrics.nodeCounts[n.id] = 0));

// Rate-limit config
const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 60_000;

// Deterministic 32-bit hash (FNV-1a)
function simpleHash(str) {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = (hash * 16777619) >>> 0;
  }
  return hash;
}

// Consistent Hashing Ring
function buildVirtualRing(nodeList, virtualNodes = 150) {
  const ring = [];
  nodeList.forEach((node) => {
    const slots = (node.weight || 1) * virtualNodes;
    for (let v = 0; v < slots; v++) {
      ring.push({ hash: simpleHash(`${node.id}:${v}`), nodeId: node.id });
    }
  });
  ring.sort((a, b) => a.hash - b.hash);
  return ring;
}


function getNodeFromRing(ring, ip) {
  const ipHash = simpleHash(ip);
  for (const slot of ring) {
    if (slot.hash >= ipHash) return slot.nodeId;
  }
  return ring[0].nodeId; 
}

// Changes in No of Nodes
function addNode(id, weight = 1) {
  if (!id || typeof id !== "string" || id.trim() === "") {
    return { success: false, error: "Node id must be a non-empty string" };
  }
  id = id.trim();
  if (nodes.find((n) => n.id === id)) {
    return { success: false, error: `Node "${id}" already exists` };
  }
  if (weight < 1 || weight > 10) {
    return { success: false, error: "weight must be between 1 and 10" };
  }
  nodes.push({ id, weight, healthy: true });
  metrics.nodeCounts[id] = 0;
  console.log(`[NODE ADDED]    ${id}  (weight=${weight})`);
  return { success: true, node: { id, weight, healthy: true } };
}


function removeNode(id) {
  const index = nodes.findIndex((n) => n.id === id);
  if (index === -1) {
    return { success: false, error: `Node "${id}" not found` };
  }
  nodes.splice(index, 1);
  console.log(`[NODE REMOVED]  ${id}`);
  return { success: true };
}


// Health Checks
function getHealthyNodes() {
  return nodes.filter((n) => n.healthy);
}

function setNodeHealth(nodeId, healthy) {
  const node = nodes.find((n) => n.id === nodeId);
  if (!node) return false;
  node.healthy = healthy;
  console.log(`[HEALTH]  ${nodeId}  →  ${healthy ? "UP" : "DOWN"}`);
  return true;
}

// Rate Limiter
function isRateLimited(ip) {
  const now = Date.now();
  if (!metrics.nodeRateLimits[ip]) {
    metrics.nodeRateLimits[ip] = { count: 0, windowStart: now };
  }
  const entry = metrics.nodeRateLimits[ip];
  if (now - entry.windowStart > RATE_WINDOW_MS) {
    entry.count = 0;
    entry.windowStart = now;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT;
}

// Logging
function identifyNode(ip, selectedNode, rateLimited = false) {
  const entry = { timestamp: new Date().toISOString(), ip, node: selectedNode, rateLimited };
  console.log(
    `[${entry.timestamp}]  IP: ${ip.padEnd(15)}  →  ${selectedNode}${rateLimited ? "  ⚠ RATE LIMITED" : ""}`
  );
  metrics.routingLog.unshift(entry);
  if (metrics.routingLog.length > 100) metrics.routingLog.pop();
  if (!rateLimited && selectedNode !== "BLOCKED") {
    metrics.nodeCounts[selectedNode] = (metrics.nodeCounts[selectedNode] || 0) + 1;
  }
}

// Main Load Balancer
function LoadBalancer(ip) {
  metrics.totalRequests += 1;

  if (isRateLimited(ip)) {
    identifyNode(ip, "BLOCKED", true);
    return { node: null, blocked: true, reason: "Rate limit exceeded" };
  }

  const healthy = getHealthyNodes();
  if (healthy.length === 0) {
    console.log(`[WARN] No healthy nodes available for IP: ${ip}`);
    return { node: null, blocked: false, reason: "No healthy nodes" };
  }

  const ring = buildVirtualRing(healthy);
  const selectedNodeId = getNodeFromRing(ring, ip);
  identifyNode(ip, selectedNodeId);
  return { node: selectedNodeId, blocked: false };
}

//  Helpers 
function generateRandomIP() {
  return Array.from({ length: 4 }, () => Math.floor(Math.random() * 256)).join(".");
}


function simulateTraffic(requestCount = 5) {
  console.log(`\n── Simulating ${requestCount} requests ──`);
  for (let i = 0; i < requestCount; i++) LoadBalancer(generateRandomIP());
  console.log("── Simulation complete ──\n");
}

module.exports = {
  nodes,
  metrics,
  LoadBalancer,
  generateRandomIP,
  simulateTraffic,
  addNode,
  removeNode,
  setNodeHealth,
  getHealthyNodes,
};
