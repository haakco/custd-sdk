// What a phone app imports. Everything here must resolve without a Node module or a browser page.
import * as custd from "@haakco/custd-sdk/react-native";

globalThis.custdSdk = custd;
