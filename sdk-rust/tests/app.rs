mod support;

use custd_sdk::{SDK_IDENTITY, read_hosted_app_discovery};
use support::{FakeServer, answer};

#[test]
fn reads_the_discovery_file() {
    let discovery = r#"{"apiBaseUrl":"https://api.custd.com","host":"counter.apps.custd.com","siteUuid":"s-1",
"browserKey":"site_pk_1","environment":"prod","identityMode":"signed_in","capabilities":["app_data","sign_in"],
"signIn":{"issuer":"https://auth","authorizationEndpoint":"https://auth/a","tokenEndpoint":"https://auth/t",
"endSessionEndpoint":"https://auth/l","postLogoutRedirectUri":"https://counter.apps.custd.com/",
"clientId":"c-1","audience":"aud","redirectUri":"https://counter.apps.custd.com/cb"},
"allowedOrigins":["https://counter.apps.custd.com"],"newerField":1}"#;
    let server = FakeServer::start(vec![answer(200, discovery)]);

    let read = read_hosted_app_discovery(&format!("{}/", server.base_url)).unwrap();
    let request = server.next();
    assert_eq!(
        (
            request.method.as_str(),
            request.target.as_str(),
            request.body.as_str()
        ),
        ("GET", "/.well-known/custd.json", "")
    );
    assert_eq!(request.header("x-custd-sdk"), Some(SDK_IDENTITY));
    assert_eq!(
        (read.browser_key.as_str(), read.capabilities.len()),
        ("site_pk_1", 2)
    );
    assert_eq!(read.sign_in.as_ref().unwrap().client_id, "c-1");
}
