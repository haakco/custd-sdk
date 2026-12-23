//! The check on the amounts of money a storefront answers with.

use serde::Deserialize;

use crate::StorefrontMoney;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorefrontMoneyRecord {
    currency: String,
    amount_minor: String,
}

impl TryFrom<StorefrontMoneyRecord> for StorefrontMoney {
    type Error = &'static str;

    fn try_from(value: StorefrontMoneyRecord) -> std::result::Result<Self, Self::Error> {
        if value.currency.len() != 3 || !value.currency.bytes().all(|c| c.is_ascii_uppercase()) {
            return Err("invalid storefront money currency");
        }
        let amount = value
            .amount_minor
            .parse::<i64>()
            .map_err(|_| "invalid storefront minor-unit count")?;
        if amount.to_string() != value.amount_minor {
            return Err("invalid storefront minor-unit count");
        }
        Ok(Self {
            currency: value.currency,
            amount_minor: value.amount_minor,
        })
    }
}

#[cfg(test)]
mod tests {
    use crate::{StorefrontPurchase, UsageCertificateScope};

    #[test]
    fn a_usage_scope_names_the_companies_and_the_app() {
        let scope: UsageCertificateScope = serde_json::from_str(
            r#"{"sellerCompanyUuid":"s-1","appUuid":"a-1","buyerCompanyUuid":"b-1"}"#,
        )
        .unwrap();
        let read = [
            scope.seller_company_uuid,
            scope.app_uuid,
            scope.buyer_company_uuid,
        ];
        assert_eq!(read, ["s-1", "a-1", "b-1"]);
    }

    #[test]
    fn purchase_keeps_exact_minor_units() {
        let fixture = include_str!("../../contract-fixtures/storefront-purchase.json");
        let purchase: StorefrontPurchase = serde_json::from_str(fixture).unwrap();
        assert_eq!(purchase.totals.gross_total.amount_minor, "9007199254740993");
        assert_eq!(purchase.payment_status.as_deref(), Some("pending"));

        let invalid = fixture.replace("9007199254740993", "09007199254740993");
        assert!(serde_json::from_str::<StorefrontPurchase>(&invalid).is_err());
    }
}
