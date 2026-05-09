const express = require("express");
const path = require("path");
const {
  nodes,
  metrics,
  LoadBalancer,
  generateRandomIP,
  simulateTraffic,
  addNode,
  removeNode,
  setNodeHealth,
  getHealthyNodes,
} = require("./src/loadBalancer");

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Route an IP
app.get("/route", (req, res) => {
  const ip = req.query.ip || generateRandomIP();
  const result = LoadBalancer(ip);
  if (result.blocked) return res.status(429).json({ ip, ...result });
  if (!result.node)   return res.status(503).json({ ip, ...result });
  res.json({ ip, node: result.node, success: true });
});

// Simulate N requests 
app.post("/simulate", (req, res) => {
  const count = Math.min(parseInt(req.body.count) || 10, 100);
  simulateTraffic(count);
  res.json({ simulated: count });
});

// List all nodes
app.get("/nodes", (req, res) => {
  res.json(nodes.map((n) => ({ ...n, requests: metrics.nodeCounts[n.id] || 0 })));
});

// Add a new node 
app.post("/nodes", (req, res) => {
  const { id, weight = 1 } = req.body;
  const result = addNode(id, parseInt(weight));
  if (!result.success) return res.status(400).json({ error: result.error });
  res.status(201).json(result.node);
});

// Remove a node
app.delete("/nodes/:id", (req, res) => {
  const result = removeNode(req.params.id);
  if (!result.success) return res.status(404).json({ error: result.error });
  res.json({ message: `${req.params.id} removed` });
});

// Toggle health
app.patch("/nodes/:id/health", (req, res) => {
  const { healthy } = req.body;
  if (typeof healthy !== "boolean")
    return res.status(400).json({ error: "`healthy` must be a boolean" });
  const ok = setNodeHealth(req.params.id, healthy);
  if (!ok) return res.status(404).json({ error: "Node not found" });
  res.json({ nodeId: req.params.id, healthy });
});

// Update weight 
app.patch("/nodes/:id/weight", (req, res) => {
  const weight = parseInt(req.body.weight);
  if (!weight || weight < 1 || weight > 10)
    return res.status(400).json({ error: "`weight` must be 1–10" });
  const node = nodes.find((n) => n.id === req.params.id);
  if (!node) return res.status(404).json({ error: "Node not found" });
  node.weight = weight;
  res.json({ nodeId: req.params.id, weight });
});

// Metrics
app.get("/metrics", (req, res) => {
  res.json({
    totalRequests: metrics.totalRequests,
    nodeCounts: metrics.nodeCounts,
    recentLog: metrics.routingLog.slice(0, 20),
    healthyNodes: getHealthyNodes().map((n) => n.id),
  });
});

// Dashboard
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\nLoad Balancer API - http://localhost:${PORT}`);
  console.log(`Dashboard - http://localhost:${PORT}/\n`);
  simulateTraffic(10);
});
