//! The signed-in member's profile photo.

use crate::client::{CustdClient, decode};
use crate::transport::Method;
use crate::{CurrentApplicationProfile, ImageFile, Result};

const PROFILE_PHOTO_PATH: &str = "/api/v1/app/profile/photo";

impl CustdClient {
    /// Replace the signed-in member's profile photo (PNG or WebP, at most 256 KiB).
    pub fn update_current_app_profile_photo(
        &self,
        photo: &ImageFile,
    ) -> Result<CurrentApplicationProfile> {
        self.write_profile_photo(Method::Put, photo)
    }

    /// Set the signed-in member's profile photo only if it was never set.
    pub fn initialize_current_app_profile_photo(
        &self,
        photo: &ImageFile,
    ) -> Result<CurrentApplicationProfile> {
        self.write_profile_photo(Method::Post, photo)
    }

    fn write_profile_photo(
        &self,
        method: Method,
        photo: &ImageFile,
    ) -> Result<CurrentApplicationProfile> {
        let content = Some((photo.content_type.as_str(), photo.bytes.clone()));
        decode(&self.send_bytes(method, PROFILE_PHOTO_PATH, content)?.body)
    }
}
