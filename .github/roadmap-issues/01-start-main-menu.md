# Roadmap: Start / Main Menu

Priority: High

## Summary
Implement a Start Menu that allows players to start the game, open options, and view credits. The menu should be accessible on first load and via Esc.

## Deliverables
- `StartMenu` UI component
- Start / Options / Credits buttons
- Keyboard and gamepad navigation

## Subtasks
- [ ] Create `StartMenu` component (DOM overlay)
- [ ] Implement `startGame` event and hook into boot flow
- [ ] Implement `openOptions` event and options panel
- [ ] Add keyboard/gamepad navigation and accessible focus
- [ ] Add tests for the basic menu interactions

## Acceptance Criteria
- Player can start a game from the menu.
- Options panel opens and audio settings can be adjusted (stub OK).
- Menu is reachable on initial load and via `Esc` key.

## Notes
- This item should be implemented early — it improves onboarding significantly.
