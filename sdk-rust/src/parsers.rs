//! What source framing makes of a previewed record.

use serde::{Deserialize, Serialize};

/// What source framing made of one previewed record.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ParserFramingOutcome {
    Complete,
    Malformed,
    Incomplete,
    Oversize,
}
