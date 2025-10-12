# Roadmap: Shop & Economy

Priority: Medium

## Summary
Move the Shop to a server-validated flow with an item catalog and robust UI confirmation and error handling.

## Deliverables
- Server-side purchase validation endpoint
- Catalog management (server or static manifest)
- Improved Shop UI with confirmation dialogs and error states

## Subtasks
- [ ] Define item catalog schema
- [ ] Implement a purchase validation endpoint
- [ ] Update Shop UI to call the server and handle errors
- [ ] Add analytics/event hooks for purchases

## Acceptance Criteria
- Purchases are validated server-side and reflected in player state
- Shop UI shows success and error messages
