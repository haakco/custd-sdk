//! Offboarding archive and subject export downloads, which stream into the caller's writer instead of
//! memory and are checked against the server's checksum.

use std::io;
use std::io::Write;

use crate::api_path::{api_path, path_value};
use crate::client::CustdClient;
use crate::transport::HttpStream;
use crate::uploads::{REQUEST_ID_HEADER, copy_download, stream_content_type};
use crate::{Error, Result, SubjectExportScope};

/// What a tenant offboarding archive download answered with, checked against the server's
/// `X-Checksum-SHA256` and `Content-Length` headers; the archive went to the caller's writer.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OffboardingDownload {
    pub content_type: String,
    /// The server's `X-Request-Id`, when it sent one.
    pub request_id: Option<String>,
    /// Lowercase hex SHA-256 of the archive.
    pub checksum_sha256: String,
    pub byte_size: u64,
}

/// What a subject export bundle download answered with, checked against the server's
/// `X-Checksum-SHA256` and `Content-Length` headers; the bundle went to the caller's writer.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SubjectExportDownload {
    pub content_type: String,
    /// The server's `X-Request-Id`, when it sent one.
    pub request_id: Option<String>,
    /// Lowercase hex SHA-256 of the bundle.
    pub checksum_sha256: String,
    pub byte_size: u64,
}

impl CustdClient {
    /// Download a finished offboarding request's export archive, streaming it into `sink`. A
    /// missing or invalid checksum or length header is refused before anything is written. The
    /// checksum and length are verified once the archive has arrived; on a mismatch the error is
    /// returned after the bytes were written, so the caller must discard what `sink` received.
    pub fn download_offboarding(
        &self,
        request_uuid: &str,
        sink: &mut impl Write,
    ) -> Result<OffboardingDownload> {
        let path = format!(
            "/api/v1/admin/offboarding/requests/{}/download",
            path_value(request_uuid)?
        );
        let mut stream = self.stream_get(&path)?;
        let (checksum_sha256, byte_size) =
            write_verified_download(&mut stream, sink, "offboarding download")?;
        Ok(OffboardingDownload {
            content_type: stream_content_type(&stream),
            request_id: stream.header(REQUEST_ID_HEADER).map(str::to_owned),
            checksum_sha256,
            byte_size,
        })
    }

    /// Download one artifact (access or portability) of a completed subject export, streaming it
    /// into `sink`. A missing or invalid checksum or length header is refused before anything is
    /// written. The checksum and length are verified once the bundle has arrived; on a mismatch the
    /// error is returned after the bytes were written, so the caller must discard what `sink`
    /// received. An expired export answers 410: request a new export.
    pub fn download_subject_export(
        &self,
        request_id: &str,
        scope: SubjectExportScope,
        company_slug: Option<&str>,
        sink: &mut impl Write,
    ) -> Result<SubjectExportDownload> {
        let path = api_path(
            format!(
                "/api/v1/admin/subject-exports/{}/download",
                path_value(request_id)?
            ),
            &[("scope", Some(scope.as_str().to_owned()))],
            company_slug,
        );
        let mut stream = self.stream_get(&path)?;
        let (checksum_sha256, byte_size) =
            write_verified_download(&mut stream, sink, "subject export download")?;
        Ok(SubjectExportDownload {
            content_type: stream_content_type(&stream),
            request_id: stream.header(REQUEST_ID_HEADER).map(str::to_owned),
            checksum_sha256,
            byte_size,
        })
    }
}

/// Copies a file download into `sink`, refusing one without valid `Content-Length` and
/// `X-Checksum-SHA256` headers before writing anything, and failing when the bytes written do not
/// match them. Returns the verified checksum and byte length; `operation` names the download in
/// each error.
fn write_verified_download(
    stream: &mut HttpStream,
    sink: &mut impl Write,
    operation: &str,
) -> Result<(String, u64)> {
    let invalid = |message: &str| Error::InvalidResponse(format!("{operation} {message}"));
    let byte_size: u64 = stream
        .header("content-length")
        .and_then(|value| value.trim().parse().ok())
        .ok_or_else(|| invalid("content length is invalid"))?;
    let checksum_sha256 = stream
        .header("x-checksum-sha256")
        .map(|value| value.trim().to_ascii_lowercase())
        .filter(|value| value.len() == 64 && value.bytes().all(|b| b.is_ascii_hexdigit()))
        .ok_or_else(|| invalid("checksum header is invalid"))?;
    let mut hashed = HashingWriter {
        inner: sink,
        digest: ring::digest::Context::new(&ring::digest::SHA256),
    };
    let written = copy_download(stream, &mut hashed)?;
    if hex(hashed.digest.finish().as_ref()) != checksum_sha256 {
        return Err(invalid("checksum mismatch"));
    }
    if written != byte_size {
        return Err(invalid("content length mismatch"));
    }
    Ok((checksum_sha256, byte_size))
}

/// A writer that hashes what passes through it.
struct HashingWriter<'a, W: Write> {
    inner: &'a mut W,
    digest: ring::digest::Context,
}

impl<W: Write> Write for HashingWriter<'_, W> {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        let written = self.inner.write(bytes)?;
        self.digest.update(&bytes[..written]);
        Ok(written)
    }

    fn flush(&mut self) -> io::Result<()> {
        self.inner.flush()
    }
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}
