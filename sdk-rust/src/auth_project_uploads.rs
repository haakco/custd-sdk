//! Uploads of an auth project: brand images and the files of hosted-app and client releases.

use crate::api_path::path_value;
use crate::client::{CustdClient, OWNING_USER, decode, given_headers};
use crate::transport::Method;
use crate::{
    AuthProjectAppUploadedFile, AuthProjectBrandLogo, AuthProjectClientReleaseUploadedFile, Error,
    ImageFile, Result,
};

const IMAGE_BOUNDARY: &str = "custd-sdk-image-5f0c2a9e7b4d1386";

/// Coordinates identifying one file within a downloadable client release.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ClientReleaseFileTarget<'a> {
    pub os: &'a str,
    pub arch: &'a str,
    pub name: &'a str,
}

impl CustdClient {
    /// Upload an environment's sign-in brand logo (PNG or WebP).
    pub fn set_auth_project_brand_logo(
        &self,
        project_id: &str,
        environment_id: &str,
        logo: &ImageFile,
    ) -> Result<AuthProjectBrandLogo> {
        self.set_brand_image(project_id, environment_id, "logo", logo)
    }

    /// Upload an environment's browser-tab icon (PNG or WebP). Without one, its pages show the logo.
    pub fn set_auth_project_brand_favicon(
        &self,
        project_id: &str,
        environment_id: &str,
        favicon: &ImageFile,
    ) -> Result<AuthProjectBrandLogo> {
        self.set_brand_image(project_id, environment_id, "favicon", favicon)
    }

    fn owning_user_header(&self) -> Vec<(&'static str, &str)> {
        given_headers(&[(OWNING_USER, self.owning_user())])
    }

    fn set_brand_image(
        &self,
        project_id: &str,
        environment_id: &str,
        field: &str,
        image: &ImageFile,
    ) -> Result<AuthProjectBrandLogo> {
        let path = format!(
            "/api/v1/admin/auth-projects/{}/environments/{}/brand/{field}",
            path_value(project_id)?,
            path_value(environment_id)?
        );
        let content_type = format!("multipart/form-data; boundary={IMAGE_BOUNDARY}");
        let form = image_form(field, image)?;
        let response = self.send_bytes_with_headers(
            Method::Post,
            &path,
            &self.owning_user_header(),
            Some((&content_type, form)),
        )?;
        decode(&response.body)
    }

    /// Upload one file of a release; `file_path` is its manifest path, such as `assets/index.js`.
    pub fn upload_auth_project_app_release_file(
        &self,
        project_id: &str,
        environment_id: &str,
        release_id: &str,
        file_path: &str,
        bytes: &[u8],
    ) -> Result<AuthProjectAppUploadedFile> {
        let path = format!(
            "/api/v1/admin/auth-projects/{}/environments/{}/releases/{}/files?path={}",
            path_value(project_id)?,
            path_value(environment_id)?,
            path_value(release_id)?,
            path_value(file_path)?
        );
        let content = Some(("application/octet-stream", bytes.to_vec()));
        let headers = self.owning_user_header();
        decode(
            &self
                .send_bytes_with_headers(Method::Post, &path, &headers, content)?
                .body,
        )
    }

    /// Upload one file of a client release; bytes whose size or sha256 differ from the
    /// manifest are refused. Addressed by operating system, architecture and file name.
    pub fn upload_auth_project_client_release_file(
        &self,
        project_id: &str,
        environment_id: &str,
        release_id: &str,
        target: ClientReleaseFileTarget<'_>,
        bytes: &[u8],
    ) -> Result<AuthProjectClientReleaseUploadedFile> {
        let path = format!(
            "/api/v1/admin/auth-projects/{}/environments/{}/client-releases/{}/files/{}/{}/{}",
            path_value(project_id)?,
            path_value(environment_id)?,
            path_value(release_id)?,
            path_value(target.os)?,
            path_value(target.arch)?,
            path_value(target.name)?
        );
        let content = Some(("application/octet-stream", bytes.to_vec()));
        let headers = self.owning_user_header();
        decode(
            &self
                .send_bytes_with_headers(Method::Post, &path, &headers, content)?
                .body,
        )
    }
}

/// A `multipart/form-data` body with one image file part.
fn image_form(field: &str, image: &ImageFile) -> Result<Vec<u8>> {
    let boundary = IMAGE_BOUNDARY.as_bytes();
    if image
        .bytes
        .windows(boundary.len())
        .any(|window| window == boundary)
    {
        return Err(Error::InvalidInput(
            "the image contains the multipart boundary".to_owned(),
        ));
    }
    let mut form = format!(
        "--{IMAGE_BOUNDARY}\r\nContent-Disposition: form-data; name=\"{field}\"; filename=\"{field}\"\r\nContent-Type: {}\r\n\r\n",
        image.content_type
    )
    .into_bytes();
    form.extend_from_slice(&image.bytes);
    form.extend_from_slice(format!("\r\n--{IMAGE_BOUNDARY}--\r\n").as_bytes());
    Ok(form)
}
