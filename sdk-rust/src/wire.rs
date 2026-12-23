//! Reading what Custd writes.

use serde::{Deserialize, Deserializer};

/// Decodes a JSON `null` as empty; Custd serialises an empty Go slice or map as `null`.
pub(crate) fn null_as_empty<'de, D, T>(deserializer: D) -> std::result::Result<T, D::Error>
where
    D: Deserializer<'de>,
    T: Deserialize<'de> + Default,
{
    Ok(Option::<T>::deserialize(deserializer)?.unwrap_or_default())
}
