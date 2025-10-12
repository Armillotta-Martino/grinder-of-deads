# Roadmap: Audio & Music

Priority: High

## Summary
Add a global AudioManager and an `AudioControls` UI for music and SFX volume/mute. Persist audio preferences and play lobby music.

## Deliverables
- `AudioManager` abstraction
- `AudioControls` UI with sliders and mute toggles
- Persistent settings in localStorage

## Subtasks
- [ ] Create `AudioManager` wrapper for Web Audio / HTMLAudio
- [ ] Implement `AudioControls` UI and wire it to `AudioManager`
- [ ] Persist settings to localStorage
- [ ] Add lobby and gameplay music and implement crossfade

## Acceptance Criteria
- Audio toggles and volume sliders work and persist between sessions
- Music plays in the lobby and crossfades when gameplay starts
