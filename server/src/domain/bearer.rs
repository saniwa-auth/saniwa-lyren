use std::collections::BTreeMap;

use saniwa_lyren_exchange::{AccessState, Bearer, TermsSlot, TokenTerms, judge_bearer};

use crate::domain::attempt::UnixSeconds;
use crate::domain::record::{
    CodeDigest, CodeRows, Recorded, TokenDigest, UnreadableRows, time_of,
};

pub enum TokenLookup {
    Unknown,
    Recorded { code: CodeDigest, rows: Option<Box<CodeRows>> },
}

pub fn decide_bearer(
    token: &TokenDigest,
    lookup: &TokenLookup,
    now: UnixSeconds,
) -> Result<Bearer, UnreadableRows> {
    let now = time_of(now)?;
    let (recorded, terms) = match lookup {
        TokenLookup::Unknown => {
            // Without any row the code does not matter, and the rules refuse the token.
            let recorded = Recorded::new(now, &CodeDigest::new([0; 32]), None, None)?;
            (recorded, BTreeMap::new())
        }
        TokenLookup::Recorded { code, rows } => {
            let rows = rows.as_deref().ok_or(UnreadableRows)?;
            let issued = rows
                .linked(code)?
                .issued
                .filter(|row| row.token == *token)
                .ok_or(UnreadableRows)?;
            let terms = TokenTerms {
                token: token.id(),
                session: issued.session.id(),
                expires_at: issued.expires_at,
            };
            let recorded = Recorded::new(now, code, Some(rows), None)?;
            (recorded, BTreeMap::from([(token.id(), TermsSlot::TermsOf(terms))]))
        }
    };
    let access = AccessState { terms, sessions: BTreeMap::new() };
    Ok(judge_bearer(&recorded.identity.current, &access, &recorded.login, &token.id()))
}
