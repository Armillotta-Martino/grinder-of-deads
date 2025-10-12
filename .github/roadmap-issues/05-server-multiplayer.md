# Roadmap: Server & Multiplayer Baseline

Priority: Long-term

## Summary
Create a server skeleton, define state sync approach and provide a `ServerPanel` UI for testing connections and latency.

## Deliverables
- Server skeleton (express endpoints)
- `ServerPanel` UI to test client-server interaction
- Initial plan for state synchronization (diffs, snapshot, or lock-step)

## Subtasks
- [ ] Define server API: join, fetch state, purchase, heartbeat
- [ ] Implement a minimal express-based server that returns initial state
- [ ] Add `ServerPanel` UI to connect and show latency

## Acceptance Criteria
- Client can connect to server and fetch state; server validates purchases (stubbed OK)
