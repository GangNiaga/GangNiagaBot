//! Global voice dictation policy: whether and how a transcript may be inserted into the
//! person's foreground application.
//!
//! The recognizer itself (microphone, language model, phrases) lives in `speech`. This module
//! owns the gating that makes dictation safe to use anywhere:
//!
//! - the language to transcribe (English or Bahasa Melayu),
//! - whether the foreground target is authorized and still unchanged,
//! - password and other secret fields are never inserted into,
//! - the clipboard is preserved or avoided,
//! - a confirmation precedes insertion, and the person can stop or revoke at any time.

use serde::{Deserialize, Serialize};

/// The languages global dictation transcribes.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DictationLanguage {
    #[default]
    English,
    BahasaMelayu,
}

impl DictationLanguage {
    /// The BCP 47 tag handed to the system recognizer (`speech::language_tag` accepts it).
    pub fn tag(self) -> &'static str {
        match self {
            DictationLanguage::English => "en-US",
            DictationLanguage::BahasaMelayu => "ms-MY",
        }
    }
}

/// A foreground application that dictation may insert into, observed at insertion time.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ForegroundTarget {
    /// The application's bundle or package identifier.
    pub app_id: String,
    /// A human name shown in the confirmation prompt.
    pub name: String,
    /// Whether this app is on the person's authorized list.
    pub authorized: bool,
    /// Whether the target is unchanged since dictation began (no navigation or focus change).
    pub unchanged: bool,
    /// Whether the focused field is a password or other secret field.
    pub secret: bool,
}

impl ForegroundTarget {
    /// Whether insertion into this target is permitted: authorized, still unchanged, and not a
    /// secret field. Any failure denies insertion.
    pub fn insertable(&self) -> bool {
        self.authorized && self.unchanged && !self.secret
    }
}

/// How dictation treats the person's clipboard.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ClipboardHandling {
    /// Paste only after restoring whatever was on the clipboard before dictation.
    #[default]
    Preserve,
    /// Never touch the clipboard; insert by typing instead.
    Avoid,
}

/// Where a confirmation stands before a transcript is inserted.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Confirmation {
    /// Waiting for the person to confirm the target and transcript.
    #[default]
    Pending,
    /// The person confirmed: insertion is gated only on `insertable`.
    Confirmed,
    /// The person declined: no insertion.
    Declined,
    /// The person revoked dictation entirely: no insertion, no restart without a new session.
    Revoked,
}

/// One global dictation session: its language, target, clipboard rule, confirmation, transcript,
/// microphone level, and stop/revoke state.
pub struct GlobalDictationSession {
    pub language: DictationLanguage,
    pub target: Option<ForegroundTarget>,
    pub clipboard: ClipboardHandling,
    pub confirmation: Confirmation,
    pub transcript: String,
    pub stopped: bool,
    pub revoked: bool,
    /// The loudest microphone sample so far, in dBFS (`speech::diagnostics::dbfs`).
    pub mic_level: i32,
}

impl GlobalDictationSession {
    /// Begins a session in `language`, with `clipboard` deciding whether the clipboard is touched.
    pub fn new(language: DictationLanguage, clipboard: ClipboardHandling) -> Self {
        Self {
            language,
            target: None,
            clipboard,
            confirmation: Confirmation::Pending,
            transcript: String::new(),
            stopped: false,
            revoked: false,
            mic_level: -120,
        }
    }

    /// Records the foreground target observed just before insertion.
    pub fn set_target(&mut self, target: ForegroundTarget) {
        self.target = Some(target);
    }

    /// Appends interim words from the recognizer.
    pub fn set_transcript(&mut self, text: String) {
        self.transcript = text.trim().to_string();
    }

    /// Updates the live microphone level shown by the indicator.
    pub fn set_mic_level(&mut self, level: i32) {
        self.mic_level = level;
    }

    /// Whether the recognizer is still listening (not stopped or revoked).
    pub fn is_listening(&self) -> bool {
        !self.stopped && !self.revoked
    }

    /// Whether a transcript may be inserted right now: listening, confirmed, and the target
    /// is authorized, unchanged, and not secret.
    pub fn insert_allowed(&self) -> bool {
        self.is_listening()
            && matches!(self.confirmation, Confirmation::Confirmed)
            && self
                .target
                .as_ref()
                .is_some_and(|target| target.insertable())
    }

    /// The person confirms the target and transcript.
    pub fn confirm(&mut self) {
        if !self.revoked {
            self.confirmation = Confirmation::Confirmed;
        }
    }

    /// The person declines insertion.
    pub fn decline(&mut self) {
        if !self.revoked {
            self.confirmation = Confirmation::Declined;
        }
    }

    /// Stops listening and keeps any confirmed transcript from being inserted.
    pub fn stop(&mut self) {
        self.stopped = true;
    }

    /// Revokes dictation: no insertion, and a new session is required to dictate again.
    pub fn revoke(&mut self) {
        self.revoked = true;
        self.stopped = true;
        self.confirmation = Confirmation::Revoked;
    }
}

impl Default for GlobalDictationSession {
    fn default() -> Self {
        Self::new(DictationLanguage::default(), ClipboardHandling::default())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn target(authorized: bool, unchanged: bool, secret: bool) -> ForegroundTarget {
        ForegroundTarget {
            app_id: "com.example.target".into(),
            name: "Target".into(),
            authorized,
            unchanged,
            secret,
        }
    }

    #[test]
    fn english_and_bahasa_melayu_have_bcp47_tags() {
        assert_eq!(DictationLanguage::English.tag(), "en-US");
        assert_eq!(DictationLanguage::BahasaMelayu.tag(), "ms-MY");
        assert_eq!(DictationLanguage::default(), DictationLanguage::English);
    }

    #[test]
    fn default_clipboard_preserves() {
        assert_eq!(ClipboardHandling::default(), ClipboardHandling::Preserve);
    }

    #[test]
    fn an_authorized_unchanged_non_secret_target_is_insertable() {
        assert!(target(true, true, false).insertable());
    }

    #[test]
    fn an_unauthorized_target_is_not_insertable() {
        assert!(!target(false, true, false).insertable());
    }

    #[test]
    fn a_changed_target_is_not_insertable() {
        assert!(!target(true, false, false).insertable());
    }

    #[test]
    fn a_secret_password_field_is_not_insertable() {
        assert!(!target(true, true, true).insertable());
    }

    #[test]
    fn every_combination_of_a_failing_condition_denies_insertion() {
        for authorized in [true, false] {
            for unchanged in [true, false] {
                for secret in [true, false] {
                    let expected = authorized && unchanged && !secret;
                    assert_eq!(
                        target(authorized, unchanged, secret).insertable(),
                        expected,
                        "{authorized} {unchanged} {secret}"
                    );
                }
            }
        }
    }

    #[test]
    fn a_new_session_is_pending_and_not_insertable() {
        let session =
            GlobalDictationSession::new(DictationLanguage::English, ClipboardHandling::Avoid);
        assert_eq!(session.confirmation, Confirmation::Pending);
        assert!(!session.insert_allowed());
        assert!(session.is_listening());
    }

    #[test]
    fn confirming_without_a_target_still_denies_insertion() {
        let mut session = GlobalDictationSession::default();
        session.confirm();
        assert_eq!(session.confirmation, Confirmation::Confirmed);
        assert!(!session.insert_allowed());
    }

    #[test]
    fn confirming_an_insertable_target_allows_insertion() {
        let mut session = GlobalDictationSession::default();
        session.set_target(target(true, true, false));
        session.set_transcript("Sila semak invois.".into());
        session.confirm();
        assert!(session.insert_allowed());
    }

    #[test]
    fn declining_denies_insertion_even_for_an_insertable_target() {
        let mut session = GlobalDictationSession::default();
        session.set_target(target(true, true, false));
        session.confirm();
        session.decline();
        assert_eq!(session.confirmation, Confirmation::Declined);
        assert!(!session.insert_allowed());
    }

    #[test]
    fn a_secret_field_denies_insertion_even_after_confirmation() {
        let mut session = GlobalDictationSession::default();
        session.set_target(target(true, true, true));
        session.confirm();
        assert!(!session.insert_allowed());
    }

    #[test]
    fn stopping_denies_insertion() {
        let mut session = GlobalDictationSession::default();
        session.set_target(target(true, true, false));
        session.confirm();
        assert!(session.insert_allowed());
        session.stop();
        assert!(!session.is_listening());
        assert!(!session.insert_allowed());
    }

    #[test]
    fn revoking_denies_insertion_and_requires_a_new_session() {
        let mut session = GlobalDictationSession::default();
        session.set_target(target(true, true, false));
        session.confirm();
        assert!(session.insert_allowed());
        session.revoke();
        assert!(!session.is_listening());
        assert!(!session.insert_allowed());
        assert_eq!(session.confirmation, Confirmation::Revoked);
        // Confirming again after revoke does not reopen insertion.
        session.confirm();
        assert_eq!(session.confirmation, Confirmation::Revoked);
        assert!(!session.insert_allowed());
    }

    #[test]
    fn revoking_blocks_decline_and_confirm_transitions() {
        let mut session = GlobalDictationSession::default();
        session.revoke();
        session.confirm();
        session.decline();
        assert_eq!(session.confirmation, Confirmation::Revoked);
    }

    #[test]
    fn microphone_level_is_tracked_for_the_indicator() {
        let mut session = GlobalDictationSession::default();
        session.set_mic_level(-35);
        assert_eq!(session.mic_level, -35);
        session.set_mic_level(-60);
        assert_eq!(session.mic_level, -60);
    }

    #[test]
    fn transcript_is_trimmed_and_stored() {
        let mut session = GlobalDictationSession::default();
        session.set_transcript("  Sila semak invois.  ".into());
        assert_eq!(session.transcript, "Sila semak invois.");
    }

    #[test]
    fn the_default_session_uses_english_and_preserves_clipboard() {
        let session = GlobalDictationSession::default();
        assert_eq!(session.language, DictationLanguage::English);
        assert_eq!(session.clipboard, ClipboardHandling::Preserve);
        assert_eq!(session.mic_level, -120);
    }
}
