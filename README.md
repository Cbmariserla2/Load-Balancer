# Load Balancer — TASK 3

A Node.js/Express load balancer with **Consistent Hashing**, weighted routing, health checks, rate limiting, and a live dashboard.


```bash
# 1. Install dependencies
npm install

# 2. Start the server
node server.js
```

Open **http://localhost:3000** in the browser for the live dashboard.


## Algorithm — Consistent Hashing

The original code used random node selection — this has been replaced with a **consistent hashing ring**.

### How it works

1. Each node is assigned `weight × 150` virtual slots on a sorted hash ring.
2. An incoming IP address is hashed to a 32-bit integer using FNV-1a.
3. The ring is scanned for the first slot ≥ the IP hash (with wrap-around).
4. That slot's node handles the request.

## Project Structure

```
load-balancer/
├── server.js              # Express API + routes
├── src/
│   └── loadBalancer.js    # Core algorithm
├── public/
│   └── index.html         # Live dashboard
├── package.json
└── README.md
```
