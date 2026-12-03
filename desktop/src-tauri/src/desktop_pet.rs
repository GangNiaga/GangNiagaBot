//! Native opt-in Desktop Pet overlay state, idle-only roaming bounds, and persistence.
//!
//! Security & privacy invariants (LIVE-02):
//! - Strictly opt-in (`enabled: false` by default).
//! - Persists only window geometry and UI preferences; never stores chat text, prompts,
//!   tokens, or private conversation data.
//! - Idle-only roaming: never moves while working, awaiting approval, dragging, typing
//!   in the quick composer, or when reduced motion is active.

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

pub const PET_WINDOW_LABEL: &str = "desktop-pet";
pub const MIN_PET_WIDTH: f64 = 200.0;
pub const MAX_PET_WIDTH: f64 = 420.0;
pub const MIN_PET_HEIGHT: f64 = 240.0;
pub const MAX_PET_HEIGHT: f64 = 520.0;
pub const DEFAULT_PET_WIDTH: f64 = 260.0;
pub const DEFAULT_PET_HEIGHT: f64 = 320.0;
const APPROVED_CHARACTERS: [&str; 6] = [
    "boss",
    "operator",
    "broker",
    "engineer",
    "archivist",
    "runner",
];

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopPetState {
    pub enabled: bool,
    pub visible: bool,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub roaming: bool,
    pub reduced_motion: bool,
    pub character_id: String,
}

impl Default for DesktopPetState {
    fn default() -> Self {
        Self {
            enabled: false,
            visible: false,
            x: 64.0,
            y: 64.0,
            width: DEFAULT_PET_WIDTH,
            height: DEFAULT_PET_HEIGHT,
            roaming: true,
            reduced_motion: false,
            character_id: "boss".to_string(),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct WorkArea {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PetRoamBlockReason {
    Disabled,
    Hidden,
    RoamingOff,
    ReducedMotion,
    Dragging,
    ComposerOpen,
    NotIdle,
}

impl DesktopPetState {
    /// Clamp dimensions and position inside safe bounds (and optional screen work area).
    pub fn clamp(&mut self, area: Option<WorkArea>) {
        self.width = sanitize(self.width, DEFAULT_PET_WIDTH).clamp(MIN_PET_WIDTH, MAX_PET_WIDTH);
        self.height =
            sanitize(self.height, DEFAULT_PET_HEIGHT).clamp(MIN_PET_HEIGHT, MAX_PET_HEIGHT);
        self.x = sanitize(self.x, 64.0);
        self.y = sanitize(self.y, 64.0);

        if let Some(work) = area {
            let max_x = (work.x + work.width - self.width).max(work.x);
            let max_y = (work.y + work.height - self.height).max(work.y);
            self.x = self.x.clamp(work.x, max_x);
            self.y = self.y.clamp(work.y, max_y);
        }

        if !APPROVED_CHARACTERS.contains(&self.character_id.as_str()) {
            self.character_id = "boss".to_string();
        }
    }

    pub fn set_character(&mut self, id: &str) -> Result<(), String> {
        if APPROVED_CHARACTERS.contains(&id) {
            self.character_id = id.to_string();
            Ok(())
        } else {
            Err(format!("Unsupported character id: {id}"))
        }
    }

    /// Computes whether roaming is permitted and returns the next clamped coordinates.
    /// Strictly enforces idle-only (`phase == "quiet"`) movement.
    pub fn step_roam(
        &mut self,
        phase: &str,
        dragging: bool,
        composer_open: bool,
        delta_x: f64,
        delta_y: f64,
        area: WorkArea,
    ) -> Result<(f64, f64), PetRoamBlockReason> {
        if !self.enabled {
            return Err(PetRoamBlockReason::Disabled);
        }
        if !self.visible {
            return Err(PetRoamBlockReason::Hidden);
        }
        if !self.roaming {
            return Err(PetRoamBlockReason::RoamingOff);
        }
        if self.reduced_motion {
            return Err(PetRoamBlockReason::ReducedMotion);
        }
        if dragging {
            return Err(PetRoamBlockReason::Dragging);
        }
        if composer_open {
            return Err(PetRoamBlockReason::ComposerOpen);
        }
        if phase != "quiet" {
            return Err(PetRoamBlockReason::NotIdle);
        }
        self.x += sanitize(delta_x, 0.0);
        self.y += sanitize(delta_y, 0.0);
        self.clamp(Some(area));
        Ok((self.x, self.y))
    }
}

fn sanitize(value: f64, fallback: f64) -> f64 {
    if value.is_finite() {
        value
    } else {
        fallback
    }
}

pub fn state_path(data_dir: &Path) -> PathBuf {
    data_dir.join("desktop-pet.json")
}

pub fn load_state(data_dir: &Path) -> DesktopPetState {
    let mut state = std::fs::read_to_string(state_path(data_dir))
        .ok()
        .and_then(|raw| serde_json::from_str::<DesktopPetState>(&raw).ok())
        .unwrap_or_default();
    state.clamp(None);
    state
}

pub fn save_state(data_dir: &Path, state: &DesktopPetState) -> std::io::Result<()> {
    let mut clean = state.clone();
    clean.clamp(None);
    std::fs::create_dir_all(data_dir)?;
    std::fs::write(
        state_path(data_dir),
        serde_json::to_string_pretty(&clean).unwrap_or_default(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    const SCREEN: WorkArea = WorkArea {
        x: 0.0,
        y: 0.0,
        width: 1920.0,
        height: 1040.0,
    };

    #[test]
    fn default_pet_is_opt_in_disabled_and_hidden() {
        let state = DesktopPetState::default();
        assert!(!state.enabled);
        assert!(!state.visible);
        assert_eq!(state.character_id, "boss");
    }

    #[test]
    fn roaming_only_moves_when_idle_and_unobstructed() {
        let mut state = DesktopPetState {
            enabled: true,
            visible: true,
            x: 100.0,
            y: 100.0,
            ..Default::default()
        };

        assert_eq!(
            state.step_roam("working", false, false, 24.0, 0.0, SCREEN),
            Err(PetRoamBlockReason::NotIdle)
        );
        assert_eq!(
            state.step_roam("approval", false, false, 24.0, 0.0, SCREEN),
            Err(PetRoamBlockReason::NotIdle)
        );
        assert_eq!(
            state.step_roam("quiet", true, false, 24.0, 0.0, SCREEN),
            Err(PetRoamBlockReason::Dragging)
        );
        assert_eq!(
            state.step_roam("quiet", false, true, 24.0, 0.0, SCREEN),
            Err(PetRoamBlockReason::ComposerOpen)
        );

        state.reduced_motion = true;
        assert_eq!(
            state.step_roam("quiet", false, false, 24.0, 0.0, SCREEN),
            Err(PetRoamBlockReason::ReducedMotion)
        );

        state.reduced_motion = false;
        assert_eq!(
            state.step_roam("quiet", false, false, 24.0, -10.0, SCREEN),
            Ok((124.0, 90.0))
        );
    }

    #[test]
    fn bounds_clamp_inside_work_area_and_reject_unknown_characters() {
        let mut state = DesktopPetState {
            enabled: true,
            visible: true,
            x: 9999.0,
            y: -50.0,
            width: 50.0,
            height: 999.0,
            character_id: "unknown".into(),
            ..Default::default()
        };
        state.clamp(Some(SCREEN));
        assert_eq!(state.width, MIN_PET_WIDTH);
        assert_eq!(state.height, MAX_PET_HEIGHT);
        assert_eq!(state.x, 1920.0 - MIN_PET_WIDTH);
        assert_eq!(state.y, 0.0);
        assert_eq!(state.character_id, "boss");
        assert!(state.set_character("operator").is_ok());
        assert!(state.set_character("malicious").is_err());
    }

    #[test]
    fn persistence_round_trips_without_private_fields() {
        let dir = std::env::temp_dir().join(format!(
            "gn-pet-test-{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let mut state = DesktopPetState {
            enabled: true,
            visible: true,
            x: 240.0,
            y: 180.0,
            width: 280.0,
            height: 340.0,
            roaming: false,
            reduced_motion: true,
            character_id: "engineer".into(),
        };
        save_state(&dir, &state).expect("save pet state");
        let loaded = load_state(&dir);
        state.clamp(None);
        assert_eq!(loaded, state);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
