//! Answers that are not JSON: images and downloads, and copying a download into the caller's writer.

use std::io;
use std::io::{Read, Write};

use crate::transport::{HttpResponse, HttpStream};
use crate::{Error, Result};

pub(crate) const REQUEST_ID_HEADER: &str = "x-request-id";

/// A downloaded report export artifact and its media type.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReportExportDownload {
    pub content_type: String,
    pub bytes: Vec<u8>,
}

/// An image and its media type: `image/png` or `image/webp`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ImageFile {
    pub content_type: String,
    pub bytes: Vec<u8>,
}

impl ReportExportDownload {
    pub(crate) fn read(response: HttpResponse) -> Result<Self> {
        Ok(Self {
            content_type: content_type_of(&response),
            bytes: response.body,
        })
    }
}

impl ImageFile {
    pub(crate) fn read(response: HttpResponse) -> Result<Self> {
        let content_type = response
            .header("content-type")
            .ok_or_else(|| Error::Decode("the image has no content type".to_owned()))?
            .to_owned();
        Ok(Self {
            content_type,
            bytes: response.body,
        })
    }
}

/// Copies a download body into the caller's writer, keeping the read and write failures apart.
pub(crate) fn copy_download(stream: &mut HttpStream, sink: &mut impl Write) -> Result<u64> {
    let mut buffer = [0u8; 64 * 1024];
    let mut written = 0u64;
    loop {
        let read = match stream.body.read(&mut buffer) {
            Ok(0) => break,
            Ok(read) => read,
            Err(error) if error.kind() == io::ErrorKind::Interrupted => continue,
            Err(error) => return Err(Error::Transport(format!("reading the download: {error}"))),
        };
        sink.write_all(&buffer[..read])
            .map_err(|error| Error::Transport(format!("writing the download: {error}")))?;
        written += read as u64;
    }
    sink.flush()
        .map_err(|error| Error::Transport(format!("writing the download: {error}")))?;
    Ok(written)
}

pub(crate) fn stream_content_type(stream: &HttpStream) -> String {
    stream
        .header("content-type")
        .unwrap_or("application/octet-stream")
        .to_owned()
}

pub(crate) fn content_type_of(response: &HttpResponse) -> String {
    response
        .header("content-type")
        .unwrap_or("application/octet-stream")
        .to_owned()
}
