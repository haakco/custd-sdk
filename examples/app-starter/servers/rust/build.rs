// The migrations are part of the binary, so a new file must rebuild it.
fn main() {
    println!("cargo:rerun-if-changed=migrations");
}
