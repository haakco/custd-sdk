//! The lock of one stored login. Its holder may read the login, exchange its refresh token and
//! save the answer without another session, in this process or another one, doing the same.
//!
//! Between processes the lock is an operating system lock on a small empty file, which the
//! system releases when its holder dies. Every Custd SDK uses the same file (see
//! `contract-fixtures/native-credential.json`). Where that file cannot be opened or locked, such
//! as a read-only home directory, the lock covers this process only: sign-in must not depend on
//! it.

use std::collections::BTreeSet;
use std::fs::{self, File, TryLockError};
use std::path::{Path, PathBuf};
use std::sync::{Condvar, Mutex, PoisonError};
use std::thread;
use std::time::{Duration, Instant};

use ring::digest::{SHA256, digest};

use crate::{Error, Result};

const WAIT: Duration = Duration::from_secs(60);
const POLL: Duration = Duration::from_millis(50);
/// Windows' answer when another program opened the file for itself alone, which is how the
/// JavaScript SDK holds the lock there.
const SHARING_VIOLATION: i32 = 32;

static HELD: Mutex<BTreeSet<String>> = Mutex::new(BTreeSet::new());
static RELEASED: Condvar = Condvar::new();

/// The held lock of one stored login. Dropping it releases the lock.
#[derive(Debug)]
#[must_use = "the lock is released when this value is dropped"]
pub struct TokenStoreLock {
    key: String,
    file: Option<File>,
}

impl Drop for TokenStoreLock {
    fn drop(&mut self) {
        // The file goes first: the next holder in this process locks it too.
        drop(self.file.take());
        HELD.lock()
            .unwrap_or_else(PoisonError::into_inner)
            .remove(&self.key);
        RELEASED.notify_all();
    }
}

impl TokenStoreLock {
    /// Locks an account inside this process, for a store no other process can reach.
    pub(super) fn in_process(account: &str) -> Result<Self> {
        Self::acquire(account.to_owned(), None, WAIT)
    }

    /// Locks an account of a credential-store service for every process of this user.
    pub(super) fn shared(service: &str, account: &str) -> Result<Self> {
        let path = std::env::home_dir().map(|home| lock_path(&home, service, account));
        Self::acquire(format!("{service}\n{account}"), path.as_deref(), WAIT)
    }

    fn acquire(key: String, path: Option<&Path>, wait: Duration) -> Result<Self> {
        let deadline = Instant::now() + wait;
        let held = HELD.lock().unwrap_or_else(PoisonError::into_inner);
        let (mut held, _) = RELEASED
            .wait_timeout_while(held, wait, |held| held.contains(&key))
            .unwrap_or_else(PoisonError::into_inner);
        if !held.insert(key.clone()) {
            return Err(still_held());
        }
        drop(held);
        let mut lock = Self { key, file: None };
        if let Some(path) = path {
            lock.file = lock_file(path, deadline)?;
        }
        Ok(lock)
    }
}

enum FileLock {
    Locked(File),
    Held,
    Unsupported,
}

/// The locked file, or `None` when files cannot be locked here.
fn lock_file(path: &Path, deadline: Instant) -> Result<Option<File>> {
    loop {
        match try_lock_file(path) {
            FileLock::Locked(file) => return Ok(Some(file)),
            FileLock::Unsupported => return Ok(None),
            FileLock::Held if Instant::now() >= deadline => return Err(still_held()),
            FileLock::Held => thread::sleep(POLL),
        }
    }
}

fn try_lock_file(path: &Path) -> FileLock {
    let file = match open_lock_file(path) {
        Ok(file) => file,
        Err(error) if cfg!(windows) && error.raw_os_error() == Some(SHARING_VIOLATION) => {
            return FileLock::Held;
        }
        Err(_) => return FileLock::Unsupported,
    };
    match file.try_lock() {
        Ok(()) => FileLock::Locked(file),
        Err(TryLockError::WouldBlock) => FileLock::Held,
        Err(TryLockError::Error(_)) => FileLock::Unsupported,
    }
}

fn open_lock_file(path: &Path) -> std::io::Result<File> {
    let mut directory = fs::DirBuilder::new();
    let mut options = File::options();
    options.create(true).truncate(false).write(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt};
        directory.mode(0o700);
        options.mode(0o600);
    }
    if let Some(parent) = path.parent() {
        directory.recursive(true).create(parent)?;
    }
    options.open(path)
}

fn lock_path(home: &Path, service: &str, account: &str) -> PathBuf {
    let name: String = digest(&SHA256, format!("{service}\n{account}").as_bytes())
        .as_ref()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect();
    home.join(".custd")
        .join("sign-in-locks")
        .join(format!("{name}.lock"))
}

fn still_held() -> Error {
    Error::Transport(
        "another sign-in or token refresh for this app has not finished; try again".into(),
    )
}

#[cfg(test)]
mod tests {
    use std::io::{BufRead, BufReader, Read};
    use std::process::{Command, Stdio};

    use super::*;

    const HOLD_LOCK: &str = "CUSTD_TEST_HOLD_LOCK";
    const SHORT: Duration = Duration::from_millis(60);

    /// A directory that is removed when the test ends.
    struct TestDirectory(PathBuf);

    impl TestDirectory {
        fn new(name: &str) -> Self {
            let path =
                std::env::temp_dir().join(format!("custd-lock-{name}-{}", std::process::id()));
            fs::create_dir_all(&path).unwrap();
            Self(path)
        }
    }

    impl Drop for TestDirectory {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn lock_file_is_shared_by_every_sdk() {
        let fixture: serde_json::Value = serde_json::from_str(include_str!(
            "../../../contract-fixtures/native-credential.json"
        ))
        .unwrap();
        let text = |key: &str| fixture["lock"][key].as_str().unwrap();
        assert_eq!(
            lock_path(Path::new("/home/a"), text("service"), text("account")),
            Path::new("/home/a").join(text("file"))
        );
    }

    #[test]
    fn waiting_is_bounded_and_a_released_lock_is_free() {
        let held = TokenStoreLock::acquire("bounded".into(), None, SHORT).unwrap();
        let error = TokenStoreLock::acquire("bounded".into(), None, SHORT).unwrap_err();
        assert!(error.to_string().contains("has not finished"), "{error}");
        drop(held);
        drop(TokenStoreLock::acquire("bounded".into(), None, SHORT).unwrap());
    }

    #[test]
    fn lock_works_without_a_usable_file() {
        let directory = TestDirectory::new("no-file");
        let file = directory.0.join("file");
        fs::write(&file, "").unwrap();
        let path = file.join("x.lock");
        drop(TokenStoreLock::acquire("no-file".into(), Some(&path), SHORT).unwrap());
    }

    /// The other process of the next test.
    #[test]
    fn holds_the_lock_for_another_process() {
        let Some(path) = std::env::var_os(HOLD_LOCK) else {
            return;
        };
        let _lock = TokenStoreLock::acquire("child".into(), Some(Path::new(&path)), WAIT).unwrap();
        println!("\nlocked");
        let _ = std::io::stdin().read(&mut [0]);
    }

    #[test]
    fn lock_of_a_killed_process_is_released() {
        let directory = TestDirectory::new("killed");
        let path = directory.0.join("x.lock");
        let mut child = Command::new(std::env::current_exe().unwrap())
            .args(["holds_the_lock_for_another_process", "--nocapture"])
            .env(HOLD_LOCK, &path)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()
            .unwrap();
        let mut lines = BufReader::new(child.stdout.take().unwrap()).lines();
        assert!(lines.any(|line| line.unwrap() == "locked"));
        assert!(TokenStoreLock::acquire("parent".into(), Some(&path), SHORT).is_err());
        child.kill().unwrap();
        child.wait().unwrap();
        drop(TokenStoreLock::acquire("parent".into(), Some(&path), WAIT).unwrap());
    }
}
